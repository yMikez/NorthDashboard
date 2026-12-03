/* global React */
// Análise › Paggins (provisória) — aba PROVISÓRIA. Os pedidos da Paggins como o painel de
// dados do Douglas mostra (página Paggins do dataquality), lidos de
// dados_oficiais.dq_paggins_vendas pela /api/metrics/paggins
// (lib/services/paggins.ts). Mesmas regras da página de lá (pgSoma):
//   - todos os pedidos, inclusive teste; só PAID / REFUNDED / REFUND_APPROVED
//     entram nas somas de venda (recusados e pendentes são contados à parte);
//   - BRL e USD separados, SEM câmbio: os cards mostram as duas moedas e as
//     tabelas seguem o seletor de moeda;
//   - reembolso no dia da venda (a API não manda a data do estorno);
//   - afiliado, comissão, taxas, chargeback, país e líquido: em aberto
//     (amarelo) até a Paggins liberar o webhook para o time de dados.
// Período: barra global (só período, dia de Brasília). Loja, etapa e moeda: aqui.

const { useState: useStatePg, useEffect: useEffectPg, useMemo: useMemoPg } = React;

const PG_ETAPA = { MAIN: 'Frente', BUMP: 'Order bump', UPSELL: 'Upsell', DOWNSELL: 'Downsell' };
const PG_ETAPAS = ['MAIN', 'BUMP', 'UPSELL', 'DOWNSELL'];
const PG_STATUS = {
  PAID: 'Paga', PAYMENT_ERROR: 'Recusada', REFUNDED: 'Reembolsada', REFUND_APPROVED: 'Reembolso aprovado',
  AWAITING_PAYMENT: 'Aguardando pagamento', CANCELLED: 'Cancelada',
};
const PG_PEND = 'aguardando Paggins';
const pgR2 = (x) => Math.round(x * 100) / 100;
const pgMoe = (m, v) => fmtCurrency(v, m === 'BRL' ? 'BRL' : 'USD', 2);
const pgPct = (a, b) => (b ? fmtPct(a / b) : '—');
const pgDia = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');

// Mesma soma da página Paggins do painel de dados (pgSoma).
function pgSoma(xs) {
  const a = { vendas: 0, itens: 0, re: 0, itensRe: 0, recusadas: 0, outros: 0, frente: 0, ups: 0, downs: 0, bumps: 0 };
  for (const x of xs) {
    if (!x.contaComoVenda) { if (x.status === 'PAYMENT_ERROR') a.recusadas++; else a.outros++; continue; }
    a.itens++; a.vendas += x.valor;
    if (x.reembolsado) { a.re += x.valorReembolsado; a.itensRe++; }
    if (x.etapa === 'MAIN') a.frente++; else if (x.etapa === 'UPSELL') a.ups++;
    else if (x.etapa === 'DOWNSELL') a.downs++; else if (x.etapa === 'BUMP') a.bumps++;
  }
  a.liq = a.vendas - a.re;
  return a;
}
function pgGrupos(xs, chave) {
  const g = new Map();
  for (const x of xs) { const k = chave(x); if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
  return [...g.entries()].map(([k, ys]) => ({
    k, ...pgSoma(ys), lojaNome: ys[0].lojaNome || ys[0].loja || '(sem loja)', produto: ys[0].produto || '(sem produto)', etapa: ys[0].etapa,
  }));
}

// Tabela com ordenação no cabeçalho, linha de total fixa e exportação (CSV pt-BR).
function PgTable({ title, sub, rows, cols, total, totalLabel, csv, empty, defaultSort, paged }) {
  const [sort, setSort] = useStatePg(defaultSort || null); // { i, dir }
  const sorted = useMemoPg(() => {
    if (!sort) return rows;
    const c = cols[sort.i];
    const val = c.sort || c.v;
    return [...rows].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR');
      return sort.dir === 'asc' ? r : -r;
    });
  }, [rows, sort, cols]);
  const head = (c, i) => (
    <th key={c.l} className={c.num ? 'num' : undefined} title={c.info}
      style={{ cursor: 'pointer', whiteSpace: 'nowrap', userSelect: 'none' }}
      onClick={() => setSort((s) => (s && s.i === i ? { i, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { i, dir: c.num ? 'desc' : 'asc' }))}>
      {c.l}{c.info ? ' ⓘ' : ''}{sort && sort.i === i ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
    </th>
  );
  const cell = (c, r) => {
    const v = c.v(r);
    const txt = c.t ? c.t(r) : v == null ? '—' : c.fmt ? c.fmt(v) : String(v);
    return (
      <td key={c.l} className={c.num ? 'num cell-mono' : undefined}
        style={{ ...(c.style ? c.style(r) : null), ...(c.max ? { maxWidth: c.max, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } : null) }}
        title={c.max ? String(txt) : undefined}>
        {txt}
      </td>
    );
  };
  const exportar = () => downloadCsv(csv.arquivo, cols.map((c) => c.l),
    sorted.map((r) => cols.map((c) => { const v = c.v(r); return c.csv ? c.csv(r) : v; })));
  const tabela = (lista) => (
    <div className="tbl-wrap" style={{ margin: 0, padding: '0 4px', maxHeight: 520, overflowY: 'auto' }}>
      <table className="tbl">
        <thead><tr>{cols.map(head)}</tr></thead>
        <tbody>
          {lista.length === 0 && (
            <tr><td colSpan={cols.length} style={{ textAlign: 'center', padding: 16, opacity: 0.6 }}>{empty}</td></tr>
          )}
          {lista.map((r, i) => <tr key={r.k || r.linhaId || i}>{cols.map((c) => cell(c, r))}</tr>)}
        </tbody>
        {total && rows.length > 0 && (
          <tfoot>
            <tr style={{ position: 'sticky', bottom: 0, background: 'var(--bg-elev)', fontWeight: 600 }}>
              {cols.map((c, i) => (i === 0
                ? <td key={c.l}>{totalLabel}</td>
                : c.soma ? <td key={c.l} className="num cell-mono">{c.t ? c.t(total) : c.fmt ? c.fmt(c.v(total)) : c.v(total)}</td>
                  : <td key={c.l}/>))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
  return (
    <div className="panel" style={{ padding: 0, marginBottom: 12 }}>
      <div className="panel-head" style={{ padding: '12px 14px 0', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div className="panel-title">
          {title}
          {sub && <div className="panel-sub">{sub}</div>}
        </div>
        <button className="btn btn-ghost" onClick={exportar} disabled={!rows.length} title="Exportar (CSV, abre no Excel)">
          <Icon name="download" size={12}/> Exportar
        </button>
      </div>
      {paged
        ? <Paginated items={sorted} label="itens" resetKey={paged}>{(pageRows, pager) => (<>{tabela(pageRows)}{pager}</>)}</Paginated>
        : tabela(sorted)}
    </div>
  );
}

function PagginsPage({ filters }) {
  const [data, setData] = useStatePg({ status: 'loading', m: null, err: null });
  const [refresh, setRefresh] = useStatePg(0);
  const [lojas, setLojas] = useStatePg(new Set());
  const [etapas, setEtapas] = useStatePg(new Set());
  const [moeda, setMoeda] = useStatePg('USD');

  useEffectPg(() => {
    let cancelled = false;
    setData((d) => ({ ...d, status: 'loading' }));
    window.NSApi.fetchPaggins(filters)
      .then((m) => { if (!cancelled) setData({ status: 'ready', m, err: null }); })
      .catch((err) => { if (!cancelled) setData({ status: 'error', m: null, err: err.message || 'erro' }); });
    return () => { cancelled = true; };
  }, [filters.dateRange.start.getTime(), filters.dateRange.end.getTime(), refresh]);

  const m = data.m;
  const linhas = m?.linhas || [];
  const lojaOpts = useMemoPg(() => {
    const g = new Map();
    for (const x of linhas) if (x.loja) g.set(x.loja, x.lojaNome || x.loja);
    return [...g.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([id, label]) => ({ id, label }));
  }, [linhas]);
  const etapaOpts = PG_ETAPAS.filter((e) => linhas.some((x) => x.etapa === e)).map((e) => ({ id: e, label: PG_ETAPA[e] }));
  const passa = (sel, v) => (sel.size === 0 ? true : sel.has(v));
  const per = linhas.filter((x) => passa(lojas, x.loja) && passa(etapas, x.etapa));
  const moedas = ['USD', 'BRL'].concat([...new Set(linhas.map((x) => x.moeda))].filter((x) => x !== 'USD' && x !== 'BRL'));
  const pm = per.filter((x) => x.moeda === moeda);
  const tot = pgSoma(pm);
  const fm = (v) => pgMoe(moeda, v);
  const semMoeda = `Sem pedidos em ${moeda === 'BRL' ? 'R$' : 'US$'} no período.`;
  const resetKey = [moeda, [...lojas].join(','), [...etapas].join(','), filters.dateRange.start.getTime(), filters.dateRange.end.getTime()].join('|');
  const sufixo = `${moeda.toLowerCase()}-${m?.diaInicio || ''}-a-${m?.diaFim || ''}`;

  const colsNum = [
    { l: 'Vendas', v: (r) => pgR2(r.vendas), num: true, fmt: fm, soma: true },
    { l: 'Itens vendidos', v: (r) => r.itens, num: true, fmt: fmtInt, soma: true },
    { l: 'Ticket médio', v: (r) => pgR2(r.itens ? r.vendas / r.itens : 0), num: true, fmt: fm, soma: true },
    { l: 'Reembolsos', v: (r) => (r.re ? pgR2(-r.re) : 0), num: true, fmt: fm, soma: true, info: 'Itens estornados, no dia da venda (a API não manda a data do estorno).' },
    { l: 'Vendas − reembolsos', v: (r) => pgR2(r.liq), num: true, fmt: fm, soma: true, info: 'Antes da comissão do afiliado e das taxas da Paggins, que ainda não vêm.' },
    { l: 'Recusadas', v: (r) => r.recusadas, num: true, fmt: fmtInt, soma: true },
    { l: 'Pendentes/canceladas', v: (r) => r.outros, num: true, fmt: fmtInt, soma: true },
  ];
  const dias = pgGrupos(pm, (x) => x.dia);
  const porLoja = pgGrupos(pm, (x) => x.loja || '');
  const porProduto = pgGrupos(pm, (x) => `${x.loja}|${x.produto}|${x.etapa}`);
  const porEtapa = pgGrupos(pm, (x) => x.etapa || '');
  const pendCell = { color: 'var(--warning)', fontStyle: 'italic' };

  const aberto = [
    ['Afiliado', 'quem trouxe a venda'],
    ['CPA / comissão', 'comissão do afiliado'],
    ['Taxas da Paggins', 'plataforma, retenção e extra'],
    ['Chargebacks', 'disputas no cartão'],
    ['País', 'do comprador'],
    ['Líquido', 'depende de comissão e taxas'],
  ];

  return (
    <div className="page-in">
      <div className="page-head">
        <div className="lead">
          <span className="eyebrow">Análise · Paggins (provisória)</span>
          <h2>Paggins <em>· pedidos das 11 lojas</em></h2>
          <span className="sub">
            Checkout de low ticket com afiliados (tipo JVZoo). Mesmos números da página Paggins do painel de dados: todos os pedidos pela API
            da Paggins, inclusive testes, na moeda de cada pedido (BRL e USD separados, sem câmbio). Dia de Brasília do pedido; o reembolso
            entra no dia da venda.
          </span>
        </div>
        <div className="page-head-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
          <MultiSelect label="Loja" icon="package" options={lojaOpts} selected={lojas} onChange={setLojas}/>
          <MultiSelect label="Etapa" icon="layers" options={etapaOpts} selected={etapas} onChange={setEtapas}/>
          <div className="seg" title="Moeda das tabelas (os cards mostram as duas)">
            {[['USD', 'Tabelas em US$'], ['BRL', 'Tabelas em R$']].map(([k, l]) => (
              <button key={k} className={moeda === k ? 'is-active' : ''} onClick={() => setMoeda(k)}>{l}</button>
            ))}
          </div>
          <button className="btn btn-ghost" onClick={() => setRefresh((n) => n + 1)}><Icon name="refresh" size={12}/> Recarregar</button>
        </div>
      </div>

      {data.status === 'error' && <div className="panel" style={{ color: 'var(--danger)', marginBottom: 12 }}>Erro: {data.err}</div>}

      {data.status === 'loading' && !m && (
        <>
          <SkelMiniKpis n={5}/>
          <div style={{ marginTop: 12 }}><SkelTablePanel rows={6} cols={7} i={1}/></div>
        </>
      )}

      {m && !m.disponivel && (
        <ReadState kind="vazio" title="Ainda sem pedidos da Paggins no banco.">
          A tabela dados_oficiais.dq_paggins_vendas chega na próxima publicação do painel de dados; até lá esta aba fica vazia.
        </ReadState>
      )}

      {m && m.disponivel && (
        <div style={{ opacity: data.status === 'loading' ? 0.45 : 1, transition: 'opacity .15s' }}>
          <div style={{ fontSize: 11, color: 'var(--fg4)', margin: '0 0 12px' }}>
            {fmtInt(m.base.pedidos)} pedidos da Paggins desde {pgDia(m.base.primeiroDia)} em {fmtInt(m.base.lojas)} loja{m.base.lojas === 1 ? '' : 's'}
            {m.base.ultimoPedidoEm ? `; o mais recente em ${fmtDateTime(m.base.ultimoPedidoEm)}` : ''}.
            {' '}Fonte: painel de dados (dados_oficiais.dq_paggins_vendas)
            {m.publicacao ? `, publicação ${m.publicacao.id} de ${fmtDateTime(m.publicacao.publicadoEm)}` : ''}.
            {' '}Período: {pgDia(m.diaInicio)} a {pgDia(m.diaFim)} (BRT).
          </div>

          {moedas.map((mo) => {
            const a = pgSoma(per.filter((x) => x.moeda === mo));
            const f = (v) => pgMoe(mo, v);
            return (
              <div key={mo} style={{ marginBottom: 12 }}>
                <div className="eyebrow" style={{ fontSize: 10, margin: '0 0 6px' }}>
                  Pedidos em {mo === 'BRL' ? 'reais (R$)' : mo === 'USD' ? 'dólar (US$)' : mo}
                </div>
                <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
                  <CopyKpi label="Vendas" value={f(a.vendas)} sub={`${fmtInt(a.itens)} itens vendidos · ticket médio ${f(a.itens ? a.vendas / a.itens : 0)}`}/>
                  <CopyKpi label="Reembolsos" value={f(a.re ? -a.re : 0)} tone={a.re ? 'danger' : undefined} sub={`${fmtInt(a.itensRe)} itens · ${pgPct(a.re, a.vendas)} das vendas · no dia da venda`}/>
                  <CopyKpi label="Vendas − reembolsos" value={f(a.liq)} sub="antes de comissão e taxas (em aberto)"/>
                  <CopyKpi label="Funil" value={`${fmtInt(a.frente)} · ${fmtInt(a.bumps)} · ${fmtInt(a.ups)} · ${fmtInt(a.downs)}`} sub="frente · bump · upsell · downsell (itens vendidos)"/>
                  <CopyKpi label="Recusadas" value={fmtInt(a.recusadas)} sub={`pagamento recusado · fora das somas${a.outros ? ` · ${fmtInt(a.outros)} pendente(s)/cancelada(s)` : ''}`}/>
                </div>
              </div>
            );
          })}

          <div className="panel" style={{ marginBottom: 12, borderColor: 'var(--warning)', background: 'var(--warning-bg)' }}>
            <div className="panel-head">
              <div className="panel-title">
                <span className="panel-eyebrow" style={{ color: 'var(--warning)' }}>Em aberto · aguardando Paggins</span>
                <div className="panel-sub">
                  A API de pedidos da Paggins não traz estes campos; eles só vêm no webhook, que ainda não chega ao time de dados.
                  Ficam em aberto até a liberação. Também falta a data do estorno (por isso o reembolso fica no dia da venda).
                </div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              {aberto.map(([l, s]) => (
                <div key={l} className="panel" style={{ padding: '12px 14px', borderColor: 'var(--warning)', background: 'transparent' }}>
                  <div className="eyebrow" style={{ fontSize: 10 }}>{l}</div>
                  <div style={{ fontFamily: 'var(--f-mono)', fontSize: 15, fontWeight: 600, color: 'var(--warning)', marginTop: 4 }}>{PG_PEND}</div>
                  <div style={{ fontSize: 10, color: 'var(--fg5)', marginTop: 2 }}>{s}</div>
                </div>
              ))}
            </div>
          </div>

          <PgTable title="Por dia" sub={`Um dia por linha, do mais recente para o mais antigo · ${moeda === 'BRL' ? 'R$' : 'US$'}`}
            rows={dias} total={tot} totalLabel={`Total · ${fmtInt(dias.length)} dia${dias.length === 1 ? '' : 's'}`} empty={semMoeda}
            defaultSort={{ i: 0, dir: 'desc' }} csv={{ arquivo: `paggins-por-dia-${sufixo}.csv` }}
            cols={[{ l: 'Dia', v: (r) => r.k, t: (r) => pgDia(r.k), csv: (r) => r.k }, ...colsNum]}/>

          <PgTable title="Por loja" sub="Mesmo período e mesmas regras dos números acima"
            rows={porLoja} total={tot} totalLabel={`Total · ${fmtInt(porLoja.length)} loja${porLoja.length === 1 ? '' : 's'}`} empty={semMoeda}
            defaultSort={{ i: 1, dir: 'desc' }} csv={{ arquivo: `paggins-por-loja-${sufixo}.csv` }}
            cols={[{ l: 'Loja', v: (r) => r.lojaNome }, ...colsNum]}/>

          <PgTable title="Por produto" sub="Loja, produto e etapa do funil"
            rows={porProduto} total={tot} totalLabel={`Total · ${fmtInt(porProduto.length)} produto${porProduto.length === 1 ? '' : 's'}`} empty={semMoeda}
            defaultSort={{ i: 3, dir: 'desc' }} csv={{ arquivo: `paggins-por-produto-${sufixo}.csv` }}
            cols={[{ l: 'Loja', v: (r) => r.lojaNome, max: 160 }, { l: 'Produto', v: (r) => r.produto, max: 320 },
              { l: 'Etapa', v: (r) => PG_ETAPA[r.etapa] || r.etapa || '—' }, ...colsNum]}/>

          <PgTable title="Por etapa" sub="Frente, order bump, upsell e downsell"
            rows={porEtapa} total={tot} totalLabel={`Total · ${fmtInt(porEtapa.length)} etapa${porEtapa.length === 1 ? '' : 's'}`} empty={semMoeda}
            csv={{ arquivo: `paggins-por-etapa-${sufixo}.csv` }}
            cols={[{ l: 'Etapa', v: (r) => PG_ETAPA[r.etapa] || r.etapa || '—', sort: (r) => PG_ETAPAS.indexOf(r.etapa) }, ...colsNum]}/>

          <PgTable title="Pedidos" sub="Item a item, inclusive recusados e pendentes (fora das somas de venda)"
            rows={pm} total={{ vendas: tot.vendas, re: tot.re }} totalLabel={`Total · ${fmtInt(pm.length)} ite${pm.length === 1 ? 'm' : 'ns'}`} empty={semMoeda}
            defaultSort={{ i: 0, dir: 'desc' }} paged={resetKey} csv={{ arquivo: `paggins-pedidos-${sufixo}.csv` }}
            cols={[
              { l: 'Data', v: (r) => r.criadoEm, t: (r) => (r.criadoEm ? fmtDateTime(r.criadoEm) : '—'), max: 130 },
              { l: 'Pedido', v: (r) => r.numeroPedido, max: 100 },
              { l: 'Loja', v: (r) => r.lojaNome || r.loja, max: 140 },
              { l: 'Etapa', v: (r) => PG_ETAPA[r.etapa] || r.etapa },
              { l: 'Produto', v: (r) => r.produto, max: 280 },
              { l: 'Status', v: (r) => PG_STATUS[r.status] || r.status },
              { l: 'Valor', v: (r) => (r.contaComoVenda ? pgR2(r.valor) : null), num: true, soma: true,
                t: (r) => (r.contaComoVenda === undefined ? fm(r.vendas) : r.contaComoVenda ? fm(r.valor) : `(${fm(r.valor)} fora da soma)`),
                csv: (r) => pgR2(r.valor) },
              { l: 'Reembolsado', v: (r) => (r.reembolsado ? pgR2(-r.valorReembolsado) : null), num: true, soma: true,
                t: (r) => (r.reembolsado === undefined ? fm(r.re ? -r.re : 0) : r.reembolsado ? fm(-r.valorReembolsado) : '—') },
              { l: 'Desconto', v: (r) => (r.desconto ? pgR2(r.desconto) : null), num: true, fmt: fm },
              { l: 'Frete', v: (r) => (r.frete ? pgR2(r.frete) : null), num: true, fmt: fm },
              { l: 'Pagamento', v: (r) => r.metodoPagamento },
              { l: 'Afiliado / comissão / taxas', v: () => PG_PEND, style: () => pendCell, info: 'Só no webhook da Paggins, ainda não liberado.' },
              { l: 'Id do pedido', v: (r) => r.pedidoId, max: 120 },
            ]}/>
        </div>
      )}
    </div>
  );
}

Object.assign(window, { PagginsPage });
