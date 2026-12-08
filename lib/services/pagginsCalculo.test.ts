// Números da tela Paggins contra a conferência INDEPENDENTE do time de dados (esperado.py, em Python, sobre o mesmo
// retrato: __fixtures__/paggins_vendas_2026-12-06.json, 466 linhas até 06/12/2026 23:59 BRT). Os esperados estão em
// __fixtures__/paggins_esperado_2026-12-06.json (gerados pelo esperado.py); os dos 2 gráficos da v4 vêm do
// esperado_v4b.py (mesma ideia), copiados abaixo.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  aggr, agrupar, anterior, brtMs, calc, filtra, funil as fuCalc, fracTxt, granAuto, granOk, kitAbaixoDoCpa, limpaProduto,
  paraOndeVai, prepararLinhas, repartir, type LinhaApi,
} from './pagginsCalculo';

const fx = JSON.parse(readFileSync(resolve(__dirname, '__fixtures__/paggins_vendas_2026-12-06.json'), 'utf8')) as { cols: string[]; rows: unknown[][]; leitura_brt: string };
const E = JSON.parse(readFileSync(resolve(__dirname, '__fixtures__/paggins_esperado_2026-12-06.json'), 'utf8'));
const linhas: LinhaApi[] = fx.rows.map((r) => Object.fromEntries(fx.cols.map((c, i) => [c, r[i]])) as unknown as LinhaApi);
const R = prepararLinhas(linhas);
const HOJE = '2026-12-06';
const LEIT = brtMs(new Date(Date.parse(fx.leitura_brt + 'Z') + 3 * 36e5).toISOString());   // 06/12 23:59:10 BRT
const TUDO = { ini: '2026-12-03', fim: HOJE, moeda: 'USD' };
const usd = (c: number | null) => (c == null ? null : Math.round(c) / 100);
const pp = (x: number | null) => (x == null ? null : Math.round(x * 10000) / 100);

/** Confere um agregado contra um bloco do esperado.py (valores em US$ com 2 casas; % com 2 casas). */
function confere(a: ReturnType<typeof aggr>, e: Record<string, number | null>) {
  const got: Record<string, number | null> = {
    pedidos: a.n, frentes: a.fr, FP: a.FP, vendas: usd(a.V), itens: a.itens,
    aov: a.aov == null ? null : Math.round(a.aov) / 100,
    pend: a.PEND, pend_val: usd(a.PENDv), rec: a.REC, rec_val: usd(a.RECv), pctrec: pp(a.pctRec),
    reemb: usd(a.RE), solicitado: a.EP, solicitado_val: usd(a.EPv), taxas: usd(a.TX), cpa: usd(a.CPA),
    cpa_fe: a.cpaFE == null ? null : Math.round(a.cpaFE) / 100, liquido: usd(a.SOB), pct_liq: pp(a.pSob),
    l0: a.aovEq == null ? null : Math.round(a.aovEq) / 100, desconto: usd(a.DESC), devol_total: pp(a.pDev),
  };
  const exp: Record<string, number | null> = {};
  for (const k of Object.keys(got)) if (k in e) exp[k] = e[k] as number | null;
  const sub: Record<string, number | null> = {};
  for (const k of Object.keys(exp)) sub[k] = got[k];
  expect(sub).toEqual(exp);
}

describe('Paggins: linhas', () => {
  it('lê as 466 linhas, liga upsell/downsell à frente e limpa o nome do produto', () => {
    expect(R).toHaveLength(466);
    const up = R.find((r) => r.etapa === 'UPSELL' && r.venda)!;
    expect(up.ses).toBeGreaterThanOrEqual(0);
    expect(R[up.ses].id).toBe(up.sesId);
    expect(R[up.ses].frente).toBe(true);
    expect(limpaProduto('MindRenew � Cognitive  (2  Bottles) ')).toBe('MindRenew – Cognitive (2 Bottles)');
    // dia e hora de Brasília
    const r0 = R.find((r) => r.id === linhas[0].linhaId)!;
    expect(r0.dia).toBe(linhas[0].dia);
  });
  it('CPA e taxas só valem com venda (a Paggins preenche até em recusado)', () => {
    const rec = R.filter((r) => r.st === 'PAYMENT_ERROR' && (r.cpa || 0) > 0);
    expect(rec.length).toBeGreaterThan(0);
    expect(rec.every((r) => r.cpaV === 0 && r.txV === 0 && r.sobra === 0)).toBe(true);
  });
});

describe('Paggins: 8 big numbers (vs esperado.py)', () => {
  it('padrão: USD, 03/12 a 06/12, sem testes', () => {
    const a = aggr(filtra(R, TUDO));
    confere(a, E.padrao);
    // os 8 cartões
    expect(a.n).toBe(409);                    // Pedidos
    expect(usd(a.V)).toBe(50930.4);           // Vendas
    expect(Math.round(a.aov!) / 100).toBe(299.59);   // AOV
    expect(Math.round(a.aovEq!) / 100).toBe(258.52); // L0
    expect(a.PEND).toBe(21);                  // Pendentes
    expect(a.REC).toBe(86);                   // Recusados
    expect(pp(a.pctRec)).toBe(33.59);         // % Recusados
    expect(usd(a.RE)).toBe(0);                // Reembolso
    expect(usd(a.TX)).toBe(5265.46);          // Taxas Paggins
    expect(usd(a.CPA)).toBe(39405);           // CPA
    expect(usd(a.SOB)).toBe(6259.94);         // Líquido
  });
  it('loja NeuroRecall', () => confere(aggr(filtra(R, { ...TUDO, lojas: ['neurorecall'] })), E.neurorecall));
  it('moeda CAD (sem câmbio)', () => confere(aggr(filtra(R, { ...TUDO, moeda: 'CAD' })), E.cad));
  it('etapa Upsell: FP e recusa seguem do frontend; AOV vira contribuição por frontend pago', () => {
    const a = aggr(filtra(R, TUDO), ['UPSELL']);
    confere(a, E.upsell);
    expect(Math.round(a.aov!) / 100).toBe(E.upsell.contrib_por_frente);
  });
  it('etapa só Frontend', () => confere(aggr(filtra(R, TUDO), ['MAIN']), E.so_frontend));
  it('Hoje e a comparação com ontem no mesmo horário', () => {
    const per = { ini: HOJE, fim: HOJE };
    confere(aggr(filtra(R, { ...TUDO, ...per })), E.hoje);
    const p = anterior(per, HOJE, LEIT);
    expect(p).toMatchObject({ ini: '2026-12-05', fim: '2026-12-05' });
    expect(new Date(p.cut!).toISOString().slice(0, 19)).toBe(E.hoje_base.corte);
    confere(aggr(filtra(R, { ...TUDO, ini: p.ini, fim: p.fim, cut: p.cut })), E.hoje_base);
  });
  it('testes (antes de 03/12) ficam fora, a menos que o filtro esteja ligado', () => {
    expect(filtra(R, { ini: '2026-11-01', fim: HOJE, moeda: 'BRL' })).toHaveLength(0);
    expect(filtra(R, { ini: '2026-11-01', fim: HOJE, moeda: 'BRL', testes: true }).length).toBe(24);
  });
});

describe('Paggins: pivot (vs esperado.py)', () => {
  it('por afiliado: FP, vendas, CPA, líquido, % recusados e AOV', () => {
    const g = agrupar(filtra(R, TUDO), (r) => r.aff ?? '(sem afiliado)');
    expect([...g.keys()].sort()).toEqual(Object.keys(E.aff).sort());
    for (const [k, a] of g) {
      const e = E.aff[k];
      expect({ k, FP: a.FP, vendas: usd(a.V), cpa: usd(a.CPA), liquido: usd(a.SOB), pctrec: pp(a.pctRec), aov: a.aov == null ? null : Math.round(a.aov) / 100 })
        .toEqual({ k, FP: e.FP, vendas: e.vendas, cpa: e.cpa, liquido: e.liquido, pctrec: e.pctrec, aov: e.aov });
    }
  });
  it('Afiliado › Produto (NRTVNT): CPA, CPA/FE e líquido por kit', () => {
    const g = agrupar(filtra(R, { ...TUDO, affs: ['NRTVNT'] }), (r) => r.prod);
    for (const [p, e] of Object.entries(E.aff_prod_NRTVNT) as Array<[string, { FP: number; vendas: number; cpa: number; liquido: number; cpa_fe: number | null }]>) {
      const a = g.get(limpaProduto(p))!;
      expect({ p, FP: a.FP, vendas: usd(a.V), cpa: usd(a.CPA), liquido: usd(a.SOB), cpa_fe: a.cpaFE == null ? null : Math.round(a.cpaFE) / 100 })
        .toEqual({ p, ...e });
    }
    const m = kitAbaixoDoCpa(filtra(R, { ...TUDO, affs: ['NRTVNT'] }));
    expect(m && m.CPA > m.V).toBe(true);
  });
  it('por dia (ordem cronológica)', () => {
    const g = agrupar(filtra(R, TUDO), (r) => r.dia);
    for (const [d, e] of Object.entries(E.dia) as Array<[string, Record<string, number>]>) {
      const a = g.get(d)!;
      expect({ d, FP: a.FP, vendas: usd(a.V), aov: Math.round(a.aov!) / 100, rec: a.REC, liquido: usd(a.SOB), l0: Math.round(a.aovEq!) / 100 })
        .toEqual({ d, FP: e.FP, vendas: e.vendas, aov: e.aov, rec: e.rec, liquido: e.liquido, l0: e.l0 });
    }
  });
  it('visão Funil (etapa): oferecidos, aceitos e take rate', () => {
    const rows = filtra(R, TUDO);
    for (const et of ['MAIN', 'UPSELL', 'DOWNSELL']) {
      const a = aggr(rows, [et]), e = E.funil[et];
      expect({ et, of: a.n, ac: a.itens, take: pp(a.take), v: usd(a.V) }).toEqual({ et, of: e.oferecidos, ac: e.aceitos, take: e.take, v: e.vendas });
    }
  });
});

describe('Paggins: Economia por frontend pago (vs esperado.py)', () => {
  it('de onde vem: take rate de cada oferta sobre os frontends pagos e US$ por FE, fechando no AOV', () => {
    const f = fuCalc(filtra(R, TUDO, true));
    const e = E.funil_etapas;
    expect(f.FP).toBe(e.FP);
    const nome = (k: string) => (k === 'FE' ? 'Frontend' : k === 'OUT' ? 'Outras ofertas' : k);
    const got = Object.fromEntries(f.et.map((x) => [nome(x.k), { ofertas: x.k === 'FE' ? null : x.of, aceitos: x.ac, take_oferta: pp(x.takeOf), take_fp: pp(x.takeFP), receita: usd(x.V), receita_fp: usd(x.Vfp) }]));
    // 9/32 = 28,125%: o Python arredonda para o par (28,12) e o JS para cima (28,13) — compara com tolerância.
    const perto = (o: Record<string, Record<string, number | null>>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { ...v, take_oferta: v.take_oferta == null ? null : expect.closeTo(v.take_oferta, 1) }]));
    expect(got).toEqual(perto(e.etapas));
    expect(usd(f.ofFP)).toBe(e.por_fp);
    expect(usd(f.aov)).toBe(E.economia.padrao.aov);
    expect(pp(f.aprov)).toBe(Math.round((100 - E.padrao.pctrec) * 100) / 100);   // Pagamento = 1 − % Recusados
  });
  for (const [nome, rec] of [['padrao', TUDO], ['neurorecall', { ...TUDO, lojas: ['neurorecall'] }], ['vigorrock', { ...TUDO, lojas: ['vigorrock'] }], ['cad', { ...TUDO, moeda: 'CAD' }]] as const) {
    it(`para onde vai (${nome}): CPA, Taxas Paggins, Reembolso e Líquido por FE somam o AOV`, () => {
      const e = E.economia[nome];
      const d = paraOndeVai(aggr(filtra(R, rec)))!;
      expect({ cpa: usd(d.cpa), taxas: usd(d.tx), reembolso: usd(d.re), liquido: usd(d.liq), aov: usd(d.aov) })
        .toEqual({ ...e.dir, aov: e.aov });
      const f = fuCalc(filtra(R, rec, true));
      expect(usd(f.aov)).toBe(e.aov);   // os dois lados fecham no mesmo AOV
      expect(usd(f.feFP)).toBe(e.frontend);
    });
  }
  it('repartir fecha no total arredondado (maior resto)', () => {
    expect(repartir([1.4, 1.4, 1.2], 4)).toEqual([2, 1, 1]);
    expect(repartir([0.5, 0.5], 1)).toEqual([1, 0]);
  });
});

// esperado_v4b.py (conferência independente em Python): por dia, USD, sem testes e sem filtros. Take rate como a tela
// v4: itens aceitos por grupo de oferta (OTO1, OTO2, OTO3, LASTCHANCE = todos os last chance, Outras) ÷ frontends pagos.
const V4: Record<string, { V: number; itens: number; FP: number; REC: number; RECv: number; PFE: number; PFEv: number; aprov: number; aov: number; comOferta: number; take: number; porOferta: Record<string, number> }> = {
  '2026-12-03': { V: 1123, itens: 5, FP: 4, REC: 4, RECv: 934.9, PFE: 1, PFEv: 264.6, aprov: 50, aov: 280.75, comOferta: 1, take: 25, porOferta: { LASTCHANCE: 25 } },
  '2026-12-04': { V: 3120, itens: 13, FP: 9, REC: 3, RECv: 882, PFE: 1, PFEv: 294, aprov: 75, aov: 346.67, comOferta: 3, take: 33.33, porOferta: { LASTCHANCE: 11.11, OTO1: 22.22, OTO2: 11.11 } },
  '2026-12-05': { V: 28174, itens: 112, FP: 82, REC: 41, RECv: 11045.6, PFE: 13, PFEv: 3538, aprov: 66.67, aov: 343.59, comOferta: 23, take: 28.05, porOferta: { LASTCHANCE: 4.88, OTO1: 20.73, OTO2: 4.88, OTO3: 6.1 } },
  '2026-12-06': { V: 18513.4, itens: 93, FP: 75, REC: 38, RECv: 9165, PFE: 6, PFEv: 1405, aprov: 66.37, aov: 246.85, comOferta: 16, take: 21.33, porOferta: { LASTCHANCE: 8, OTO1: 12, OTO2: 2.67, Outras: 1.33 } },
};

describe('Paggins: os 2 gráficos de evolução (v4, vs esperado_v4b.py)', () => {
  const dias = Object.keys(V4);
  const todas = () => true;
  const bs = calc.serie(filtra(R, TUDO), dias, (r) => r.dia, todas).map((a, i) => ({ key: dias[i], a }));
  it('gráfico 1: aprovadas (US$ e nº), recusadas e pendentes só do frontend, % aprovação', () => {
    for (const b of bs) {
      const e = V4[b.key];
      expect({ d: b.key, V: usd(b.a.V), itens: b.a.itens, REC: b.a.REC, RECv: usd(b.a.RECv), PFE: b.a.PENDf, PFEv: usd(b.a.PENDfv), aprov: pp(b.a.pAprov) })
        .toEqual({ d: b.key, V: e.V, itens: e.itens, REC: e.REC, RECv: e.RECv, PFE: e.PFE, PFEv: e.PFEv, aprov: e.aprov });
      expect(b.a.pAprov! + b.a.pctRec!).toBeCloseTo(1, 12);   // complemento do cartão % Recusados
    }
  });
  it('gráfico 1: recusadas e pendentes ignoram o filtro de Etapa (só frontend); aprovadas seguem o filtro', () => {
    const so = calc.serie(filtra(R, TUDO), dias, (r) => r.dia, (r) => r.etapa === 'UPSELL');
    so.forEach((a, i) => { expect(a.REC).toBe(bs[i].a.REC); expect(a.PENDfv).toBe(bs[i].a.PENDfv); expect(a.V).toBeLessThan(bs[i].a.V); });
  });
  it('gráfico 2: AOV, L0 do período e take rate (≥ 1 upsell/downsell aceito ÷ frontends pagos), por oferta', () => {
    for (const b of bs) {
      const e = V4[b.key];
      const por = Object.fromEntries(Object.entries(b.a.OF).sort().map(([k, n]) => [k, pp(n / b.a.FP)]));
      expect({ d: b.key, aov: Math.round(b.a.aov!) / 100, FP: b.a.FP, com: b.a.FPof, take: pp(b.a.takeFP), por })
        .toEqual({ d: b.key, aov: e.aov, FP: e.FP, com: e.comOferta, take: e.take, por: e.porOferta });
      expect(b.a.takeFP!).toBeGreaterThanOrEqual(0);
      expect(b.a.takeFP!).toBeLessThanOrEqual(1);
    }
    // L0 = linha de referência do período inteiro
    expect(Math.round(aggr(filtra(R, TUDO)).aovEq!) / 100).toBe(E.padrao.l0);
  });
  it('tabela por dia dos 2 gráficos = serie_dia do esperado.py (artifact v4)', () => {
    for (const b of bs) {
      const e = E.serie_dia[b.key];
      expect({ d: b.key, aprovadas: usd(b.a.V), itens: b.a.itens, recusadas: usd(b.a.RECv), recusadas_n: b.a.REC, pendentes: usd(b.a.PENDfv), pendentes_n: b.a.PENDf,
        FP: b.a.FP, aprov: pp(b.a.pAprov), aov: Math.round(b.a.aov!) / 100, take: pp(b.a.takeFP), fp_oferta: b.a.FPof }).toEqual({ d: b.key, ...e });
    }
  });
  it('por hora: a soma das horas = o dia', () => {
    const horas = Array.from({ length: 24 }, (_, h) => HOJE + 'T' + String(h).padStart(2, '0'));
    const h = calc.serie(filtra(R, { ...TUDO, ini: HOJE }), horas, (r) => r.dia + 'T' + String(r.hora).padStart(2, '0'), todas);
    expect(h.reduce((s, a) => s + a.V, 0)).toBe(Math.round(V4[HOJE].V * 100));
    expect(h.reduce((s, a) => s + a.FP, 0)).toBe(V4[HOJE].FP);
    expect(h.reduce((s, a) => s + a.FPof, 0)).toBe(V4[HOJE].comOferta);
  });
  it('acumulado por dia (zera no mês): o último dia = o período inteiro, com as taxas refeitas sobre as somas', () => {
    const ac = calc.acumular(bs.map((b) => b.a), dias, (a, b) => a.slice(0, 7) !== b.slice(0, 7));
    const tot = aggr(filtra(R, TUDO));
    const u = ac[ac.length - 1];
    expect({ V: u.V, FP: u.FP, REC: u.REC, FPof: u.FPof, OF: u.OF, aov: u.aov, pAprov: u.pAprov, takeFP: u.takeFP, aovEq: u.aovEq })
      .toEqual({ V: tot.V, FP: tot.FP, REC: tot.REC, FPof: tot.FPof, OF: tot.OF, aov: tot.aov, pAprov: tot.pAprov, takeFP: tot.takeFP, aovEq: tot.aovEq });
    expect(ac[0].V).toBe(bs[0].a.V);   // o primeiro ponto = o próprio dia
    for (let i = 1; i < ac.length; i++) expect(ac[i].V).toBe(ac[i - 1].V + bs[i].a.V);
    expect(bs[0].a.V).toBe(Math.round(V4[dias[0]].V * 100));   // a série real não foi alterada
  });
  it('acumulado por hora (zera à 0h): a última hora de cada dia = o dia; a 0h começa do zero', () => {
    const horas: string[] = [];
    for (const d of dias) for (let h = 0; h < 24; h++) horas.push(d + 'T' + String(h).padStart(2, '0'));
    const real = calc.serie(filtra(R, TUDO), horas, (r) => r.dia + 'T' + String(r.hora).padStart(2, '0'), todas);
    const ac = calc.acumular(real, horas, (a, b) => a.slice(0, 10) !== b.slice(0, 10));
    dias.forEach((d, j) => {
      const fimDia = ac[j * 24 + 23], dia = bs[j].a;
      expect({ d, V: fimDia.V, FP: fimDia.FP, REC: fimDia.REC, pAprov: fimDia.pAprov, aov: fimDia.aov }).toEqual({ d, V: dia.V, FP: dia.FP, REC: dia.REC, pAprov: dia.pAprov, aov: dia.aov });
      expect(ac[j * 24].V).toBe(real[j * 24].V);
    });
  });
});

describe('Paggins: regras de leitura', () => {
  it('granularidade', () => {
    expect(granAuto('2026-12-06', '2026-12-06')).toBe('hora');
    expect(granAuto('2026-12-03', '2026-12-06')).toBe('dia');
    expect(granOk('semana', '2026-12-03', '2026-12-06')).not.toBe(true);   // cabe numa semana só
    expect(granOk('hora', '2026-11-01', '2026-12-06')).not.toBe(true);
  });
  it('frase "1 em cada 3"', () => {
    expect(fracTxt(0.3359)).toEqual([1, 3]);
    expect(fracTxt(0.6637)).toEqual([2, 3]);
    expect(fracTxt(1)).toBeNull();
  });
});
