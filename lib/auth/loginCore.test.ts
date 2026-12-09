import { describe, expect, it } from 'vitest';
import {
  afterFailedLogin, hashRecoveryCode, hashToken, IpRateLimiter, isLocked, LOCK_BASE_MS, LOCK_MAX_MS,
  looksLikeRecoveryCode, matchRecoveryCode, MAX_FAILED_LOGINS, newRecoveryCodes, newToken, normalizeRecoveryCode,
} from './loginCore';
import { base32Decode, base32Encode, hotp, otpauthUri, verifyTotp } from './totp';

const NOW = new Date('2026-12-09T12:00:00Z');

describe('trava por senha errada', () => {
  it('trava na 5ª falha seguida por 15 min, dobrando a cada falha nova, até 24 h', () => {
    let failed = 0;
    for (let i = 1; i < MAX_FAILED_LOGINS; i++) {
      const r = afterFailedLogin(failed, NOW);
      expect(r.lockedUntil).toBeNull();
      failed = r.failedLoginCount;
    }
    const fifth = afterFailedLogin(failed, NOW);
    expect(fifth.failedLoginCount).toBe(5);
    expect(fifth.lockedUntil!.getTime() - NOW.getTime()).toBe(LOCK_BASE_MS);
    const sixth = afterFailedLogin(5, NOW);
    expect(sixth.lockedUntil!.getTime() - NOW.getTime()).toBe(2 * LOCK_BASE_MS);
    const many = afterFailedLogin(40, NOW);
    expect(many.lockedUntil!.getTime() - NOW.getTime()).toBe(LOCK_MAX_MS);
  });
  it('trava vencida não bloqueia', () => {
    expect(isLocked(new Date(NOW.getTime() + 1000), NOW)).toBe(true);
    expect(isLocked(new Date(NOW.getTime() - 1000), NOW)).toBe(false);
    expect(isLocked(null, NOW)).toBe(false);
  });
});

describe('limite por IP', () => {
  it('conta tentativas na janela e libera depois dela', () => {
    const l = new IpRateLimiter(3, 60_000);
    const t0 = NOW.getTime();
    expect([l.take('ip', t0), l.take('ip', t0 + 1), l.take('ip', t0 + 2)]).toEqual([true, true, true]);
    expect(l.take('ip', t0 + 3)).toBe(false);
    expect(l.take('outro-ip', t0 + 3)).toBe(true);
    expect(l.take('ip', t0 + 60_005)).toBe(true);
  });
});

describe('tokens de uso único', () => {
  it('aleatórios, e só o sha256 é comparado', () => {
    const a = newToken();
    const b = newToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toBe(hashToken(b));
  });
});

describe('códigos de recuperação', () => {
  it('10 códigos "abcd-efgh" sem caracteres ambíguos', () => {
    const codes = newRecoveryCodes();
    expect(codes).toHaveLength(10);
    for (const c of codes) expect(c).toMatch(/^[a-hj-km-np-z2-9]{4}-[a-hj-km-np-z2-9]{4}$/);
  });
  it('confere ignorando caixa, espaço e hífen; cada hash bate com um código só', () => {
    const codes = ['abcd-efgh', 'jkmn-pqrs'];
    const hashes = codes.map(hashRecoveryCode);
    expect(matchRecoveryCode(hashes, 'ABCDEFGH')).toBe(0);
    expect(matchRecoveryCode(hashes, ' jkmn pqrs ')).toBe(1);
    expect(matchRecoveryCode(hashes, 'zzzz-zzzz')).toBe(-1);
    expect(normalizeRecoveryCode('AbCd EfGh')).toBe('abcd-efgh');
  });
  it('distingue código de recuperação do código de 6 dígitos do app', () => {
    expect(looksLikeRecoveryCode('abcd-efgh')).toBe(true);
    expect(looksLikeRecoveryCode('abcdefgh')).toBe(true);
    expect(looksLikeRecoveryCode('123456')).toBe(false);
    expect(looksLikeRecoveryCode('12345678')).toBe(false);
  });
});

describe('TOTP (RFC 6238)', () => {
  // Vetor da RFC 6238 (SHA-1, segredo ASCII "12345678901234567890"): em
  // T=59 s o código de 8 dígitos é 94287082 → 6 dígitos = 287082.
  const rfcSecret = base32Encode(Buffer.from('12345678901234567890'));

  it('vetor oficial da RFC', () => {
    expect(hotp(base32Decode(rfcSecret), 1, 8)).toBe('94287082');
    expect(verifyTotp(rfcSecret, '287082', 59_000)).toBe(1);
  });
  it('tolera um passo de 30 s pra cada lado e recusa o resto', () => {
    const at = 59_000 + 30_000; // contador 2: o código do contador 1 ainda vale
    expect(verifyTotp(rfcSecret, '287082', at)).toBe(1);
    expect(verifyTotp(rfcSecret, '287082', 59_000 + 90_000)).toBeNull();
    expect(verifyTotp(rfcSecret, '000000', 59_000)).toBeNull();
    expect(verifyTotp(rfcSecret, 'abc', 59_000)).toBeNull();
    expect(verifyTotp(rfcSecret, '287 082', 59_000)).toBe(1);
  });
  it('base32 ida e volta e URI pro app', () => {
    const buf = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(base32Decode(base32Encode(buf))).toEqual(buf);
    const uri = otpauthUri('JBSWY3DPEHPK3PXP', 'pessoa@exemplo.com');
    expect(uri.startsWith('otpauth://totp/NorthScale%20Dashboard%3Apessoa%40exemplo.com?')).toBe(true);
    expect(uri).toContain('secret=JBSWY3DPEHPK3PXP');
    expect(uri).toContain('issuer=NorthScale+Dashboard');
  });
});
