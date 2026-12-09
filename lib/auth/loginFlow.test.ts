import { beforeEach, describe, expect, it, vi } from 'vitest';

// Banco em memória com só o que o fluxo de login usa.
type Row = Record<string, unknown>;
const mem = vi.hoisted(() => ({
  users: [] as Row[],
  tokens: [] as Row[],
  sessions: [] as Row[],
  audit: [] as Row[],
  seq: 0,
}));

vi.mock('../db', () => {
  const pick = (row: Row | undefined) => (row ? { ...row } : null);
  const matches = (row: Row, where: Row) =>
    Object.entries(where).every(([k, v]) => (v === null ? row[k] == null : row[k] === v));
  return {
    db: {
      user: {
        findUnique: async ({ where }: { where: Row }) => pick(mem.users.find((u) => matches(u, where))),
        update: async ({ where, data }: { where: Row; data: Row }) => {
          const u = mem.users.find((x) => x.id === where.id)!;
          Object.assign(u, data);
          return { ...u };
        },
      },
      authToken: {
        create: async ({ data }: { data: Row }) => {
          const row = { id: `t${++mem.seq}`, attempts: 0, usedAt: null, ...data };
          mem.tokens.push(row);
          return { id: row.id };
        },
        findUnique: async ({ where }: { where: Row }) => pick(mem.tokens.find((t) => t.tokenHash === where.tokenHash)),
        updateMany: async ({ where, data }: { where: Row; data: Row }) => {
          const hits = mem.tokens.filter((t) => matches(t, where));
          hits.forEach((t) => Object.assign(t, data));
          return { count: hits.length };
        },
        update: async ({ where }: { where: Row }) => {
          const t = mem.tokens.find((x) => x.id === where.id)!;
          t.attempts = (t.attempts as number) + 1;
          return { attempts: t.attempts };
        },
      },
      session: { create: async ({ data }: { data: Row }) => { mem.sessions.push(data); return data; } },
      authAuditLog: { create: async ({ data }: { data: Row }) => { mem.audit.push(data); return data; } },
    },
  };
});
// bcrypt de verdade leva ~250 ms por tentativa — aqui basta a regra.
vi.mock('./password', () => ({
  hashPassword: async (p: string) => `h:${p}`,
  verifyPassword: async (p: string, h: string) => h === `h:${p}`,
}));

import { finishTwoFactor, startSignin } from './loginFlow';
import { base32Decode, hotp, totpCounter } from './totp';
import { hashRecoveryCode } from './loginCore';

let ipSeq = 0;
const req = () => new Request('https://dash.test/api/auth/signin', {
  method: 'POST',
  headers: { 'x-forwarded-for': `10.0.0.${++ipSeq % 250}`, 'user-agent': 'vitest' },
});
const codeAt = (secret: string, counter: number) => hotp(base32Decode(secret), counter);
const actions = () => mem.audit.map((a) => a.action);

beforeEach(() => {
  mem.users.length = 0;
  mem.tokens.length = 0;
  mem.sessions.length = 0;
  mem.audit.length = 0;
  mem.users.push({
    id: 'u1', email: 'ana@exemplo.com', name: 'Ana', passwordHash: 'h:senha-forte-123', active: true,
    failedLoginCount: 0, lockedUntil: null, totpSecret: null, totpEnabledAt: null, totpLastCounter: null, recoveryCodes: [],
  });
});

describe('1ª etapa: e-mail e senha', () => {
  it('e-mail sem conta e senha errada dão a mesma resposta (não revela qual)', async () => {
    const a = await startSignin(req(), { email: 'ninguem@exemplo.com', password: 'x' });
    const b = await startSignin(req(), { email: 'ana@exemplo.com', password: 'errada' });
    expect(a).toEqual(b);
    expect(a.kind).toBe('fail');
    expect(mem.audit.map((x) => (x.details as Row).reason)).toEqual(['unknown_email', 'bad_password']);
  });

  it('5 senhas erradas travam a conta — nem a senha certa entra até vencer', async () => {
    for (let i = 0; i < 5; i++) await startSignin(req(), { email: 'ana@exemplo.com', password: 'errada' });
    expect(mem.users[0].lockedUntil).toBeInstanceOf(Date);
    expect(actions()).toContain('auth.login.locked');
    const r = await startSignin(req(), { email: 'ana@exemplo.com', password: 'senha-forte-123' });
    expect(r).toMatchObject({ kind: 'fail', status: 429 });
  });

  it('convite ainda não aceito (sem senha) e conta desativada não entram', async () => {
    mem.users[0].passwordHash = '';
    expect((await startSignin(req(), { email: 'ana@exemplo.com', password: '' })).kind).toBe('fail');
    mem.users[0].passwordHash = 'h:senha-forte-123';
    mem.users[0].active = false;
    expect((await startSignin(req(), { email: 'ana@exemplo.com', password: 'senha-forte-123' })).kind).toBe('fail');
    expect(mem.sessions).toHaveLength(0);
  });

  it('senha certa NÃO cria sessão: sem 2FA cadastrado, pede o cadastro do app com QR', async () => {
    const r = await startSignin(req(), { email: 'ANA@exemplo.com ', password: 'senha-forte-123' });
    expect(r.kind).toBe('enroll');
    if (r.kind !== 'enroll') return;
    expect(r.qrSvg).toContain('<svg');
    expect(r.otpauthUrl).toContain(`secret=${r.secret}`);
    expect(mem.sessions).toHaveLength(0);
    // o segredo ainda não é da conta — só vira quando um código confere
    expect(mem.users[0].totpSecret).toBeNull();
  });
});

describe('2ª etapa: app autenticador', () => {
  async function enroll() {
    const r = await startSignin(req(), { email: 'ana@exemplo.com', password: 'senha-forte-123' });
    if (r.kind !== 'enroll') throw new Error('esperava cadastro');
    const counter = totpCounter();
    const ok = await finishTwoFactor(req(), { challenge: r.challenge, code: codeAt(r.secret, counter) });
    return { r, ok, counter };
  }

  it('cadastro: código certo ativa o 2FA, cria a sessão (com mfaAt) e devolve 10 códigos de recuperação', async () => {
    const { r, ok } = await enroll();
    expect(ok.kind).toBe('ok');
    if (ok.kind !== 'ok') return;
    expect(ok.recoveryCodes).toHaveLength(10);
    expect(mem.users[0].totpSecret).toBe(r.secret);
    expect(mem.users[0].totpEnabledAt).toBeInstanceOf(Date);
    expect(mem.sessions).toHaveLength(1);
    expect(mem.sessions[0].mfaAt).toBeInstanceOf(Date);
    expect(actions()).toEqual(expect.arrayContaining(['auth.2fa.enrolled', 'auth.login.ok']));
    // o mesmo desafio não vale duas vezes
    const again = await finishTwoFactor(req(), { challenge: r.challenge, code: codeAt(r.secret, totpCounter()) });
    expect(again).toMatchObject({ kind: 'fail', code: 'challenge_expired' });
  });

  it('login seguinte pede o código; o mesmo código não entra duas vezes', async () => {
    const { r, counter } = await enroll();
    const s1 = await startSignin(req(), { email: 'ana@exemplo.com', password: 'senha-forte-123' });
    expect(s1.kind).toBe('totp');
    if (s1.kind !== 'totp') return;
    const reused = await finishTwoFactor(req(), { challenge: s1.challenge, code: codeAt(r.secret, counter) });
    expect(reused).toMatchObject({ kind: 'fail', code: 'invalid_code' });
    expect(mem.audit.at(-1)).toMatchObject({ action: 'auth.2fa.fail', details: expect.objectContaining({ reason: 'reused_code' }) });
    const next = await finishTwoFactor(req(), { challenge: s1.challenge, code: codeAt(r.secret, counter + 1) });
    expect(next.kind).toBe('ok');
  });

  it('código de recuperação entra uma vez só', async () => {
    await enroll();
    mem.users[0].recoveryCodes = [hashRecoveryCode('abcd-efgh'), hashRecoveryCode('jkmn-pqrs')];
    const s1 = await startSignin(req(), { email: 'ana@exemplo.com', password: 'senha-forte-123' });
    if (s1.kind !== 'totp') throw new Error('esperava totp');
    expect((await finishTwoFactor(req(), { challenge: s1.challenge, code: 'ABCD-EFGH' })).kind).toBe('ok');
    expect(mem.users[0].recoveryCodes).toHaveLength(1);
    expect(actions()).toContain('auth.2fa.recovery_used');
    const s2 = await startSignin(req(), { email: 'ana@exemplo.com', password: 'senha-forte-123' });
    if (s2.kind !== 'totp') throw new Error('esperava totp');
    expect((await finishTwoFactor(req(), { challenge: s2.challenge, code: 'abcd-efgh' })).kind).toBe('fail');
  });

  it('5 códigos errados invalidam o desafio (precisa da senha de novo)', async () => {
    const r = await startSignin(req(), { email: 'ana@exemplo.com', password: 'senha-forte-123' });
    if (r.kind !== 'enroll') throw new Error('esperava cadastro');
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await finishTwoFactor(req(), { challenge: r.challenge, code: '000000' }));
    expect(results.slice(0, 4).every((x) => x.kind === 'fail' && x.code === 'invalid_code')).toBe(true);
    expect(results[4]).toMatchObject({ kind: 'fail', code: 'challenge_expired' });
    const late = await finishTwoFactor(req(), { challenge: r.challenge, code: codeAt(r.secret, totpCounter()) });
    expect(late).toMatchObject({ kind: 'fail', code: 'challenge_expired' });
    expect(mem.sessions).toHaveLength(0);
  });
});
