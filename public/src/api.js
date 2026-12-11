/* global window */
/* Frontend API client. Wraps calls to /api/metrics/* endpoints. */

const API_BASE = '';

function toISODate(d) {
  // start_date / end_date expected as ISO 8601 (we include time)
  return d instanceof Date ? d.toISOString() : new Date(d).toISOString();
}

function setToCSV(set) {
  if (!set || set.size === 0) return null;
  return Array.from(set).join(',');
}

// Cache client-side de GETs + dedup de requests em voo. Navegar entre abas
// e voltar (mesmo filtro) vira resposta instantânea; duas páginas pedindo a
// mesma URL ao mesmo tempo compartilham 1 request. TTL curto (15s) porque
// empilha com o cache server-side de 30s — pior caso de staleness ~45s.
// structuredClone no retorno é obrigatório: páginas mutam o payload; uma
// referência compartilhada causaria bugs cruzados entre páginas.
const _respCache = new Map(); // url -> { ts, promise }
const _RESP_TTL_MS = 15_000;
const _clone = typeof structuredClone === 'function'
  ? structuredClone
  : (v) => JSON.parse(JSON.stringify(v));

async function fetchJSON(path, params) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || v === '') continue;
    qs.set(k, v);
  }
  const url = `${API_BASE}${path}?${qs.toString()}`;

  const hit = _respCache.get(url);
  if (hit && Date.now() - hit.ts < _RESP_TTL_MS) {
    return _clone(await hit.promise);
  }

  const promise = (async () => {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`${res.status} ${path}: ${body}`);
    }
    return res.json();
  })();

  if (_respCache.size > 200) _respCache.clear();
  _respCache.set(url, { ts: Date.now(), promise });
  try {
    return _clone(await promise);
  } catch (e) {
    _respCache.delete(url); // erro não fica cacheado
    throw e;
  }
}

/**
 * Fetch /api/metrics/overview.
 *
 * filters: { dateRange: {start: Date, end: Date}, platforms: Set, countries: Set, funnels: Set, compare: bool }
 *
 * Returns the raw response shape from OverviewResponse — kpis, daily, byCountry,
 * byProductType, topAffiliates, platformHealth, optional previous.
 */
async function fetchOverview(filters) {
  const params = {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
    countries: setToCSV(filters.countries),
    products: setToCSV(filters.funnels),
    families: setToCSV(filters.families),
    stages: setToCSV(filters.stages),
    aff: setToCSV(filters.affiliates),
    compare: filters.compare ? '1' : null,
  };
  return fetchJSON('/api/metrics/overview', params);
}

// Reembolso dos últimos 60 dias (coorte) por conta de afiliado — Top 5.
// keys: ['plataforma:externalId', ...]
function fetchAffiliateRefunds(keys) {
  return fetchJSON('/api/metrics/affiliate-refunds', { keys: (keys || []).join(',') || null });
}
// Painéis da Visão geral fora da daily_metrics: estágio de captação,
// reembolso dos últimos 60 dias e séries de reembolso/Net after CPA/AOV.
// Resultado oficial por plataforma (painel de dados): o servidor filtra pelo
// dia-rótulo; com filtro de plataforma, só as oficiais escolhidas.
function fetchOficial(filters) {
  return fetchJSON('/api/metrics/oficial', {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
  });
}

// Briefing da IA no topo da Visão geral: números na hora, texto quando a IA
// termina (status: generating → ready). POST = gerar de novo (admin).
function fetchBriefing() { return coGet('/api/metrics/briefing'); }
function regenerateBriefing() { return coSend('/api/metrics/briefing', 'POST', {}); }

// Aba Decisões (ClickUp → IA → correlação com as métricas).
function fetchDecisions(params = {}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) { if (v) qs.set(k, v); }
  const q = qs.toString();
  return coGet(`/api/metrics/decisions${q ? `?${q}` : ''}`);
}
function decisionAction(body) { return coSend('/api/metrics/decisions', 'POST', body); }
function fetchClickUpAdmin() { return coGet('/api/admin/clickup'); }
function clickUpAdminAction(body) { return coSend('/api/admin/clickup', 'POST', body); }

function fetchOverviewPanels(filters) {
  return fetchJSON('/api/metrics/overview-panels', {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
    countries: setToCSV(filters.countries),
    products: setToCSV(filters.funnels),
    families: setToCSV(filters.families),
    stages: setToCSV(filters.stages),
    aff: setToCSV(filters.affiliates),
  });
}

/**
 * Fetch /api/metrics/orders.
 *
 * filters: shared dashboard filters.
 * options: { status, search, limit, offset }.
 *
 * Response: { orders, statusCounts, total, limit, offset }.
 */
// URL do download CSV das transações (mesmos filtros do fetchOrders, sem
// paginação — o servidor exporta TODAS as linhas do filtro). Navegação
// direta (href) em vez de fetch: o browser cuida do download e a sessão
// vai no cookie.
function ordersExportUrl(filters, options = {}) {
  const qs = new URLSearchParams();
  const params = {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
    countries: setToCSV(filters.countries),
    products: setToCSV(filters.funnels),
    families: setToCSV(filters.families),
    stages: setToCSV(filters.stages),
    aff: setToCSV(filters.affiliates),
    status: options.status && options.status !== 'all' ? options.status : null,
    product_type: options.productType && options.productType !== 'all' ? options.productType : null,
    search: options.search || null,
  };
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && v !== '') qs.set(k, v);
  }
  return `/api/metrics/orders-export?${qs}`;
}

async function fetchOrders(filters, options = {}) {
  const params = {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
    countries: setToCSV(filters.countries),
    products: setToCSV(filters.funnels),
    families: setToCSV(filters.families),
    stages: setToCSV(filters.stages),
    aff: setToCSV(filters.affiliates),
    status: options.status && options.status !== 'all' ? options.status : null,
    product_type: options.productType && options.productType !== 'all' ? options.productType : null,
    search: options.search || null,
    limit: options.limit != null ? String(options.limit) : null,
    offset: options.offset != null ? String(options.offset) : null,
  };
  return fetchJSON('/api/metrics/orders', params);
}

/**
 * Fetch /api/metrics/affiliates.
 *
 * Returns { summary, affiliates } — serves both Leaderboard and AllAffiliates
 * pages. `affiliates` includes every affiliate known to the platform, with
 * zero-valued period aggregates when no orders fall in the range. UI decides
 * whether to filter by minOrders or show all.
 */
async function fetchRefundCohorts(filters, horizon) {
  const params = {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
    countries: setToCSV(filters.countries),
    families: setToCSV(filters.families),
    products: setToCSV(filters.funnels),
    stages: setToCSV(filters.stages),
    aff: setToCSV(filters.affiliates),
    horizon: String(horizon || 30),
  };
  return fetchJSON('/api/metrics/refund-cohorts', params);
}

// Reembolso do NET AOV na aba Afiliados: 'observado' (padrão) ou
// 'lucro_real' (% das configurações do Lucro real). Escolha do próprio
// usuário, lembrada no navegador; vale pra lista e pro detalhe do afiliado.
const AFF_REFUND_KEY = 'ns-aff-refund';
function getAffRefundMode() {
  try { return localStorage.getItem(AFF_REFUND_KEY) === 'lucro_real' ? 'lucro_real' : 'observado'; } catch (e) { return 'observado'; }
}
function setAffRefundMode(mode) {
  try { localStorage.setItem(AFF_REFUND_KEY, mode === 'lucro_real' ? 'lucro_real' : 'observado'); } catch (e) { /* sem storage: vale só nesta tela */ }
}

async function fetchAffiliates(filters, { unify = false, refund } = {}) {
  const params = {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
    countries: setToCSV(filters.countries),
    products: setToCSV(filters.funnels),
    families: setToCSV(filters.families),
    stages: setToCSV(filters.stages),
    aff: setToCSV(filters.affiliates),
    // unify=1: contas do mesmo parceiro (Identidades) viram uma linha;
    // unify=mapped: agrupa pelo affiliate_id do NorthScale Afiliados.
    unify: unify === 'mapped' ? 'mapped' : (unify === true || unify === 'partner' || unify === '1') ? '1' : null,
    refund: (refund || getAffRefundMode()) === 'lucro_real' ? 'lucro_real' : null,
  };
  return fetchJSON('/api/metrics/affiliates', params);
}

/**
 * Fetch /api/metrics/platforms.
 *
 * Returns { platforms } — per-platform aggregates for the period:
 * revenue, orders, approval/refund/cb rates, affiliate counts, top product.
 */
async function fetchPlatforms(filters) {
  const params = {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    countries: setToCSV(filters.countries),
    products: setToCSV(filters.funnels),
    families: setToCSV(filters.families),
    stages: setToCSV(filters.stages),
    aff: setToCSV(filters.affiliates),
  };
  return fetchJSON('/api/metrics/platforms', params);
}

/**
 * Fetch /api/metrics/products.
 *
 * Returns { byType, products } — per-productType summaries (FRONTEND/UPSELL/
 * BUMP/DOWNSELL) + full product list with per-SKU aggregates.
 */
async function fetchProducts(filters) {
  const params = {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
    countries: setToCSV(filters.countries),
    products: setToCSV(filters.funnels),
    families: setToCSV(filters.families),
    stages: setToCSV(filters.stages),
    aff: setToCSV(filters.affiliates),
  };
  return fetchJSON('/api/metrics/products', params);
}

/**
 * Fetch /api/metrics/affiliates/:externalId — drill-down detail for one affiliate.
 *
 * Returns { affiliate, kpis, ltv, daily, byProduct, byCountry, flags }.
 * 404 if affiliate not found in DB.
 */
async function fetchAffiliateDetail(externalId, filters, platformHint) {
  const params = {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
    countries: setToCSV(filters.countries),
    products: setToCSV(filters.funnels),
    families: setToCSV(filters.families),
    stages: setToCSV(filters.stages),
    aff: setToCSV(filters.affiliates),
    platform: platformHint || null,
    refund: getAffRefundMode() === 'lucro_real' ? 'lucro_real' : null,
  };
  return fetchJSON(`/api/metrics/affiliates/${encodeURIComponent(externalId)}`, params);
}

/**
 * Fetch /api/metrics/funnel.
 *
 * Returns { stages, summary } — funnel stages FE → Bump → Upsell1 → Upsell2 → Downsell
 * computed from order groups (parentExternalId). Take rates relative to FE count.
 */
async function fetchFunnel(filters) {
  const params = {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
    countries: setToCSV(filters.countries),
    products: setToCSV(filters.funnels),
    families: setToCSV(filters.families),
    stages: setToCSV(filters.stages),
    aff: setToCSV(filters.affiliates),
  };
  return fetchJSON('/api/metrics/funnel', params);
}

/**
 * Fetch /api/metrics/filters — universe of options for the FilterBar pickers
 * (real platforms, FE products, families, and countries derived from the catalog).
 */
async function fetchFilterOptions() {
  return fetchJSON('/api/metrics/filters', {});
}

/**
 * Fetch /api/metrics/families — per-ProductFamily aggregates for the
 * FamilyGrid page. Returns catalog SKU counts + period metrics per family.
 */
async function fetchFamilies(filters) {
  const params = {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
    countries: setToCSV(filters.countries),
    families: setToCSV(filters.families),
    stages: setToCSV(filters.stages),
    aff: setToCSV(filters.affiliates),
  };
  return fetchJSON('/api/metrics/families', params);
}

/**
 * Fetch /api/metrics/page-states — último estado de página (Black/White)
 * reportado por cada (plataforma, produto). Sem filtros (é "agora").
 */
async function fetchPageStates() {
  return fetchJSON('/api/metrics/page-states', {});
}

/**
 * Fetch /api/metrics/health — operational signals about ingestion freshness,
 * approval/refund rates, and catalog classification coverage. No filters
 * apply (it's "right now" data).
 */
async function fetchHealth() {
  return fetchJSON('/api/metrics/health', {});
}

/**
 * Fetch /api/metrics/orders/:externalId — full detail for one order.
 * Returns order + product + affiliate + customer + session siblings,
 * plus computed financial breakdown (platform retention, company kept).
 */
async function fetchOrderDetail(externalId, platformSlug) {
  const params = platformSlug ? { platform: platformSlug } : {};
  return fetchJSON(`/api/metrics/orders/${encodeURIComponent(externalId)}`, params);
}

async function adminListUsers(opts = {}) {
  const search = new URLSearchParams();
  if (opts.page) search.set('page', String(opts.page));
  if (opts.pageSize) search.set('pageSize', String(opts.pageSize));
  if (opts.q) search.set('q', opts.q);
  const qs = search.toString();
  const res = await fetch('/api/admin/users' + (qs ? `?${qs}` : ''), { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${res.status} listUsers`);
  return res.json();
}

async function adminCreateUser(body) {
  const res = await fetch('/api/admin/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}

async function adminPatchUser(id, body) {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}

async function adminResetUserPassword(id, password) {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}

async function adminDeleteUser(id) {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}

/* -------- Acesso: convites, 2FA, sessões, auditoria, e-mail -------- */

async function adminJson(url, init) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `${res.status}`); e.data = data; throw e; }
  return data;
}
// Convite pendente → reenvia; conta com senha → link de redefinição.
function adminSendAccessLink(id) { return adminJson(`/api/admin/users/${encodeURIComponent(id)}/access-link`, { method: 'POST', body: '{}' }); }
function adminResetUser2fa(id) { return adminJson(`/api/admin/users/${encodeURIComponent(id)}/reset-2fa`, { method: 'POST', body: '{}' }); }
function adminUserSessions(id) { return adminJson(`/api/admin/users/${encodeURIComponent(id)}/sessions`); }
function adminRevokeUserSessions(id) { return adminJson(`/api/admin/users/${encodeURIComponent(id)}/sessions`, { method: 'DELETE' }); }
function adminAuthAudit(opts = {}) {
  const q = new URLSearchParams();
  if (opts.userId) q.set('userId', opts.userId);
  if (opts.action) q.set('action', opts.action);
  if (opts.page) q.set('page', String(opts.page));
  if (opts.pageSize) q.set('pageSize', String(opts.pageSize));
  const qs = q.toString();
  return adminJson('/api/admin/auth-audit' + (qs ? `?${qs}` : ''));
}
function adminMailStatus() { return adminJson('/api/admin/mail-test'); }
function adminMailTest() { return adminJson('/api/admin/mail-test', { method: 'POST', body: '{}' }); }

/* -------- AI Chat -------- */

async function aiListConversations() {
  const res = await fetch('/api/chat/conversations', { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

async function aiGetConversation(id) {
  const res = await fetch(`/api/chat/conversations/${encodeURIComponent(id)}`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

async function aiDeleteConversation(id) {
  const res = await fetch(`/api/chat/conversations/${encodeURIComponent(id)}`, {
    method: 'DELETE', headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

/**
 * Envia message ao /api/chat e consome o SSE stream. Callbacks:
 *   onToken({text})       — chunk de texto da resposta
 *   onToolUse({name})     — tool sendo executada (UI mostra "consultando X...")
 *   onConversation({id})  — id da conversa (importante quando é nova)
 *   onDone()              — finalizou
 *   onError({message})    — erro
 */
async function aiSendMessage({ conversationId, message }, callbacks) {
  // Estado da UI (aba + filtros ativos) vai junto — o backend injeta no
  // system pro modelo entender "por que caiu aqui?" / "esse período".
  let uiState;
  try { uiState = window.NSUiState || undefined; } catch (e) { uiState = undefined; }
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ conversationId, message, uiState }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    // 429 = rate_limited; expor message amigável.
    if (res.status === 429) {
      const err = new Error(data.message || 'Rate limit atingido');
      err.code = 'rate_limited';
      throw err;
    }
    throw new Error(data.error || `${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  // Fim explícito ('done' ou 'error'). Se o stream fechar sem nenhum dos
  // dois (proxy derrubou, container reiniciou), avisa em vez de sumir em
  // silêncio com a resposta.
  let ended = false;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    // SSE: separate por \n\n.
    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';
    for (const part of parts) {
      if (!part.trim()) continue;
      const lines = part.split('\n');
      let event = 'message';
      let data = '';
      for (const line of lines) {
        if (line.startsWith('event: ')) event = line.slice(7).trim();
        else if (line.startsWith('data: ')) data += line.slice(6);
      }
      if (!data) continue;
      let payload;
      try { payload = JSON.parse(data); } catch { continue; }
      switch (event) {
        case 'conversation': callbacks.onConversation?.(payload); break;
        case 'token':        callbacks.onToken?.(payload); break;
        case 'tool_use_start': callbacks.onToolUse?.(payload); break;
        case 'tool_use_result': callbacks.onToolUseResult?.(payload); break;
        case 'blocks':       callbacks.onBlocks?.(payload); break;
        case 'truncated':    callbacks.onTruncated?.(payload); break;
        case 'done':         ended = true; callbacks.onDone?.(payload); break;
        case 'error':        ended = true; callbacks.onError?.(payload); break;
      }
    }
  }
  if (!ended) {
    callbacks.onError?.({ message: 'A conexão caiu antes da resposta terminar. Tente de novo.' });
  }
}

async function adminPatchPlatformFees(slug, { feeRatePct, allowancePct, refundCbPct }) {
  const res = await fetch(`/api/admin/platforms/${encodeURIComponent(slug)}/fees`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ feeRatePct, allowancePct, refundCbPct }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

async function coGet(path) {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || `HTTP ${res.status}`); }
  return res.json();
}
async function coSend(path, method, body) {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || `HTTP ${res.status}`); }
  return res.json();
}

// ---------- Análise de afiliados ----------
// Janelas fixas (3/7/15/30/60 dias terminando hoje) — só plataforma/família
// do filtro global entram; o período global não se aplica.
async function fetchAffiliateAnalysis(filters, { window = 7, view = 'partner', internal = false, today = false, anchor = null } = {}) {
  return fetchJSON('/api/metrics/affiliate-analysis', {
    window: String(window), view, internal: internal ? '1' : '0', today: today ? '1' : '0', anchor: anchor || null,
    platforms: setToCSV(filters.platforms), families: setToCSV(filters.families), aff: setToCSV(filters.affiliates),
  });
}
async function fetchAffiliateExplain(filters, key, { window = 7, internal = false, today = false, anchor = null } = {}) {
  return fetchJSON('/api/metrics/affiliate-analysis/explain', {
    key, window: String(window), internal: internal ? '1' : '0', today: today ? '1' : '0', anchor: anchor || null,
    platforms: setToCSV(filters.platforms), families: setToCSV(filters.families),
  });
}
// Funil por janelas (Janela 1..K de N dias) — mesmos filtros de dimensão do funil.
async function fetchFunnelSequence(filters, { window = 7, count = 3, anchor = null, today = false } = {}) {
  return fetchJSON('/api/metrics/funnel/sequence', {
    window: String(window), count: String(count), anchor: anchor || null, today: today ? '1' : '0',
    platforms: setToCSV(filters.platforms), countries: setToCSV(filters.countries),
    products: setToCSV(filters.funnels), families: setToCSV(filters.families), aff: setToCSV(filters.affiliates),
  });
}
// K janelas consecutivas de N dias (Janela 1..K) + evolução/saúde/reativação.
async function fetchAffiliateSequence(filters, { window = 7, count = 3, view = 'partner', internal = false, today = false, anchor = null } = {}) {
  return fetchJSON('/api/metrics/affiliate-analysis/sequence', {
    window: String(window), count: String(count), view, internal: internal ? '1' : '0', today: today ? '1' : '0', anchor: anchor || null,
    platforms: setToCSV(filters.platforms), families: setToCSV(filters.families), aff: setToCSV(filters.affiliates),
  });
}
async function adminListAffiliateIdentity() { return coGet('/api/admin/affiliate-identity'); }
async function adminAffiliateIdentity(action, body) { return coSend('/api/admin/affiliate-identity', 'POST', { action, ...(body || {}) }); }

// ---------- Recuperação ----------
function fetchRecovery(filters) {
  const qs = new URLSearchParams({
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
  });
  if (filters.affiliates?.size) qs.set('aff', Array.from(filters.affiliates).join(','));
  return coGet(`/api/metrics/recovery?${qs}`);
}
// ---------- Leads ----------
// Lista/KPIs/quebra por origem (MV lead_summary). Filtros globais valem pra
// 1ª compra do lead; `q` busca em todos os leads.
function fetchLeads(filters, { segment = 'all', sort = 'ltv', group = 'channel', page = 1, q = '' } = {}) {
  return fetchJSON('/api/metrics/leads', {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms), families: setToCSV(filters.families),
    countries: setToCSV(filters.countries), aff: setToCSV(filters.affiliates),
    segment, sort, group, page: String(page), q: q || null,
  });
}
// Aba Pesquisas (quiz pós-compra). Período = quando cada coisa aconteceu; os outros
// filtros globais não se aplicam (a variante já é o produto).
function fetchSurveys(filters, variant, { tests = false } = {}) {
  return fetchJSON('/api/metrics/surveys', {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    variant: variant || null,
    tests: tests ? '1' : null,
  });
}
// Cadastro das pesquisas (admin): ofertas, links, preços, cupons e textos.
async function fetchSurveyVariantsAdmin() {
  const res = await fetch('/api/admin/surveys/variants', { headers: { Accept: 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}
async function saveSurveyVariant(slug, patch) {
  const res = await fetch('/api/admin/surveys/variants', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ slug, ...patch }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  _respCache.clear();
  return data;
}
// Pesquisa nova copiada de outra (admin): { slug, name, family, productName, from }. Nasce desligada.
async function createSurveyVariant(body) {
  return svAdminSend('/api/admin/surveys/variants', 'POST', body);
}
// Fotos das pesquisas (admin): galeria (enviadas + as do código), envio e exclusão.
async function fetchSurveyImages() {
  const res = await fetch('/api/admin/surveys/assets', { headers: { Accept: 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}
function uploadSurveyImage(body) {
  return svAdminSend('/api/admin/surveys/assets', 'POST', body);
}
async function deleteSurveyImage(id) {
  const res = await fetch(`/api/admin/surveys/assets?id=${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Accept: 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}
// Teste A/B das pesquisas (admin).
async function fetchSurveyExperiments(slug) {
  const res = await fetch(`/api/admin/surveys/experiments?variant=${encodeURIComponent(slug)}`, { headers: { Accept: 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}
function createSurveyExperiment(body) {
  return svAdminSend('/api/admin/surveys/experiments', 'POST', body);
}
function patchSurveyExperiment(body) {
  return svAdminSend('/api/admin/surveys/experiments', 'PATCH', body);
}
async function svAdminSend(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  _respCache.clear();
  return data;
}
// Aba Pesquisas → Disparos: lista de recompra (janela em dias, não usa o período).
function fetchRepurchase(variant, withinDays, { tests = false } = {}) {
  return fetchJSON('/api/metrics/surveys/repurchase', {
    variant: variant || 'all', withinDays: String(withinDays || 14), tests: tests ? '1' : null,
  });
}
function postRepurchase(body) {
  return svAdminSend('/api/metrics/surveys/repurchase', 'POST', body);
}
// Aba Recorrências: assinaturas de todas as plataformas (período + filtro local de plataforma/produto).
function fetchRecurrences(filters, { platform = null, product = null } = {}) {
  return fetchJSON('/api/metrics/recurrences', {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platform, product,
  });
}
// Catálogo da rede no NorthAffiliates (admin). 409 = chave não configurada.
async function fetchNetworkCatalog() {
  const res = await fetch('/api/admin/northaffiliates/catalog', { headers: { Accept: 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || data.error || `${res.status}`), { code: data.error });
  return data;
}
// Convite de teste (admin): devolve { link, ... }. Fica fora dos números da aba.
async function createSurveyTestInvite(variant, test) {
  const res = await fetch('/api/admin/surveys/invites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ variant, test }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  _respCache.clear();
  return data;
}
async function patchSurveyCs(id, status, note) {
  const res = await fetch('/api/metrics/surveys', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(note === undefined ? { id, status } : { id, status, note }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  _respCache.clear();
  return data;
}
// Aba Networks (redes de afiliados do NorthAffiliates). `opts` = filtros
// próprios da aba (rede, integrante, produto, tráfego, testes, página).
function fetchNetworks(filters, opts = {}) {
  return fetchJSON('/api/metrics/networks', {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    network: opts.network || null, member: opts.member || null, product: opts.product || null,
    utm_source: opts.utmSource || null, utm_campaign: opts.utmCampaign || null, sub1: opts.sub1 || null,
    tests: opts.includeTests ? '1' : null, page: String(opts.page || 1),
  });
}
// Conferência com o NorthAffiliates (admin): estado e "conferir agora".
async function adminNetworksSyncStatus() {
  const res = await fetch('/api/admin/networks-sync', { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${res.status} networksSync`);
  return res.json();
}
async function adminNetworksSync(mode = 'quick') {
  const res = await fetch(`/api/admin/networks-sync?mode=${encodeURIComponent(mode)}`, { method: 'POST', headers: { Accept: 'application/json' } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || body.error || `${res.status} networksSync`);
  return body;
}
// Ficha de um lead — sem cache client-side (é o dado mais fresco da aba).
function fetchLeadDetail(email) {
  return coGet(`/api/metrics/leads/detail?email=${encodeURIComponent(email)}`);
}
// Tauk Solutions (recuperação por telefone/SMS) — aba própria.
// Aba Call Center (Tauk + Logicall). Endpoint segue /api/metrics/tauk (id da
// tab preservado). `provider` = 'all' | 'tauk' | 'logicall'.
// Análise › Paggins: a base inteira da última publicação do time de dados (a tela tem período
// próprio e compara com o período anterior no navegador). A rota ainda aceita start_date/end_date.
function fetchPaggins() {
  return coGet('/api/metrics/paggins');
}

function fetchTauk(filters, provider = 'all') {
  const qs = new URLSearchParams({
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    provider,
  });
  return coGet(`/api/metrics/tauk?${qs}`);
}
// Logicall: sync manual (admin). Sem datas = janela deslizante default.
async function adminLogicallSync(range) {
  const qs = range ? `?start=${encodeURIComponent(range.start)}&end=${encodeURIComponent(range.end)}` : '';
  const res = await fetch(`/api/admin/logicall-sync${qs}`, { method: 'POST', headers: { Accept: 'application/json' } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || body.error || `${res.status} logicallSync`);
  return body;
}
// Paggins: estado da integração e sync manual (admin). Sem datas = últimos 3 dias.
async function adminPagginsStatus(store) {
  const res = await fetch(`/api/admin/paggins${store ? `?store=${encodeURIComponent(store)}` : ''}`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${res.status} pagginsStatus`);
  return res.json();
}
async function adminPagginsSync(range, store) {
  const q = new URLSearchParams();
  if (store) q.set('store', store);
  if (range) { q.set('start', range.start); q.set('end', range.end); }
  const qs = q.toString() ? `?${q}` : '';
  const res = await fetch(`/api/admin/paggins${qs}`, { method: 'POST', headers: { Accept: 'application/json' } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || body.error || `${res.status} pagginsSync`);
  return body;
}
async function adminListIntegrationSettings() {
  const res = await fetch('/api/admin/integration-settings', { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${res.status} integrationSettings`);
  return res.json();
}
async function adminSaveIntegrationSetting(key, value) {
  const res = await fetch('/api/admin/integration-settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ key, value }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `${res.status} saveSetting`);
  return body;
}
// Monitor de call center (aba Produtos): vendas/dia dos produtos vigiados
// + watchlist admin (adicionar/remover produto do monitoramento).
function fetchCallCenter() { return coGet('/api/metrics/callcenter'); }
// ---------- Ranking de afiliados (Afiliados › Ranking) ----------
// Agregado afiliado × dia do FE (dados oficiais) + cadastro de parceiros; a
// nota é calculada na página. Premissas: GET para quem tem a aba, PUT admin.
function fetchAffiliateRanking() { return fetchJSON('/api/metrics/affiliate-ranking', {}); }
function fetchAffiliateRankingOrders({ contas, de, ate }) {
  return fetchJSON('/api/metrics/affiliate-ranking/orders', { contas: (contas || []).join(','), de, ate });
}
function fetchAffiliateAllOrders() { return fetchJSON('/api/metrics/affiliate-ranking/all-orders', {}); }
function fetchAffiliateScoreConfig() { return coGet('/api/admin/affiliate-ranking/config'); }
function saveAffiliateScoreConfig(premissas) { return coSend('/api/admin/affiliate-ranking/config', 'PUT', { premissas }); }
// Simulador de Funil: base diária (real) e análises salvas.
function fetchFunnelSimBase() { return coGet('/api/metrics/funnel-sim'); }
function fetchFunnelSimulations() { return coGet('/api/funnel-sim/simulations'); }
function createFunnelSimulation(body) { return coSend('/api/funnel-sim/simulations', 'POST', body); }
function updateFunnelSimulation(id, body) { return coSend('/api/funnel-sim/simulations?id=' + encodeURIComponent(id), 'PUT', body); }
function deleteFunnelSimulation(id) { return coSend('/api/funnel-sim/simulations?id=' + encodeURIComponent(id), 'DELETE', {}); }

// Config do modelo de lucro CPA (opex% + régua do status). Admin.
function fetchProfitConfig() { return coGet('/api/admin/profit-config'); }
function patchProfitConfig(body) { return coSend('/api/admin/profit-config', 'PATCH', body); }
// Lucro FRONT (funil, modelo CPA) × BACK (recuperação/Tauk/SMS...).
// Manda plataforma/família/país junto — o card respeita o filtro da UI
// (com filtro ativo o backend omite a fonte Tauk, que não é atribuível).
function fetchProfitSplit(filters) {
  const qs = new URLSearchParams({
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
  });
  if (filters.platforms?.size) qs.set('platforms', Array.from(filters.platforms).join(','));
  if (filters.families?.size) qs.set('families', Array.from(filters.families).join(','));
  if (filters.countries?.size) qs.set('countries', Array.from(filters.countries).join(','));
  if (filters.affiliates?.size) qs.set('aff', Array.from(filters.affiliates).join(','));
  return coGet(`/api/metrics/profit-split?${qs}`);
}
// Lucro real (admin-only). GET carrega tudo; compute recalcula com os
// parâmetros em edição (inputs em cache no servidor); params/scenarios
// persistem. Sem cache client-side: cada chamada tem params diferentes.
function fetchNetProfit(filters) {
  const qs = new URLSearchParams({ start_date: toISODate(filters.dateRange.start), end_date: toISODate(filters.dateRange.end) });
  return coGet(`/api/admin/net-profit?${qs}`);
}
function computeNetProfit(filters, params) {
  return coSend('/api/admin/net-profit', 'POST', { start_date: toISODate(filters.dateRange.start), end_date: toISODate(filters.dateRange.end), params });
}
// Visão "Realizado" dos afiliados: período cortado em agora − 48h + backend
// que os leads de cada afiliado já renderam.
function computeNetProfitRealized(filters, params) {
  return coSend('/api/admin/net-profit/realized', 'POST', { start_date: toISODate(filters.dateRange.start), end_date: toISODate(filters.dateRange.end), params });
}
function computeNetProfitDaily(filters, params) {
  return coSend('/api/admin/net-profit/daily', 'POST', { start_date: toISODate(filters.dateRange.start), end_date: toISODate(filters.dateRange.end), params });
}
function adminSaveNetProfitParams(params) { return coSend('/api/admin/net-profit/params', 'PUT', { params }); }
// SalesBound: import do export "Transaction Details" (CSV cru no corpo).
async function adminImportSalesbound(csvText) {
  const res = await fetch('/api/admin/salesbound/import', { method: 'POST', headers: { 'Content-Type': 'text/csv', Accept: 'application/json' }, body: csvText });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
  return body;
}
function adminListNetProfitScenarios() { return coGet('/api/admin/net-profit/scenarios'); }
function adminSaveNetProfitScenario({ name, note, params, filters }) {
  return coSend('/api/admin/net-profit/scenarios', 'POST', { name, note, params, start_date: toISODate(filters.dateRange.start), end_date: toISODate(filters.dateRange.end) });
}
async function adminDeleteNetProfitScenario(id) {
  const res = await fetch(`/api/admin/net-profit/scenarios?id=${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Accept: 'application/json' } });
  if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || `HTTP ${res.status}`); }
  return res.json();
}
// Integração NorthScale Afiliados — espelho do mapeamento de identidade.
//   fetchAffiliateMapping()             status + fila de não mapeados + mapeados (quem tem a aba)
//   adminAffiliateMapping(action, opts) 'sync' {full} | 'backfill' {dryRun} (admin/bearer)
function fetchAffiliateMapping() { return coGet('/api/metrics/affiliate-mapping'); }
async function adminAffiliateMapping(action, opts = {}) {
  const res = await fetch('/api/admin/affiliate-mapping', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ action, ...opts }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || body.error || `${res.status} affiliateMapping`);
  return body;
}
// Override de refund&cb% por afiliado (null = herda da plataforma).
function patchAffiliateRefundOverride(body) { return coSend('/api/admin/affiliates/refund-override', 'PATCH', body); }
function addCallCenterWatch(body) { return coSend('/api/admin/callcenter-watches', 'POST', body); }
function deleteCallCenterWatch(id) {
  return fetch(`/api/admin/callcenter-watches/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Accept: 'application/json' } })
    .then(async (r) => { if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || `HTTP ${r.status}`); } return r.json(); });
}
function fetchRecoveryAffiliates() { return coGet('/api/admin/recovery-affiliates'); }
function addRecoveryAffiliate(body) { return coSend('/api/admin/recovery-affiliates', 'POST', body); }
function deleteRecoveryAffiliate(id) {
  return fetch(`/api/admin/recovery-affiliates/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Accept: 'application/json' } })
    .then(async (r) => { if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || `HTTP ${r.status}`); } return r.json(); });
}
// ---------- Cobertura do dado (aviso de leitura parcial, DS1) ----------
function fetchDataCoverage() { return coGet('/api/metrics/data-coverage'); }

// ---------- CRM de afiliados ----------
function _crmQs(params = {}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) { if (v !== null && v !== undefined && v !== '') qs.set(k, v); }
  return qs.toString();
}
function fetchAffiliateCrm(params = {}) {
  const qs = _crmQs(params);
  return coGet(`/api/admin/affiliate-crm${qs ? `?${qs}` : ''}`);
}
function adminAffiliateCrm(body) { return coSend('/api/admin/affiliate-crm', 'POST', body); }
function affiliateCrmExportUrl(params = {}) {
  const qs = _crmQs(params);
  return `/api/admin/affiliate-crm/export${qs ? `?${qs}` : ''}`;
}

// ---------- Carteira de afiliados (aba Carteira) ----------
// Sem cache: cada um vê a própria equipe e a resposta muda a cada ação.
function fetchPortfolio() { return coGet('/api/metrics/portfolio'); }
function portfolioAction(body) { return coSend('/api/metrics/portfolio', 'POST', body); }

// ---------- VSLs (aba VSLs) ----------
// Estado sem cache (depois de salvar, a tela precisa ver o dado novo);
// desempenho usa o filtro global (período, plataformas, famílias).
function fetchVslState() { return coGet('/api/vsl-admin/state'); }
function adminVslAction(body) { return coSend('/api/vsl-admin/actions', 'POST', body); }
function fetchVslVisits(pageId) {
  return coGet(`/api/vsl-admin/visits?${new URLSearchParams({ page: pageId })}`);
}
function fetchVslAffiliates(pageId, q = '') {
  const qs = new URLSearchParams({ page: pageId });
  if (q) qs.set('q', q);
  return coGet(`/api/vsl-admin/affiliates?${qs}`);
}
function fetchVslPerformance(filters, { stage = null, page = null } = {}) {
  return fetchJSON('/api/vsl-admin/performance', {
    start_date: toISODate(filters.dateRange.start),
    end_date: toISODate(filters.dateRange.end),
    platforms: setToCSV(filters.platforms),
    families: setToCSV(filters.families),
    aff: setToCSV(filters.affiliates),
    stage: stage || null,
    page: page || null,
  });
}

// Mutações invalidam o cache client-side de GETs: depois de salvar algo, o
// refetch da página precisa ver o dado novo — não o cache de 15s. Cobertura
// por convenção de nome (add/create/patch/delete/save/apply/...); helpers
// fetch* são read-only e ficam de fora.
const _MUTATION_NAME_RE = /^(add|create|update|patch|delete|remove|save|apply|reset|sign|mark|run|batch|seed|attach|detach|admin(?!List|Get|ContractPdf|BackfillStatus)|network(?!Me|My|ContractPdf))/i;
function _wrapMutations(api) {
  for (const [name, fn] of Object.entries(api)) {
    if (typeof fn !== 'function' || !_MUTATION_NAME_RE.test(name)) continue;
    api[name] = async (...args) => {
      const out = await fn(...args);
      _respCache.clear();
      return out;
    };
  }
  return api;
}

window.NSApi = _wrapMutations({
  fetchLeads,
  fetchSurveys,
  patchSurveyCs,
  createSurveyTestInvite,
  fetchSurveyVariantsAdmin,
  saveSurveyVariant,
  createSurveyVariant,
  fetchSurveyExperiments,
  createSurveyExperiment,
  patchSurveyExperiment,
  fetchSurveyImages,
  uploadSurveyImage,
  deleteSurveyImage,
  fetchRepurchase,
  postRepurchase,
  fetchRecurrences,
  fetchNetworkCatalog,
  fetchOverviewPanels,
  fetchBriefing,
  regenerateBriefing,
  fetchDecisions,
  decisionAction,
  fetchClickUpAdmin,
  clickUpAdminAction,
  getAffRefundMode,
  setAffRefundMode,
  fetchOficial,
  fetchAffiliateRefunds,
  fetchNetworks,
  adminNetworksSyncStatus,
  adminNetworksSync,
  fetchLeadDetail,
  fetchRecovery,
  fetchTauk,
  fetchPaggins,
  adminLogicallSync,
  adminPagginsStatus,
  adminPagginsSync,
  adminListIntegrationSettings,
  adminSaveIntegrationSetting,
  fetchCallCenter,
  addCallCenterWatch,
  deleteCallCenterWatch,
  fetchProfitConfig,
  fetchAffiliateRanking,
  fetchAffiliateRankingOrders,
  fetchAffiliateAllOrders,
  fetchAffiliateScoreConfig,
  saveAffiliateScoreConfig,
  fetchFunnelSimBase,
  fetchFunnelSimulations,
  createFunnelSimulation,
  updateFunnelSimulation,
  deleteFunnelSimulation,
  patchProfitConfig,
  fetchProfitSplit,
  patchAffiliateRefundOverride,
  fetchRecoveryAffiliates,
  addRecoveryAffiliate,
  deleteRecoveryAffiliate,
  fetchOverview,
  fetchOrders,
  ordersExportUrl,
  fetchAffiliates,
  fetchAffiliateDetail,
  fetchAffiliateAnalysis,
  fetchAffiliateExplain,
  fetchAffiliateSequence,
  fetchFunnelSequence,
  adminListAffiliateIdentity,
  adminAffiliateIdentity,
  fetchAffiliateMapping,
  adminAffiliateMapping,
  fetchNetProfit,
  computeNetProfit,
  computeNetProfitDaily,
  computeNetProfitRealized,
  adminImportSalesbound,
  adminSaveNetProfitParams,
  adminListNetProfitScenarios,
  adminSaveNetProfitScenario,
  adminDeleteNetProfitScenario,
  fetchRefundCohorts,
  fetchPlatforms,
  adminPatchPlatformFees,
  fetchProducts,
  fetchFunnel,
  fetchFilterOptions,
  fetchFamilies,
  fetchPageStates,
  fetchHealth,
  fetchOrderDetail,
  adminListUsers,
  adminCreateUser,
  adminPatchUser,
  adminResetUserPassword,
  adminDeleteUser,
  adminSendAccessLink,
  adminResetUser2fa,
  adminUserSessions,
  adminRevokeUserSessions,
  adminAuthAudit,
  adminMailStatus,
  adminMailTest,
  aiListConversations,
  aiGetConversation,
  aiDeleteConversation,
  aiSendMessage,
  fetchAffiliateCrm,
  fetchPortfolio,
  portfolioAction,
  adminAffiliateCrm,
  fetchDataCoverage,
  affiliateCrmExportUrl,
  fetchVslState,
  adminVslAction,
  fetchVslPerformance,
  fetchVslAffiliates,
  fetchVslVisits,
});
