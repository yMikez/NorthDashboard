// Análise › Paggins — o CÁLCULO da tela (sem banco, sem DOM). É a mesma conta da tela
// validada pelo Douglas (artifact "Paggins · vendas", v4 de 07/12/2026), portada 1:1:
// as regras estão em docs/kb (quando houver) e nos comentários abaixo.
//
// Este arquivo roda nos dois lados:
//   - no navegador: scripts/build-spa.mjs empacota em public/dist/pages/paggins-calculo.js
//     (global window.NSPagginsCalc), usado pelo motor public/src/pages/paggins-engine.js;
//   - nos testes: lib/services/pagginsCalculo.test.ts confere os números contra a conferência
//     independente em Python do time de dados (esperado.py).
// Por isso: nada de import de servidor aqui (Prisma, db, logger...).
//
// Regras (não quebrar):
//   - valores em CENTAVOS inteiros (evita erro de soma em ponto flutuante); moedas nunca se somam;
//   - venda = conta_como_venda (PAID, REFUND_REQUESTED, REFUNDED, REFUND_APPROVED, PARTIALLY_REFUNDED);
//   - CPA e Taxas Paggins só valem com venda (a Paggins preenche a comissão até em pedido recusado);
//   - Líquido = Vendas − Reembolso − CPA − Taxas Paggins (antes do produto e do frete);
//   - FP (frontends pagos = sessões pagas) e recusa: sempre no frontend, com todos os filtros MENOS etapa;
//   - % Recusados = recusados ÷ (FP + recusados) no frontend; oferta recusada (CANCELLED) não é recusa;
//   - AOV = vendas ÷ FP (por sessão paga: frontend + upsell + downsell);
//   - L0 (lucro zero) = (CPA ÷ FP) ÷ (1 − (Taxas + Reembolso) ÷ Vendas), com o reembolso visto até agora;
//   - dia e hora de Brasília (BRT, UTC−3, sem horário de verão desde 2019);
//   - pedidos antes de 03/12/2026 são testes.

export const INICIO_COMERCIAL = '2026-12-03';
export const ETAPAS = ['MAIN', 'UPSELL', 'DOWNSELL', 'BUMP'] as const;
const BRT_MS = 3 * 36e5;
const DAY = 864e5;

/* ------------------------------------------------------------------ datas (dia BRT em texto) */
export const pad = (n: number) => String(n).padStart(2, '0');
export const dms = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
export const isoDia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addD = (s: string, n: number) => isoDia(dms(s) + n * DAY);
export const diffD = (a: string, b: string) => Math.round((dms(b) - dms(a)) / DAY);
export const dow = (s: string) => new Date(dms(s)).getUTCDay();
export const segIni = (s: string) => addD(s, -((dow(s) + 6) % 7));
export const minD = (a: string, b: string) => (a < b ? a : b);
export const maxD = (a: string, b: string) => (a > b ? a : b);
/** Instante UTC (ISO) → relógio de Brasília guardado como UTC (não depende do fuso de quem abre). */
export const brtMs = (isoUtc: string) => Date.parse(isoUtc) - BRT_MS;

/* ------------------------------------------------------------------ linhas */
/** Linha como a API devolve (lib/services/paggins.ts → PagginsLinha). */
export interface LinhaApi {
  dia: string;
  criadoEm: string | null;
  linhaId: string;
  pedidoId: string;
  numeroPedido: string | null;
  sessaoId?: string | null;
  loja: string | null;
  lojaNome: string | null;
  etapa: string | null;
  produto: string | null;
  quantidade?: number | null;
  status: string | null;
  contaComoVenda: boolean;
  reembolsado: boolean;
  moeda: string;
  valor: number;
  valorReembolsado: number;
  desconto: number;
  frete: number | null;
  metodoPagamento: string | null;
  cupom?: string | null;
  afiliadoId?: string | null;
  comissaoAfiliado?: number | null;
  taxasPaggins?: number | null;
}

/** Linha pronta para a conta (valores em centavos). Os nomes curtos são os da tela validada. */
export interface Linha {
  ms: number; dia: string; hora: number;
  id: string; ses: number; sesId: string; numFrente: number | null;
  loja: string; lojaNome: string; etapa: string; prod: string; st: string;
  venda: boolean; reemb: boolean; moeda: string;
  valor: number; desc: number; vre: number;
  mt: string | null; cupom: string | null; aff: string | null;
  cpa: number | null; tx: number | null; num: number | null; q: number; frete: number | null;
  frente: boolean; cpaV: number; txV: number; reV: number; sobra: number;
  /** ofertas aceitas na sessão deste frontend, por grupo (take rate); null fora do frontend ou sem oferta */
  ofAc: Record<string, number> | null;
}

const cents = (v: number | null | undefined): number | null => (v == null || !isFinite(Number(v)) ? null : Math.round(Number(v) * 100));

/** Nome do produto como a tela mostra: caractere quebrado da origem vira travessão, espaços duplos somem. */
export function limpaProduto(p: string | null | undefined): string {
  return String(p ?? '').replace(/�/g, '–').replace(/\t/g, ' ').replace(/[ \t]+/g, ' ').trim();
}

export function prepararLinhas(xs: LinhaApi[]): Linha[] {
  const ordem = xs.slice().sort((a, b) => (a.criadoEm ?? '').localeCompare(b.criadoEm ?? '') || a.linhaId.localeCompare(b.linhaId));
  const R: Linha[] = ordem.map((x) => {
    const ms = x.criadoEm ? brtMs(x.criadoEm) : dms(x.dia);
    const venda = x.contaComoVenda === true;
    const valor = cents(x.valor) ?? 0;
    const cpa = cents(x.comissaoAfiliado);
    const tx = cents(x.taxasPaggins);
    const vre = cents(x.valorReembolsado) ?? 0;
    const reemb = x.reembolsado === true;
    const num = x.numeroPedido != null && x.numeroPedido !== '' && isFinite(Number(x.numeroPedido)) ? Number(x.numeroPedido) : null;
    const r: Linha = {
      ms, dia: x.dia, hora: new Date(ms).getUTCHours(),
      id: x.linhaId, ses: -1, sesId: x.sessaoId || x.pedidoId, numFrente: null,
      loja: x.loja || '?', lojaNome: x.lojaNome || x.loja || '?', etapa: x.etapa || 'MAIN', prod: limpaProduto(x.produto), st: x.status || '?',
      venda, reemb, moeda: x.moeda || '?',
      valor, desc: cents(x.desconto) ?? 0, vre,
      mt: x.metodoPagamento || null, cupom: x.cupom || null, aff: x.afiliadoId || null,
      cpa, tx, num, q: Number(x.quantidade || 1), frete: cents(x.frete),
      frente: (x.etapa || 'MAIN') === 'MAIN',
      cpaV: venda ? (cpa || 0) : 0,
      txV: venda ? (tx || 0) : 0,
      reV: venda && reemb ? vre : 0,
      sobra: 0, ofAc: null,
    };
    r.sobra = r.venda ? r.valor - r.reV - r.cpaV - r.txV : 0;   // Líquido da linha (antes do produto e do frete)
    return r;
  });
  // upsell/downsell apontam para a frente (sessao_id = pedido principal)
  const pos = new Map<string, number>();
  R.forEach((r, i) => { if (!pos.has(r.id)) pos.set(r.id, i); });
  R.forEach((r) => {
    if (r.sesId && r.sesId !== r.id) {
      const i = pos.get(r.sesId);
      if (i != null) { r.ses = i; r.numFrente = R[i].num; }
    }
  });
  const OFS = ofertasPorSessao(R);
  R.forEach((r) => { r.ofAc = r.frente ? OFS.get(r.id) || null : null; });   // ofertas aceitas na sessão deste frontend (take rate)
  return R;
}

/* ------------------------------------------------------------------ cálculo (o objeto `calc` da tela validada) */
// Mesmos nomes e campos do bloco `calc` do app.js do artifact: o motor da tela (paggins-engine.js) usa este objeto
// sem adaptação. naEtapa = a linha passa no filtro de Etapa (FP, recusa, pendente do frontend e take rate ignoram
// esse filtro).
export interface Agg {
  n: number; fr: number; itens: number; V: number; RE: number; REn: number; CPA: number; TX: number; SOB: number;
  PEND: number; PENDv: number; EP: number; EPv: number; FP: number; REC: number; RECv: number;
  /** pendentes só do frontend (gráfico "aprovadas × reprovadas") */
  PENDf: number; PENDfv: number;
  /** frontends pagos com ≥ 1 oferta aceita na sessão, e itens aceitos por grupo de oferta (take rate do gráfico 2) */
  FPof: number; OF: Record<string, number>;
  Va: number; CPAa: number; TXa: number; REa: number; DESC: number;
  /** só o rodapé do tabelão preenche (soma do frete das vendas) */
  FRETE?: number;
  aov: number | null; pctRec: number | null; pAprov: number | null; takeFP: number | null; pDev: number | null;
  pCpa: number | null; cpaFE: number | null; take: number | null; pTx: number | null; pSob: number | null;
  aovEq: number | null; aovSes: number | null;
}

export function nova(): Agg {
  return {
    n: 0, fr: 0, itens: 0, V: 0, RE: 0, REn: 0, CPA: 0, TX: 0, SOB: 0, PEND: 0, PENDv: 0, EP: 0, EPv: 0, FP: 0, REC: 0, RECv: 0,
    PENDf: 0, PENDfv: 0, FPof: 0, OF: {}, Va: 0, CPAa: 0, TXa: 0, REa: 0, DESC: 0,
    aov: null, pctRec: null, pAprov: null, takeFP: null, pDev: null, pCpa: null, cpaFE: null, take: null, pTx: null, pSob: null, aovEq: null, aovSes: null,
  };
}

export function soma(a: Agg, r: Linha, naEtapa: boolean): Agg {
  if (r.frente && r.venda) {
    a.FP++;
    if (r.ofAc) { a.FPof++; for (const [k, n] of Object.entries(r.ofAc)) a.OF[k] = (a.OF[k] || 0) + n; }   // take rate: sessão paga com oferta aceita
  }
  if (r.frente && r.st === 'PAYMENT_ERROR') { a.REC++; a.RECv += r.valor; }
  if (r.frente && r.st === 'AWAITING_PAYMENT') { a.PENDf++; a.PENDfv += r.valor; }
  if (r.venda) { a.Va += r.valor; a.CPAa += r.cpaV; a.TXa += r.txV; a.REa += r.reV; }
  if (!naEtapa) return a;
  a.n++; if (r.frente) a.fr++;
  if (r.venda) { a.itens++; a.V += r.valor; a.RE += r.reV; if (r.reV) a.REn++; a.CPA += r.cpaV; a.TX += r.txV; a.SOB += r.sobra; a.DESC += r.desc; }
  if (r.st === 'AWAITING_PAYMENT') { a.PEND++; a.PENDv += r.valor; }
  if (r.st === 'REFUND_REQUESTED') { a.EP++; a.EPv += r.valor; }
  return a;
}

export function fin(a: Agg): Agg {
  a.aov = a.FP ? a.V / a.FP : null;
  a.pctRec = a.FP + a.REC ? a.REC / (a.FP + a.REC) : null;
  a.pAprov = a.FP + a.REC ? a.FP / (a.FP + a.REC) : null;   // % aprovação = frontends pagos ÷ (pagos + recusados); pendente fora
  a.takeFP = a.FP ? a.FPof / a.FP : null;   // take rate = frontends pagos com ≥ 1 upsell/downsell aceito ÷ frontends pagos
  a.pDev = a.V ? a.RE / a.V : null;   // Devol. Total (%): hoje só reembolso; o chargeback entra quando a API mandar
  a.pCpa = a.V ? a.CPA / a.V : null;
  a.cpaFE = a.FP ? a.CPA / a.FP : null;   // CPA por frontend pago
  a.take = a.n ? a.itens / a.n : null;   // funil por etapa: aceitos ÷ oferecidos
  a.pTx = a.V ? a.TX / a.V : null;
  a.pSob = a.V ? a.SOB / a.V : null;
  const k = a.Va ? 1 - (a.TXa + a.REa) / a.Va : 0;
  a.aovEq = a.FP && a.CPAa > 0 && k > 0 ? (a.CPAa / a.FP) / k : null;   // L0 (lucro zero); sem CPA não há L0
  a.aovSes = a.FP ? a.Va / a.FP : null;   // AOV da sessão (todas as etapas)
  return a;
}

export const agrega = (rows: readonly Linha[], naEtapa: (r: Linha) => boolean = () => true): Agg => {
  const a = nova(); for (const r of rows) soma(a, r, naEtapa(r)); return fin(a);
};

/** Arredonda partes (centavos) para fecharem exatamente no total arredondado (maior resto; empate = ordem original). */
export function repartir(vals: readonly number[], total: number): number[] {
  const alvo = Math.round(total), base = vals.map((v) => Math.floor(v + 1e-9));
  let falta = alvo - base.reduce((s, x) => s + x, 0);
  const ord = vals.map((v, i) => [v - Math.floor(v + 1e-9), i] as const).sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  for (let j = 0; falta > 0 && j < ord.length; j++, falta--) base[ord[j][1]]++;
  for (let j = ord.length - 1; falta < 0 && j >= 0; j--, falta++) base[ord[j][1]]--;
  return base;
}

/** Etapa do funil = prefixo do produto (antes de " - "): Frontend → OTO1 (1A + 1B) → LASTCHANCE1 → OTO2 → …;
 *  código fora do padrão ("OTO" sem número, oferta sem prefixo) = OUT ("Outras ofertas", no fim). */
export function etapaFunil(r: Pick<Linha, 'etapa' | 'prod'>): { k: string; ord: number; v: string } {
  if (r.etapa === 'MAIN') return { k: 'FE', ord: 0, v: '' };
  const p = String(r.prod || ''), i = p.indexOf(' - ');
  const pre = i > 0 ? p.slice(0, i).trim().toUpperCase() : '';
  const m = pre.match(/^(OTO|LASTCHANCE)(\d+)([A-Z]*)$/);
  if (!m) return { k: 'OUT', ord: 9999, v: pre || p.trim() };
  const n = +m[2];
  return { k: m[1] + n, ord: m[1] === 'OTO' ? 2 * n - 1 : 2 * n, v: m[3] };
}

/** Grupo da oferta no take rate do gráfico: OTO1, OTO2, OTO3 …, LASTCHANCE (todos), Outras. */
export const grupoOferta = (r: Pick<Linha, 'etapa' | 'prod'>): string => {
  const k = etapaFunil(r).k; return k.startsWith('LASTCHANCE') ? 'LASTCHANCE' : k === 'OUT' ? 'Outras' : k;
};

/** Ofertas aceitas por sessão (id do frontend → { OTO1: n, … }); a sessão conta no período do frontend. */
export function ofertasPorSessao(rows: readonly Linha[]): Map<string, Record<string, number>> {
  const m = new Map<string, Record<string, number>>();
  for (const r of rows) {
    if (r.frente || !r.venda) continue;
    const x = m.get(r.sesId) || {}; const g = grupoOferta(r); x[g] = (x[g] || 0) + 1; m.set(r.sesId, x);
  }
  return m;
}

export interface EtapaFunil {
  k: string; ord: number; of: number; ac: number; outros: number; V: number;
  tipos: Map<string, number>; var: Map<string, { of: number; ac: number }>;
  takeOf: number | null; takeFP: number | null; Vfp: number | null;
}
/** "De onde vem" (Economia por frontend pago): take rate de cada etapa sobre os frontends pagos e US$ por FE pago,
 *  fechando no AOV ao centavo. rows = recorte SEM filtro de Etapa e Produto. */
export function funil(rows: readonly Linha[]) {
  const FP = rows.filter((r) => r.frente && r.venda).length, REC = rows.filter((r) => r.frente && r.st === 'PAYMENT_ERROR').length;
  const g = new Map<string, EtapaFunil>();
  const novaEt = (k: string, ord: number): EtapaFunil => ({ k, ord, of: 0, ac: 0, outros: 0, V: 0, tipos: new Map(), var: new Map(), takeOf: null, takeFP: null, Vfp: null });
  let Vtot = 0;
  for (const r of rows) {
    if (r.venda) Vtot += r.valor;
    const e = etapaFunil(r);
    let x = g.get(e.k);
    if (!x) { x = novaEt(e.k, e.ord); g.set(e.k, x); }
    const ofe = r.venda || r.st === 'CANCELLED';   // oferta registrada: o cliente clicou em sim ou não
    if (r.venda) { x.ac++; x.V += r.valor; }
    if (e.k === 'FE') continue;
    if (ofe) x.of++; else x.outros++;
    x.tipos.set(r.etapa, (x.tipos.get(r.etapa) || 0) + 1);
    if (e.v) { const y = x.var.get(e.v) || { of: 0, ac: 0 }; if (ofe) y.of++; if (r.venda) y.ac++; x.var.set(e.v, y); }
  }
  if (!g.has('FE')) g.set('FE', novaEt('FE', 0));
  const et = [...g.values()].filter((x) => x.k === 'FE' || x.of || x.ac).sort((a, b) => a.ord - b.ord || a.k.localeCompare(b.k));
  const aov = FP ? Vtot / FP : null;
  const pcs = FP && aov != null ? repartir(et.map((x) => x.V / FP), aov) : et.map(() => null);   // por frontend pago, fechando no AOV ao centavo
  et.forEach((x, i) => { x.takeOf = x.k === 'FE' ? null : x.of ? x.ac / x.of : null; x.takeFP = FP ? x.ac / FP : null; x.Vfp = pcs[i]; });
  const fe = et.find((x) => x.k === 'FE')!;
  return {
    FP, REC, tent: FP + REC, aprov: FP + REC ? FP / (FP + REC) : null, et, Vtot,
    aov: FP && aov != null ? Math.round(aov) : null, feFP: fe.Vfp, ofFP: FP && aov != null && fe.Vfp != null ? Math.round(aov) - fe.Vfp : null,
  };
}

/** "Para onde vai": CPA, Taxas Paggins, Reembolso e Líquido por frontend pago (centavos), fechando no AOV ao centavo.
 *  Pede a.FP > 0 (a tela só chama com vendas e frontends pagos). */
export const destino = (a: Agg) => {
  const [cpa, tx, re, liq] = repartir([a.CPA / a.FP, a.TX / a.FP, a.RE / a.FP, a.SOB / a.FP], a.V / a.FP);
  return { cpa, tx, re, liq, aov: cpa + tx + re + liq };
};

/** Série no tempo: uma agregação por período (chave da linha → período). */
export function serie(rows: readonly Linha[], periodos: readonly string[], chave: (r: Linha) => string, naEtapa: (r: Linha) => boolean): Agg[] {
  const map = new Map(periodos.map((k) => [k, nova()]));
  for (const r of rows) { const a = map.get(chave(r)); if (a) soma(a, r, naEtapa(r)); }
  return periodos.map((k) => fin(map.get(k)!));
}

/* Acumulado (seletor Real | Acumulado dos gráficos): cada ponto soma os anteriores desde a última virada
   (zera(chave anterior, chave) = true começa do zero). As taxas (AOV, % aprovação, take rate, L0) são refeitas sobre
   as somas, nunca média de taxas. */
const CAMPOS = ['n', 'fr', 'itens', 'V', 'RE', 'REn', 'CPA', 'TX', 'SOB', 'PEND', 'PENDv', 'EP', 'EPv', 'FP', 'REC', 'RECv', 'PENDf', 'PENDfv', 'FPof', 'Va', 'CPAa', 'TXa', 'REa', 'DESC'] as const;
export function juntar(alvo: Agg, a: Agg): Agg {
  for (const k of CAMPOS) alvo[k] += a[k];
  for (const [k, n] of Object.entries(a.OF)) alvo.OF[k] = (alvo.OF[k] || 0) + n;
  return alvo;
}
export function acumular(aggs: readonly Agg[], chaves: readonly string[], zera: (anterior: string, atual: string) => boolean): Agg[] {
  let acc: Agg | null = null;
  return aggs.map((a, i) => {
    if (!acc || zera(chaves[i - 1], chaves[i])) acc = nova();
    juntar(acc, a);
    return fin({ ...acc, OF: { ...acc.OF } });
  });
}

/** O objeto que o motor da tela usa (window.NSPagginsCalc.calc). */
export const calc = { nova, soma, fin, agrega, repartir, etapaFunil, grupoOferta, ofertasPorSessao, funil, destino, serie, juntar, acumular };

/* ------------------------------------------------------------------ atalhos (testes e leitura) */
/** Etapa no filtro? (filtro vazio = todas) */
export const naEtapa = (r: Linha, etapas: readonly string[]) => !etapas.length || etapas.includes(r.etapa);
export const aggr = (rows: readonly Linha[], etapas: readonly string[] = []) => agrega(rows, (r) => naEtapa(r, etapas));
/** Agrupa e agrega (pivot, por afiliado, por dia...). */
export function agrupar(rows: readonly Linha[], chave: (r: Linha) => string, etapas: readonly string[] = []): Map<string, Agg> {
  const m = new Map<string, Agg>();
  for (const r of rows) { const k = chave(r); let a = m.get(k); if (!a) { a = nova(); m.set(k, a); } soma(a, r, naEtapa(r, etapas)); }
  m.forEach(fin);
  return m;
}
export const paraOndeVai = (a: Agg) => (a.V && a.FP ? destino(a) : null);

/* ------------------------------------------------------------------ recorte */
export interface Recorte {
  ini: string; fim: string;
  /** corte de horário (ms BRT) no último dia do período anterior; null = sem corte */
  cut?: number | null;
  moeda: string;
  lojas?: readonly string[]; affs?: readonly string[]; prods?: readonly string[];
  testes?: boolean;
}

/** Linhas do recorte. O filtro de Etapa NÃO entra aqui (ele é aplicado na soma: FP e recusa ignoram a etapa).
 *  semProd: o Funil ignora o filtro de Produto (precisa de todas as etapas da sessão). */
export function filtra(R: readonly Linha[], f: Recorte, semProd = false): Linha[] {
  const out: Linha[] = [];
  const lojas = f.lojas || [], affs = f.affs || [], prods = f.prods || [];
  for (const r of R) {
    if (!f.testes && r.dia < INICIO_COMERCIAL) continue;
    if (r.dia < f.ini || r.dia > f.fim) continue;
    if (f.cut != null && r.ms > f.cut) continue;
    if (r.moeda !== f.moeda) continue;
    if (lojas.length && !lojas.includes(r.loja)) continue;
    if (affs.length && !affs.includes(r.aff ?? '')) continue;
    if (!semProd && prods.length && !prods.includes(r.prod)) continue;
    out.push(r);
  }
  return out;
}

/** Período anterior de mesmo tamanho; se o período termina hoje, o último dia do anterior é cortado no mesmo horário. */
export function anterior(per: { ini: string; fim: string }, hoje: string, leitMs: number) {
  const dur = diffD(per.ini, per.fim) + 1, fim = addD(per.ini, -1), ini = addD(per.ini, -dur);
  const cut = per.fim === hoje ? dms(fim) + (leitMs - dms(hoje)) : null;
  return { ini, fim, cut };
}

/* ------------------------------------------------------------------ granularidade do gráfico */
export type Gran = 'hora' | 'dia' | 'semana' | 'mes';
export function granOk(g: Gran, ini: string, fim: string): true | string {
  const dias = diffD(ini, fim) + 1;
  if (g === 'hora') return dias <= 16 ? true : 'Hora só até 16 dias (passaria de 400 barras)';
  if (g === 'semana') return segIni(ini) !== segIni(fim) ? true : 'O período cabe numa semana só (seria 1 barra)';
  if (g === 'mes') return ini.slice(0, 7) !== fim.slice(0, 7) ? true : 'O período cabe num mês só (seria 1 barra)';
  return true;
}
export function granAuto(ini: string, fim: string): Gran {
  const d = diffD(ini, fim) + 1;
  let g: Gran = d <= 2 ? 'hora' : d <= 45 ? 'dia' : d <= 180 ? 'semana' : 'mes';
  if (granOk(g, ini, fim) !== true) g = 'dia';
  return g;
}

/* ------------------------------------------------------------------ leitura */
/** "1 em cada 3", "2 em cada 3": a fração simples que bate com o %. null = praticamente todas. */
export function fracTxt(p: number): [number, number] | null {
  if (p >= 0.995) return null;
  if (p <= 0.5) return [1, Math.round(1 / p)];
  let best: { n: number; d: number; e: number } | null = null;
  for (let d = 2; d <= 10; d++) { const n = Math.round(p * d); if (n > 0 && n < d) { const e = Math.abs(n / d - p); if (!best || e < best.e - 1e-9) best = { n, d, e }; } }
  return best ? [best.n, best.d] : null;
}

/** Kit do frontend com preço abaixo do CPA que mais derruba o líquido do afiliado (motivo do líquido negativo). */
export function kitAbaixoDoCpa(rs: readonly Linha[]): { prod: string; n: number; V: number; CPA: number; L: number } | null {
  const g = new Map<string, { n: number; V: number; CPA: number; L: number }>();
  for (const r of rs) if (r.frente && r.venda) { const x = g.get(r.prod) || { n: 0, V: 0, CPA: 0, L: 0 }; x.n++; x.V += r.valor; x.CPA += r.cpaV; x.L += r.sobra; g.set(r.prod, x); }
  const c = [...g.entries()].filter(([, x]) => x.CPA > x.V).sort((a, b) => a[1].L - b[1].L)[0];
  return c ? { prod: c[0], ...c[1] } : null;
}
