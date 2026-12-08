// Análise › Paggins — o MOTOR da tela (JS puro). Porte do artifact validado pelo Douglas ("Paggins · vendas",
// v4 de 07/12/2026): mesma conta, mesmas seções e na mesma ordem — título-conclusão, filtros e 8 big numbers →
// 2 gráficos de evolução → Economia por frontend pago (funil + para onde vai) → pivot → tabelão → notas.
//
//   - o cálculo vem de window.NSPagginsCalc (lib/services/pagginsCalculo.ts, testado no vitest contra a
//     conferência em Python do time de dados); aqui fica só a tela;
//   - a tela vive num Shadow DOM: o CSS global do painel (.btn, .kpi, .chip, h1, p…) não vaza para dentro e o
//     CSS da tela (public/styles/paggins.css) não vaza para fora; os tokens de tema do painel entram por herança
//     e o data-theme do <html> é espelhado em .pgx[data-tema];
//   - filtros próprios (ROUTES_OWN_FILTERS em shell.jsx): período, moeda, loja, afiliado, etapa e testes;
//   - destroy() solta todos os ouvintes do document, observers e timers.
//
// Uso (public/src/pages/paggins.jsx):
//   const tela = window.NSPaggins.montar(div, { linhas, publicacao, colunasFaltando, css: '/styles/paggins.css' });
//   ...; tela.destroy();
//
// Gerado de dash/build/app.js + template.html (porte/gerar_motor.py); ajustes à mão abaixo do gerado são
// marcados com "painel:".

(function () {
'use strict';

const HTML = `<div class="pgx">
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <symbol id="i-up" viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></symbol>
  <symbol id="i-down" viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></symbol>
  <symbol id="i-flat" viewBox="0 0 24 24"><path d="M5 12h14"/></symbol>
  <symbol id="i-sort" viewBox="0 0 24 24"><path d="M12 5v14M7 14l5 5 5-5"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></symbol>
  <symbol id="i-copy" viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></symbol>
  <symbol id="i-expand" viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></symbol>
  <symbol id="i-shrink" viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></symbol>
  <symbol id="i-cal" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></symbol>
  <symbol id="i-chev-d" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></symbol>
  <symbol id="i-chev-r" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></symbol>
  <symbol id="i-chev-l" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></symbol>
  <symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></symbol>
  <symbol id="i-grip" viewBox="0 0 24 24"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></symbol>
  <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></symbol>
  <symbol id="i-alert" viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/></symbol>
  <symbol id="i-undo" viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></symbol>
  <symbol id="i-minus" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M8.5 12h7"/></symbol>
  <symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></symbol>
  <symbol id="i-moon" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></symbol>
  <symbol id="i-table" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M4 15h16M10 5v14"/></symbol>
  <symbol id="i-inbox" viewBox="0 0 24 24"><path d="M4 13l2.5-7h11L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 13h4l1.5 2.5h5L16 13h4"/></symbol>
  <symbol id="i-filter-off" viewBox="0 0 24 24"><path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/><path d="M3 3l18 18"/></symbol>
  <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
  <symbol id="i-download" viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></symbol>
  <symbol id="i-funnel" viewBox="0 0 24 24"><path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/></symbol>
  <symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></symbol>
  <symbol id="i-back" viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></symbol>
  <symbol id="i-open-all" viewBox="0 0 24 24"><path d="M7 7l5 5 5-5M7 13l5 5 5-5"/></symbol>
  <symbol id="i-close-all" viewBox="0 0 24 24"><path d="M7 11l5-5 5 5M7 17l5-5 5 5"/></symbol>
  <symbol id="i-cols" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M10 5v14M15 5v14"/></symbol>
  <symbol id="i-sliders" viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></symbol>
</svg>

<div class="page" id="page">
  <header class="ph" id="H">
    <div class="ph__main">
      <div class="ph__row">
        <span class="pill pill--warn" id="seloTeste" hidden><svg class="icon"><use href="#i-alert"/></svg>com testes</span>
      </div>
      <h2 class="ph__concl" id="concl"></h2>
    </div>
    <div class="ph__stamp" id="stampTop"></div>
  </header>

  <div id="fSentinel" aria-hidden="true" style="height:1px;margin-bottom:-1px"></div>
  <section class="fbar" id="F" aria-label="Filtros da página">
    <div class="filters" role="toolbar" aria-label="Filtros">
      <div class="dp" id="dp">
        <button class="btn dp__trigger" type="button" aria-haspopup="dialog" aria-expanded="false">
          <svg class="icon" aria-hidden="true"><use href="#i-cal"/></svg>
          <span class="dp__preset"></span><span class="dp__range tnum"></span>
          <svg class="icon icon--sm" aria-hidden="true"><use href="#i-chev-d"/></svg>
        </button>
        <div class="dp__pop" role="dialog" aria-label="Escolher período" hidden>
          <ul class="dp__presets"></ul>
          <div class="dp__cal">
            <div class="dp__calhead">
              <button class="btn btn--icon btn--ghost" type="button" data-nav="-1" aria-label="Mês anterior"><svg class="icon"><use href="#i-chev-l"/></svg></button>
              <span class="dp__month" aria-live="polite"></span>
              <button class="btn btn--icon btn--ghost" type="button" data-nav="1" aria-label="Próximo mês"><svg class="icon"><use href="#i-chev-r"/></svg></button>
            </div>
            <div class="dp__grid" role="grid"></div>
          </div>
          <div class="dp__foot">
            <span class="dp__sel tnum"></span>
            <div class="card__actions">
              <button class="btn btn--ghost" type="button" data-act="cancel">Cancelar</button>
              <button class="btn btn--primary" type="button" data-act="apply">Aplicar</button>
            </div>
          </div>
        </div>
      </div>

      <div class="filters__group">
        <span class="filters__label" id="moedaLbl">Moeda</span>
        <div class="seg" role="radiogroup" aria-labelledby="moedaLbl" id="segMoeda"></div>
        <select class="moeda-sel" id="moedaSel" aria-label="Moeda"></select>
      </div>

      <button class="btn fx-btn" id="fxBtn" type="button" aria-expanded="false" aria-controls="fxMore" aria-label="Filtros: loja, afiliado, etapa e testes"><svg class="icon"><use href="#i-sliders"/></svg><span class="fx-txt">Filtros</span> <span class="badge" id="fxN" hidden></span></button>
      <div class="fx-backdrop" id="fxBackdrop"></div>
      <div class="fx-more" id="fxMore" role="group" aria-label="Mais filtros">
        <div class="fx-sheet-head"><span>Filtros</span><button class="btn btn--sm" type="button" id="fxClose">Pronto</button></div>
        <details class="chip--menu" id="mLoja">
          <summary class="chip">Loja <span class="badge" hidden></span><svg class="icon icon--sm"><use href="#i-chev-d"/></svg></summary>
          <div class="menu" data-dim="lojas"></div>
        </details>
        <details class="chip--menu" id="mAff">
          <summary class="chip">Afiliado <span class="badge" hidden></span><svg class="icon icon--sm"><use href="#i-chev-d"/></svg></summary>
          <div class="menu" data-dim="affs">
            <label class="field menu__q"><svg class="icon"><use href="#i-search"/></svg><input type="search" placeholder="Buscar código" aria-label="Buscar afiliado"></label>
            <div class="menu__list"></div>
          </div>
        </details>
        <div class="filters__group" role="group" aria-labelledby="etapaLbl">
          <span class="filters__label" id="etapaLbl">Etapa</span>
          <span class="filters__group" id="etapas"></span>
        </div>
        <label class="switch"><input type="checkbox" id="testes" role="switch">Incluir testes<span class="sr-only"> (antes de 03/12)</span></label>
        <button class="info" type="button" id="infoFiltros" data-tip="" aria-label="Sobre moedas e testes"><svg class="icon icon--sm"><use href="#i-info"/></svg></button>
      </div>
    </div>
    <div class="fchips" id="fchips"></div>
    <p class="faviso" id="faviso" role="status" hidden></p>
    <p class="faviso warn-txt colaviso" id="colAviso" role="status" hidden></p>
  </section>

  <main class="stack" id="conteudo">
    <section class="kpis" id="K" aria-label="Indicadores do período">
      <p class="knote" id="knote" hidden></p>
      <div class="kgrid" id="kgrid"></div>
    </section>

    <article class="card" id="G" aria-labelledby="gTitle">
      <div class="card__head">
        <div class="card__titles">
          <h2 class="card__title" id="gTitle">Vendas e AOV por período</h2>
          <p class="card__sub" id="gSub"></p>
        </div>
        <div class="card__actions">
          <div class="seg" role="radiogroup" aria-label="Agrupar o tempo por" id="segGran"></div>
          <div class="seg" role="radiogroup" aria-label="Valor de cada período ou acumulado" id="segAcum"></div>
          <button class="btn btn--ghost btn--sm" type="button" aria-pressed="false" id="gTblBtn"><svg class="icon"><use href="#i-table"/></svg>Tabela</button>
          <button class="btn btn--sm btn--icon" type="button" id="gCopy" aria-label="Exportar a tabela" data-tip="Exportar (CSV para o Excel)" hidden><svg class="icon"><use href="#i-download"/></svg></button>
          <button class="btn btn--sm btn--icon" type="button" id="gFull" aria-pressed="false" aria-label="Tela cheia"><svg class="icon"><use href="#i-expand"/></svg></button>
        </div>
      </div>
      <div class="card__body">
        <div id="gVolta"></div>
        <section class="gc" aria-labelledby="g1Title">
          <h3 class="gc__title" id="g1Title">Vendas aprovadas × reprovadas</h3>
          <p class="gc__sub" id="g1Sub"></p>
          <ul class="legend" aria-label="Legenda do gráfico de vendas" id="g1Leg"></ul>
          <div class="combo" id="g1"></div>
        </section>
        <section class="gc" aria-labelledby="g2Title">
          <h3 class="gc__title" id="g2Title">AOV e take rate</h3>
          <p class="gc__sub" id="g2Sub"></p>
          <ul class="legend" aria-label="Legenda do gráfico de AOV" id="g2Leg"></ul>
          <div class="combo" id="g2"></div>
        </section>
        <div class="combo__table" id="gTab" hidden></div>
        <p class="gnote" id="gNote" hidden></p>
      </div>
    </article>

    <section class="eco" id="E" aria-labelledby="eTitle">
      <div class="eco__head">
        <h2 class="eco__title" id="eTitle">Economia por frontend pago</h2>
        <p class="eco__sub">De onde vem cada dólar do AOV (o funil) e para onde ele vai (custos e líquido): os dois lados fecham no mesmo AOV.</p>
      </div>
      <div class="eco__grid">
        <article class="card" id="U" aria-labelledby="uTitle">
          <div class="card__head">
            <div class="card__titles">
              <h3 class="card__title" id="uTitle">De onde vem: o funil</h3>
              <p class="card__sub" id="uSub"></p>
            </div>
            <div class="card__actions">
              <select class="fu-loja" id="uLoja" aria-label="Loja (o mesmo filtro de Loja da página)"></select>
              <button class="btn btn--sm btn--icon" type="button" id="uCopy" aria-label="Exportar o funil" data-tip="Exportar (CSV para o Excel)"><svg class="icon"><use href="#i-download"/></svg></button>
            </div>
          </div>
          <div class="card__body">
            <div id="uBody"></div>
            <p class="eco-soma" id="uSoma"></p>
            <p class="fu-nota"><svg class="icon"><use href="#i-info"/></svg><span>Ofertas registradas = só quem clicou em sim ou não; quem fechou a página não aparece. Por isso o take da oferta registrada sai bem maior que o take rate sobre frontends pagos, que é a medida da casa. Cada loja tem o seu funil: escolha a loja acima (é o mesmo filtro de Loja da página).</span></p>
          </div>
        </article>
        <section class="card rcard" id="R" aria-labelledby="rTitle"></section>
      </div>
    </section>

    <article class="card tbl-card" id="P" aria-labelledby="pTitle">
        <div class="card__head">
          <div class="card__titles">
            <h2 class="card__title" id="pTitle">Vendas por afiliado</h2>
            <p class="card__sub" id="pSub"></p>
          </div>
          <div class="card__actions">
            <details class="chip--menu col-menu" id="pCols">
              <summary class="btn btn--sm" aria-label="Colunas do pivot"><svg class="icon"><use href="#i-cols"/></svg><span id="pColsLbl">Resumo</span><svg class="icon icon--sm"><use href="#i-chev-d"/></svg></summary>
              <div class="menu menu--right"></div>
            </details>
            <button class="btn btn--sm btn--icon btn--ghost" type="button" id="pOpen" aria-label="Abrir todos os níveis" data-tip="Abrir todos"><svg class="icon"><use href="#i-open-all"/></svg></button>
            <button class="btn btn--sm btn--icon btn--ghost" type="button" id="pClose" aria-label="Fechar todos os níveis" data-tip="Fechar todos"><svg class="icon"><use href="#i-close-all"/></svg></button>
            <button class="btn btn--sm btn--icon" type="button" id="pCopy" aria-label="Exportar o pivot" data-tip="Exportar (CSV para o Excel)"><svg class="icon"><use href="#i-download"/></svg></button>
            <details class="chip--menu col-menu pv-more" id="pMore">
              <summary class="btn btn--sm btn--icon" aria-label="Mais ações do pivot">⋯</summary>
              <div class="menu menu--right">
                <button class="dp__presetbtn" type="button" id="pmOpen">Abrir todos os níveis</button>
                <button class="dp__presetbtn" type="button" id="pmClose">Fechar todos os níveis</button>
                <button class="dp__presetbtn" type="button" id="pmCopy">Exportar</button>
              </div>
            </details>
            <button class="btn btn--sm btn--icon" type="button" id="pFull" aria-pressed="false" aria-label="Tela cheia"><svg class="icon"><use href="#i-expand"/></svg></button>
          </div>
        </div>
        <div class="pv-wrap" id="pv"></div>
      </article>

    <article class="card tbl-card" id="T" aria-labelledby="tTitle">
      <div class="tb-head">
        <div class="card__titles">
          <h2 class="card__title" id="tTitle">Todas as vendas</h2>
          <p class="card__sub" id="tSub"></p>
        </div>
        <div class="tb-tools">
          <label class="field"><svg class="icon"><use href="#i-search"/></svg><input type="search" id="tQ" placeholder="Buscar pedido, produto, afiliado, loja, cupom" aria-label="Buscar no tabelão"></label>
          <details class="chip--menu col-menu" id="tCols">
            <summary class="btn btn--sm"><svg class="icon"><use href="#i-cols"/></svg>Colunas <span class="badge" id="tColsN" hidden></span></summary>
            <div class="menu menu--right"></div>
          </details>
          <button class="btn btn--sm" type="button" id="tCopy"><svg class="icon"><use href="#i-download"/></svg>Exportar</button>
          <button class="btn btn--sm btn--icon" type="button" id="tFull" aria-pressed="false" aria-label="Tela cheia"><svg class="icon"><use href="#i-expand"/></svg></button>
        </div>
      </div>
      <div class="stchips" id="tSt" role="group" aria-label="Filtrar o tabelão por status"></div>
      <div class="tbl-scroll" id="tScroll"><table class="tbl tbl--t tbl--fix1" id="tTbl"></table></div>
    </article>
  </main>

  <section class="card vazio" id="vazio" hidden></section>

  <footer class="notes" id="N">
    <details class="falta" open>
      <summary>O que ainda falta da Paggins</summary>
      <ul>
        <li><b>Chargeback, país e data do reembolso:</b> só vêm no webhook da Paggins, ainda não liberado. Enquanto isso, Devol. Total = só reembolso, e o reembolso entra no dia da venda.</li>
        <li><b>Nome do afiliado:</b> a API manda só o código do link (<code>?aff=</code>); por isso todo afiliado aparece como "não mapeado".</li>
      </ul>
    </details>
    <details id="notasLer" open>
      <summary>Como ler esta tela (10 regras)</summary>
      <ol>
        <li><b>Moedas:</b> cada moeda é mostrada separada, sem câmbio. Os números da tela são só de <span class="js-moeda">US$</span>. O CPA em outra moeda vem convertido pela Paggins (premissa a confirmar); não compare com o CPA em US$.</li>
        <li><b>Reembolso no dia da venda e ainda imaturo:</b> a API não manda a data do reembolso; ele entra no dia da venda. As vendas têm poucos dias, então o reembolso de hoje tende a subir e o Líquido a cair. Não há previsão: a Paggins ainda não tem o M7.</li>
        <li><b>Taxas Paggins</b> = taxas cobradas pela Paggins (plataforma, retenção e extra). Não são as taxas de alerta e de disputa do vocabulário da casa.</li>
        <li><b>CPA e Taxas Paggins só valem com venda:</b> a Paggins preenche a comissão até em pedido recusado ou pendente; a tela só conta CPA e taxas de pedidos pagos.</li>
        <li><b>Líquido</b> = Vendas − Reembolso − CPA − Taxas Paggins, <b>antes do custo do produto e do frete</b> (a mesma conta do painel de dataquality). Premissa a confirmar: CPA e Taxas Paggins não voltam quando há reembolso.</li>
        <li><b>AOV</b> = vendas ÷ frontends pagos: por sessão paga (frontend + upsell + downsell). <b>L0 (lucro zero)</b> = CPA médio por frontend ÷ (1 − Taxas Paggins e reembolso em % das vendas): o AOV mínimo para não perder dinheiro, com o reembolso visto até agora.</li>
        <li><b>CPA fixo por frontend:</b> o CPA é pago no frontend e não muda com o kit. Kit barato (2 potes) com CPA alto deixa o líquido negativo, mesmo quando o upsell vem depois. Com Upsell e Downsell fora do filtro de Etapa, o CPA fica todo no frontend e o Líquido é só do frontend. O atalho <b>Afiliado › Produto</b> do pivot mostra CPA, CPA/FE (CPA ÷ frontends pagos) e Líquido por kit.</li>
        <li><b>% Recusados</b> = tentativas recusadas no frontend ÷ (frontends pagos + recusados). Cada tentativa conta. Oferta de upsell/downsell recusada pelo cliente não é recusa de pagamento. A <b>% aprovação</b> do gráfico é o complemento (pagos ÷ (pagos + recusados)); pendentes ficam fora da conta. <b>Take rate</b> = frontends pagos com pelo menos 1 upsell ou downsell aceito ÷ frontends pagos (a sessão conta no período do frontend).</li>
        <li><b>Testes:</b> pedidos antes de 03/12/2026 são testes e ficam fora, a menos que o filtro "Incluir testes" esteja ligado (aí a comparação com o período anterior fica desligada).</li>
        <li><b>Comparação:</b> com o período anterior de mesmo tamanho; se o período termina hoje, o último dia do anterior é cortado no mesmo horário (a linha acima dos cartões diz "Variações contra dd/mm até hh:mm").</li>
      </ol>
    </details>
    <div class="foot-stamp" id="stampFoot"></div>
  </footer>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<div class="gtip" id="gtip" role="tooltip" hidden></div>
</div>`;

function montar(host, opts = {}) {
  const NSC = window.NSPagginsCalc;
  if (!NSC || !NSC.calc) throw new Error('NSPagginsCalc não carregou (public/dist/pages/paggins-calculo.js)');
  const SR = host.shadowRoot || host.attachShadow({ mode: 'open' });
  const TOPO = opts.topo || 69;   // altura da barra do topo do painel
  let vivo = true;
  const limpeza = [];
  const on = (alvoEv, tipo, fn, o) => { alvoEv.addEventListener(tipo, fn, o); limpeza.push(() => alvoEv.removeEventListener(tipo, fn, o)); };
  const obs = (o) => { limpeza.push(() => o.disconnect()); return o; };
  const alvo = (e) => (e.composedPath ? e.composedPath()[0] : e.target) || e.target;

  SR.innerHTML = '';
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = opts.css || '/styles/paggins.css';
  SR.append(link);
  const caixa = document.createElement('div');
  caixa.innerHTML = HTML;
  const pgx = caixa.firstElementChild;
  pgx.style.visibility = 'hidden';   // até o CSS chegar (as larguras das tabelas são medidas no 1º desenho)
  SR.append(pgx);

  // tema: espelha o data-theme do <html> (o painel troca na hora, sem recarregar)
  const tema = () => { pgx.dataset.tema = document.documentElement.getAttribute('data-theme') === 'light' ? 'claro' : 'escuro'; };
  tema();
  const mo = new MutationObserver(tema);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  limpeza.push(() => mo.disconnect());

  const iniciar = () => {
    if (!vivo) return;
    pgx.style.visibility = '';
    try { app(); } catch (e) { if (opts.onErro) opts.onErro(e); else throw e; }
  };
  if (link.sheet) iniciar();
  else { link.addEventListener('load', iniciar, { once: true }); link.addEventListener('error', iniciar, { once: true }); }

  function app() {

/* ===================== utilidades (do kit) ===================== */
const $ = (s, r = SR) => r.querySelector(s);
const $$ = (s, r = SR) => [...r.querySelectorAll(s)];
const SVGNS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, kids = []) => {
  const n = tag.startsWith('svg:') ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'text') n.textContent = v; else if (k === 'class') n.setAttribute('class', v); else n.setAttribute(k, v);
  }
  for (const c of [].concat(kids)) if (c != null && c !== false) n.append(c);
  return n;
};
const icon = (id, cls = 'icon') => { const s = el('svg:svg', { class: cls, 'aria-hidden': 'true' }); s.append(el('svg:use', { href: '#' + id })); return s; };
const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nfc = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const MINUS = '−';
const SIMB = { USD: 'US$', BRL: 'R$', CAD: 'CA$', AUD: 'AU$', GBP: '£' };
const ETAPA = { MAIN: 'Frontend', UPSELL: 'Upsell', DOWNSELL: 'Downsell', BUMP: 'Order bump' };
const MET = { creditCard: 'Cartão', applePay: 'Apple Pay', googlePay: 'Google Pay' };
const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const DOWL = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESL = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const pad = n => String(n).padStart(2, '0');

/* Datas: tudo no relógio de Brasília guardado como UTC (não depende do fuso de quem abre). */
const DAY = 864e5;
const dms = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const isoDia = ms => new Date(ms).toISOString().slice(0, 10);
const addD = (s, n) => isoDia(dms(s) + n * DAY);
const diffD = (a, b) => Math.round((dms(b) - dms(a)) / DAY);
const dow = s => new Date(dms(s)).getUTCDay();
const segIni = s => addD(s, -((dow(s) + 6) % 7));
const dm = s => s.slice(8, 10) + '/' + s.slice(5, 7);
const dmy = s => dm(s) + '/' + s.slice(0, 4);
const perTxt = (a, b) => a === b ? dm(a) : a.slice(0, 4) !== b.slice(0, 4) ? dmy(a) + '–' + dmy(b) : (a.slice(0, 7) === b.slice(0, 7) ? a.slice(8, 10) + '–' + dm(b) : dm(a) + '–' + dm(b));
const perFrase = (a, b) => a === b ? 'em ' + dm(a) : a.slice(0, 4) !== b.slice(0, 4) ? 'de ' + dmy(a) + ' a ' + dmy(b) : 'de ' + (a.slice(0, 7) === b.slice(0, 7) ? a.slice(8, 10) : dm(a)) + ' a ' + dm(b);
const semLabel = mon => { const sun = addD(mon, 6); return (mon.slice(5, 7) === sun.slice(5, 7) ? mon.slice(8, 10) : dm(mon)) + '–' + dm(sun); };
const mesLabel = ym => MES[+ym.slice(5, 7) - 1] + '/' + ym.slice(2, 4);
const minD = (a, b) => a < b ? a : b, maxD = (a, b) => a > b ? a : b;

/* CÁLCULO: o mesmo bloco `calc` do artifact, portado para lib/services/pagginsCalculo.ts (testado no vitest
   contra a conferência em Python do time de dados) e servido como window.NSPagginsCalc. */
const calc = NSC.calc;

/* ===================== dados (linhas da /api/metrics/paggins) ===================== */
// Leitura = hora da publicação do time de dados (relógio de Brasília). "Hoje" e o corte da comparação usam essa hora;
// o último pedido lido vai no carimbo.
const R = NSC.prepararLinhas(opts.linhas || []);
const PUB = opts.publicacao || null;
const ULT_MS = R.length ? R[R.length - 1].ms : null;
const LEIT_MS = PUB && PUB.publicadoEm ? NSC.brtMs(PUB.publicadoEm) : (ULT_MS != null ? ULT_MS : Date.now() - 3 * 36e5);
const HOJE = isoDia(LEIT_MS);
const LEIT_H = new Date(LEIT_MS).getUTCHours();
const INI_COM = NSC.INICIO_COMERCIAL;
const D = { lojas: [], afiliados: [], produtos: [] };
{
  const lj = new Map(), af = new Set(), pr = new Set();
  for (const r of R) { if (!lj.has(r.loja)) lj.set(r.loja, r.lojaNome); if (r.aff) af.add(r.aff); pr.add(r.prod); }
  D.lojas = [...lj.entries()]; D.afiliados = [...af]; D.produtos = [...pr];
}
const LOJA_NOME = Object.fromEntries(D.lojas.map(([c, n]) => [c, n]));
const MIN_DIA = R.reduce((m, r) => r.dia < m ? r.dia : m, HOJE);

/* ===================== formatos ===================== */
const S = {
  per: null, moeda: 'USD', lojas: [], affs: [], etapas: [], prods: [], testes: false,
  gran: null, granManual: false, volta: null, acum: false,
  pv: { nivel: null, manual: false, cols: 'resumo', custom: null, sort: null, abertos: [], preset: 'afiliado' },
  tb: { st: 'todos', q: '', sort: { key: 'quando', dir: 'desc' }, cols: null },
};
const sym = () => SIMB[S.moeda] || S.moeda;
const neg = c => c < 0 ? MINUS : '';
const fm = (c, dec = 2) => c == null ? '—' : neg(c) + sym() + ' ' + (dec ? nf2 : nf0).format(Math.abs(c) / 100);
const fn = (c, dec = 2) => c == null ? '—' : neg(c) + (dec ? nf2 : nf0).format(Math.abs(c) / 100);
const fk = c => { const v = Math.abs(c) / 100; return neg(c) + (v >= 1e6 ? nf2.format(v / 1e6) + ' mi' : v >= 1e4 ? nf2.format(v / 1e3) + ' mil' : nf2.format(v)); };
const fm0 = c => c == null ? '—' : neg(c) + sym() + ' ' + nf0.format(Math.abs(c) / 100);
const fk1 = c => { const v = Math.abs(c) / 100; return neg(c) + sym() + ' ' + (v >= 1e6 ? nf1.format(v / 1e6) + ' mi' : v >= 1e3 ? nf1.format(v / 1e3) + ' mil' : nf0.format(v)); };   // menus: sem centavos, mil com 1 casa
const fkc = c => { const v = Math.abs(c) / 100; return neg(c) + (v >= 1e6 ? nf1.format(v / 1e6) + ' mi' : v >= 1e4 ? nf1.format(v / 1e3) + ' mil' : nf2.format(v)); };   // total compacto (celular)
const pct = (x, dec = 1) => x == null || !isFinite(x) ? '—' : neg(x) + (dec ? nf1 : nf0).format(Math.abs(x) * 100) + '%';
const plural = (n, s, p) => nf0.format(n) + ' ' + (n === 1 ? s : p);
const fmtDH = r => dm(r.dia) + (S.per && S.per.ini.slice(0, 4) !== S.per.fim.slice(0, 4) ? '/' + r.dia.slice(0, 4) : '') + ' ' + pad(r.hora) + ':' + new Date(r.ms).toISOString().slice(14, 16);
const normTxt = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function stInfo(r) {
  switch (r.st) {
    case 'PAID': return ['Pago', 'ok', 'i-check'];
    case 'PAYMENT_ERROR': return ['Recusado', 'bad', 'i-x'];
    case 'AWAITING_PAYMENT': return ['Pendente', 'warn', 'i-clock'];
    case 'CANCELLED': return r.frente ? ['Cancelado', 'neutral', 'i-minus'] : ['Oferta recusada', 'neutral', 'i-minus'];
    case 'REFUND_REQUESTED': return ['Reembolso solicitado', 'warnline', 'i-alert'];
    case 'REFUNDED': case 'REFUND_APPROVED': return ['Reembolsado', 'refund', 'i-undo'];
    default: return [r.st, 'neutral', 'i-minus'];
  }
}
const CURTO = { 'Oferta recusada': 'Oferta rec.', 'Reembolso solicitado': 'Reemb. solic.', 'Reembolsado': 'Reembols.' };
const pill = (r, comp) => { const [t, c, ic] = stInfo(r); return el('span', { class: 'pill pill--' + c, title: t + ' · status da API: ' + r.st }, [comp ? null : icon(ic), comp && CURTO[t] ? CURTO[t] : t]); };
const info = txt => el('button', { class: 'info', type: 'button', 'data-tip': txt, 'aria-label': txt }, icon('i-info', 'icon icon--sm'));

/* ===================== agregação (regras da spec, seção 4) ===================== */
const inF = r => !S.etapas.length || S.etapas.includes(r.etapa);
// atalhos para o cálculo puro, com o filtro de etapa da tela
const nova = calc.nova, fin = calc.fin;
const soma = (a, r) => calc.soma(a, r, inF(r));
const aggr = rows => calc.agrega(rows, inF);

const linhasTeste = () => S.testes ? R : R.filter(r => r.dia >= INI_COM);
function filtra(ini, fim, cut, semProd) {   // semProd: o Funil ignora o filtro de Produto (precisa de todas as etapas)
  const out = [];
  for (const r of linhasTeste()) {
    if (r.dia < ini || r.dia > fim) continue;
    if (cut != null && r.ms > cut) continue;
    if (r.moeda !== S.moeda) continue;
    if (S.lojas.length && !S.lojas.includes(r.loja)) continue;
    if (S.affs.length && !S.affs.includes(r.aff ?? '')) continue;
    if (!semProd && S.prods.length && !S.prods.includes(r.prod)) continue;
    out.push(r);
  }
  return out;
}
function anterior() {
  const dur = diffD(S.per.ini, S.per.fim) + 1, fim = addD(S.per.ini, -1), ini = addD(S.per.ini, -dur);
  // período termina hoje: o último dia do anterior é cortado no mesmo horário da leitura
  const cut = S.per.fim === HOJE ? dms(fim) + (LEIT_MS - dms(HOJE)) : null;
  return { ini, fim, cut };
}
const recMedido = () => !S.etapas.length || S.etapas.includes('MAIN');
/* Frontend no filtro, mas upsell/downsell fora: o CPA fica todo no frontend e o Líquido é só do frontend */
const ETAPAS_DADO = ['MAIN', 'UPSELL', 'DOWNSELL', 'BUMP'].filter(e => R.some(r => r.etapa === e));
function avisoFrontend() {
  if (!S.etapas.length || !S.etapas.includes('MAIN')) return null;
  const fora = ['UPSELL', 'DOWNSELL'].filter(e => ETAPAS_DADO.includes(e) && !S.etapas.includes(e));
  if (!fora.length) return null;
  return fora.length === 2 ? 'Upsell e downsell fora do filtro, mas o CPA fica todo no frontend: o Líquido aqui é só do frontend.'
    : `${ETAPA[fora[0]]} fora do filtro, mas o CPA fica todo no frontend: o Líquido aqui não inclui o ${ETAPA[fora[0]].toLowerCase()}.`;
}
/* motivo principal do líquido negativo de um afiliado: o kit de frontend com preço abaixo do CPA */
function motivoAff(rs) {
  const g = new Map();
  for (const r of rs) if (r.frente && r.venda) { const x = g.get(r.prod) || { n: 0, V: 0, CPA: 0, L: 0 }; x.n++; x.V += r.valor; x.CPA += r.cpaV; x.L += r.sobra; g.set(r.prod, x); }
  const c = [...g.entries()].filter(([, x]) => x.CPA > x.V).sort((a, b) => a[1].L - b[1].L)[0];
  if (!c) return null;
  const [prod, x] = c, m = /\((\d+)\s*bottles?\)/i.exec(prod);
  const kit = m ? `kit de ${m[1]} ${+m[1] === 1 ? 'pote' : 'potes'}` : prod.trim();
  return { prod, n: x.n, txt: `${kit} (${fm0(x.V / x.n)}) com CPA de ${fm0(x.CPA / x.n)}`, title: `${prod.trim()}: ${plural(x.n, 'venda', 'vendas')}, preço médio ${fm(x.V / x.n)}, CPA médio ${fm(x.CPA / x.n)}, líquido ${fm(x.L)}` };
}

/* ===================== período ===================== */
const PRESETS = [
  ['Hoje', () => [HOJE, HOJE]],
  ['Ontem', () => [addD(HOJE, -1), addD(HOJE, -1)]],
  ['Últimos 7 dias', () => [addD(HOJE, -6), HOJE]],
  ['Últimos 30 dias', () => [addD(HOJE, -29), HOJE]],
  ['Este mês', () => [HOJE.slice(0, 8) + '01', HOJE], () => MESL[+HOJE.slice(5, 7) - 1] + ' até hoje'],
  ['Mês passado', () => { const f = addD(HOJE.slice(0, 8) + '01', -1); return [f.slice(0, 8) + '01', f]; }, () => MESL[+addD(HOJE.slice(0, 8) + '01', -1).slice(5, 7) - 1]],
  ['Semana atual', () => [segIni(HOJE), HOJE], () => 'seg–dom'],
  ['Semana passada', () => [addD(segIni(HOJE), -7), addD(segIni(HOJE), -1)]],
  ['Tudo o que tem', () => [iniTudo(), HOJE], () => 'desde ' + dm(iniTudo())],
];
// início de "Tudo o que tem" = 1º dia com pedido de verdade (sem "Incluir testes") ou com qualquer pedido (com testes).
// Antes era a data fixa do início comercial; dias vazios no meio do período continuam no eixo.
const MIN_COM = R.reduce((m, r) => r.dia >= INI_COM && (m == null || r.dia < m) ? r.dia : m, null) || INI_COM;
const iniTudo = () => S.testes ? MIN_DIA : MIN_COM;
const presetRange = nome => { const p = PRESETS.find(p => p[0] === nome); return p ? p[1]() : null; };
const diaVelho = () => isoDia(Date.now() - 3 * 36e5) > HOJE;   // a página foi aberta depois do dia da leitura
const presetNome = n => !diaVelho() ? n : n === 'Hoje' ? `Dia da leitura (${dm(HOJE)})` : n === 'Ontem' ? `Véspera (${dm(addD(HOJE, -1))})` : n;
// padrão da tela (abrir e "Restaurar padrão"): tudo o que tem, por dia (fixo, não automático), em US$, sem filtros
const PER_PADRAO = 'Tudo o que tem', GRAN_PADRAO = 'dia', MOEDA_PADRAO = 'USD';
const presetPadrao = () => PER_PADRAO;
const granDe = (nome, ini, fim) => nome === PER_PADRAO ? GRAN_PADRAO : granAuto(ini, fim);
function setPer(nome, ini, fim, opts = {}) {
  S.per = { nome, ini, fim };
  if (!opts.keepVolta) S.volta = null;
  if (opts.gran) { S.gran = opts.gran; S.granManual = false; }
  else { S.gran = granDe(nome, ini, fim); S.granManual = false; }
  if (!S.pv.manual) S.pv.nivel = null;
  dp.sync();
}

/* ===================== granularidade ===================== */
function granOk(g, ini, fim) {
  const dias = diffD(ini, fim) + 1;
  if (g === 'hora') return dias <= 16 ? true : 'Hora só até 16 dias (passaria de 400 barras)';
  if (g === 'semana') return segIni(ini) !== segIni(fim) ? true : 'O período cabe numa semana só (seria 1 barra)';
  if (g === 'mes') return ini.slice(0, 7) !== fim.slice(0, 7) ? true : 'O período cabe num mês só (seria 1 barra)';
  return true;
}
function granAuto(ini, fim) {
  const d = diffD(ini, fim) + 1;
  let g = d <= 2 ? 'hora' : d <= 45 ? 'dia' : d <= 180 ? 'semana' : 'mes';
  if (granOk(g, ini, fim) !== true) g = 'dia';
  return g;
}

/* ===================== persistência ===================== */
const LS = 'ns-paggins.v1';
function salvar() {
  try {
    localStorage.setItem(LS, JSON.stringify({
      per: S.per.nome === 'Personalizado' ? S.per : { nome: S.per.nome }, moeda: S.moeda, lojas: S.lojas, affs: S.affs, etapas: S.etapas, prods: S.prods,
      testes: S.testes, gran: S.gran, granManual: S.granManual, acum: S.acum, volta: S.volta, pv: { nivel: S.pv.manual ? S.pv.nivel : null, manual: S.pv.manual, cols: S.pv.cols, custom: S.pv.custom, preset: S.pv.preset }, tb: { cols: S.tb.cols },
    }));
  } catch { /* artifact pode bloquear o armazenamento */ }
}
function restaurar() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(LS) || 'null'); } catch { o = null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) o = null;   // estado guardado inválido: fica o padrão
  const okDia = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  let per = null;
  if (o && o.per) {
    if (o.per.nome === 'Personalizado' && okDia(o.per.ini) && okDia(o.per.fim) && o.per.ini <= o.per.fim && o.per.fim >= MIN_DIA && o.per.ini <= HOJE) {   // invertido ou fora dos dados = inválido: fica o padrão   // início e fim dentro de [primeiro dia, hoje] (QA-24)
      const fim = maxD(minD(o.per.fim, HOJE), MIN_DIA), ini = maxD(minD(o.per.ini, HOJE), MIN_DIA);
      if (ini <= fim) per = [o.per.nome, ini, fim];
    }
    else { const r = presetRange(o.per.nome); if (r) per = [o.per.nome, r[0], r[1]]; }
  }
  if (!per) { const n = presetPadrao(); const r = presetRange(n); per = [n, r[0], r[1]]; }
  S.per = { nome: per[0], ini: per[1], fim: per[2] };
  S.gran = granDe(S.per.nome, S.per.ini, S.per.fim);
  if (!o) return;
  const arr = (v, ok) => Array.isArray(v) ? v.filter(ok) : [];
  if (SIMB[o.moeda]) S.moeda = o.moeda;
  S.lojas = arr(o.lojas, x => x in LOJA_NOME);
  S.affs = arr(o.affs, x => x === '' || D.afiliados.includes(x));
  S.etapas = arr(o.etapas, x => x in ETAPA);
  S.prods = arr(o.prods, x => D.produtos.includes(x));
  S.testes = !!o.testes;
  S.acum = o.acum === true;
  if (o.granManual && ['hora', 'dia', 'semana', 'mes'].includes(o.gran) && granOk(o.gran, S.per.ini, S.per.fim) === true) { S.gran = o.gran; S.granManual = true; }
  // "voltar" depois de aproximar uma barra (QA-23)
  const v = o.volta;
  if (S.per.nome === 'Personalizado' && v && v.per && okDia(v.per.ini) && okDia(v.per.fim) && v.per.ini <= v.per.fim && typeof v.per.nome === 'string' && ['hora', 'dia', 'semana', 'mes'].includes(v.gran)) {
    const r = v.per.nome === 'Personalizado' ? [v.per.ini, minD(v.per.fim, HOJE)] : presetRange(v.per.nome);
    if (r && r[0] <= r[1] && granOk(v.gran, r[0], r[1]) === true) S.volta = { per: { nome: v.per.nome, ini: r[0], fim: r[1] }, gran: v.gran, granManual: !!v.granManual };
  }
  if (o.pv) {
    if (o.pv.manual && Array.isArray(o.pv.nivel) && o.pv.nivel.length && o.pv.nivel.every(d => d in DIMS)) { S.pv.nivel = o.pv.nivel.slice(0, 3); S.pv.manual = true; }
    if (['resumo', 'saidas', 'tudo', 'funil', 'custo', 'custom'].includes(o.pv.cols)) S.pv.cols = o.pv.cols;
    if (o.pv.preset === null || PV_PRESETS.some(p => p[0] === o.pv.preset)) S.pv.preset = o.pv.preset;
    if (Array.isArray(o.pv.custom)) S.pv.custom = o.pv.custom.filter(k => MED.some(m => m.key === k));
    if (S.pv.cols === 'custom' && !(S.pv.custom && S.pv.custom.length)) S.pv.cols = 'resumo';
  }
  if (o.tb && Array.isArray(o.tb.cols)) { const c = o.tb.cols.filter(k => TCOLS.some(t => t.key === k)); S.tb.cols = c.length ? c : null; }
}

/* ===================== dica flutuante (ⓘ) e toast ===================== */
const gtip = $('#gtip'); let gtipFor = null;
function tipShow(t) {
  gtip.textContent = t.dataset.tip; gtip.hidden = false; gtipFor = t;
  const r = t.getBoundingClientRect(), w = gtip.offsetWidth, h = gtip.offsetHeight;
  const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
  let y = r.bottom + 8; if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 8);
  gtip.style.left = x + 'px'; gtip.style.top = y + 'px';
}
function tipHide() { gtip.hidden = true; gtipFor = null; }
on(SR, 'pointerover', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && e.pointerType === 'mouse') tipShow(t); });
on(SR, 'pointerout', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && gtipFor === t && !t.contains(e.relatedTarget)) tipHide(); });
on(SR, 'focusin', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && t.matches(':focus-visible')) tipShow(t); });
on(SR, 'focusout', () => tipHide());
on(SR, 'click', e => {
  const t = e.target.closest && e.target.closest('.info[data-tip]');
  if (t) tipShow(t);
  else if (gtipFor && gtipFor.classList.contains('info')) tipHide();
});
on(document, 'scroll', tipHide, { passive: true, capture: true });

const toastEl = $('#toast'); let toastT = 0;
function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('is-on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('is-on'), 2600); }
function exportar(texto, n, nome) {
  // texto = linhas com TAB (1ª = título do recorte, 2ª = cabeçalho); número pt-BR vira número no CSV
  const ls = texto.split('\n'), cab = ls[1].split('\t');
  const num = v => /^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(v) ? Number(v.replace(/\./g, '').replace(',', '.')) : v;
  const linhas = ls.slice(2).map(l => l.split('\t').map(num));
  const arq = `paggins_${nome}_${S.per.ini}_${S.per.fim}_${S.moeda}.csv`;
  try { (window.downloadCsv || baixarCsv)(arq, cab, linhas); toast(`${plural(n, 'linha exportada', 'linhas exportadas')} (${arq})`); }
  catch { toast('O navegador bloqueou o download'); }
}
function baixarCsv(arq, cab, linhas) {   // reserva, se o downloadCsv do painel não estiver carregado
  const c = v => v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : /[";\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  const blob = new Blob(['\ufeff' + [cab, ...linhas].map(l => l.map(c).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = arq; document.body.append(a); a.click(); a.remove();
}
function filtrosTxt() {
  const p = [];
  if (S.lojas.length) p.push('loja ' + S.lojas.map(l => LOJA_NOME[l]).join(', '));
  if (S.affs.length) p.push('afiliado ' + S.affs.map(a => a || 'sem afiliado').join(', '));
  if (S.etapas.length) p.push('etapa ' + S.etapas.map(e => ETAPA[e]).join(', '));
  if (S.prods.length) p.push('produto ' + S.prods.join(', '));
  if (S.testes) p.push('com testes');
  return p.join('; ') || 'nenhum';
}
const linhaTopo = () => `Paggins · ${dmy(S.per.ini)} a ${dmy(S.per.fim)} · ${S.moeda} · filtros: ${filtrosTxt()}`;

/* tela cheia (por CSS; Esc ou clique fora sai) */
function telaCheia(card, btn, onChange) {
  let bd = null;
  const set = on => {
    card.classList.toggle('is-full', on); btn.setAttribute('aria-pressed', on);
    btn.setAttribute('aria-label', on ? 'Sair da tela cheia' : 'Tela cheia'); btn.replaceChildren(icon(on ? 'i-shrink' : 'i-expand'));
    if (on) { bd = el('div', { class: 'tbl-backdrop' }); bd.onclick = () => set(false); card.before(bd); }
    else if (bd) { bd.remove(); bd = null; }
    onChange && onChange(on);
  };
  btn.addEventListener('click', () => set(!card.classList.contains('is-full')));
  card.addEventListener('keydown', e => { if (e.key === 'Escape' && card.classList.contains('is-full')) { set(false); btn.focus(); } });
}
/* alça de largura de coluna */
function alca(label, getW, setW, reset) {
  const h = el('span', { class: 'col-resize', role: 'separator', 'aria-orientation': 'vertical', tabindex: '0', 'aria-label': 'Largura da coluna ' + label });
  let x0 = 0, w0 = 0;
  h.addEventListener('click', e => e.stopPropagation());
  h.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); x0 = e.clientX; w0 = getW(); h.setPointerCapture(e.pointerId); h.classList.add('is-drag'); });
  h.addEventListener('pointermove', e => { if (h.hasPointerCapture(e.pointerId)) setW(Math.max(48, Math.min(600, w0 + e.clientX - x0)), false); });
  h.addEventListener('pointerup', () => { h.classList.remove('is-drag'); setW(getW(), true); });
  h.addEventListener('dblclick', e => { e.stopPropagation(); reset(); });
  h.addEventListener('keydown', e => { const d = { ArrowRight: 16, ArrowLeft: -16 }[e.key]; if (!d) return; e.preventDefault(); setW(Math.max(48, Math.min(600, getW() + d)), true); });
  return h;
}
let measureCtx = null;
const medCache = new Map();
function medir(txt, font = '500 13px Inter, system-ui, sans-serif') {
  txt = String(txt ?? '').replace(/\d/g, '0');   // tabular-nums: todo dígito tem a largura do 0
  const k = font + '\u0001' + txt; let w = medCache.get(k);
  if (w == null) { measureCtx = measureCtx || document.createElement('canvas').getContext('2d'); measureCtx.font = font; w = measureCtx.measureText(txt).width; if (medCache.size > 20000) medCache.clear(); medCache.set(k, w); }
  return w;
}
const F14 = '400 14px Inter, system-ui, sans-serif', F14B = '600 14px Inter, system-ui, sans-serif', F12B = '600 12px Inter, system-ui, sans-serif';

/* ===================== seletor de período (kit nsDatePicker, com datas em texto) ===================== */
const dp = (function nsDatePicker(root) {
  const trig = $('.dp__trigger', root), pop = $('.dp__pop', root), grid = $('.dp__grid', root), mes = $('.dp__month', root), sel = $('.dp__sel', root), ul = $('.dp__presets', root);
  let temp = null, ver = null;
  ul.replaceChildren(...PRESETS.map(([nome, , dica]) => {
    const b = el('button', { class: 'dp__presetbtn', type: 'button', 'aria-pressed': 'false', 'data-p': nome }, [el('span', {}, [presetNome(nome), dica ? el('span', { class: 'muted-txt', text: ' · ' + dica() }) : null]), icon('i-check')]);
    b.onclick = () => { const [a, z] = presetRange(nome); temp = { nome, ini: a, fim: z }; aplicar(); };
    return el('li', {}, b);
  }));
  function desenhar() {
    $$('.dp__presetbtn', ul).forEach(b => b.setAttribute('aria-pressed', b.dataset.p === temp.nome));
    mes.textContent = MESL[+ver.slice(5, 7) - 1].replace(/^./, c => c.toUpperCase()) + ' de ' + ver.slice(0, 4);
    const off = (dow(ver) + 6) % 7, cells = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(d => el('span', { class: 'dp__dow', 'aria-hidden': 'true', text: d }));
    for (let i = 0; i < 42; i++) {
      const d = addD(ver, i - off), a = temp.ini, b = temp.fim;
      const cls = ['dp__day', d.slice(0, 7) !== ver.slice(0, 7) && 'is-out', d === HOJE && 'is-today', b && d > a && d < b && 'in-range',
        d === a && 'is-start', (d === b || (!b && d === a)) && 'is-end'].filter(Boolean).join(' ');
      const btn = el('button', { class: cls, type: 'button', disabled: d > HOJE || d < MIN_DIA ? '' : null, 'aria-label': `${DOWL[dow(d)]}, ${dmy(d)}`, 'aria-pressed': String(d === a || d === b), text: +d.slice(8, 10) });
      btn.onclick = () => { temp = temp.fim || !temp.ini ? { nome: 'Personalizado', ini: d, fim: null } : { nome: 'Personalizado', ini: minD(d, temp.ini), fim: maxD(d, temp.ini) }; desenhar(); };
      cells.push(btn);
    }
    grid.replaceChildren(...cells);
    sel.textContent = temp.fim ? `${temp.nome}: ${dmy(temp.ini)} – ${dmy(temp.fim)}` : `Início ${dmy(temp.ini)} · escolha o fim`;
  }
  function abrir() { temp = { ...S.per }; ver = S.per.fim.slice(0, 8) + '01'; desenhar(); pop.hidden = false; trig.setAttribute('aria-expanded', 'true'); ($('[aria-pressed=true]', ul) || $('.dp__presetbtn', ul)).focus(); }
  function fechar(volta = true) { pop.hidden = true; trig.setAttribute('aria-expanded', 'false'); if (volta) trig.focus(); }
  function aplicar() { if (!temp.fim) temp.fim = temp.ini; fechar(); setPer(temp.nome, temp.ini, temp.fim); render(); }
  trig.onclick = () => pop.hidden ? abrir() : fechar();
  $$('[data-nav]', root).forEach(b => b.onclick = () => { const d = new Date(dms(ver)); d.setUTCMonth(d.getUTCMonth() + +b.dataset.nav); ver = isoDia(d.getTime()); desenhar(); });
  $('[data-act=cancel]', root).onclick = () => fechar();
  $('[data-act=apply]', root).onclick = aplicar;
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { e.stopPropagation(); fechar(); } });
  on(document, 'pointerdown', e => { if (!pop.hidden && !root.contains(alvo(e))) fechar(false); });
  return {
    sync() {
      $('.dp__preset', trig).textContent = presetNome(S.per.nome);
      const anoIni = S.per.ini.slice(0, 4) !== S.per.fim.slice(0, 4) ? '/' + S.per.ini.slice(0, 4) : '';
      $('.dp__range', trig).replaceChildren((S.per.ini === S.per.fim ? dm(S.per.ini) : `${dm(S.per.ini)}${anoIni} – ${dm(S.per.fim)}`), el('span', { class: 'dp__yr', text: '/' + S.per.fim.slice(0, 4) }));
    },
  };
})($('#dp'));

/* ===================== segmentado (kit nsSeg, com opção desabilitada) ===================== */
function seg(host, opts, atual, onPick, label) {
  host.replaceChildren(...opts.map(o => {
    const b = el('button', { class: 'seg__opt', role: 'radio', type: 'button', 'aria-checked': String(o.v === atual), tabindex: o.v === atual ? '0' : '-1', 'data-v': o.v, 'aria-disabled': o.dis ? 'true' : null, 'data-tip': o.dis || o.tip || null, 'aria-label': o.aria || null }, o.kids || o.t);
    b.addEventListener('click', () => { if (!o.dis && o.v !== atual) onPick(o.v); });
    return b;
  }));
  const bs = $$('.seg__opt', host);
  bs.forEach((b, i) => b.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
    e.preventDefault();
    for (let k = 1; k <= bs.length; k++) { const j = (i + d * k + bs.length * 4) % bs.length; if (!opts[j].dis) { onPick(opts[j].v); $(`[data-v="${opts[j].v}"]`, host)?.focus(); break; } }
  }));
}

/* ===================== filtros: moeda, loja, afiliado, etapa, testes ===================== */
function renderFiltros(linhasPer) {
  // moedas com linhas no período (e no filtro de testes), com a contagem de vendas
  const cont = {}, vendasPor = {};
  for (const r of linhasPer) { cont[r.moeda] = (cont[r.moeda] || 0); if (r.venda) cont[r.moeda]++; vendasPor[r.moeda] = 1; }
  const moedas = ['USD', 'CAD', 'AUD', 'GBP', 'BRL'].filter(m => m in vendasPor);
  seg($('#segMoeda'), moedas.map(m => ({ v: m, kids: [SIMB[m], el('span', { class: 'cnt', text: nf0.format(cont[m]) })], aria: `${m}: ${plural(cont[m], 'venda', 'vendas')}`, tip: `${plural(cont[m], 'venda', 'vendas')} em ${SIMB[m]} no período (quantidade, não valor)` })), S.moeda,
    v => { S.moeda = v; render(); $(`#segMoeda [data-v="${v}"]`)?.focus(); }, 'Moeda');
  const ms = $('#moedaSel');
  ms.replaceChildren(...moedas.map(m => el('option', { value: m, selected: m === S.moeda ? '' : null, text: `${SIMB[m]} (${nf0.format(cont[m])})` })));
  ms.value = S.moeda;
  if (!moedas.length) $('#segMoeda').replaceChildren(el('span', { class: 'filters__hint', style: 'padding:0 8px', text: 'sem pedidos' }));

  // ordem por vendas no período, na moeda (sem o próprio filtro)
  const base = linhasPer.filter(r => r.moeda === S.moeda);
  const vendaPor = (key) => { const m = new Map(); for (const r of base) { const k = key(r); m.set(k, (m.get(k) || 0) + (r.venda && inF(r) ? r.valor : 0)); } return m; };
  const vL = vendaPor(r => r.loja), vA = vendaPor(r => r.aff ?? '');
  const lojas = D.lojas.map(l => l[0]).sort((a, b) => (vL.get(b) || 0) - (vL.get(a) || 0) || LOJA_NOME[a].localeCompare(LOJA_NOME[b]));
  const menuL = $('#mLoja .menu');
  menuL.replaceChildren(...lojas.map(l => {
    const v = vL.get(l) || 0;
    const cb = el('input', { type: 'checkbox', value: l, checked: S.lojas.includes(l) ? '' : null });
    cb.addEventListener('change', () => { toggleArr(S.lojas, l); render(); focoMenu('#mLoja', l); });
    return el('label', { class: v ? null : 'is-off' }, [cb, LOJA_NOME[l], el('span', { class: 'mval', text: v ? fk1(v) : 'sem venda' })]);
  }));
  const affs = [...new Set(R.map(r => r.aff ?? ''))].sort((a, b) => (a === '') - (b === '') || (vA.get(b) || 0) - (vA.get(a) || 0) || a.localeCompare(b));
  const listA = $('#mAff .menu__list'), qA = $('#mAff .menu__q input');
  listA.replaceChildren(...affs.map(a => {
    const v = vA.get(a) || 0;
    const cb = el('input', { type: 'checkbox', value: a, checked: S.affs.includes(a) ? '' : null });
    cb.addEventListener('change', () => { toggleArr(S.affs, a); render(); focoMenu('#mAff', a); });
    return el('label', { class: v ? null : 'is-off', 'data-q': normTxt(a || 'sem afiliado') }, [cb, a || 'Sem afiliado', el('span', { class: 'mval', text: v ? fk1(v) : 'sem venda' })]);
  }));
  filtraMenuAff();
  for (const [id, arr] of [['#mLoja', S.lojas], ['#mAff', S.affs]]) { const b = $(id + ' .badge'); b.hidden = !arr.length; b.textContent = arr.length; }

  // etapas presentes
  const presentes = ['MAIN', 'UPSELL', 'DOWNSELL', 'BUMP'].filter(e => linhasTeste().some(r => r.etapa === e));
  $('#etapas').replaceChildren(...presentes.map(e => {
    const b = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(S.etapas.includes(e)), text: ETAPA[e] });
    b.onclick = () => { toggleArr(S.etapas, e); if (S.etapas.length === presentes.length) S.etapas = []; render(); $$('#etapas .chip').find(x => x.textContent === ETAPA[e])?.focus(); };
    return b;
  }));
  $('#testes').checked = S.testes;
  $('#seloTeste').hidden = !S.testes;

  // chips de filtros ativos
  const box = $('#fchips'), chips = [];
  const chip = (rot, val, rem) => {
    const x = el('button', { class: 'chip__x', type: 'button', 'aria-label': `Remover filtro ${rot} ${val}` }, icon('i-x', 'icon icon--sm'));
    x.onclick = () => { rem(); render(); ($('#fchips .chip__x') || $('#dp .dp__trigger')).focus(); };
    return el('span', { class: 'chip chip--active' }, [rot + ': ', el('b', { text: val }), x]);
  };
  S.lojas.forEach(l => chips.push(chip('Loja', LOJA_NOME[l], () => toggleArr(S.lojas, l))));
  S.affs.forEach(a => chips.push(chip('Afiliado', a || 'sem afiliado', () => toggleArr(S.affs, a))));
  S.etapas.forEach(e => chips.push(chip('Etapa', ETAPA[e], () => toggleArr(S.etapas, e))));
  S.prods.forEach(p => chips.push(chip('Produto', p, () => toggleArr(S.prods, p))));
  if (S.testes) chips.push(chip('Testes', 'incluídos', () => { S.testes = false; }));
  if (chips.length || !ehPadrao()) {
    const limpar = el('button', { class: 'btn btn--ghost btn--sm', type: 'button', text: 'Restaurar padrão', title: 'Volta para tudo o que tem, por dia, valores reais, em US$, sem filtros' });
    limpar.onclick = () => { voltarPadrao(); render(); $('#dp .dp__trigger').focus(); };
    chips.push(limpar);
  }
  box.replaceChildren(...chips);
  const nAtivos = S.lojas.length + S.affs.length + S.etapas.length + S.prods.length + (S.testes ? 1 : 0);
  $('#fxN').hidden = !nAtivos; $('#fxN').textContent = nAtivos;
}
function voltarPadrao() {
  S.moeda = MOEDA_PADRAO; S.lojas = []; S.affs = []; S.etapas = []; S.prods = []; S.testes = false; S.acum = false;
  const [a, z] = presetRange(PER_PADRAO); setPer(PER_PADRAO, a, z, { gran: GRAN_PADRAO });
}
const ehPadrao = () => S.per.nome === PER_PADRAO && S.gran === GRAN_PADRAO && S.moeda === MOEDA_PADRAO && !S.lojas.length && !S.affs.length && !S.etapas.length && !S.prods.length && !S.testes && !S.acum;
function toggleArr(arr, v) { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); }
function focoMenu(id, v) { const i = $$(id + ' input[type=checkbox]').find(x => x.value === v); if (i) i.focus(); }
function filtraMenuAff() { const q = normTxt($('#mAff .menu__q input').value.trim()); $$('#mAff .menu__list label').forEach(l => { l.hidden = !!q && !l.dataset.q.includes(q); }); }
$('#mAff .menu__q input').addEventListener('input', filtraMenuAff);
$('#moedaSel').addEventListener('change', e => { S.moeda = e.target.value; render(); $('#moedaSel').focus(); });
$('#testes').addEventListener('change', e => { S.testes = e.target.checked; render(); });
$$('#F details').forEach(d => d.addEventListener('toggle', () => { if (d.open) $$('#F details').forEach(o => o !== d && (o.open = false)); }));
on(document, 'pointerdown', e => { const t = alvo(e); if (t.closest && t.closest('#fxClose')) return; $$('details[open]').forEach(d => !d.contains(t) && (d.open = false)); });   // o Pronto fecha tudo no clique (QA-12)
on(document, 'keydown', e => { if (e.key === 'Escape') $$('details[open]').forEach(d => { d.open = false; $('summary', d).focus(); }); });
/* folha de filtros (720 e celular) */
const fxMore = $('#fxMore'), fxBtn = $('#fxBtn'), fxBd = $('#fxBackdrop');
const fxSet = on => { fxMore.classList.toggle('is-open', on); fxBd.classList.toggle('is-open', on); fxBtn.setAttribute('aria-expanded', on); if (!on) { $$('details[open]', fxMore).forEach(d => { d.open = false; }); fxBtn.focus(); } };
fxBtn.onclick = () => fxSet(!fxMore.classList.contains('is-open'));
$('#fxClose').onclick = () => fxSet(false);
fxBd.onclick = () => fxSet(false);
fxMore.addEventListener('keydown', e => { if (e.key === 'Escape' && fxMore.classList.contains('is-open') && !$('details[open]', fxMore)) fxSet(false); });
/* barra presa: sombra */
obs(new IntersectionObserver(([en]) => $('#F').classList.toggle('is-stuck', !en.isIntersecting), { threshold: 0, rootMargin: `-${TOPO}px 0px 0px 0px` })).observe($('#fSentinel'));

/* ===================== cabeçalho ===================== */
const TESTES = (() => { const t = R.filter(r => r.dia < INI_COM), m = {}; t.forEach(r => { m[r.moeda] = (m[r.moeda] || 0) + 1; }); return { n: t.length, m, ini: t.reduce((x, r) => r.dia < x ? r.dia : x, INI_COM) }; })();
function renderCarimbo() {
  const hBRT = Date.now() - 3 * 36e5, idade = (hBRT - LEIT_MS) / 36e5;
  const velho = idade > 2;
  const idadeTxt = idade >= 48 ? `dado de há ${nf0.format(Math.floor(idade / 24))} dias` : `dado de há ${nf0.format(Math.floor(idade))} h`;
  const tTxt = TESTES.n ? (S.testes ? `com os ${nf0.format(TESTES.n)} pedidos de teste` : `sem os ${nf0.format(TESTES.n)} pedidos de teste`) : '';
  const tDet = TESTES.n ? ` Pedidos de teste: ${nf0.format(TESTES.n)} de ${dm(TESTES.ini)} a ${dm(addD(INI_COM, -1))} (${Object.entries(TESTES.m).map(([m, n]) => `${nf0.format(n)} em ${SIMB[m] || m}`).join(', ')}); ${S.testes ? 'estão incluídos agora (filtro "Incluir testes")' : 'ficam fora de todos os números'}.` : '';
  const det = `Fonte: API de pedidos da Paggins, publicada pelo time de dados (dados_oficiais.dq_paggins_vendas${PUB ? `, publicação ${PUB.id}` : ''}). "Dados de" = hora da publicação; último pedido lido: ${ULT_MS != null ? dmy(isoDia(ULT_MS)) + ' ' + new Date(ULT_MS).toISOString().slice(11, 16) : '—'}. Relógio e dia de Brasília.${tDet}`;
  const mk = () => el('div', { class: 'ph__stampbox' }, [
    el('span', { class: 'stamp' + (velho ? ' stamp--stale' : '') }, [el('span', { class: 'stamp__dot', 'aria-hidden': 'true' }),
      velho ? icon('i-clock', 'icon icon--sm') : null,
      el('span', {}, ['Dados de ', el('b', { class: 'tnum', text: new Date(LEIT_MS).toISOString().slice(11, 16) }), ` · ${dmy(HOJE)} (BRT)` + (PUB ? ` · publicação ${PUB.id}` : '') + (velho ? ` · ${idadeTxt}` : '')])]),
    el('span', { class: 'ph__source' }, [el('span', { class: 'ph__srctxt', title: det, text: 'Fonte: API de pedidos da Paggins' + (TESTES.n ? (S.testes ? ' · com testes' : ' · sem testes') : '') }), info(det)]),
  ]);
  $('#stampTop').replaceChildren(mk()); $('#stampFoot').replaceChildren(mk());
  const tm = Object.entries(TESTES.m).map(([m, n]) => `${nf0.format(n)} em ${SIMB[m] || m}`).join(' e ');
  $('#infoFiltros').dataset.tip = `Moedas: cada moeda aparece separada, sem câmbio; o número ao lado de cada uma é a quantidade de vendas no período (não o valor). Testes: pedidos antes de ${dmy(INI_COM)}${tm ? ` (${tm})` : ''}; desligado, ficam fora de todos os números. Ligado, a comparação com o período anterior fica desligada.`;
}
/* idade das vendas do período (o reembolso ainda vai chegar): sem M7 para a Paggins, só avisamos */
function idadeVendas(rows) {
  let mn = Infinity, mx = -1;
  for (const r of rows) if (r.venda && inF(r)) { const d = diffD(r.dia, HOJE); if (d < mn) mn = d; if (d > mx) mx = d; }
  if (mx < 0) return null;
  const imaturo = mn < 60;
  const txt = mx >= 60 ? 'parte das vendas tem menos de 60 dias' : mn === mx ? `vendas com ${plural(mn, 'dia', 'dias')}` : `vendas com ${nf0.format(mn)} a ${nf0.format(mx)} dias`;
  return { imaturo, txt };
}
const etapasTxt = () => S.etapas.map(e => ETAPA[e]).join(' + ');
/* "1 em cada 3", "2 em cada 3": fração simples que bate com o % (QA-07) */
function fracTxt(p) {
  if (p >= 0.995) return null;
  if (p <= 0.5) return [1, Math.round(1 / p)];
  let best = null;
  for (let d = 2; d <= 10; d++) { const n = Math.round(p * d); if (n > 0 && n < d) { const e = Math.abs(n / d - p); if (!best || e < best.e - 1e-9) best = { n, d, e }; } }
  return [best.n, best.d];
}
function renderConclusao(a, ctx) {
  const p = $('#concl'), per = perFrase(S.per.ini, S.per.fim), kids = [];
  if (!a.V) { kids.push(`Nenhuma venda em ${sym()} ${per}.`); p.replaceChildren(...kids); return; }
  const b = t => el('b', { text: t });
  if (!recMedido()) {
    kids.push(`${etapasTxt()} somou `, b(fm0(a.V)), ` ${per} (`, b(fm(a.aov)), ' por frontend pago); o CPA é pago no frontend, por isso aqui não há L0 nem líquido do funil.');
    p.replaceChildren(...kids); return;
  }
  const aviso = avisoFrontend();
  kids.push(b(fm0(a.V)), ` vendidos ${per}; `);
  const depois = ' depois de CPA, Taxas Paggins e reembolso (antes do produto e do frete).';
  const quem = aviso ? 'o líquido do frontend ' : 'o líquido ';
  if (a.SOB >= 0) kids.push('sobram ', b(pct(a.pSob)), depois);
  else kids.push(quem, el('span', { class: 'neg-txt', text: ctx.emAndamento ? 'está no vermelho até agora' : 'fica no vermelho' }), ' (', el('b', { class: 'neg-txt', text: `${fm0(a.SOB)}, ${pct(a.pSob)}` }), ')' + depois);
  if (aviso) kids.push(' ', el('span', { class: 'warn-txt' }, aviso));
  const alertas = [];
  const eq = a.aovEq;
  // só frontend: o AOV é do frontend e o L0 é da sessão; não se comparam
  if (!aviso && eq != null && a.aov != null && a.aov < eq) alertas.push(['O AOV (', b(fm(a.aov)), ') está abaixo do L0 (', b(fm(eq)), ').']);
  if (ctx.affPior) {
    const m = ctx.affPior.motivo;
    alertas.push([b(ctx.affPior.k), ` vende abaixo do custo (líquido ${fm0(ctx.affPior.a.SOB)})`, ...(m ? [': ', el('span', { title: m.title, text: m.txt })] : []), '.']);
  }
  if (!aviso && ctx.hoje && ctx.hoje.V !== a.V && ctx.hoje.aovEq != null && ctx.hoje.aov != null && ctx.hoje.aov < ctx.hoje.aovEq && S.per.ini !== S.per.fim)
    alertas.push(['Hoje, até agora, o AOV (', b(fm(ctx.hoje.aov)), ') está abaixo do L0 (', b(fm(ctx.hoje.aovEq)), ').']);
  if (a.pctRec != null && a.pctRec >= 0.25) {
    const f = fracTxt(a.pctRec);
    if (!f) alertas.push([b('Todas'), ` as tentativas de pagamento no frontend foram recusadas (${pct(a.pctRec)}).`]);
    else alertas.push([b(`${f[0]} em cada ${f[1]}`), ` tentativas de pagamento no frontend ${f[0] === 1 ? 'é recusada' : 'são recusadas'} (${pct(a.pctRec)}).`]);
  }
  alertas.slice(0, 2).forEach(x => kids.push(' ', ...x));
  p.replaceChildren(...kids);
}
/* ===================== KPIs ===================== */
function spark(vals, parcial) {
  const pts = vals.map((v, i) => [i, v]).filter(p => p[1] != null && isFinite(p[1]));
  if (pts.length < 7) return null;   // menos de 7 pontos não mostra tendência
  const svg = el('svg:svg', { class: 'spark', 'aria-hidden': 'true' });
  const W = 48, H = 18, pd = 3, n = vals.length;
  const ys = pts.map(p => p[1]), mn = Math.min(...ys), mx = Math.max(...ys), rg = mx - mn || 1;
  const xy = pts.map(([i, v]) => [pd + i * (W - 2 * pd) / Math.max(1, n - 1), pd + (H - 2 * pd) * (1 - (v - mn) / rg)]);
  const path = q => q.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const lastIsParcial = parcial && pts.at(-1)[0] === n - 1;
  const firme = lastIsParcial ? xy.slice(0, -1) : xy;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none');
  svg.append(el('svg:path', { class: 'spark__area', d: path(firme) + `L${firme.at(-1)[0]} ${H}L${firme[0][0]} ${H}Z` }),
    el('svg:path', { class: 'spark__line', d: path(firme), 'vector-effect': 'non-scaling-stroke' }));
  if (lastIsParcial) svg.append(el('svg:path', { class: 'spark__line spark__line--parcial', d: path(xy.slice(-2)), 'vector-effect': 'non-scaling-stroke' }));
  svg.append(el('svg:circle', { class: 'spark__dot' + (lastIsParcial ? ' spark__dot--parcial' : ''), cx: xy.at(-1)[0], cy: xy.at(-1)[1], r: 3 }));
  return svg;
}
function delta(k, vsTxt, temBase) {
  if (!temBase) return [];   // sem base: o aviso aparece uma vez só, acima da faixa
  if (k.d == null || !isFinite(k.d)) return [el('span', { class: 'kpi__vs', text: '— ' + vsTxt })];
  const dir = Math.abs(k.d) < (k.flatTol || 1e-9) ? 'flat' : k.d > 0 ? 'up' : 'down';   // abaixo de 0,05 p.p. é estável (QA-25)
  const word = dir === 'up' ? 'subiu' : dir === 'down' ? 'caiu' : 'estável';
  const judg = k.good === 'none' || dir === 'flat' ? '' : k.good === 'warn' ? (dir === 'up' ? ' (atenção)' : ' (bom)') : dir === k.good ? ' (bom)' : ' (ruim)';
  const txt = (dir === 'flat' ? '' : k.d > 0 ? '+' : MINUS) + (k.fmtD ? k.fmtD(dir === 'flat' ? 0 : Math.abs(k.d)) : nf1.format(Math.abs(k.d) * 100) + '%');
  return [el('span', { class: 'delta', 'data-dir': dir, 'data-good': k.good }, [icon(dir === 'up' ? 'i-up' : dir === 'down' ? 'i-down' : 'i-flat'),
    el('span', { 'aria-hidden': 'true', text: txt }), el('span', { class: 'sr-only', text: `${word} ${txt} contra ${vsTxt.replace(/^vs /, '')}${judg}` })]),
  el('span', { class: 'kpi__vs', 'aria-hidden': 'true', text: vsTxt, title: vsTxt })];
}
const rel = (a, b) => b ? (a - b) / Math.abs(b) : null;
const LS2 = (longo, curto) => [el('span', { class: 'ctx-l' }, longo), el('span', { class: 'ctx-s' }, curto)];
function renderKpis(a, p, base, prev, porDia, idade) {
  const temBase = base.ok;
  const ate = prev.cut != null ? ' até ' + new Date(prev.cut).toISOString().slice(11, 16) : '';
  const vsTxt = 'vs ' + perTxt(prev.ini, prev.fim);   // curto no cartão; o horário do corte vai na linha de cima (QA-08)
  const med = recMedido(), aviso = med ? avisoFrontend() : null;
  const s = f => porDia.map(f);
  const absD = n => nf0.format(n);
  const ppD = v => nf1.format(v * 100) + ' p.p.';
  const eqNode = () => {
    if (!med) return a.aovSes ? el('span', { title: `AOV da sessão ${fm(a.aovSes)}`, text: `${pct(a.V / a.Va)} do AOV da sessão` }) : 'o CPA é pago no frontend';
    if (a.aovEq == null) return a.FP ? 'sem CPA: sem L0' : 'sem frontend pago';
    if (aviso) return el('span', { class: 'muted-txt', title: 'O L0 é da sessão inteira (frontend + upsell + downsell); não se compara com o AOV só do frontend.' }, 'L0 da sessão ' + nf2.format(a.aovEq / 100));
    const acima = a.aov != null && a.aov >= a.aovEq;
    return el('span', {}, ['L0 ' + nf2.format(a.aovEq / 100) + ' ', el('span', { class: 'kpi__eq ' + (acima ? 'eq-acima' : 'neg-txt') }, [icon(acima ? 'i-up' : 'i-down'), acima ? 'acima' : 'abaixo'])]);
  };
  const ppTx = temBase && a.pTx != null && p.pTx != null ? a.pTx - p.pTx : null;
  const ofertasRec = base.ofertas;
  const trocaSinal = p.SOB && a.SOB && Math.sign(a.SOB) !== Math.sign(p.SOB);   // % sobre base de outro sinal não tem leitura: mostra a diferença em dinheiro (QA-25)
  const liqCtx = [];
  if (a.V) liqCtx.push(el('span', { class: 'kpi__pct', text: `${pct(a.pSob)} · ` }), idade && idade.imaturo ? el('span', { class: 'warn-txt kpi__warn' }, [icon('i-alert', 'icon icon--sm'), 'reembolso imaturo']) : `${pct(a.pSob)} das vendas`);
  if (aviso) liqCtx.push(el('span', { class: 'kpi__aviso warn-txt' }, [el('span', { class: 'av-l' }, aviso), el('span', { class: 'av-s' }, [icon('i-alert', 'icon icon--sm'), 'só do frontend'])]));
  const K = [
    { g: 0, label: 'Pedidos', val: nf0.format(a.n), raw: a.n,
      ctxNode: med ? LS2(`${plural(a.fr, 'frontend', 'frontends')} · ${nf0.format(a.FP)} ${a.FP === 1 ? 'pago' : 'pagos'}`, plural(a.FP, 'frontend pago', 'frontends pagos')) : LS2(`${nf0.format(a.n)} ofertas · de ${plural(a.FP, 'sessão paga', 'sessões pagas')}`, `de ${plural(a.FP, 'sessão paga', 'sessões pagas')}`),
      d: rel(a.n, p.n), good: 'up', sp: s(x => x.n),
      tip: `Todos os pedidos criados no período, em todos os status e etapas${ofertasRec ? `, inclusive ${plural(ofertasRec, 'oferta de upsell/downsell recusada', 'ofertas de upsell/downsell recusadas')} pelo cliente` : ''}. Frontends pagos = sessões pagas.` },
    { g: 0, label: 'Vendas', unit: sym(), val: a.V >= 1e8 ? fk(a.V) : nf0.format(a.V / 100), title: fm(a.V), raw: a.V, ctx: `${plural(a.itens, 'item vendido', 'itens vendidos')}`, d: rel(a.V, p.V), good: 'up', hero: true, sp: s(x => x.V),
      tip: 'Soma dos itens que contam como venda (pagos e com reembolso solicitado). Pendentes e recusados ficam fora.' },
    { g: 0, label: !med ? 'Contribuição por frontend pago' : aviso ? 'AOV do frontend' : 'AOV', unit: a.aov == null ? null : sym(), val: a.aov == null ? '—' : nf2.format(a.aov / 100), raw: a.aov, title: a.aov == null ? null : fm(a.aov),
      ctxNode: eqNode(), d: a.aov != null && p.aov ? rel(a.aov, p.aov) : null, good: 'up', sp: s(x => x.aov),
      tip: !med ? `Vendas de ${etapasTxt()} ÷ frontends pagos: quanto essas etapas somam, em média, a cada frontend pago. O CPA é pago no frontend, por isso o L0 não se aplica aqui.`
        : aviso ? `Com ${['UPSELL', 'DOWNSELL'].filter(e => !S.etapas.includes(e)).map(e => ETAPA[e].toLowerCase()).join(' e ')} fora do filtro, este AOV é só do que está no filtro: vendas de ${etapasTxt()} ÷ frontends pagos. O L0 (${fm(a.aovEq)}) é o da sessão inteira e não se compara com ele; para ver o AOV da sessão, inclua Upsell e Downsell.`
        : 'AOV por sessão paga (frontend + upsell + downsell) = vendas ÷ frontends pagos. L0 (lucro zero) = AOV mínimo para não perder dinheiro, com o reembolso visto até agora; reembolso ainda imaturo. Antes do produto e do frete.' },
    { g: 1, label: 'Pendentes', val: nf0.format(a.PEND), raw: a.PEND, ctxNode: LS2(`${fm0(a.PENDv)} em aberto`, fm0(a.PENDv)), d: a.PEND - p.PEND, fmtD: absD, good: 'warn', sp: s(x => x.PEND), link: 'pend',
      tip: 'Pedidos aguardando pagamento. Ficam fora das somas; podem virar venda.' },
    med && { g: 1, label: 'Recusados', val: nf0.format(a.REC), raw: a.REC, ctxNode: LS2(`${fm0(a.RECv)} no cartão`, fm0(a.RECv)), d: a.REC - p.REC, fmtD: absD, good: 'down', sp: s(x => x.REC), link: 'rec',
      tip: 'Tentativas de pagamento recusadas no frontend. Cada tentativa conta: o mesmo cliente pode tentar de novo e pagar.' },
    med && { g: 1, label: '% Recusados', val: pct(a.pctRec), raw: a.pctRec, ctxNode: LS2('das tentativas no frontend', 'das tentativas'), d: a.pctRec != null && p.pctRec != null ? a.pctRec - p.pctRec : null,
      fmtD: ppD, flatTol: 0.0005, good: 'down', sp: s(x => x.pctRec),
      tip: '% Recusados = tentativas recusadas no frontend ÷ (frontends pagos + recusados). Oferta de upsell/downsell recusada pelo cliente não é recusa de pagamento.' },
    { g: 2, label: 'Reembolso', unit: sym(), val: nf0.format(a.RE / 100), title: fm(a.RE), raw: a.RE, red: a.RE > 0,
      ctxNode: el('span', {}, [...(a.V ? LS2(`${pct(a.pDev)} · ${plural(a.REn, 'item', 'itens')}`, pct(a.pDev)) : []), a.EP ? el('span', { class: 'pill pill--warnline pill--xs', title: `${plural(a.EP, 'reembolso solicitado', 'reembolsos solicitados')}: ${fm(a.EPv)}` }, `${nf0.format(a.EP)} solicitado${a.EP > 1 ? 's' : ''}`) : null]),
      d: rel(a.RE, p.RE), good: 'down', sp: s(x => x.RE), link: 'reemb',
      tip: `Valor reembolsado das vendas do período. A API não manda a data do reembolso: ele entra no dia da venda, e dias recentes ainda vão receber reembolsos.${a.EP ? ` ${plural(a.EP, 'reembolso solicitado', 'reembolsos solicitados')} (${fm(a.EPv)}) ainda conta${a.EP > 1 ? 'm' : ''} como venda.` : ''}` },
    { g: 2, label: 'Taxas Paggins', unit: sym(), val: nf0.format(a.TX / 100), title: fm(a.TX), raw: a.TX, ctx: a.V ? `${pct(a.pTx)} das vendas` : '', d: ppTx, fmtD: ppD, flatTol: 0.0005, good: ppTx != null && ppTx > 0.005 ? 'down' : 'none', sp: s(x => x.TX),
      tip: 'Taxas cobradas pela Paggins (plataforma, retenção e extra), só de pedidos pagos. Não confundir com as taxas de alerta e de disputa. A variação é da taxa efetiva, em pontos percentuais.' },
    med && { g: 2, label: 'Líquido', unit: sym(), val: nf0.format(Math.abs(a.SOB) / 100), negSign: a.SOB < 0, title: fm(a.SOB), raw: a.SOB, red: a.SOB < 0,
      ctxNode: el('span', {}, liqCtx),
      d: trocaSinal ? a.SOB - p.SOB : rel(a.SOB, p.SOB), fmtD: trocaSinal ? (v => sym() + ' ' + nf0.format(v / 100)) : null, good: 'up', sp: s(x => x.SOB),
      tip: `Líquido = Vendas − Reembolso − CPA − Taxas Paggins, antes do produto e do frete${a.V ? ` (${pct(a.pSob)} das vendas)` : ''}. Mesma conta que o painel de dataquality chama de Líquido.${aviso ? ' ' + aviso : ''}${idade && idade.imaturo ? ` Reembolso ainda imaturo: ${idade.txt}; o líquido tende a cair. Sem previsão (a Paggins ainda não tem M7).` : ''}${trocaSinal ? ' A variação está em dinheiro porque o líquido trocou de sinal.' : ''}` },
  ].filter(Boolean);
  const parcial = S.per.fim === HOJE;
  const grupos = [['Volume', []], ['Pagamento', []], ['Saídas', []]];
  K.forEach((k, i) => {
    const val = el('p', { class: 'kpi__value' + (k.red ? ' is-neg' : ''), title: k.title || null, 'data-raw': k.raw == null ? '' : String(k.raw) });
    if (k.negSign) val.append(MINUS);   // sinal antes da moeda: −US$ 1.182 (QA-15)
    if (k.unit) val.append(el('span', { class: 'kpi__unit', text: k.unit }));
    val.append(k.val === '—' ? el('span', { class: 'na', text: '—' }) : k.val);
    const sp = spark(k.sp, parcial);
    const lab = k.link
      ? el('button', { class: 'kpi__label kpi__labelbtn', type: 'button', title: `Ver ${k.label.toLowerCase()} no tabelão`, 'aria-label': `${k.label}: ver no tabelão`, text: k.label })
      : el('span', { class: 'kpi__label', text: k.label, title: k.label });
    const foot = delta(k, vsTxt, temBase);
    const card = el('article', { class: 'kpi' + (k.hero ? ' kpi--hero' : '') + (k.link ? ' kpi--link' : ''), 'data-k': k.label, 'aria-label': k.label }, [
      el('div', { class: 'kpi__top' }, [lab, k.tip ? info(k.tip) : null, sp]),
      val,
      el('div', { class: 'kpi__foot kpi__foot--ctx' }, [el('span', { class: 'kpi__ctx' }, [].concat(k.ctxNode || k.ctx))]),
      foot.length ? el('div', { class: 'kpi__foot kpi__foot--d' }, foot) : null,
    ]);
    if (k.link) card.addEventListener('click', e => { if (e.target.closest('.info')) return; S.tb.st = k.link; renderTabela(); $('#T').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    grupos[k.g][1].push(card);
  });
  // grade: 3 grupos lado a lado (≥ 1320 px), com o rótulo de cada grupo por cima
  const tam = grupos.map(g => g[1].length), cols = [];
  tam.forEach((n, gi) => { if (gi) cols.push('0px'); cols.push(`repeat(${n}, minmax(0,1fr))`); });
  const grid = $('#kgrid');
  grid.style.setProperty('--kcols', cols.join(' '));
  let c = 1;
  grupos.forEach(([, cards], gi) => { cards.forEach((card, j) => { card.style.setProperty('--kc', String(c + j)); }); grupos[gi].push(c); c += cards.length + 1; });
  grid.classList.toggle('kgrid--odd', K.length % 2 === 1);
  grid.replaceChildren(...grupos.map(([nome, cards, ini]) => el('div', { class: 'kg', role: 'group', 'aria-label': nome }, [el('div', { class: 'kg__label', style: `--kc:${ini};--kn:${cards.length}`, text: nome }), ...cards])));
  // linha única acima dos cartões: outras moedas, aviso do frontend e a referência da comparação
  const outras = base.moedas.filter(([m]) => m !== S.moeda);
  const left = outras.length ? el('span', { class: 'knote__moedas' }, ['Também no período: ', ...outras.flatMap(([m, n], i) => {
    const bt = el('button', { class: 'linkbtn', type: 'button', text: `${SIMB[m] || m} ${plural(n, 'venda', 'vendas')}`, 'aria-label': `Ver ${m}: ${plural(n, 'venda', 'vendas')}` });
    bt.onclick = () => { S.moeda = m; render(); };
    return i ? [' · ', bt] : [bt];
  })]) : null;
  const av = aviso ? el('span', { class: 'knote__av warn-txt' }, [icon('i-alert', 'icon icon--sm'), aviso]) : null;
  const right = el('span', { class: 'knote__cmp', text: temBase ? `Variações contra ${perTxt(prev.ini, prev.fim)}${ate}${ate ? ' (mesmo horário)' : ''}` : base.motivo });
  $('#knote').replaceChildren(...[left, av, right].filter(Boolean));   // sem "null" (QA-06)
  $('#knote').hidden = false;
}

/* ===================== faixa R: para onde vai cada dólar ===================== */
function renderR(a, idade) {
  const med = recMedido(), aviso = med ? avisoFrontend() : null;
  const titulo = el('h3', { id: 'rTitle' }, ['Para onde vai', info('Cada parte em US$ por frontend pago (o mesmo AOV da esquerda) e, ao lado, em % das vendas. Líquido = Vendas − Reembolso − CPA − Taxas Paggins, antes do custo do produto e do frete. Premissa a confirmar: CPA e Taxas Paggins não voltam quando há reembolso.')]);
  if (!a.V || !a.FP) { $('#R').replaceChildren(el('div', { class: 'rhead' }, [titulo]), el('p', { class: 'rnote' }, a.V ? 'Sem frontends pagos neste recorte: sem base por frontend.' : 'Sem vendas neste recorte: nada a dividir.')); return; }   // QA-31
  const nomeL = med ? 'Líquido' : 'Contribuição líquida';
  // US$ por frontend pago, arredondados para fechar no AOV ao centavo
  const { cpa: pc, tx: pt, re: pr, liq: pl, aov } = calc.destino(a);
  const custos = pc + pt + pr, escala = Math.max(aov, custos);
  const seg = (c, v) => el('i', { class: c, style: `flex:${Math.max(0, v)} 1 0` });
  const bar = el('div', { class: 'rbar', role: 'img', 'aria-label': `CPA ${fm(pc)}, Taxas Paggins ${fm(pt)}, Reembolso ${fm(pr)}, ${nomeL} ${fm(pl)} por frontend pago; AOV ${fm(aov)}` },
    [['s-cpa', pc], ['s-tx', pt], ['s-re', pr], ['s-sobra', Math.max(0, pl)]].filter(p => p[1] > 0).map(p => seg(p[0], p[1])).concat(escala > aov ? [seg('s-falta', escala - aov)] : []));
  const k = c => el('span', { class: 'k ' + c + (c === 's-sobra' && pl < 0 ? ' is-neg' : ''), 'aria-hidden': 'true' });
  const nota = !med ? ' (Vendas − Taxas Paggins − Reembolso destas etapas; sem CPA: o CPA é pago no frontend)'
    : pl < 0 ? (aviso ? ' (só o frontend: o CPA inteiro fica aqui, e o upsell e o downsell que ele trouxe estão fora do filtro)' : ' (CPA, Taxas Paggins e reembolso maiores que as vendas)') : '';
  const linha = (cls, c, nome, v, p, extra) => el('li', { class: cls || null }, [k(c), el('span', { class: 'rl-nome' }, [nome, extra || null]), el('b', { class: 'rl-v tnum', text: fm(v) }), el('span', { class: 'rl-p tnum', text: pct(p) })]);
  const leg = el('ul', { class: 'rleg rleg--fe', id: 'rleg' }, [
    linha(null, 's-cpa', 'CPA', pc, a.pCpa, med ? null : el('span', { class: 'muted-txt', text: ' (sem CPA: pago no frontend)' })),
    linha(null, 's-tx', 'Taxas Paggins', pt, a.pTx),
    linha(null, 's-re', 'Reembolso', pr, a.pDev),
    linha('lead' + (pl < 0 ? ' is-neg' : '') + (med ? '' : ' is-contrib'), 's-sobra', nomeL, pl, a.pSob, nota ? el('span', { class: 'rl-nota', text: nota }) : null),
    el('li', { class: 'rleg__tot' }, [el('span', { class: 'k', 'aria-hidden': 'true' }), el('span', { class: 'rl-nome', text: '= AOV' }), el('b', { class: 'rl-v tnum eco-soma__tot', text: fm(aov) }), el('span', { class: 'rl-p tnum', text: '100%' })]),
  ]);
  const l0 = med && a.aovEq != null ? el('p', { class: 'rl0' }, [el('span', { class: 'rl0__k', 'aria-hidden': 'true' }), 'L0 (lucro zero) ', el('b', { class: 'tnum', text: fm(a.aovEq) }), ` · o AOV está ${fm(Math.abs(aov - a.aovEq))} ${aov >= a.aovEq ? 'acima' : 'abaixo'}`]) : null;
  $('#R').replaceChildren(
    el('div', { class: 'rhead' }, [titulo, el('span', { class: 'rmeta tnum', text: `${sym()} por frontend pago · % das vendas` })]),
    bar, leg, l0,
    el('p', { class: 'rnote' }, [
      el('span', { class: 'rleg__cb' }, [el('span', { class: 'k s-cb', 'aria-hidden': 'true' }), 'Chargeback: aguardando (a API não manda, só o webhook)']),
      idade && idade.imaturo ? el('span', { class: 'tag tag--warn' }, [icon('i-alert', 'icon icon--sm'), `reembolso ainda imaturo: ${idade.txt}`]) : null,
      el('span', { class: 'tag' }, 'premissa'), 'Antes do produto e do frete. CPA e Taxas Paggins não voltam no reembolso (a confirmar). Só pedidos pagos.']));
}

/* ===================== gráficos de evolução: 1) aprovadas × reprovadas + % aprovação; 2) AOV + L0 e take rate ===================== */
function botaoVolta() {
  if (!S.volta) return null;
  const b = el('button', { class: 'btn btn--ghost btn--sm voltar', type: 'button' }, [icon('i-back'), `voltar para ${perTxt(S.volta.per.ini, S.volta.per.fim)}`]);
  b.onclick = () => { const v = S.volta; setPer(v.per.nome, v.per.ini, v.per.fim, { gran: v.gran }); S.granManual = v.granManual; render(); };
  return b;
}
function niceStep(range, n) {
  const raw = range / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}
function buckets(rows) {
  const g = S.gran, { ini, fim } = S.per, list = [];
  if (g === 'hora') {
    for (let d = ini; d <= fim; d = addD(d, 1)) for (let h = 0; h < 24; h++) {
      if (d === HOJE && h > LEIT_H) break;
      list.push({ key: d + 'T' + pad(h), x: h === 0 ? dm(d) : h + 'h', strong: h === 0, h, t: `${DOWL[dow(d)]}, ${dm(d)} ${h}h–${h + 1}h`, parcial: d === HOJE && h === LEIT_H, zoom: null });
    }
  } else if (g === 'dia') {
    for (let d = ini; d <= fim; d = addD(d, 1)) list.push({ key: d, x: dm(d), x2: DOW[dow(d)], t: `${DOWL[dow(d)]}, ${dmy(d)}`, parcial: d === HOJE, zoom: { ini: d, fim: d, gran: 'hora', txt: dm(d) } });
  } else if (g === 'semana') {
    for (let m = segIni(ini); m <= fim; m = addD(m, 7)) {
      const lab = semLabel(m);
      list.push({ key: m, x: lab, t: 'Semana ' + lab, parcial: m === segIni(HOJE), zoom: { ini: maxD(m, MIN_DIA), fim: minD(addD(m, 6), HOJE), gran: 'dia', txt: 'semana ' + lab } });
    }
  } else {
    for (let ym = ini.slice(0, 7); ym <= fim.slice(0, 7);) {
      const y = +ym.slice(0, 4), mo = +ym.slice(5, 7), last = isoDia(Date.UTC(y, mo, 0));
      list.push({ key: ym, x: mesLabel(ym), t: MESL[mo - 1] + '/' + y, parcial: ym === HOJE.slice(0, 7), zoom: { ini: maxD(ym + '-01', MIN_DIA), fim: minD(last, HOJE), gran: 'dia', txt: mesLabel(ym) } });
      ym = mo === 12 ? (y + 1) + '-01' : y + '-' + pad(mo + 1);
    }
  }
  const key = { hora: r => r.dia + 'T' + pad(r.hora), dia: r => r.dia, semana: r => segIni(r.dia), mes: r => r.dia.slice(0, 7) }[g];
  const map = new Map(list.map(b => [b.key, nova()]));
  for (const r of rows) { const a = map.get(key(r)); if (a) soma(a, r); }
  list.forEach(b => { b.a = fin(map.get(b.key)); if (!b.a.n) b.zoom = null; });   // barra vazia não aproxima (QA-10)
  return list;
}
// Acumulado: Hora soma do início do dia (zera à 0h); Dia soma do início do mês (zera no dia 1º); Semana e Mês somam
// desde o início do período. A primeira barra é a do período escolhido (não busca o que ficou antes dele).
const ZERA = { hora: (a, b) => a.slice(0, 10) !== b.slice(0, 10), dia: (a, b) => a.slice(0, 7) !== b.slice(0, 7), semana: () => false, mes: () => false };
const ACUM_TXT = { hora: 'acumulado no dia', dia: 'acumulado no mês', semana: 'acumulado no período', mes: 'acumulado no período' };
const ACUM_TIP = { hora: 'Cada hora soma desde a 0h do dia', dia: 'Cada dia soma desde o dia 1º do mês (ou o início do período)', semana: 'Cada semana soma desde o início do período', mes: 'Cada mês soma desde o início do período' };
function acumularBuckets(bs) {
  const z = ZERA[S.gran], as = calc.acumular(bs.map(b => b.a), bs.map(b => b.key), z);
  let ini = null;
  return bs.map((b, i) => {
    if (!i || z(bs[i - 1].key, b.key)) ini = b;
    const desde = S.gran === 'hora' ? ini.h + 'h' : S.gran === 'dia' ? dm(ini.key) : S.gran === 'semana' ? semLabel(ini.key) : mesLabel(ini.key);
    return { ...b, a: as[i], t: b.t + ' · acumulado desde ' + desde };
  });
}
/* --- gráfico genérico: eixo X por período, interação comum (dica, setas, clique aproxima, dica presa no celular) --- */
function nsChart(host, cfg) {
  const plot = el('div', { class: 'combo__plot', tabindex: '0', role: 'group', 'aria-roledescription': 'gráfico', 'aria-label': cfg.aria + ' Use as setas para percorrer; Enter aproxima.' });
  const svg = el('svg:svg', { 'aria-hidden': 'true' });
  const tip = el('div', { class: 'tip', hidden: '' });
  const live = el('div', { class: 'sr-only', 'aria-live': 'polite' });
  plot.append(svg); host.replaceChildren(plot, tip, live);
  let data = [], ctx = {}, idx = -1, geo = null, lastPtr = 'mouse', dock = false, onZoom = null;
  function draw() {
    const W = plot.clientWidth, H = plot.clientHeight;
    if (!W || !H) return;
    const doisRot = S.gran === 'dia';
    const m = { l: 56, r: 46, t: 24, b: doisRot ? 34 : 22 };
    const n = Math.max(1, data.length), step = (W - m.l - m.r) / n;
    geo = { m, W, H, step, cx: i => m.l + step * (i + 0.5), y0: H - m.b };
    const g = [el('svg:defs', {}, [
      el('svg:pattern', { id: cfg.id + 'Hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, el('svg:rect', { class: 'c-hatch-l', width: 3, height: 6 })),
      el('svg:pattern', { id: cfg.id + 'Pend', width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, el('svg:rect', { class: 'c-pend-l', width: 2, height: 5 }))])];
    cfg.desenhar(g, data, geo, ctx, idx);
    eixoX(g, geo, doisRot);
    if (idx >= 0 && data[idx]) g.push(el('svg:line', { class: 'c-cross', x1: Math.round(geo.cx(idx)) + .5, x2: Math.round(geo.cx(idx)) + .5, y1: m.t, y2: geo.y0 }));
    svg.replaceChildren(el('svg:g', { class: 'c-plot' + (idx >= 0 ? ' has-focus' : '') }, g));
  }
  function eixoX(g, geo, doisRot) {
    const { H, step, cx } = geo, last = data.length - 1;
    if (S.gran === 'hora') {
      const ev = [1, 2, 3, 4, 6, 12, 24].find(e => step * e >= 34) || 24;
      data.forEach((d, i) => { if (d.h % ev) return; if (d.h === 0 && step * 24 < 40 && i % Math.ceil(40 / (step * 24))) return;
        g.push(el('svg:text', { class: 'c-tick' + (d.strong ? ' c-tick--strong' : ''), x: cx(i), y: H - 6, 'text-anchor': 'middle', text: d.x })); });
    } else {
      const minW = { dia: 42, semana: 78, mes: 44 }[S.gran], every = Math.max(1, Math.ceil(minW / step));
      data.forEach((d, i) => {
        if ((last - i) % every) return;
        g.push(el('svg:text', { class: 'c-tick', x: cx(i), y: H - (doisRot ? 19 : 6), 'text-anchor': 'middle', text: d.x }));
        if (doisRot && d.x2) g.push(el('svg:text', { class: 'c-tick', x: cx(i), y: H - 5, 'text-anchor': 'middle', text: d.x2 }));
      });
    }
  }
  function show(i, porToque) {
    if (!data.length) return;
    idx = Math.max(0, Math.min(data.length - 1, i)); draw();
    const d = data[idx];
    dock = plot.clientWidth < 520 || !!porToque;   // booleano: toggle(…, undefined) alternava a classe (QA-03)
    tip.classList.toggle('tip--dock', dock);
    const kids = [el('div', { class: 'tip__t' }, [d.t, d.parcial ? el('span', { class: 'tip__badge', text: 'parcial' }) : null]), ...cfg.dica(d, ctx)];
    if (d.zoom) {
      if (dock) { const b = el('button', { class: 'btn btn--sm', type: 'button' }, [icon('i-search'), `Aproximar ${d.zoom.txt}`]); b.onclick = () => onZoom(d); kids.push(b); }
      else kids.push(el('div', { class: 'tip__hint', text: `Clique para aproximar (${S.gran === 'dia' ? 'por hora' : 'por dia'})` }));
    }
    tip.replaceChildren(...kids.filter(Boolean)); tip.hidden = false;
    if (!dock) {
      const x = geo.cx(idx), tw = tip.offsetWidth, left = x + 14 + tw > geo.W ? x - 14 - tw : x + 14;
      tip.style.left = Math.max(0, left) + 'px'; tip.style.top = (geo.m.t + 4) + 'px';
    } else { tip.style.left = ''; tip.style.top = ''; }
    plot.classList.toggle('can-zoom', !!d.zoom && !dock);
    live.textContent = cfg.falar(d, ctx);
  }
  function hide() { if (dock) return; idx = -1; tip.hidden = true; draw(); }
  const hit = e => { const r = plot.getBoundingClientRect(), x = e.clientX - r.left; return x < geo.m.l || x > geo.W - geo.m.r ? -1 : Math.floor((x - geo.m.l) / geo.step); };
  plot.addEventListener('pointerdown', e => { lastPtr = e.pointerType; });
  plot.addEventListener('pointermove', e => { if (!geo || e.pointerType !== 'mouse') return; const i = hit(e); if (i < 0) return hide(); dock = false; show(i); });
  plot.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
  plot.addEventListener('click', e => {
    if (!geo) return; const i = hit(e); if (i < 0 || !data[i]) return;
    if (lastPtr === 'mouse' && plot.clientWidth >= 520) { if (data[i].zoom) onZoom(data[i]); }
    else show(i, true);
  });
  plot.addEventListener('keydown', e => {
    const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (k) { e.preventDefault(); show(idx < 0 ? (k > 0 ? 0 : data.length - 1) : idx + k); }
    else if (e.key === 'Home') { e.preventDefault(); show(0); }
    else if (e.key === 'End') { e.preventDefault(); show(data.length - 1); }
    else if (e.key === 'Enter' && idx >= 0 && data[idx].zoom) { e.preventDefault(); onZoom(data[idx]); }
    else if (e.key === 'Escape') { dock = false; hide(); }
  });
  plot.addEventListener('blur', () => { if (!dock) hide(); });
  obs(new ResizeObserver(() => draw())).observe(plot);
  return {
    set(d, c, z) { data = d; ctx = c; onZoom = z; idx = -1; dock = false; tip.hidden = true; tip.classList.remove('tip--dock'); draw(); },
    show: on => { plot.hidden = !on; tip.hidden = true; if (on) draw(); },
  };
}
/* --- peças de desenho --- */
const eixoUS = (g, geo, top, s, rot) => {
  const { m, W, y0 } = geo, y = v => y0 - (v / top) * (y0 - m.t);
  for (let v = 0; v <= top + 1e-9; v += s) {
    g.push(el('svg:line', { class: v ? 'c-grid' : 'c-base', x1: m.l, x2: W - m.r, y1: Math.round(y(v)) + .5, y2: Math.round(y(v)) + .5 }));
    g.push(el('svg:text', { class: 'c-tick', x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end', text: nfc.format(v / 100) }));
  }
  g.push(el('svg:text', { class: 'c-band', x: m.l, y: m.t - 10, text: rot }));
  return y;
};
const eixoPct = (g, geo, rot) => {   // eixo direito 0–100%, na cor da linha
  const { m, W, y0 } = geo, y = v => y0 - v * (y0 - m.t);
  for (const v of [0, .25, .5, .75, 1]) g.push(el('svg:text', { class: 'c-tick c-tick--s2', x: W - m.r + 8, y: y(v) + 4, 'text-anchor': 'start', text: nf0.format(v * 100) + '%' }));
  g.push(el('svg:text', { class: 'c-band c-band--s2', x: W - m.r + 8 + 26, y: m.t - 10, 'text-anchor': 'end', text: rot }));
  return y;
};
// eixo esquerdo com 4 intervalos (5 marcas) para alinhar às marcas 0/25/50/75/100% da direita; passo redondo (1, 2, 2,5 ou 5 × 10^k)
const topo = vmax => {
  const us = Math.max(vmax, 100) / 100, p = Math.pow(10, Math.floor(Math.log10(us / 4)));
  const passo = [1, 2, 2.5, 5, 10].map(f => f * p).find(x => x * 4 >= us - 1e-9) * 100;
  return [passo * 4, passo];
};
const barra = (x, yTop, yBase, w) => { const h = yBase - yTop, r = Math.max(0, Math.min(3, w / 2, h)); return `M${x},${yBase}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + w - r}Q${x + w},${yTop} ${x + w},${yTop + r}V${yBase}Z`; };
// linha em % com rótulo colado no ponto: pílula (fundo da superfície, borda na cor da série) acima do ponto, ou abaixo se
// encostar no topo; pode ficar sobre a barra. Rótulos vizinhos não se sobrepõem: alterna quando não cabem (modo hora).
// Devolve as caixas dos rótulos desenhados, para o valor da barra desviar deles.
const F_PL = '700 11px Inter, system-ui, sans-serif', F_BL = '500 10px Inter, system-ui, sans-serif';
function linhaPct(g, data, geo, yP, val, idx) {
  const { cx, step, m } = geo;
  let d = '', prevOk = false;
  data.forEach((b, i) => { const v = val(b); const ok = v != null; if (ok) d += (prevOk ? 'L' : 'M') + cx(i).toFixed(1) + ' ' + yP(v).toFixed(1); prevOk = ok; });
  if (d) g.push(el('svg:path', { class: 'c-line', d }));
  const PH = 16, lw = medir('100,0%', F_PL) + 10 + 4, last = data.length - 1;
  const cada = S.gran === 'hora' ? Math.max(data.length > 16 ? 2 : 1, Math.ceil(lw / step)) : 1;   // hora: alterna, como antes
  const caixas = [], rots = [], pontos = [];
  data.forEach((b, i) => {
    const v = val(b); if (v == null) return;
    const poucos = b.a.FP < 3, x = cx(i), y = yP(v);
    g.push(el('svg:circle', { class: 'c-dot' + (poucos ? ' c-dot--hollow' : ''), cx: x, cy: y, r: data.length > 48 && !poucos && i !== idx ? 2.5 : 4 }));
    pontos.push({ x1: x - 6, x2: x + 6, y1: y - 6, y2: y + 6 });
    if (i !== idx && (last - i) % cada) return;
    const txt = pct(v), w = medir(txt, F_PL) + 10;
    let yc = y - 7 - PH / 2;                       // centro da pílula, acima do ponto
    if (yc - PH / 2 < m.t - 8) yc = y + 7 + PH / 2;  // encostou no topo: abaixo do ponto
    rots.push({ i, x, y, w, yc, txt, poucos, c: { x1: x - w / 2 - 1, x2: x + w / 2 + 1, y1: yc - PH / 2 - 1, y2: yc + PH / 2 + 1 } });
  });
  // vizinhos não se sobrepõem: o ponto em foco e os mais recentes têm a vez
  rots.sort((p1, p2) => (p2.i === idx) - (p1.i === idx) || p2.i - p1.i);
  const vez = [];
  for (const r of rots) { if (!caixas.some(k => r.c.x1 < k.x2 && r.c.x2 > k.x1 && r.c.y1 < k.y2 && r.c.y2 > k.y1)) { caixas.push(r.c); vez.push(r); } }
  for (const r of vez.sort((p1, p2) => p1.i - p2.i)) {   // no DOM, na ordem do eixo
    g.push(el('svg:g', { class: 'c-plabel' + (r.poucos ? ' is-fraco' : ''), 'data-cx': r.x.toFixed(1), 'data-cy': r.y.toFixed(1) }, [
      el('svg:rect', { x: r.x - r.w / 2, y: r.yc - PH / 2, width: r.w, height: PH, rx: PH / 2 }),
      el('svg:text', { x: r.x, y: r.yc + 4, 'text-anchor': 'middle', text: r.txt })]));
  }
  return caixas.concat(pontos);
}
// valor da barra principal no topo (cinza, menor); some no modo hora, com mais de 16 barras ou sem espaço; o rótulo da linha vence:
// se colidir, o valor desce para dentro da barra (se couber) ou some
function valorBarras(g, data, geo, itens, caixas) {
  if (S.gran === 'hora' || data.length > 16) return;
  const toca = c => caixas.some(k => c.x1 < k.x2 && c.x2 > k.x1 && c.y1 < k.y2 && c.y2 > k.y1);
  for (const { x, yTop, txt, bw } of itens) {
    const w = medir(txt, F_BL) + 4;
    if (w > geo.step - 4) continue;
    const fora = { x1: x - w / 2, x2: x + w / 2, y1: yTop - 15, y2: yTop - 2 };
    const dentro = { x1: x - w / 2, x2: x + w / 2, y1: yTop + 2, y2: yTop + 15 };
    if (fora.y1 >= geo.m.t - 12 && !toca(fora)) g.push(el('svg:text', { class: 'c-blabel', x, y: yTop - 5, 'text-anchor': 'middle', text: txt }));
    else if (geo.y0 - yTop >= 20 && w <= bw && !toca(dentro)) g.push(el('svg:text', { class: 'c-blabel c-blabel--in', x, y: yTop + 12, 'text-anchor': 'middle', text: txt }));
    else {   // acima do rótulo da linha que ocupa o topo da barra, se couber na área
      const k = caixas.filter(k => fora.x1 < k.x2 && fora.x2 > k.x1 && k.y2 > yTop - 15 && k.y1 < yTop + 15);
      const yb = k.length ? Math.min(...k.map(c => c.y1)) - 3 : null;
      const sobe = yb == null ? null : { x1: fora.x1, x2: fora.x2, y1: yb - 12, y2: yb };
      if (sobe && sobe.y1 >= geo.m.t - 12 && !toca(sobe)) g.push(el('svg:text', { class: 'c-blabel', x, y: yb - 2, 'text-anchor': 'middle', text: txt }));
    }
  }
}
const curto = v => nfc.format(v / 100);   // centavos → "28,2 mil"
const kq = (st, extra = '') => el('i', { class: 'tip__k', style: st + extra });
const linhaTip = (k, nome, val, sub) => [el('div', { class: 'tip__row' }, [k || el('i'), el('span', { text: nome }), el('b', { text: val })]), sub ? el('div', { class: 'tip__row--sub', text: sub }) : null];
const valN = (v, n, um, muitos) => `${fm(v)} · ${plural(n, um, muitos)}`;

/* --- Gráfico 1: vendas aprovadas × reprovadas (frontend) + % aprovação --- */
const graf1 = nsChart($('#g1'), {
  id: 'g1', aria: 'Vendas aprovadas e reprovadas por período, com a % de aprovação.',
  desenhar(g, data, geo, ctx, idx) {
    const { cx, step, y0 } = geo;
    const [top, s] = topo(Math.max(...data.map(d => Math.max(d.a.V, d.a.RECv + d.a.PENDfv)), 0));
    const y = eixoUS(g, geo, top, s, `Vendas (${sym()})`);
    const yP = eixoPct(g, geo, '% aprov.');
    const bw = Math.max(3, Math.min(30, step * 0.5)), bw2 = Math.max(2, bw * 0.38), vals = [];
    data.forEach((d, i) => {
      const x = cx(i) - (bw + bw2 + 1) / 2, on = i === idx ? ' is-on' : '';
      if (d.a.V > 0) vals.push({ x: x + bw / 2, yTop: y(d.a.V), txt: curto(d.a.V), bw });
      if (d.a.V > 0) {
        const p = barra(x, y(d.a.V), y0, bw);
        g.push(el('svg:path', { class: 'c-bar' + on, d: p }));
        if (d.parcial) g.push(el('svg:path', { d: p, fill: `url(#g1Hatch)`, 'pointer-events': 'none' }));
      }
      const x2 = x + bw + 1;
      if (d.a.RECv > 0) g.push(el('svg:rect', { class: 'c-bar2 c-rec' + on, x: x2, y: y(d.a.RECv), width: bw2, height: y0 - y(d.a.RECv) }));
      if (d.a.PENDfv > 0) {
        const yt = y(d.a.RECv + d.a.PENDfv), yb = y(d.a.RECv);
        g.push(el('svg:rect', { class: 'c-bar2 c-pend' + on, x: x2, y: yt, width: bw2, height: yb - yt }));
        g.push(el('svg:rect', { x: x2, y: yt, width: bw2, height: yb - yt, fill: 'url(#g1Pend)', 'pointer-events': 'none' }));
      }
    });
    valorBarras(g, data, geo, vals, linhaPct(g, data, geo, yP, d => d.a.pAprov, idx));
  },
  dica(d) {
    const a = d.a;
    return [
      ...linhaTip(kq('background:var(--series-1)'), 'Aprovadas', valN(a.V, a.itens, 'item', 'itens')),
      ...linhaTip(kq('background:var(--rec)'), 'Recusadas no cartão', valN(a.RECv, a.REC, 'frontend', 'frontends')),
      ...linhaTip(kq('background:var(--pend)'), 'Pendentes', valN(a.PENDfv, a.PENDf, 'frontend', 'frontends')),
      ...linhaTip(kq('background:var(--series-2)', ';border-radius:50%'), '% aprovação', pct(a.pAprov), a.FP + a.REC ? `${nf0.format(a.FP)} pagos de ${nf0.format(a.FP + a.REC)} tentativas (pendente fora da conta)` : null),
    ];
  },
  falar: d => `${d.t}: aprovadas ${fm(d.a.V)}, recusadas ${fm(d.a.RECv)}, pendentes ${fm(d.a.PENDfv)}, aprovação ${pct(d.a.pAprov)}`,
});

/* --- Gráfico 2: AOV (barras) com o L0, e take rate (linha) --- */
const OFG = ['OTO1', 'OTO2', 'OTO3', 'LASTCHANCE', 'Outras'];
const graf2 = nsChart($('#g2'), {
  id: 'g2', aria: 'AOV por período, com o L0, e take rate de upsell e downsell.',
  desenhar(g, data, geo, ctx, idx) {
    const { cx, step, y0, m, W } = geo, eq = ctx.eq;
    const [top, s] = topo(Math.max(...data.map(d => d.a.aov || 0), eq || 0));
    const y = eixoUS(g, geo, top, s, `${ctx.nomeAov} (${sym()})`);
    const yP = eixoPct(g, geo, 'take rate');
    const bw = Math.max(3, Math.min(30, step * 0.55)), vals = [];
    data.forEach((d, i) => {
      if (d.a.aov == null || d.a.aov <= 0) return;
      vals.push({ x: cx(i), yTop: y(d.a.aov), txt: `${sym()} ${nf0.format(Math.round(d.a.aov / 100))}`, bw });
      const p = barra(cx(i) - bw / 2, y(d.a.aov), y0, bw);
      g.push(el('svg:path', { class: 'c-bar c-bar--aov' + (d.a.FP < 3 ? ' is-fraco' : '') + (i === idx ? ' is-on' : ''), d: p }));
      if (d.parcial) g.push(el('svg:path', { d: p, fill: 'url(#g2Hatch)', 'pointer-events': 'none' }));
    });
    let refCx = null;
    if (eq != null) {
      const ye = y(eq);
      refCx = { x1: m.l + 2, x2: m.l + 6 + medir(`L0 ${fm(eq)}`, F12B), y1: ye - 18, y2: ye - 1 };
      g.push(el('svg:line', { class: 'c-ref', x1: m.l, x2: W - m.r, y1: ye, y2: ye }));
      g.push(el('svg:text', { class: 'c-ref-label', x: m.l + 4, y: ye - 5, 'text-anchor': 'start', text: `L0 ${fm(eq)}` }));
    }
    valorBarras(g, data, geo, vals, linhaPct(g, data, geo, yP, d => d.a.takeFP, idx).concat(refCx ? [refCx] : []));
  },
  dica(d, ctx) {
    const a = d.a, eq = ctx.eq;
    const vsEq = a.aov != null && eq != null ? `vs L0 ${a.aov - eq >= 0 ? '+' : MINUS}${sym()} ${nf2.format(Math.abs(a.aov - eq) / 100)}` : null;
    const out = [
      ...linhaTip(kq('background:var(--series-1)'), ctx.nomeAov, a.aov == null ? '—' : fm(a.aov), [vsEq, a.FP > 0 && a.FP < 3 ? `poucos frontends (${a.FP})` : null].filter(Boolean).join(' · ') || null),
      ...linhaTip(null, 'Frontends pagos', nf0.format(a.FP)),
      ...linhaTip(kq('background:var(--series-2)', ';border-radius:50%'), 'Take rate', pct(a.takeFP), a.FP ? `${nf0.format(a.FPof)} de ${nf0.format(a.FP)} frontends pagos com upsell ou downsell aceito` : null),
    ];
    if (a.FP) for (const k of OFG) if (a.OF[k]) out.push(...linhaTip(null, k === 'Outras' ? 'Outras ofertas' : k, `${pct(a.OF[k] / a.FP)} · ${nf0.format(a.OF[k])}`));
    return out;
  },
  falar: (d, ctx) => `${d.t}: ${ctx.nomeAov} ${d.a.aov == null ? 'sem frontend pago' : fm(d.a.aov)}, take rate ${pct(d.a.takeFP)}`,
});

/* --- tabela dos dois gráficos (botão Tabela) --- */
const gTab = (function () {
  const wrap = $('#gTab');
  let data = [], tot = null, on = false;
  const CT = { sort: null, w: {} };
  const INT = ['REC', 'PENDf', 'FP'], PCT = ['pAprov', 'takeFP'];
  function cols() {
    const med = recMedido(), nomeAov = !med ? 'Contribuição' : avisoFrontend() ? 'AOV do frontend' : 'AOV';
    const c = (key, label, f = 'm') => ({ key, label, num: true, get: d => d.a[key], txt: d => f === 'n' ? nf0.format(d.a[key]) : f === 'p' ? pct(d.a[key]) : d.a[key] == null ? '—' : fn(d.a[key]), tot: a => f === 'n' ? nf0.format(a[key]) : f === 'p' ? pct(a[key]) : a[key] == null ? '—' : fn(a[key]) });
    return [
      { key: 'per', label: 'Período', get: (d, i) => i, txt: d => d.t + (d.parcial ? ' (parcial)' : '') },
      c('V', 'Aprovadas'), c('RECv', 'Recusadas'), c('REC', 'Recusadas (nº)', 'n'), c('PENDfv', 'Pendentes'), c('PENDf', 'Pendentes (nº)', 'n'),
      c('pAprov', '% aprovação', 'p'), c('FP', 'Frontends pagos', 'n'), c('aov', nomeAov), c('takeFP', 'Take rate', 'p'),
      med && Object.assign(c('SOB', 'Líquido'), { neg: d => d.a.SOB < 0, totNeg: a => a.SOB < 0 }),
    ].filter(Boolean);
  }
  function render() {
    if (!on) return;
    const cs = cols(), sc = CT.sort && cs.find(c => c.key === CT.sort.key) ? CT.sort : null;
    const lin = data.map((d, i) => ({ d, i }));
    if (sc) { const c = cs.find(c => c.key === sc.key), k = sc.dir === 'asc' ? 1 : -1; lin.sort((x, y) => { const a = c.get(x.d, x.i), b = c.get(y.d, y.i); if (a == null) return 1; if (b == null) return -1; return (a - b) * k; }); }
    // larguras medidas pelo conteúdo: rótulo, cada linha e o total (QA-01)
    const ws = cs.map(c => CT.w[c.key] || Math.ceil(Math.max(c.num ? 72 : 0, medir(c.label, F12B) + 40,
      ...data.map((d, i) => medir(c.txt(d, i), F14) + 28), c.tot ? medir(c.tot(tot), F14B) + 28 : medir('Total', F14B) + 28)));
    const t = el('table', { class: 'tbl tbl--fix1', 'aria-label': 'Vendas, aprovação, AOV e take rate por período (tabela)' });
    const head = el('tr', {}, cs.map((c, i) => {
      const s = sc && sc.key === c.key ? sc : null;
      const b = el('button', { class: 'th-sort', type: 'button' }, [c.label, icon('i-sort')]);
      b.onclick = () => { CT.sort = s ? (s.dir === 'desc' ? { key: c.key, dir: 'asc' } : null) : { key: c.key, dir: c.key === 'per' ? 'asc' : 'desc' }; render(); $$('.combo__table .th-sort')[i]?.focus(); };
      return el('th', { class: c.num ? 'num' : null, scope: 'col', 'aria-sort': s ? (s.dir === 'asc' ? 'ascending' : 'descending') : null },
        [b, alca(c.label, () => ws[i], w => { CT.w[c.key] = w; ws[i] = w; t.querySelectorAll('col')[i].style.width = w + 'px'; t.style.width = ws.reduce((a, x) => a + x, 0) + 'px'; }, () => { delete CT.w[c.key]; render(); })]);
    }));
    const body = lin.map(({ d, i }) => el('tr', { 'data-k': d.key }, cs.map(c => el('td', { class: [c.num ? 'num' : '', c.neg && c.neg(d) ? 'neg-txt' : ''].join(' ').trim() || null, text: c.txt(d, i) }))));
    const foot = el('tr', {}, cs.map((c, i) => i === 0 ? el('td', { class: 'tbl-total-label two' }, [S.acum ? 'Total do período' : 'Total', el('span', { class: 'sub', text: S.acum ? 'linhas: ' + ACUM_TXT[S.gran] : plural(data.length, 'período', 'períodos') })])
      : el('td', { class: 'num' + (c.totNeg && c.totNeg(tot) ? ' neg-txt' : ''), text: c.tot(tot) })));
    t.append(el('colgroup', {}, ws.map(w => el('col', { style: `width:${w}px` }))), el('thead', {}, head), el('tbody', {}, body), el('tfoot', {}, foot));
    t.style.width = ws.reduce((a, x) => a + x, 0) + 'px'; t.style.minWidth = '100%';
    const sc2 = el('div', { class: 'tbl-scroll' }, t);
    wrap.replaceChildren(sc2);
    fadeH(sc2);
  }
  function copiarTabela() {
    const cs = cols(), v = (c, x) => x == null ? '' : INT.includes(c.key) ? String(x) : PCT.includes(c.key) ? nf2.format(x * 100) : nf2.format(x / 100);
    const linhas = [linhaTopo() + ' · por ' + { hora: 'hora', dia: 'dia', semana: 'semana', mes: 'mês' }[S.gran] + (S.acum ? ' · ' + ACUM_TXT[S.gran] : ''),
      cs.map(c => c.label + (PCT.includes(c.key) ? ' (%)' : c.num && !INT.includes(c.key) ? ` (${S.moeda})` : '')).join('\t'),
      ...data.map((d, i) => cs.map(c => c.key === 'per' ? c.txt(d, i) : v(c, c.get(d, i))).join('\t')),
      cs.map(c => c.key === 'per' ? 'Total' : v(c, tot[c.key])).join('\t')];
    exportar(linhas.join('\n'), data.length, 'evolucao');
  }
  return { set(d, t) { data = d; tot = t; render(); }, table(v) { on = v; wrap.hidden = !v; $$('#G .gc').forEach(x => { x.hidden = v; }); if (v) render(); else { graf1.show(true); graf2.show(true); } }, copiar: copiarTabela };
})();
$('#gTblBtn').addEventListener('click', e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); $('#gCopy').hidden = !on; gTab.table(on); });
$('#gCopy').addEventListener('click', () => gTab.copiar());
telaCheia($('#G'), $('#gFull'));

function renderGrafico(rows, aTot) {
  const G = { hora: 'Hora', dia: 'Dia', semana: 'Semana', mes: 'Mês' };
  seg($('#segGran'), Object.keys(G).map(v => { const ok = granOk(v, S.per.ini, S.per.fim); return { v, t: G[v], dis: ok === true ? null : ok }; }), S.gran,
    v => { S.gran = v; S.granManual = true; render(); $(`#segGran [data-v="${v}"]`)?.focus(); });
  seg($('#segAcum'), [{ v: 'real', t: 'Real', tip: 'Cada barra mostra só aquele período' }, { v: 'acum', t: 'Acumulado', tip: ACUM_TIP[S.gran] }], S.acum ? 'acum' : 'real',
    v => { S.acum = v === 'acum'; render(); $(`#segAcum [data-v="${v}"]`)?.focus(); });
  const med = recMedido(), aviso = med ? avisoFrontend() : null, ac = S.acum;
  const bs0 = buckets(rows), bs = ac ? acumularBuckets(bs0) : bs0, eq = med && !aviso ? aTot.aovEq : null;   // sem frontend no filtro não há L0; só frontend: o L0 da sessão não se compara
  const nomeAov = !med ? 'Contribuição por FE pago' : aviso ? 'AOV do frontend' : 'AOV';
  const unid = { hora: ['hora', 'horas'], dia: ['dia', 'dias'], semana: ['semana', 'semanas'], mes: ['mês', 'meses'] }[S.gran];
  const neste = { hora: 'nesta hora', dia: 'neste dia', semana: 'nesta semana', mes: 'neste mês' }[S.gran];
  // título do cartão: a conclusão dos dois gráficos
  const comAov = bs.filter(b => b.a.aov != null), acima = comAov.filter(b => eq != null && b.a.aov >= eq).length;
  const tAov = comAov.length && eq != null ? (comAov.length === 1 ? `AOV ${acima ? 'acima' : 'abaixo'} do L0 ${neste}` : `AOV ${ac ? 'acumulado ' : ''}acima do L0 em ${acima} de ${plural(comAov.length, unid[0], unid[1])}`) : null;
  const tApr = aTot.pAprov != null ? `aprovação de ${pct(aTot.pAprov)}` : null;
  $('#gTitle').textContent = [tAov, tApr].filter(Boolean).join('; ').replace(/^./, c => c.toUpperCase()) || 'Vendas e AOV por período';
  $('#gSub').textContent = `Evolução por ${{ hora: 'hora', dia: 'dia', semana: 'semana', mes: 'mês' }[S.gran]}${ac ? ' · ' + ACUM_TXT[S.gran] : ''} · ${sym()} · dia de Brasília`;
  $('#g1Title').textContent = 'Vendas aprovadas × reprovadas' + (ac ? ' · ' + ACUM_TXT[S.gran] : '');
  $('#g2Title').textContent = 'AOV e take rate' + (ac ? ' · ' + ACUM_TXT[S.gran] : '');
  // legendas
  const leg1 = [el('li', {}, [el('span', { class: 'key-bar', 'aria-hidden': 'true' }), 'Aprovadas']),
    el('li', {}, [el('span', { class: 'key-bar key-bar--rec', 'aria-hidden': 'true' }), 'Recusadas no cartão']),
    el('li', {}, [el('span', { class: 'key-bar key-bar--pend', 'aria-hidden': 'true' }), 'Pendentes']),
    el('li', {}, [el('span', { class: 'key-line', 'aria-hidden': 'true' }), (ac ? '% aprovação acumulada' : '% aprovação') + ' (eixo direito)'])];
  const leg2 = [el('li', {}, [el('span', { class: 'key-bar', 'aria-hidden': 'true' }), nomeAov]),
    el('li', {}, [el('span', { class: 'key-line', 'aria-hidden': 'true' }), (ac ? 'Take rate acumulado' : 'Take rate') + ' (eixo direito)'])];
  if (eq != null) leg2.push(el('li', {}, [el('span', { class: 'key-ref', 'aria-hidden': 'true' }), 'L0 (lucro zero)']));
  const parc = bs.some(b => b.parcial && b.a.V > 0), poucos = bs.some(b => b.a.FP > 0 && b.a.FP < 3);
  const extra = [parc ? el('li', {}, [el('span', { class: 'key-parc', 'aria-hidden': 'true' }), 'parcial']) : null,
    poucos ? el('li', {}, [el('svg:svg', { width: 10, height: 10, 'aria-hidden': 'true' }, el('svg:circle', { class: 'c-dot--hollow', cx: 5, cy: 5, r: 3.5 })), 'menos de 3 frontends']) : null].filter(Boolean);
  $('#g1Leg').replaceChildren(...leg1, ...extra.map(x => x.cloneNode(true)));
  $('#g2Leg').replaceChildren(...leg2, ...extra);
  const pre = ac ? ACUM_TIP[S.gran] + ': barras e linha somam todos os períodos até ali (as taxas são refeitas sobre as somas). ' : '';
  $('#g1Sub').textContent = `${pre}Aprovadas = vendas válidas de todas as etapas. Recusadas e pendentes = só frontend (oferta recusada pelo cliente não é reprovação). % aprovação = frontends pagos ÷ (pagos + recusados).`;
  $('#g2Sub').textContent = `${tAov ? tAov + '. ' : ''}${ac ? ACUM_TIP[S.gran] + '. ' : ''}${nomeAov} = vendas ÷ frontends pagos. Take rate = frontends pagos com pelo menos 1 upsell ou downsell aceito ÷ frontends pagos.`;
  const comVenda = bs.filter(b => b.a.V > 0).length;
  const nota = $('#gNote');
  nota.hidden = comVenda >= 2;
  nota.textContent = comVenda >= 2 ? '' : !comVenda ? 'Sem vendas neste recorte.' : S.gran === 'hora' ? 'Pouco dado para tendência neste recorte.' : 'Pouco dado para tendência: use Hora' + (granOk('hora', S.per.ini, S.per.fim) === true ? '.' : ' (num período de até 16 dias).');   // QA-31
  const vol = $('#gVolta'), bv = botaoVolta();
  if (bv) vol.replaceChildren(bv); else vol.replaceChildren();
  const zoom = b => {
    const volta = S.volta || { per: { ...S.per }, gran: S.gran, granManual: S.granManual };
    setPer('Personalizado', b.zoom.ini, b.zoom.fim, { gran: b.zoom.gran, keepVolta: true });
    S.volta = volta; render(); $('#g1 .combo__plot').focus({ preventScroll: true });
  };
  graf1.set(bs, {}, zoom);
  graf2.set(bs, { eq, nomeAov }, zoom);
  gTab.set(bs, aTot);
}

/* ===================== sombras de rolagem (fim da lista e lado direito) ===================== */
function fades(sc, opts = { v: true, h: true }) {
  const host = sc.parentElement; host.classList.add('fade-host');
  let fv = sc._fv, fh = sc._fh;
  if (!fv) { fv = sc._fv = el('div', { class: 'fade-v', 'aria-hidden': 'true' }); fh = sc._fh = el('div', { class: 'fade-h', 'aria-hidden': 'true' }); host.append(fv, fh); sc.addEventListener('scroll', () => fades(sc, opts), { passive: true }); }
  if (!fv.isConnected) host.append(fv, fh);
  const foot = $('tfoot', sc), head = $('thead', sc), fH = foot ? foot.offsetHeight : 0, hH = head ? head.offsetHeight : 0;
  const top = sc.offsetTop, left = sc.offsetLeft, w = sc.clientWidth, h = sc.clientHeight;
  const maisBaixo = opts.v && sc.scrollTop + h < sc.scrollHeight - 2;
  const maisDireita = opts.h && sc.scrollLeft + w < sc.scrollWidth - 2;
  fv.hidden = !maisBaixo; fh.hidden = !maisDireita;
  if (maisBaixo) Object.assign(fv.style, { left: left + 'px', width: w + 'px', top: (top + h - fH - 28) + 'px' });
  if (maisDireita) Object.assign(fh.style, { left: (left + w - 28) + 'px', top: (top + hH) + 'px', height: Math.max(0, h - hH - fH) + 'px' });
}
const fadeH = sc => fades(sc, { v: false, h: true });

/* ===================== afiliado: código + "nome ainda não vem" + selo ===================== */
const NMAP_TIP = 'Não mapeado: o nome do afiliado ainda não vem da Paggins (só o código do link ?aff=). Quando vier, entra o nome do parceiro, como na aba Afiliados.';
function affCell(code, q, largo) {
  if (!code) return [el('span', { class: 'muted-txt', text: 'sem afiliado' })];
  const sel = el('span', { class: 'nmap', title: NMAP_TIP }, 'não mapeado');
  return largo
    ? [el('span', { class: 'aff1' }, [el('b', {}, realce(code, q)), sel]), el('span', { class: 'sub', text: 'nome ainda não vem da Paggins' })]
    : [el('span', { class: 'aff1' }, [el('b', {}, realce(code, q))]), el('span', { class: 'aff2' }, sel)];   // estreito: selo na 2ª linha, o código nunca corta
}

/* ===================== pivot ===================== */
const ORD_ETAPA = ['MAIN', 'UPSELL', 'DOWNSELL', 'BUMP'];
const DIMS = {
  afiliado: { label: 'Afiliado', get: r => r.aff ?? '', nome: k => k || '(sem afiliado)', last: k => k === '', filtro: 'affs', aff: true },
  loja: { label: 'Loja', get: r => r.loja, nome: k => LOJA_NOME[k] || k, filtro: 'lojas' },
  produto: { label: 'Produto', get: r => r.prod, nome: k => String(k).trim(), filtro: 'prods' },
  etapa: { label: 'Etapa', get: r => r.etapa, nome: k => ETAPA[k] || k, filtro: 'etapas', ord: k => ORD_ETAPA.indexOf(k) },
  status: { label: 'Status', get: r => stInfo(r)[0], nome: k => k },
  pagamento: { label: 'Pagamento', get: r => r.mt ?? '', nome: k => k ? MET[k] || k : '(sem pagamento)', last: k => k === '' },
  dia: { label: 'Dia', get: r => r.dia, nome: k => dm(k) + ' ' + DOW[dow(k)], tempo: true, fem: false },
  semana: { label: 'Semana', get: r => segIni(r.dia), nome: semLabel, tempo: true, fem: true },
  mes: { label: 'Mês', get: r => r.dia.slice(0, 7), nome: mesLabel, tempo: true, fem: false },
  hora: { label: 'Hora do dia', get: r => pad(r.hora), nome: k => +k + 'h', tempo: true, fem: true, palavra: 'hora' },
};
// rec/soMed: só fazem sentido com o frontend no filtro
const MED = [
  { key: 'V', label: 'Vendas', money: true },
  { key: 'FP', label: 'Frontends', int: true, zeroDash: true, tip: 'Frontends pagos (sessões pagas)' },
  { key: 'CPA', label: 'CPA', money: true, tip: 'CPA pago aos afiliados, só de vendas válidas (pedido pago). É fixo por frontend, qualquer que seja o kit.' },
  { key: 'cpaFE', label: 'CPA/FE', money: true, cents: true, soMed: true, tip: 'CPA ÷ frontends pagos: quanto custa, em média, cada frontend pago.' },
  { key: 'aov', label: 'AOV', money: true, cents: true, tip: 'Vendas ÷ frontends pagos. Nas linhas de upsell/downsell (em itálico): contribuição por frontend pago do grupo.' },
  { key: 'PEND', label: 'Pendentes', int: true },
  { key: 'REC', label: 'Recusados', int: true, rec: true },
  { key: 'pctRec', label: '% Recusados', pct: true, rec: true },
  { key: 'RE', label: 'Reembolso', money: true },
  { key: 'pDev', label: 'Devol. Total', pct: true, tip: 'Devol. Total = (reembolso + chargeback) ÷ vendas. Hoje é só o reembolso: o chargeback ainda não vem da API.' },
  { key: 'TX', label: 'Taxas Paggins', money: true },
  { key: 'SOB', label: 'Líquido', money: true, bar: true, tip: 'Vendas − Reembolso − CPA − Taxas Paggins, antes do produto e do frete.' },
  { key: 'n', label: 'Oferecidos', int: true, tip: 'Funil: pedidos criados na etapa (no frontend, todas as tentativas).' },
  { key: 'itens', label: 'Aceitos', int: true, tip: 'Funil: itens que viraram venda.' },
  { key: 'take', label: 'Aceitos ÷ oferecidos', pct: true, tip: 'Take rate: aceitos ÷ oferecidos. No frontend, é a conversão das tentativas de pagamento.' },
];
const medLabel = m => !recMedido() && m.key === 'aov' ? 'Contrib./FE' : !recMedido() && m.key === 'SOB' ? 'Contribuição líquida' : m.label;
const medTip = m => !recMedido() && m.key === 'aov' ? 'Contribuição por frontend pago: vendas das etapas escolhidas ÷ frontends pagos.'
  : !recMedido() && m.key === 'SOB' ? 'Vendas − Reembolso − Taxas Paggins destas etapas. Sem CPA: o CPA é pago no frontend, por isso não é o líquido do funil.' : m.tip;
const SETS = {
  resumo: ['V', 'FP', 'CPA', 'aov', 'pctRec', 'pDev', 'SOB'],
  saidas: ['V', 'CPA', 'aov', 'PEND', 'RE', 'pDev', 'TX'],
  tudo: ['V', 'FP', 'CPA', 'cpaFE', 'aov', 'PEND', 'REC', 'pctRec', 'RE', 'pDev', 'TX', 'SOB'],
  funil: ['n', 'itens', 'take', 'V', 'CPA', 'aov', 'pDev'],
  custo: ['V', 'FP', 'CPA', 'cpaFE', 'aov', 'pDev', 'SOB'],
};
const SET_NOME = { resumo: 'Resumo', saidas: 'Pagamento e saídas', tudo: 'Tudo', funil: 'Funil', custo: 'CPA e líquido', custom: 'Personalizado' };
const SET_DICA = { resumo: 'padrão', saidas: 'Vendas, CPA, AOV, Pendentes, Reembolso, Taxas', tudo: '12 colunas', funil: 'oferecidos → aceitos', custo: 'CPA, CPA/FE e Líquido' };
const PV_PRESETS = [
  ['afiliado', 'Afiliado', () => ['afiliado', S.per.ini === S.per.fim ? 'hora' : diffD(S.per.ini, S.per.fim) + 1 <= 14 ? 'dia' : 'semana']],   // 1 dia: por hora (QA-34)
  ['afprod', 'Afiliado › Produto', () => ['afiliado', 'produto']],
  ['loja', 'Loja', () => ['loja', 'produto']],
  ['produto', 'Produto', () => ['produto', 'etapa']],
  ['funil', 'Funil', () => ['etapa', 'afiliado']],
];
const PRESET_COLS = { funil: 'funil', afprod: 'custo' };
const PV = { rows: [], tot: null, arv: [], aberto: new Set(), w: {}, full: false };
const pvNivelPadrao = () => (PV_PRESETS.find(p => p[0] === S.pv.preset) || PV_PRESETS[0])[2]();
const devSempre = () => innerWidth >= 720 || PV.full;
function pvKeys() {
  let ks = (S.pv.cols === 'custom' ? (S.pv.custom || SETS.resumo) : SETS[S.pv.cols] || SETS.resumo).slice();
  if (devSempre() && !ks.includes('pDev')) ks.push('pDev');   // regra da casa: devolução por afiliado em % sempre visível
  if (!recMedido()) ks = ks.filter(k => { const m = MED.find(m => m.key === k); return !m.rec && !m.soMed; });
  return ks;
}
const frontPagos = rs => { let n = 0; for (const r of rs) if (r.frente && r.venda) n++; return n; };
/* semEtapa: linhas do caminho sem o corte por etapa, para a contribuição por frontend pago dos grupos de upsell/downsell (QA-17) */
function pvArvore(rows, nivel, lv, caminho, pai, semEtapa, ofertaAcima) {
  if (lv >= nivel.length) return [];
  const dim = DIMS[nivel[lv]], g = new Map();
  for (const r of rows) { const k = dim.get(r); if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
  const gSem = new Map();
  if (nivel[lv] !== 'etapa') for (const r of semEtapa) { const k = dim.get(r); if (!gSem.has(k)) gSem.set(k, []); gSem.get(k).push(r); }
  const nos = [];
  for (const [k, sub] of g) {
    const a = aggr(sub); if (!a.n) continue;
    const sem = nivel[lv] === 'etapa' ? semEtapa : (gSem.get(k) || []);
    const oferta = ofertaAcima || (nivel[lv] === 'etapa' && k !== 'MAIN');
    if (oferta) { const fp = frontPagos(sem); a.aov = fp ? a.V / fp : null; a.aovC = true; a.fpCtx = fp; }   // contribuição por frontend pago do grupo
    const id = caminho + '\u001f' + k;
    nos.push({ k, d: nivel[lv], lv, id, a, nome: dim.nome(k), last: dim.last ? dim.last(k) : false, filhos: pvArvore(sub, nivel, lv + 1, id, a, sem, oferta) });
  }
  const s = S.pv.sort, dir = s && s.dir === 'asc' ? 1 : -1;
  nos.sort((x, y) => {
    if (x.last !== y.last) return x.last ? 1 : -1;
    if (s && s.key !== 'dim') { const a = x.a[s.key], b = y.a[s.key]; if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1; return (a - b) * dir || x.nome.localeCompare(y.nome); }
    if (s && s.key === 'dim') return (dim.tempo ? (x.k < y.k ? -1 : 1) : dim.ord ? dim.ord(x.k) - dim.ord(y.k) : x.nome.localeCompare(y.nome, 'pt-BR')) * dir;
    if (dim.tempo) return x.k < y.k ? -1 : 1;   // tempo em ordem cronológica
    if (dim.ord) return dim.ord(x.k) - dim.ord(y.k);   // etapa na ordem do funil
    return y.a.V - x.a.V || x.nome.localeCompare(y.nome);
  });
  return nos;
}
function pvFmt(m, a, dec) {
  const v = a[m.key];
  if (m.int) return m.zeroDash && !v ? '—' : nf0.format(v);
  if (m.pct) return pct(v);
  if (v == null) return '—';
  return fn(v, m.cents || dec ? 2 : 0);
}
function pvTitulo(arv, tot, keys) {
  const d = S.pv.nivel[0], reais = arv.filter(n => !n.last);
  if (!reais.length || !tot.V) return 'Vendas por ' + S.pv.nivel.map(x => DIMS[x].label).join(' › ');
  if (d === 'etapa') {
    const up = reais.find(n => n.k === 'UPSELL'), dw = reais.find(n => n.k === 'DOWNSELL');
    const p = []; if (up) p.push(`upsell aceito em ${pct(up.a.take)} das ofertas`); if (dw) p.push(`downsell em ${pct(dw.a.take)}`);
    if (p.length) return 'Funil: ' + p.join(', ');
  }
  if (DIMS[d].tempo) {
    if (reais.length === 1) return `${reais[0].nome}: ${fm0(reais[0].a.V)} em vendas`;   // 1 grupo: sem "melhor" (QA-21)
    const melhor = reais.slice().sort((x, y) => y.a.V - x.a.V)[0], dd = DIMS[d];
    return `${melhor.nome} foi ${dd.fem ? 'a melhor' : 'o melhor'} ${dd.palavra || dd.label.toLowerCase()} (${pct(melhor.a.V / tot.V, 0)} das vendas)`;
  }
  const negs = recMedido() && keys.includes('SOB') ? reais.filter(n => n.a.SOB < 0).sort((x, y) => x.a.SOB - y.a.SOB) : [];
  // Afiliado no 1º nível: o pior afiliado e o motivo (kit abaixo do CPA)
  if (d === 'afiliado' && S.pv.nivel[1] === 'produto' && negs.length) {
    const m = motivoAff(PV.rows.filter(r => (r.aff ?? '') === negs[0].k));
    if (m) return `${negs[0].nome} tem líquido ${fm0(negs[0].a.SOB)}: ${m.txt}`;
  }
  if (reais.length === 1) return recMedido() ? `${reais[0].nome}: líquido ${fm0(reais[0].a.SOB)}` : `${reais[0].nome}: ${fm0(reais[0].a.V)} em vendas`;   // 1 grupo (QA-22)
  const top = reais.slice().sort((x, y) => y.a.V - x.a.V)[0];
  let t = `${top.nome} traz ${pct(top.a.V / tot.V, 0)} das vendas`;
  if (recMedido() && keys.includes('SOB')) {
    if (!negs.length) t += '; nenhum com líquido negativo';
    else if (negs[0] === top) t += ` e tem líquido ${fm0(negs[0].a.SOB)}`;
    else t += `; ${negs[0].nome} tem líquido ${fm0(negs[0].a.SOB)}`;
  }
  return t;
}
function renderPivot(rows, tot) {
  PV.rows = rows; PV.tot = tot;
  if (!S.pv.nivel) S.pv.nivel = pvNivelPadrao();
  renderGroupBy();
  renderColMenu();
  renderPvTable();
}
function renderGroupBy() {
  const nivel = S.pv.nivel, host = $('#pv');
  let bar = $('.groupby', host);
  if (!bar) {
    bar = el('div', { class: 'groupby', role: 'group', 'aria-label': 'Agrupar por' });
    const scroll = el('div', { class: 'tbl-scroll pv-scroll' }, el('table', { class: 'tbl pv tbl--fix1', role: 'treegrid', id: 'pvTbl' }));
    scroll.addEventListener('scroll', () => tipHide(), { passive: true });
    host.replaceChildren(el('p', { class: 'pv-aviso warn-txt', id: 'pvAviso', hidden: '' }), bar, scroll, el('div', { class: 'sr-only', 'aria-live': 'polite', id: 'pvLive' }));
  }
  const av = recMedido() ? avisoFrontend() : null;
  $('#pvAviso').hidden = !av; $('#pvAviso').replaceChildren(...(av ? [icon('i-alert', 'icon icon--sm'), av] : []));
  const live = $('#pvLive'); let dragFrom = -1;
  const muda = (msg) => { S.pv.manual = true; S.pv.preset = null; PV.aberto.clear(); live.textContent = msg; renderPivot(PV.rows, PV.tot); salvar(); };
  // atalhos prontos: Por afiliado · Afiliado › Produto · Por loja · Por produto · Funil
  const pre = el('div', { class: 'seg seg--sm pv-presets', role: 'radiogroup', 'aria-label': 'Visão pronta' });
  seg(pre, PV_PRESETS.map(([v, t]) => ({ v, t, aria: 'Visão ' + t })), S.pv.preset, v => {
    S.pv.preset = v; S.pv.manual = false; S.pv.nivel = null; PV.aberto.clear(); S.pv.sort = null;
    if (PRESET_COLS[v]) S.pv.cols = PRESET_COLS[v]; else if (Object.values(PRESET_COLS).includes(S.pv.cols)) S.pv.cols = 'resumo';
    live.textContent = 'Visão ' + PV_PRESETS.find(p => p[0] === v)[1];
    renderPivot(PV.rows, PV.tot); salvar(); $(`.pv-presets [data-v="${v}"]`)?.focus();
  });
  const list = el('ol', { class: 'groupby__list' }, nivel.map((d, i) => {
    const li = el('li', { class: 'gchip', draggable: 'true', 'aria-label': `Nível ${i + 1}: ${DIMS[d].label}` });
    const L = el('button', { class: 'gchip__btn gchip__mv', type: 'button', 'aria-label': `Subir ${DIMS[d].label} um nível`, disabled: i === 0 ? '' : null }, icon('i-chev-l'));
    const Rr = el('button', { class: 'gchip__btn gchip__mv', type: 'button', 'aria-label': `Descer ${DIMS[d].label} um nível`, disabled: i === nivel.length - 1 ? '' : null }, icon('i-chev-r'));
    const X = el('button', { class: 'gchip__btn', type: 'button', 'aria-label': `Remover ${DIMS[d].label}`, disabled: nivel.length === 1 ? '' : null }, icon('i-x'));
    const mover = (de, para) => { const [x] = nivel.splice(de, 1); nivel.splice(para, 0, x); muda(`${DIMS[x].label} agora é o nível ${para + 1}`); };
    L.onclick = () => mover(i, i - 1); Rr.onclick = () => mover(i, i + 1);
    X.onclick = () => { nivel.splice(i, 1); muda(DIMS[d].label + ' removido'); $('#pv .gchip__btn:not(:disabled)')?.focus(); };
    li.append(el('span', { class: 'gchip__grip', 'aria-hidden': 'true' }, icon('i-grip')), el('span', { class: 'gchip__n', 'aria-hidden': 'true', text: i + 1 }), DIMS[d].label, L, Rr, X);
    li.addEventListener('dragstart', e => { dragFrom = i; li.classList.add('is-dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', d); });
    li.addEventListener('dragend', () => li.classList.remove('is-dragging'));
    li.addEventListener('dragover', e => { e.preventDefault(); li.classList.add('is-over'); });
    li.addEventListener('dragleave', () => li.classList.remove('is-over'));
    li.addEventListener('drop', e => { e.preventDefault(); li.classList.remove('is-over'); if (dragFrom >= 0 && dragFrom !== i) mover(dragFrom, i); dragFrom = -1; });
    return li;
  }));
  const kids = [list];
  if (nivel.length < 3) {
    const menu = el('div', { class: 'menu' }, Object.keys(DIMS).filter(d => !nivel.includes(d)).map(d => {
      const b = el('button', { class: 'dp__presetbtn', type: 'button', text: DIMS[d].label });
      b.onclick = () => { nivel.push(d); det.open = false; muda(`${DIMS[d].label} adicionado como nível ${nivel.length}`); };
      return b;
    }));
    const det = el('details', { class: 'chip--menu' }, [el('summary', { class: 'chip', 'aria-label': 'Adicionar nível' }, [icon('i-plus', 'icon icon--sm'), 'Nível']), menu]);
    kids.push(det);
  }
  bar.replaceChildren(el('div', { class: 'groupby__row' }, [pre, el('span', { id: 'pvNeg' })]), el('div', { class: 'groupby__row' }, [el('span', { class: 'filters__label', text: 'Agrupar por' }), ...kids]));
}
function renderColMenu() {
  $('#pColsLbl').textContent = SET_NOME[S.pv.cols];
  const menu = $('#pCols .menu'), atuais = pvKeys();
  const radios = ['resumo', 'custo', 'saidas', 'tudo', 'funil'].map(k => {
    const r = el('input', { type: 'radio', name: 'pvset', value: k, checked: S.pv.cols === k ? '' : null });
    r.onchange = () => { S.pv.cols = k; renderPivot(PV.rows, PV.tot); salvar(); $('#pCols').open = true; $(`#pCols input[value="${k}"]`)?.focus(); };
    return el('label', {}, [r, SET_NOME[k], el('span', { class: 'mval', text: SET_DICA[k] })]);
  });
  const checks = MED.filter(m => recMedido() || !(m.rec || m.soMed)).map(m => {
    const fixo = m.key === 'pDev' && devSempre();
    const c = el('input', { type: 'checkbox', value: m.key, checked: atuais.includes(m.key) ? '' : null, disabled: fixo ? '' : null });
    c.onchange = () => {
      const set = new Set(atuais); c.checked ? set.add(m.key) : set.delete(m.key);
      if (!set.size) { c.checked = true; return; }
      S.pv.custom = MED.map(x => x.key).filter(k => set.has(k)); S.pv.cols = 'custom'; renderPivot(PV.rows, PV.tot); salvar(); $('#pCols').open = true; $(`#pCols input[value="${m.key}"]`)?.focus();
    };
    return el('label', { title: fixo ? 'Sempre visível (regra da casa: devolução por afiliado em %)' : null }, [c, medLabel(m), fixo ? el('span', { class: 'mval', text: 'sempre' }) : null]);
  });
  menu.replaceChildren(el('div', { class: 'menu__sec', text: 'Conjunto' }), ...radios, el('div', { class: 'menu__sec', text: 'Escolher colunas' }), ...checks);
}
function renderPvTable() {
  const tbl = $('#pvTbl'), nivel = S.pv.nivel, tot = PV.tot;
  const arv = pvArvore(PV.rows, nivel, 0, '', tot, PV.rows, false); PV.arv = arv;
  const largo = PV.full || $('#P').clientWidth >= 760;
  const visiveis = [];
  const walk = ns => ns.forEach(no => { visiveis.push(no); if (no.filhos.length && PV.aberto.has(no.id)) walk(no.filhos); });
  walk(arv);
  const temAff = nivel.includes('afiliado');
  const nomeW = n => medir(n.nome, (n.lv ? '400' : '600') + ' 14px Inter, system-ui, sans-serif') + n.lv * 16 + 28 + 18 + (DIMS[n.d].aff && !n.last ? (largo ? 96 : 26) : 0);
  const pdV = largo ? 28 : 22;   // célula do pivot: 8 px de cada lado + folga
  const wCol = m => PV.w[m.key] || Math.ceil(Math.max(56, medir(medLabel(m), F12B) + 34,
    medir(pvFmt(m, tot, largo), F14B) + pdV, ...visiveis.map(n => medir(pvFmt(m, n.a, largo), F14B) + pdV)));
  let keys = pvKeys();
  const avail = tbl.parentElement.clientWidth - 2;
  const mCol = k => MED.find(m => m.key === k);
  const somaCols = ks => ks.reduce((s, x) => s + wCol(mCol(x)), 0);
  const conteudoDim = Math.max(150, ...visiveis.map(nomeW), medir('Total geral', F14B) + 24);
  // 1ª coluna: nunca corta o nome; no largo, recebe a sobra até 480 px (QA-33)
  const dimMax = () => largo ? Math.max(360, Math.min(480, avail - somaCols(keys))) : 360;   // o nome vem antes das colunas que podem sair
  let wDim = PV.w.dim || Math.round(Math.min(dimMax(), conteudoDim));
  if (!['tudo', 'custom'].includes(S.pv.cols) && !PV.full) {
    // cabe na largura: tira primeiro Frontends, % Recusados, CPA/FE, AOV…; Vendas, CPA e Líquido ficam (pedido do Douglas)
    // por conjunto: o que pode sair primeiro; o que dá sentido ao conjunto (Funil: oferecidos/aceitos; CPA e líquido: CPA, CPA/FE) não sai
    const semDev = devSempre() ? [] : ['pDev'];
    const ordem = { resumo: ['FP', 'pctRec', 'aov', ...semDev], custo: ['aov', ...semDev], saidas: ['PEND', 'aov', 'TX', ...semDev], funil: ['aov', ...semDev] }[S.pv.cols] || [];
    for (const k of ordem) {
      if (wDim + somaCols(keys) <= avail) break;
      if (keys.includes(k)) keys = keys.filter(x => x !== k);
    }
    // por último, a 1ª coluna encolhe (QA-16), mas não abaixo do próprio cabeçalho ("Etapa › Afiliado"): se ainda não couber, a tabela rola com a 1ª coluna fixa
    const minDim = !devSempre() ? 96 : Math.max(96, Math.min(conteudoDim, Math.ceil(medir(nivel.map(d => DIMS[d].label).join(' › '), F12B) + 40)));
    if (!PV.w.dim && wDim + somaCols(keys) > avail) wDim = Math.max(minDim, avail - somaCols(keys));
  }
  const cols = keys.map(mCol);
  const ws = [wDim, ...cols.map(wCol)];
  // 1ª coluna mais estreita que o nome: o nome quebra em 2 linhas em vez de cortar (QA-33); abaixo de 180 px fica a reticência com o title
  tbl.classList.toggle('pv--quebra', wDim >= 180 && wDim < conteudoDim);
  $('#pTitle').textContent = pvTitulo(arv, tot, keys);
  $('#pSub').textContent = `${nivel.map(d => DIMS[d].label).join(' › ')} · ${sym()} · subtotal na linha do grupo`;
  // chip: grupos com líquido negativo (só com a coluna Líquido na tela); um clique ordena por Líquido crescente (QA-18)
  const negs = recMedido() && keys.includes('SOB') ? arv.filter(n => !n.last && n.a.SOB < 0).length : 0, negBox = $('#pvNeg');
  if (negs) {
    const on = S.pv.sort && S.pv.sort.key === 'SOB' && S.pv.sort.dir === 'asc';
    const b = el('button', { class: 'chip chip--neg', type: 'button', 'aria-pressed': String(on) }, [icon('i-down', 'icon icon--sm'), `${negs} com líquido negativo`]);
    b.onclick = () => { S.pv.sort = on ? null : { key: 'SOB', dir: 'asc' }; renderPvTable(); $('#pvNeg .chip')?.focus(); };
    negBox.replaceChildren(b);
  } else negBox.replaceChildren();
  const setW = (key, i) => (w) => { PV.w[key] = w; const col = tbl.querySelectorAll('col')[i]; col.style.width = w + 'px'; ws[i] = w; tbl.style.width = ws.reduce((s, x) => s + x, 0) + 'px'; };
  const th = (txt, key, i, num, tip) => {
    const s = S.pv.sort && S.pv.sort.key === key ? S.pv.sort : null;
    const b = el('button', { class: 'th-sort', type: 'button', title: tip || null }, [txt, icon('i-sort')]);
    b.onclick = () => { S.pv.sort = s ? (s.dir === 'desc' ? { key, dir: 'asc' } : null) : { key, dir: key === 'dim' ? 'asc' : 'desc' }; renderPvTable(); };
    return el('th', { class: num ? 'num' : null, scope: 'col', 'aria-sort': s ? (s.dir === 'asc' ? 'ascending' : 'descending') : null }, [b, alca(txt, () => ws[i], setW(key === 'dim' ? 'dim' : key, i), () => { delete PV.w[key === 'dim' ? 'dim' : key]; renderPvTable(); })]);
  };
  const head = el('tr', {}, [th(nivel.map(d => DIMS[d].label).join(' › '), 'dim', 0, false), ...cols.map((m, i) => th(medLabel(m), m.key, i + 1, true, medTip(m)))]);
  const totRec = tot.pctRec;
  const maxSob = Math.max(1, ...arv.map(n => Math.abs(n.a.SOB)));
  const celula = (m, a, isTot) => {
    // mesmas casas no corpo e no total (QA-29)
    const td = el('td', { class: 'num', role: 'gridcell', text: pvFmt(m, a, largo), title: m.money && a[m.key] != null ? fm(a[m.key]) : null });
    if (m.key === 'aov' && a.aovC) { td.classList.add('contrib'); td.title = a.aov == null ? 'sem frontend pago neste grupo' : `contribuição por frontend pago: ${fm(a.aov)} (${fm(a.V)} ÷ ${plural(a.fpCtx, 'frontend pago', 'frontends pagos')})`; }
    if (m.key === 'SOB' && a.SOB < 0) td.classList.add('neg-txt');
    if (m.key === 'pctRec' && !isTot && a.pctRec != null && totRec != null && a.pctRec >= totRec + 0.10) { td.classList.add('hot'); td.title = `≥ ${pct(totRec + 0.10)} (média do total + 10 p.p.)`; }
    if (m.bar && !isTot && a.SOB) { td.classList.add('bar', a.SOB < 0 ? 'neg' : 'pos'); td.style.setProperty('--w', Math.min(100, Math.abs(a.SOB) / maxSob * 100).toFixed(1) + '%'); }
    return td;
  };
  const body = [];
  visiveis.forEach(no => {
    const folha = !no.filhos.length, exp = PV.aberto.has(no.id);
    const tr = el('tr', { class: 'pv-row' + (folha ? ' is-leaf' : ''), 'data-lvl': no.lv, 'aria-level': no.lv + 1, 'aria-expanded': folha ? null : String(exp), 'data-k': no.nome });
    const cell = el('div', { class: 'pv-cell', style: `--lvl:${no.lv}` });
    const toggle = () => { exp ? PV.aberto.delete(no.id) : PV.aberto.add(no.id); renderPvTable(); $$('#pvTbl .pv-toggle').find(b => b.dataset.id === no.id)?.focus({ preventScroll: true }); };
    if (folha) cell.append(el('span', { class: 'pv-spacer' }));
    else { const b = el('button', { class: 'pv-toggle', type: 'button', 'aria-expanded': String(exp), 'aria-label': (exp ? 'Recolher ' : 'Expandir ') + no.nome }, icon('i-chev-r')); b.dataset.id = no.id; b.onclick = e => { e.stopPropagation(); toggle(); }; cell.append(b); }
    if (DIMS[no.d].aff && !no.last) cell.append(el('span', { class: 'pv-name pv-name--aff', title: no.nome }, [el('span', { class: 'pv-code', text: no.nome }),
      largo ? el('span', { class: 'nmap', title: NMAP_TIP, text: 'não mapeado' }) : el('span', { class: 'nmap nmap--sm', title: NMAP_TIP, role: 'img', 'aria-label': 'não mapeado' }, icon('i-alert', 'icon icon--sm'))]));
    else cell.append(el('span', { class: 'pv-name' + (no.last ? ' muted-txt' : ''), text: no.nome, title: no.nome }));
    const f = DIMS[no.d].filtro;
    if (f && !(f === 'etapas' && S.etapas.length === 1 && S.etapas[0] === no.k)) {
      const fb = el('button', { class: 'pv-filter', type: 'button', 'aria-label': `Filtrar a página por ${no.nome}`, 'data-tip': `Filtrar a página por ${no.nome}` }, icon('i-funnel', 'icon icon--sm'));
      fb.onclick = e => { e.stopPropagation(); if (!S[f].includes(no.k)) S[f].push(no.k); tipHide(); render(); toast(`Filtro aplicado: ${no.nome}`); };
      cell.append(fb);
    }
    tr.append(el('td', { role: 'gridcell' }, cell), ...cols.map(m => celula(m, no.a)));
    if (!folha) tr.addEventListener('click', e => { if (!e.target.closest('button')) toggle(); });
    body.push(tr);
  });
  if (!body.length) body.push(el('tr', {}, el('td', { class: 'pv-empty', colspan: cols.length + 1, text: 'Nada neste recorte.' })));
  const foot = el('tr', {}, [el('td', { class: 'tbl-total-label', text: 'Total geral' }), ...cols.map(m => celula(m, tot, true))]);
  tbl.replaceChildren(el('colgroup', {}, ws.map(w => el('col', { style: `width:${w}px` }))), el('thead', {}, head), el('tbody', {}, body), el('tfoot', {}, foot));
  tbl.style.width = ws.reduce((s, x) => s + x, 0) + 'px';
  PV.cols = cols; PV.temAff = temAff;
  fades(tbl.parentElement);
}
const pvAbrir = () => { const f = ns => ns.forEach(n => { if (n.filhos.length) { PV.aberto.add(n.id); f(n.filhos); } }); f(PV.arv); renderPvTable(); };
const pvFechar = () => { PV.aberto.clear(); renderPvTable(); };
function pvCopiar() {
  const cols = PV.cols || pvKeys().map(k => MED.find(m => m.key === k));
  const linhas = [linhaTopo(), [S.pv.nivel.map(d => DIMS[d].label).join(' > '), ...cols.map(m => medLabel(m) + (m.money ? ` (${S.moeda})` : ''))].join('\t')];
  const val = (m, a) => { const v = a[m.key]; if (v == null) return ''; return m.int ? String(v) : m.pct ? nf2.format(v * 100) : nf2.format(v / 100); };
  let n = 0;
  const walk = ns => ns.forEach(no => { n++; linhas.push(['  '.repeat(no.lv) + no.nome, ...cols.map(m => val(m, no.a))].join('\t')); if (no.filhos.length && PV.aberto.has(no.id)) walk(no.filhos); });
  walk(PV.arv);
  linhas.push(['Total geral', ...cols.map(m => val(m, PV.tot))].join('\t'));
  exportar(linhas.join('\n'), n, 'pivot');
}
$('#pOpen').onclick = pvAbrir; $('#pClose').onclick = pvFechar; $('#pCopy').onclick = pvCopiar;
$('#pmOpen').onclick = () => { $('#pMore').open = false; pvAbrir(); };
$('#pmClose').onclick = () => { $('#pMore').open = false; pvFechar(); };
$('#pmCopy').onclick = () => { $('#pMore').open = false; pvCopiar(); };
telaCheia($('#P'), $('#pFull'), on => { PV.full = on; renderPvTable(); });

/* ===================== tabelão ===================== */
const TB_ST = [
  ['todos', 'Todos', () => true], ['pagos', 'Pagos', r => r.venda, 'Itens que contam como venda: pagos e com reembolso solicitado. É a mesma base dos "itens vendidos" do cartão Vendas.'],
  ['rec', 'Recusados', r => r.st === 'PAYMENT_ERROR'], ['pend', 'Pendentes', r => r.st === 'AWAITING_PAYMENT'], ['ofertas', 'Ofertas recusadas', r => r.st === 'CANCELLED', 'Oferta de upsell/downsell que o cliente recusou (não é recusa de pagamento).'],
  ['reemb', 'Reembolso', r => /^REFUND/.test(r.st), 'Reembolsados e reembolsos solicitados.'],
];
// total do Valor nos chips que não são venda: soma o valor das linhas, com o nome certo (QA-28)
const TB_TOT_ROT = { pend: 'em aberto', rec: 'no cartão', ofertas: 'ofertado' };
function realce(txt, q) {
  txt = String(txt ?? '');
  if (!q) return [txt];
  // normaliza caractere a caractere para manter os índices do texto original
  let norm = '', map = [];
  for (let i = 0; i < txt.length; i++) { const c = normTxt(txt[i]); for (let j = 0; j < c.length; j++) { norm += c[j]; map.push(i); } }
  const out = []; let pos = 0, at = norm.indexOf(q);
  while (at >= 0 && q.length) {
    const a = map[at], b = map[at + q.length - 1] + 1;
    if (a > pos) out.push(txt.slice(pos, a));
    out.push(el('mark', { text: txt.slice(a, b) })); pos = b; at = norm.indexOf(q, at + q.length);
  }
  if (pos < txt.length) out.push(txt.slice(pos));
  return out;
}
const TB = { rows: [], w: {} };
const muted = t => el('span', { class: 'muted-txt', text: t });
const pedTxt = r => r.num != null ? '#' + r.num : r.numFrente != null ? '↳ #' + r.numFrente : r.ses >= 0 ? '↳' : '—';
/* m = texto que a célula mostra (para medir a largura); mf = fonte; mpad = sobra além do texto; mmax = teto */
const PILL_PAD = 12 + 4 + 14 + 2 + 24;   // ícone + espaço + padding + borda da pill + padding da célula
const TCOLS = [
  { key: 'quando', label: 'Data/hora', short: 'Data', w: 96, get: r => r.ms, render: (r, q, comp) => comp ? [fmtDH(r).slice(-5), el('span', { class: 'sub', text: fmtDH(r).slice(0, -6) })] : [fmtDH(r)], cls: (r, comp) => comp ? 'two' : null, copy: r => fmtDH(r), fixa: true, m: r => fmtDH(r) },
  { key: 'pedido', label: 'Pedido', w: 80, get: r => r.num ?? (r.numFrente != null ? r.numFrente + 0.5 : null), busca: true,
    render: (r, q) => r.num != null ? [el('span', { title: 'id ' + r.id }, realce('#' + r.num, q))] : r.ses >= 0 ? [el('span', { class: 'muted-txt', title: r.numFrente != null ? `oferta do frontend #${r.numFrente}` : 'oferta (upsell/downsell)' }, realce(pedTxt(r), q))] : [muted('—')],
    copy: r => r.num != null ? '#' + r.num : r.numFrente != null ? '↳ #' + r.numFrente : '', m: pedTxt },
  { key: 'loja', label: 'Loja', w: 90, get: r => r.lojaNome, render: (r, q) => realce(r.lojaNome, q), copy: r => r.lojaNome, m: r => r.lojaNome, mmax: 220 },
  { key: 'aff', label: 'Afiliado', w: 212, get: r => r.aff, title: r => r.aff ? r.aff + ' · ' + NMAP_TIP : 'sem afiliado', render: (r, q, comp) => affCell(r.aff, q, !comp), cls: (r, comp) => r.aff ? 'two' : null, copy: r => r.aff || '',
    m: r => r.aff || 'sem afiliado', mf: F14B, mpad: 6 + 88 + 24 },
  { key: 'etapa', label: 'Etapa', w: 80, get: r => ORD_ETAPA.indexOf(r.etapa), render: r => [el('span', { class: 'pill pill--etapa', text: ETAPA[r.etapa] || r.etapa })], copy: r => ETAPA[r.etapa] || r.etapa, m: r => ETAPA[r.etapa] || r.etapa, mf: '500 12px Inter, system-ui, sans-serif', mpad: 16 + 2 + 24 },
  { key: 'prod', label: 'Produto', w: 120, get: r => r.prod, render: (r, q) => realce(r.prod, q), copy: r => r.prod, title: r => r.prod, m: r => r.prod, mmax: 320, sobra: 480 },
  { key: 'status', label: 'Status', w: 110, get: r => stInfo(r)[0], render: (r, q, comp) => [pill(r, comp)], copy: r => stInfo(r)[0], m: r => stInfo(r)[0], mf: F12B, mpad: PILL_PAD },
  { key: 'valor', label: 'Valor', w: 80, num: true, get: r => r.valor, render: r => [fn(r.valor)], copy: r => nf2.format(r.valor / 100), cls: r => r.venda ? null : 'out', title: r => r.venda ? fm(r.valor) : `fora da soma: ${stInfo(r)[0]}`, tot: a => a.V, m: r => fn(r.valor) },
  { key: 'cpa', label: 'CPA', w: 72, num: true, get: r => r.venda ? r.cpaV : null, render: r => [r.venda ? fn(r.cpaV) : muted('—')],
    title: r => r.venda ? null : (r.cpa ? `CPA informado ${fm(r.cpa)}, só vale com venda` : 'só vale com venda'), copy: r => r.venda ? nf2.format(r.cpaV / 100) : '', tot: a => a.CPA, m: r => r.venda ? fn(r.cpaV) : '—' },
  { key: 'sob', label: 'Líquido', w: 80, num: true, get: r => r.venda ? r.sobra : null, render: r => [r.venda ? fn(r.sobra) : muted('—')], cls: r => r.venda && r.sobra < 0 ? 'neg-txt' : null, copy: r => r.venda ? nf2.format(r.sobra / 100) : '', tot: a => a.SOB,
    tip: 'Vendas − Reembolso − CPA − Taxas Paggins, antes do produto e do frete.', m: r => r.venda ? fn(r.sobra) : '—' },
  // opcionais (menu Colunas)
  { key: 'mt', label: 'Pagamento', w: 90, opc: true, get: r => r.mt ? MET[r.mt] || r.mt : null, render: r => [r.mt ? MET[r.mt] || r.mt : muted('—')], copy: r => r.mt ? MET[r.mt] || r.mt : '', m: r => r.mt ? MET[r.mt] || r.mt : '—' },
  { key: 'desc', label: 'Desconto', w: 80, opc: true, num: true, get: r => r.desc || null, render: r => r.desc ? [fn(r.desc)] : [], copy: r => r.desc ? nf2.format(r.desc / 100) : '', tot: a => a.DESC, m: r => r.desc ? fn(r.desc) : '' },
  { key: 'frete', label: 'Frete', w: 72, opc: true, num: true, get: r => r.venda ? r.frete : null, render: r => [r.venda && r.frete != null ? fn(r.frete) : muted('—')], copy: r => r.venda && r.frete != null ? nf2.format(r.frete / 100) : '', tot: a => a.FRETE,
    tip: 'Frete informado pela Paggins (hoje vem 0 em todos os pedidos).', m: r => r.venda && r.frete != null ? fn(r.frete) : '—' },
  { key: 'tx', label: 'Taxas Paggins', w: 90, opc: true, num: true, get: r => r.venda ? r.txV : null, render: r => [r.venda ? fn(r.txV) : muted('—')], copy: r => r.venda ? nf2.format(r.txV / 100) : '', tot: a => a.TX, m: r => r.venda ? fn(r.txV) : '—' },
  { key: 're', label: 'Reembolso', w: 80, opc: true, num: true, get: r => r.reV || null, render: r => r.reV ? [fn(r.reV)] : [], cls: r => r.reV ? 'neg-txt' : null, copy: r => r.reV ? nf2.format(r.reV / 100) : '', tot: a => a.RE, m: r => r.reV ? fn(r.reV) : '' },
  { key: 'dev', label: 'Devol. Total', w: 80, opc: true, num: true, get: r => r.venda && r.valor ? r.reV / r.valor : null, render: r => [r.venda && r.valor ? pct(r.reV / r.valor) : muted('—')], copy: r => r.venda && r.valor ? nf2.format(r.reV / r.valor * 100) : '', totTxt: a => pct(a.pDev),
    tip: 'Devol. Total = (reembolso + chargeback) ÷ vendas. Hoje é só o reembolso: o chargeback ainda não vem da API.', m: r => r.venda && r.valor ? pct(r.reV / r.valor) : '—' },
  { key: 'id', label: 'Id do pedido', w: 120, opc: true, get: r => r.id, render: (r, q) => realce(r.id, q), copy: r => r.id, title: r => r.id, m: r => r.id, mmax: 340 },
  { key: 'cupom', label: 'Cupom', w: 80, opc: true, get: r => r.cupom, render: (r, q) => r.cupom ? realce(r.cupom, q) : [], copy: r => r.cupom || '', m: r => r.cupom || '' },
];
// sem frontend no filtro não há líquido do funil: a coluna vira Contribuição líquida (QA-13)
const tbLabel = c => c.key === 'sob' && !recMedido() ? 'Contrib. líquida' : c.label;
const tbTip = c => c.key === 'sob' && !recMedido() ? 'Vendas − Reembolso − Taxas Paggins da linha. Sem CPA: o CPA é pago no frontend.' : c.tip;
const TB_PADRAO = TCOLS.filter(c => !c.opc).map(c => c.key);
const COMPACT = ['quando', 'aff', 'status', 'valor'];
function tbVisiveis() {
  const f = TB_ST.find(s => s[0] === S.tb.st)[2], q = normTxt(S.tb.q.trim());
  let out = TB.rows.filter(f);
  // a busca acha o que a tela mostra, inclusive "↳ #64" das ofertas (QA-30)
  if (q) out = out.filter(r => [r.num != null ? '#' + r.num : '', r.numFrente != null ? '↳ #' + r.numFrente : '', r.ses >= 0 ? '↳' : '', r.id, r.sesId, r.prod, r.aff, r.lojaNome, r.loja, r.cupom].some(v => normTxt(v).includes(q)));
  const c = TCOLS.find(c => c.key === S.tb.sort.key) || TCOLS[0], k = S.tb.sort.dir === 'asc' ? 1 : -1;
  out = out.slice().sort((a, b) => {
    const x = c.get(a), y = c.get(b);
    if (x == null && y == null) return 0; if (x == null || x === '') return 1; if (y == null || y === '') return -1;   // vazios sempre no fim
    return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR')) * k || b.ms - a.ms;
  });
  return out;
}
function renderTbCols(compacto) {
  const atuais = S.tb.cols || (compacto ? COMPACT : TB_PADRAO);
  const menu = $('#tCols .menu');
  const checks = TCOLS.map(c => {
    const cb = el('input', { type: 'checkbox', value: c.key, checked: atuais.includes(c.key) ? '' : null, disabled: c.fixa ? '' : null });
    cb.onchange = () => {
      const set = new Set(atuais); cb.checked ? set.add(c.key) : set.delete(c.key);
      S.tb.cols = TCOLS.map(x => x.key).filter(k => set.has(k)); renderTabela(); salvar(); $('#tCols').open = true; $(`#tCols input[value="${c.key}"]`)?.focus();
    };
    return el('label', {}, [cb, tbLabel(c), c.opc ? null : el('span', { class: 'mval', text: 'padrão' })]);
  });
  const reset = el('button', { class: 'btn btn--ghost btn--sm', type: 'button', text: 'Voltar ao padrão', disabled: S.tb.cols ? null : '' });
  reset.onclick = () => { S.tb.cols = null; renderTabela(); salvar(); $('#tCols summary').focus(); $('#tCols').open = false; };
  menu.replaceChildren(el('div', { class: 'menu__sec', text: 'Colunas do tabelão' }), ...checks, el('div', { class: 'menu__foot' }, reset));
  $('#tColsN').hidden = !S.tb.cols; $('#tColsN').textContent = S.tb.cols ? S.tb.cols.length : '';
}
function renderTabela(rows) {
  if (rows) TB.rows = rows;
  const all = TB.rows.length;
  $('#tSub').textContent = `${plural(all, 'pedido', 'pedidos')} · 1 linha por item de pedido · valores em ${sym()} · dia de Brasília`;
  $('#tSt').replaceChildren(...TB_ST.map(([k, nome, f, dica]) => {
    const n = TB.rows.filter(f).length;
    const b = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(S.tb.st === k), 'data-st': k, 'data-tip': dica || null }, [nome + ' ', el('span', { class: 'n', text: `(${nf0.format(n)})` })]);
    b.onclick = () => { S.tb.st = k; renderTabela(); $(`#tSt [data-st="${k}"]`)?.focus(); };
    return b;
  }));
  const compacto = $('#T').clientWidth < 560 && !S.tb.cols && !$('#T').classList.contains('is-full');
  renderTbCols(compacto);
  const escolhidas = S.tb.cols || (compacto ? COMPACT : TB_PADRAO);
  const cols = TCOLS.filter(c => escolhidas.includes(c.key));
  const vis = tbVisiveis(), q = normTxt(S.tb.q.trim());
  const tbl = $('#tTbl'); tbl.classList.toggle('is-compact', compacto);
  // total do rodapé (antes das larguras, para medir)
  const a = nova(); vis.forEach(r => { soma(a, r); if (r.venda && inF(r)) a.FRETE = (a.FRETE || 0) + (r.frete || 0); }); fin(a);
  const rotV = TB_TOT_ROT[S.tb.st], somaV = vis.reduce((s, r) => s + r.valor, 0);
  const totVal = c => c.totTxt ? null : !c.tot ? null : c.key === 'valor' && rotV ? somaV : (c.tot(a) || 0);
  const totTxt = c => c.totTxt ? c.totTxt(a) : !c.tot ? '' : compacto ? fkc(totVal(c)) : fn(totVal(c));
  // larguras medidas pelo conteúdo (rótulo, linhas e total), com teto; o Produto recebe a sobra (QA-02, QA-33)
  const amostra = vis.length > 1500 ? vis.slice(0, 1500) : vis;
  const medeCol = (c, comp) => {
    const lab = medir(comp && c.short ? c.short : tbLabel(c), F12B) + 40;
    if (!c.m) return Math.max(c.w, lab);
    let mx = 0; for (const r of amostra) { const t = comp && c.key === 'status' ? (CURTO[stInfo(r)[0]] || stInfo(r)[0]) : c.m(r); const w = medir(t, c.mf || F14); if (w > mx) mx = w; }
    const tw = (c.tot || c.totTxt) ? medir(totTxt(c), F14B) + 28 : 0;
    return Math.max(c.w, lab, mx + (c.mpad || 28), tw);
  };
  let ws;
  if (compacto) {
    // celular: Data, Status e Valor pelo conteúdo; o Afiliado fica com o resto (QA-14)
    const avail = $('#tScroll').clientWidth - 2, pad = 12;
    const wq = Math.max(medir('00:00', F14), medir('00/00', '400 12px Inter, system-ui, sans-serif'), medir('Total', F14B), medir('Data', F12B) + 20) + pad;
    let wst = 0; for (const r of amostra) wst = Math.max(wst, medir(CURTO[stInfo(r)[0]] || stInfo(r)[0], F12B)); wst += 6 + 6 + 2 + pad;
    let wv = 0; for (const r of amostra) wv = Math.max(wv, medir(fn(r.valor), F14)); wv = Math.max(wv, medir(totTxt(TCOLS.find(c => c.key === 'valor')), F14B), medir('Valor', F12B) + 20) + pad;
    const wa = Math.max(84, avail - wq - wst - wv);
    const W = { quando: wq, aff: wa, status: wst, valor: wv };
    ws = cols.map(c => Math.ceil(W[c.key] || 80));
  } else {
    ws = cols.map(c => TB.w[c.key] || Math.ceil(Math.min(c.mmax || 9999, medeCol(c, false))));
    const avail = $('#tScroll').clientWidth - 2, ip = cols.findIndex(c => c.sobra);
    const tot = ws.reduce((s, x) => s + x, 0);
    if (ip >= 0 && !TB.w.prod && tot < avail) { const cheio = Math.min(cols[ip].sobra, medeCol(cols[ip], false)); ws[ip] += Math.max(0, Math.min(avail - tot, cheio - ws[ip])); }
    // sem espaço: o Produto cede só se isso evita a rolagem (até 118 px; o nome inteiro fica no title); se a rolagem é inevitável, o nome fica inteiro
    else if (ip >= 0 && !TB.w.prod && tot > avail && ws[ip] - (tot - avail) >= 118) ws[ip] -= tot - avail;
  }
  const head = el('tr', {}, cols.map((c, i) => {
    const s = S.tb.sort.key === c.key ? S.tb.sort : null, lab = compacto && c.short ? c.short : tbLabel(c);
    const b = el('button', { class: 'th-sort', type: 'button', title: tbTip(c) || null }, [lab, icon('i-sort')]);
    b.onclick = () => { S.tb.sort = s ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: c.num || c.key === 'quando' ? 'desc' : 'asc' }; renderTabela(); $$('#tTbl .th-sort')[i]?.focus(); };
    return el('th', { class: c.num ? 'num' : null, scope: 'col', 'aria-sort': s ? (s.dir === 'asc' ? 'ascending' : 'descending') : null },
      [b, alca(lab, () => ws[i], (w) => { TB.w[c.key] = w; ws[i] = w; tbl.querySelectorAll('col')[i].style.width = w + 'px'; tbl.style.width = ws.reduce((a, x) => a + x, 0) + 'px'; }, () => { delete TB.w[c.key]; renderTabela(); })]);
  }));
  const lim = vis.slice(0, 3000);
  const body = lim.length ? lim.map(r => el('tr', {}, cols.map(c => el('td', { class: [c.num ? 'num' : '', c.cls ? c.cls(r, compacto) || '' : ''].join(' ').trim() || null, title: c.title ? c.title(r) : null }, c.render(r, q, compacto)))))
    : [el('tr', {}, el('td', { class: 'empty-row', colspan: cols.length, text: S.tb.q ? `Nenhuma linha com "${S.tb.q}". Confira a busca ou troque o status.` : 'Nenhuma linha neste status.' }))];
  const foot = el('tr', {}, cols.map((c, i) => {
    if (i === 0) return el('td', { class: 'tbl-total-label two' }, ['Total', el('span', { class: 'sub', text: plural(vis.length, 'linha', 'linhas') })]);
    if (c.totTxt) return el('td', { class: 'num', text: c.totTxt(a) });
    if (!c.tot) return el('td');
    const v = totVal(c);
    return el('td', { class: 'num two' + (c.key === 'sob' && v < 0 ? ' neg-txt' : ''), title: fm(v) }, [totTxt(c), c.key === 'valor' ? el('span', { class: 'sub', text: rotV || 'só vendas' }) : null]);
  }));
  tbl.replaceChildren(el('colgroup', {}, ws.map(w => el('col', { style: `width:${w}px` }))), el('thead', {}, head), el('tbody', {}, body), el('tfoot', {}, foot));
  tbl.style.width = ws.reduce((s, x) => s + x, 0) + 'px';
  tbl.style.minWidth = '100%';
  fadeH($('#tScroll'));
  if (vis.length > 3000) toast('Mostrando as primeiras 3.000 linhas; o Exportar leva todas.');
}
$('#tQ').addEventListener('input', e => { S.tb.q = e.target.value; renderTabela(); });
$('#tCopy').addEventListener('click', () => {
  const vis = tbVisiveis();
  const extra = [['sessao_id', r => r.sesId], ['loja (código)', r => r.loja], ['moeda', r => r.moeda], ['quantidade', r => String(r.q)], ['dia', r => r.dia]];
  const linhas = [linhaTopo() + (S.tb.st !== 'todos' ? ' · status: ' + TB_ST.find(s => s[0] === S.tb.st)[1] : '') + (S.tb.q ? ` · busca: ${S.tb.q}` : ''),
    [...TCOLS.map(c => tbLabel(c) + (c.num && c.key !== 'dev' ? ` (${S.moeda})` : c.key === 'dev' ? ' (%)' : '')), ...extra.map(x => x[0])].join('\t'),
    ...vis.map(r => [...TCOLS.map(c => String(c.copy(r) ?? '').replace(/[\t\n]/g, ' ')), ...extra.map(x => x[1](r))].join('\t'))];
  exportar(linhas.join('\n'), vis.length, 'vendas');
});
telaCheia($('#T'), $('#tFull'), () => renderTabela());

/* ===================== vazio ===================== */
function renderVazio(on) {
  $('#conteudo').hidden = on; $('#vazio').hidden = !on;
  if (!on) return;
  const bts = [];
  const bv = botaoVolta(); if (bv) { bv.classList.remove('btn--ghost', 'voltar'); bts.push(bv); }   // QA-10: o "voltar" continua aqui
  // só há testes no período: oferece ligar "Incluir testes" (QA-30)
  const soTestes = !S.testes && R.some(r => r.dia < INI_COM && r.dia >= S.per.ini && r.dia <= S.per.fim && r.moeda === S.moeda);
  if (soTestes) { const t = el('button', { class: 'btn', type: 'button', text: 'Incluir testes' }); t.onclick = () => { S.testes = true; render(); }; bts.push(t); }
  const b = el('button', { class: 'btn', type: 'button', text: 'Ver tudo o que tem' });
  b.onclick = () => { const [a, z] = presetRange('Tudo o que tem'); setPer('Tudo o que tem', a, z); render(); };
  bts.push(b);
  $('#vazio').replaceChildren(el('div', { class: 'state' }, [el('span', { class: 'state__icon' }, icon('i-filter-off')),
    el('h2', { class: 'state__title', text: `Sem pedidos ${perFrase(S.per.ini, S.per.fim)} (${sym()}).` }),
    el('p', { class: 'state__text', text: `Filtros: ${filtrosTxt()}.${soTestes ? ' Neste período só há pedidos de teste.' : ''}` }), el('div', { class: 'state__acts' }, bts)]));
}

/* ===================== render geral ===================== */
/* ===================== Economia por frontend pago: de onde vem (Funil) × para onde vai (faixa) ===================== */
const repartir = calc.repartir;
// etapa do funil = prefixo do produto (texto antes de " - "): Frontend → OTO1 (1A + 1B) → LASTCHANCE1 → OTO2 → LASTCHANCE2 → OTO3 …
// código fora do padrão OTO<n>/LASTCHANCE<n> (ex.: "OTO" sem número) ou oferta sem prefixo vai para "Outras ofertas", no fim
const FU = { dados: null, rows: null };
const fuEtapa = calc.etapaFunil, fuCalc = calc.funil;
const fuNome = k => k === 'FE' ? 'Frontend' : k === 'OUT' ? 'Outras ofertas' : k;
function fuSub(x) {
  if (x.k === 'FE') return 'base: ' + plural(x.ac, 'frontend pago', 'frontends pagos');
  const tipo = [...x.tipos.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => ETAPA[t] || t).join(' / ');
  const vs = [...x.var.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const det = x.k === 'OUT' ? [...x.var.keys()].join(', ') : vs.length > 1 || (vs.length === 1 && vs[0][0]) ? vs.map(([v, y]) => `${v}: ${nf0.format(y.ac)} de ${nf0.format(y.of)}`).join(' · ') : '';
  return [tipo, det].filter(Boolean).join(' · ');
}
// seletor de loja do Funil = atalho do filtro global de Loja (espelha o filtro; os dois lados fecham no mesmo AOV)
function renderLojaFunil(linhasPer) {
  const sel = $('#uLoja'), lojas = new Map();
  linhasPer.filter(r => r.moeda === S.moeda).forEach(r => { const x = lojas.get(r.loja) || { nome: r.lojaNome, fp: 0 }; if (r.frente && r.venda) x.fp++; lojas.set(r.loja, x); });
  const ops = [el('option', { value: '', text: 'Todas as lojas' })];
  if (S.lojas.length > 1) ops.push(el('option', { value: '__filtro', text: `${S.lojas.length} lojas (filtro)` }));
  ops.push(...[...lojas.entries()].sort((a, b) => b[1].fp - a[1].fp || a[1].nome.localeCompare(b[1].nome)).map(([c, x]) => el('option', { value: c, text: x.nome })));
  sel.replaceChildren(...ops);
  sel.value = S.lojas.length === 1 ? S.lojas[0] : S.lojas.length > 1 ? '__filtro' : '';
}
$('#uLoja').addEventListener('change', e => { const v = e.target.value; if (v === '__filtro') return; S.lojas = v ? [v] : []; render(); $('#uLoja').focus(); });

function renderFunil(rows) {
  const f = fuCalc(rows); FU.dados = f; FU.rows = rows;
  const lojaTxt = S.lojas.length === 1 ? LOJA_NOME[S.lojas[0]] : S.lojas.length > 1 ? `${S.lojas.length} lojas` : 'todas as lojas';
  $('#uSub').textContent = `${lojaTxt} · ${sym()} por frontend pago · take rate sobre frontends pagos (sessões)`;
  const body = $('#uBody');
  if (!f.FP) { body.replaceChildren(el('p', { class: 'fu-vazio', text: 'Sem frontends pagos neste recorte: sem base para o funil.' })); $('#uSoma').replaceChildren(); return f; }
  const cab = el('div', { class: 'fu-row fu-row--head', 'aria-hidden': 'true' }, [
    el('span', { text: 'Etapa' }), el('span', { text: 'Take rate sobre frontends pagos' }),
    el('span', { class: 'num', text: 'Take da oferta registrada' }), el('span', { class: 'num', text: `${sym()} por FE pago` })]);
  const barra = (w, txt, tip) => el('span', { class: 'fu-barra', title: tip }, [el('span', { class: 'fu-trilho' }, el('span', { class: 'fu-fill', style: `width:${(Math.max(0, Math.min(1, w)) * 100).toFixed(2)}%` })), el('span', { class: 'fu-pri', text: txt })]);
  const met = (lab, val, sub, tip) => el('span', { class: 'num fu-m', title: tip || null }, [el('span', { class: 'fu-lab', text: lab }), el('span', { class: 'fu-v', text: val }), sub ? el('span', { class: 'fu-msub', text: sub }) : null]);
  // etapa 0: pagamento do frontend (a mesma conta do % Recusados)
  const pag = el('div', { class: 'fu-row is-pag', role: 'listitem', 'data-k': 'PAG', 'aria-label': `Pagamento no frontend: ${pct(f.aprov)} das tentativas viram frontend pago (${nf0.format(f.FP)} de ${nf0.format(f.tent)}); ${pct(1 - f.aprov)} recusadas` }, [
    el('span', { class: 'fu-nome' }, [el('b', { text: 'Pagamento' }), el('span', { class: 'fu-sub', text: `${nf0.format(f.tent)} tentativas no frontend → ${nf0.format(f.FP)} pagos` })]),
    barra(f.aprov, pct(f.aprov), 'Frontends pagos ÷ (frontends pagos + recusados). O resto é o % Recusados do grupo Pagamento.'),
    met('% Recusados', pct(f.tent ? 1 - f.aprov : null), 'recusadas', 'Tentativas recusadas no frontend ÷ (frontends pagos + recusados): o mesmo % Recusados dos cartões.'),
    met(`${sym()} por FE pago`, '—')]);
  const linhas = f.et.map(x => {
    const fe = x.k === 'FE';
    const tipOf = `Ofertas registradas = pedidos da etapa pagos + oferta recusada (o cliente clicou em sim ou não). Quem fechou a página não aparece.${x.outros ? ` Fora da conta: ${plural(x.outros, 'pedido pendente ou recusado no cartão', 'pedidos pendentes ou recusados no cartão')}.` : ''}`;
    const aria = fe ? `Frontend: ${plural(f.FP, 'frontend pago', 'frontends pagos')}, a base (100%); ${fm(x.Vfp)} por frontend pago` : `${fuNome(x.k)}: ${pct(x.takeFP)} dos frontends pagos (${nf0.format(x.ac)} de ${nf0.format(f.FP)}); take da oferta registrada ${pct(x.takeOf)} (${nf0.format(x.ac)} de ${nf0.format(x.of)}); ${fm(x.Vfp)} por frontend pago`;
    return el('div', { class: 'fu-row' + (fe ? ' is-base' : '') + (x.k === 'OUT' ? ' is-out' : ''), role: 'listitem', 'aria-label': aria, 'data-k': x.k }, [
      el('span', { class: 'fu-nome' }, [el('b', { text: fuNome(x.k) }), el('span', { class: 'fu-sub', text: fuSub(x) })]),
      barra(x.takeFP, pct(x.takeFP), fe ? `${plural(f.FP, 'frontend pago', 'frontends pagos')} = 100% (a base do funil)` : `${nf0.format(x.ac)} aceitos ÷ ${nf0.format(f.FP)} frontends pagos`),
      met('Take da oferta registrada', fe ? '—' : pct(x.takeOf), fe ? null : `${nf0.format(x.ac)} de ${nf0.format(x.of)}`, fe ? null : tipOf),
      met(`${sym()} por FE pago`, fn(x.Vfp), null, `Receita da etapa ${fm(x.V)} ÷ ${plural(f.FP, 'frontend pago', 'frontends pagos')}.`)]);
  });
  body.replaceChildren(cab, el('div', { class: 'fu-list', role: 'list', 'aria-label': 'Etapas do funil, na ordem' }, [pag, ...linhas]));
  const ignora = S.etapas.length || S.prods.length;
  $('#uSoma').replaceChildren(
    el('span', { class: 'eco-soma__eq' }, ['Frontend ', el('b', { text: fm(f.feFP) }), ' + ofertas ', el('b', { text: fm(f.ofFP) }), ' = ', el('b', { class: 'eco-soma__tot', text: `AOV ${fm(f.aov)}` })]),
    el('span', { class: 'eco-soma__det', text: `upsell + downsell = ${pct(f.Vtot ? f.ofFP / f.aov : null)} do AOV${ignora ? ' · sem o filtro de Etapa/Produto (o funil precisa de todas as etapas)' : ''}` }));
  return f;
}
function fuCopiar() {
  const f = FU.dados; if (!f || !f.FP) return;
  const linhas = [linhaTopo(), ['Etapa', 'Take rate sobre frontends pagos (%)', 'Ofertas registradas', 'Aceitos', 'Take da oferta registrada (%)', `Receita (${S.moeda})`, `${S.moeda} por frontend pago`].join('\t')];
  const p2 = v => v == null ? '' : nf2.format(v * 100);
  linhas.push(['Pagamento (tentativas → pagos)', p2(f.aprov), f.tent, f.FP, '', '', ''].join('\t'));
  f.et.forEach(x => linhas.push([fuNome(x.k), p2(x.takeFP), x.k === 'FE' ? '' : x.of, x.ac, p2(x.takeOf), nf2.format(x.V / 100), x.Vfp == null ? '' : nf2.format(x.Vfp / 100)].join('\t')));
  linhas.push(['AOV', '', '', '', '', nf2.format(f.Vtot / 100), nf2.format(f.aov / 100)].join('\t'));
  exportar(linhas.join('\n'), f.et.length + 1, 'funil');
}
$('#uCopy').onclick = fuCopiar;

function render() {
  // "Tudo o que tem" acompanha o filtro de testes (o início muda quando liga ou desliga)
  if (S.per.nome === 'Tudo o que tem') {
    const [a, z] = presetRange('Tudo o que tem');
    if (a !== S.per.ini || z !== S.per.fim) { S.per.ini = a; S.per.fim = z; if (granOk(S.gran, a, z) !== true) { S.gran = granDe(S.per.nome, a, z); S.granManual = false; } dp.sync(); }
  }
  // moeda: se a escolhida sumiu do período, volta para USD (ou a de mais vendas) e avisa
  const linhasPer = linhasTeste().filter(r => r.dia >= S.per.ini && r.dia <= S.per.fim);
  const presentes = new Map();
  linhasPer.forEach(r => presentes.set(r.moeda, (presentes.get(r.moeda) || 0) + (r.venda ? 1 : 0)));
  const aviso = $('#faviso');
  S.avisoMoeda = null;
  if (presentes.size && !presentes.has(S.moeda)) {
    const antes = S.moeda;
    S.moeda = presentes.has('USD') ? 'USD' : [...presentes.entries()].sort((a, b) => b[1] - a[1])[0][0];
    S.avisoMoeda = `Sem pedidos em ${SIMB[antes]} neste período; mostrando ${SIMB[S.moeda]}.`;
  }
  aviso.hidden = !S.avisoMoeda; aviso.textContent = S.avisoMoeda || '';
  $$('.js-moeda').forEach(x => x.textContent = sym());
  if (S.etapas.length) { const pres = ['MAIN', 'UPSELL', 'DOWNSELL', 'BUMP'].filter(e => linhasTeste().some(r => r.etapa === e)); S.etapas = S.etapas.filter(e => pres.includes(e)); }
  renderFiltros(linhasPer);
  renderLojaFunil(linhasPer);

  const rows = filtra(S.per.ini, S.per.fim, null);
  const a = aggr(rows);
  const prev = anterior(), pr = S.testes ? [] : filtra(prev.ini, prev.fim, prev.cut), p = aggr(pr);   // com testes: comparação desligada
  const base = {
    ok: !S.testes && p.FP > 0,
    motivo: S.testes ? 'Comparação desligada com testes.' : prev.fim < INI_COM ? `Sem comparação: a Paggins começou a vender em ${dm(INI_COM)}.` : `Sem comparação: sem frontends pagos em ${perTxt(prev.ini, prev.fim)}.`,
    moedas: [...presentes.entries()].sort((x, y) => y[1] - x[1]),
    ofertas: rows.filter(r => inF(r) && r.st === 'CANCELLED' && !r.frente).length,
  };
  renderCarimbo();
  if (!a.n) { $('#concl').textContent = `Sem pedidos ${perFrase(S.per.ini, S.per.fim)} (${sym()}).`; renderVazio(true); salvar(); return; }
  renderVazio(false);
  // por dia (sparklines)
  const dias = []; for (let d = S.per.ini; d <= S.per.fim; d = addD(d, 1)) dias.push(d);
  const pd = new Map(dias.map(d => [d, nova()])); rows.forEach(r => soma(pd.get(r.dia), r));
  const porDia = dias.length <= 400 ? dias.map(d => fin(pd.get(d))) : [];
  // alertas do título: afiliado com líquido negativo e ≥ 5% das vendas; AOV de hoje abaixo do L0
  const af = new Map(); rows.forEach(r => { const k = r.aff ?? ''; if (!af.has(k)) af.set(k, nova()); soma(af.get(k), r); });
  const piores = [...af.entries()].filter(([k, x]) => k && x.SOB < 0 && a.V && x.V >= 0.05 * a.V).sort((x, y) => x[1].SOB - y[1].SOB);
  const emAndamento = S.per.fim === HOJE;
  const ctx = { emAndamento, hoje: emAndamento ? pd.get(HOJE) : null, affPior: piores.length ? { k: piores[0][0], a: piores[0][1], motivo: motivoAff(rows.filter(r => r.aff === piores[0][0])) } : null };
  const idade = idadeVendas(rows);
  renderConclusao(a, ctx);
  renderKpis(a, p, base, prev, porDia, idade);
  const fu = renderFunil(filtra(S.per.ini, S.per.fim, null, true));   // de onde vem (sem filtro de Etapa/Produto)
  renderR(a, idade);   // para onde vai
  renderGrafico(rows, a);
  renderPivot(rows, a);
  renderTabela(rows.filter(inF));
  salvar();
}
/* re-render de tabelas quando a largura muda (colunas responsivas) */
let rzT = 0;
const largs = new Map();
const roLarg = obs(new ResizeObserver(ents => {
  let mudou = false;
  for (const e of ents) { const w = Math.round(e.contentRect.width); if (largs.get(e.target) !== w) { largs.set(e.target, w); mudou = true; } }
  if (!mudou || !PV.tot) return;
  cancelAnimationFrame(rzT);
  rzT = requestAnimationFrame(() => { renderPvTable(); renderTabela(); });
}));
roLarg.observe($('#P')); roLarg.observe($('#T'));

restaurar();
dp.sync();
if (innerWidth < 760) $('#notasLer').open = false;   // no celular, as regras começam fechadas
{
  const falta = opts.colunasFaltando || [];
  $('#colAviso').hidden = !falta.length;
  if (falta.length) $('#colAviso').replaceChildren(icon('i-alert', 'icon icon--sm'), ` A cópia do banco ainda não tem: ${falta.join(', ')}. Essas colunas aparecem vazias até a próxima publicação do time de dados.`);
}
render();
// a fonte Inter chega depois do 1º desenho: mede tudo de novo (larguras das tabelas e rótulos)
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!vivo) return; medCache.clear(); if (PV.tot) render(); });
limpeza.push(() => { clearTimeout(toastT); cancelAnimationFrame(rzT); tipHide(); });

  }

  return {
    destroy() {
      vivo = false;
      for (const f of limpeza.splice(0).reverse()) { try { f(); } catch { /* segue */ } }
      SR.innerHTML = '';
    },
  };
}

window.NSPaggins = { montar };
})();
