/* global React */
/* Shell: sidebar, topbar, and global filters bar. */

const { useState: useStateS, useEffect: useEffectS, useRef: useRefS } = React;

function Sidebar({ active, onNav, user, open, onClose }) {
  const allGroups = [
    {
      label: 'Análise',
      items: [
        { id: 'overview', label: 'Visão geral', icon: 'layout-dashboard' },
        { id: 'funnel',   label: 'Funil', icon: 'ns-funil' },
        { id: 'vsl',      label: 'VSLs', icon: 'monitor-play' },
        { id: 'refund-cohorts', label: 'Reembolsos', icon: 'percent' },
        // Simulador de Funil: metas sobre o real do produto (docs/kb/simulador-funil.md).
        { id: 'funnel-sim', label: 'Simulador de Funil', icon: 'sliders' },
        // Decisões: o que a liderança decidiu no ClickUp × as métricas (correlação).
        { id: 'decisions', label: 'Decisões', icon: 'ns-insights' },
        // Paggins: vendas da Paggins como o time de dados publica (tela própria, sem câmbio).
        { id: 'paggins', label: 'Paggins', icon: 'receipt' },
      ]
    },
    {
      label: 'Afiliados',
      items: [
        // Visão Geral (base de afiliados com resultado e alertas), Ranking (nota
        // de 0 a 100, Premissas e a página do afiliado) e Reembolso Prev. (curva
        // de reembolso prevista): modelo do time de dados, docs/kb/ranking-afiliados.md.
        { id: 'affiliate-overview', label: 'Visão Geral', icon: 'layout-dashboard' },
        { id: 'affiliate-ranking', label: 'Ranking', icon: 'trophy' },
        { id: 'affiliate-refund', label: 'Devolução Prev.', icon: 'percent' },
        // Telas do Mike, em paralelo às do time de dados até a validação.
        // Ranking + Diretório fundidos numa aba só (modelo planilha CPA).
        // 'all-affiliates' continua rota válida (redireciona pra mesma página).
        { id: 'leaderboard', label: 'Afiliados', icon: 'ns-ranking' },
        { id: 'affiliate-analysis', label: 'Análise', icon: 'trending-up' },
        { id: 'affiliate-crm', label: 'CRM', icon: 'message-square' },
        // Carteira: equipe de captação (Gerente > Squad Leader > Hunter) e dono de cada afiliado.
        { id: 'portfolio', label: 'Carteira', icon: 'target' },
        // Redes de afiliados (NorthAffiliates) — separadas dos individuais.
        { id: 'networks', label: 'Networks', icon: 'link' },
      ]
    },
    {
      label: 'Captação',
      items: [
        { id: 'recovery', label: 'Recuperação', icon: 'ns-recuperacao' },
        { id: 'tauk', label: 'Call Center', icon: 'target' },
      ]
    },
    {
      label: 'Clientes',
      items: [
        { id: 'leads', label: 'Leads', icon: 'user' },
        { id: 'surveys', label: 'Pesquisas', icon: 'message-square' },
        { id: 'recurrences', label: 'Recorrências', icon: 'refresh' },
      ]
    },
    {
      label: 'Catálogo',
      items: [
        { id: 'products', label: 'Produtos', icon: 'package' },
        { id: 'transactions', label: 'Transações', icon: 'receipt' },
      ]
    },
    {
      label: 'Sistema',
      items: [
        { id: 'platforms', label: 'Plataformas', icon: 'ns-networks' },
        { id: 'health', label: 'Saúde do dado', icon: 'alert-triangle' },
      ]
    }
  ];
  // Admin vê tudo; MEMBER só vê o que está em allowedTabs.
  // 'users' é admin-only (não está em AVAILABLE_TABS) — adicionado a parte
  // só pra admin.
  const isAdmin = user?.role === 'ADMIN';
  const allowed = new Set(user?.allowedTabs || []);
  // Chat IA é pra TODO usuário logado (admin E member), independente de
  // allowedTabs — por isso vive num grupo próprio injetado DEPOIS do filtro
  // por allowed (senão o .filter dos members o removeria).
  const iaGroup = {
    label: 'IA',
    items: [
      { id: 'chat', label: 'Análise (IA)', icon: 'ns-insights' },
    ],
  };
  const adminOnly = {
    label: 'Admin',
    items: [
      { id: 'users', label: 'Usuários', icon: 'user-plus' },
      { id: 'net-profit', label: 'Lucro real', icon: 'dollar' },
    ],
  };
  // Carteira de afiliados: quem tem função (Gerente/SL/Hunter) não usa o chat
  // IA — ele lê a operação inteira, sem o recorte da carteira.
  const groups = isAdmin
    ? [...allGroups, iaGroup, adminOnly]
    : [
        ...allGroups
          .map((g) => ({ ...g, items: g.items.filter((it) => allowed.has(it.id)) }))
          .filter((g) => g.items.length > 0),
        ...(user?.portfolioScoped ? [] : [iaGroup]),
      ];
  // Colapso persistido — modo trilho de ícones (64px) com tooltip no title.
  const [collapsed, setCollapsed] = useStateS(() => {
    try { return localStorage.getItem('ns-side-collapsed') === '1'; } catch (e) { return false; }
  });
  function toggleCollapse() {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem('ns-side-collapsed', next ? '1' : '0'); } catch (e) {}
    // Cookie com o mesmo valor: o /chat (renderizado no servidor) lê e já
    // desenha a nav recolhida, sem abrir e fechar na frente do usuário.
    document.cookie = 'ns-side-collapsed=' + (next ? '1' : '0') + '; path=/; max-age=31536000; samesite=lax';
  }
  return (
    <>
      {/* Véu do drawer mobile — só existe no DOM enquanto aberto (≤820px). */}
      {open && <div className="side-backdrop" onClick={onClose}/>}
      <aside className={'side ' + (collapsed ? 'is-collapsed ' : '') + (open ? 'is-open' : '')}>
      <button
        className="side-collapse"
        onClick={toggleCollapse}
        title={collapsed ? 'Expandir menu' : 'Recolher menu'}
        aria-label="Recolher/expandir menu"
      >
        <Icon name="chevron-right" size={12} className="side-collapse-icon"/>
      </button>
      {/* Manual de Marca: o logo é arquivo fixo — não se recompõe com fonte.
          Sidebar leva o logo COMPLETO (nome + símbolo, pedido do dono): o
          globo dessa assinatura é o simplificado, o mesmo do ícone de app.
          Trilho recolhido: só o ícone de app. Espelho em
          components/chat/DashboardNav.tsx (a nav do /chat). */}
      <div className="side-logo">
        <img src="/assets/brand/logo-azul-preto.svg" alt="NorthScale" className="ns-logotype for-light"/>
        <img src="/assets/brand/logo-azulclaro-branco.svg" alt="NorthScale" className="ns-logotype for-dark"/>
        <img src="/assets/brand/app-icon-quadrado.svg" alt="NorthScale" className="ns-appicon"/>
      </div>

      {groups.map((g) => (
        <div key={g.label}>
          <div className="side-group-label">{g.label}</div>
          <nav className="side-nav">
            {g.items.map((it) => (
              <button
                key={it.id}
                className={`side-item ${active === it.id ? 'is-active' : ''}`}
                onClick={() => onNav(it.id)}
                title={collapsed ? it.label : undefined}
              >
                <Icon name={it.icon} size={15} />
                <span className="side-item-label">{it.label}</span>
                {it.badge && <span className="cnt">{it.badge}</span>}
              </button>
            ))}
          </nav>
        </div>
      ))}

      <div className="side-foot">
        {/* DS1: a sidebar é superfície theme-aware (--bg-raised) — o rodapé
            usa tokens; o ponto verde é estado, sem brilho. */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px', fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--fg5)' }}>
          <span>v2.4.1 · prod</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--success)' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--success)' }}/>
            Ao vivo
          </span>
        </div>
        <UserChip user={user}/>
      </div>
      </aside>
    </>
  );
}

function UserChip({ user }) {
  const [open, setOpen] = useStateS(false);
  const ref = useRefS(null);
  useEffectS(() => {
    function onDoc(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  if (!user) return null;
  const display = user.name || user.email;
  const initials = (user.name || user.email)
    .split(/[\s@.]+/).filter(Boolean).slice(0, 2)
    .map((p) => p[0]?.toUpperCase()).join('') || '?';
  async function logout() {
    try { await fetch('/api/auth/signout', { method: 'POST' }); } catch (e) {}
    window.location.href = '/login';
  }
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        className="user-chip"
        onClick={() => setOpen((v) => !v)}
        style={{ width: '100%', textAlign: 'left', cursor: 'pointer', background: open ? 'var(--bg-hover)' : 'transparent', border: 0, font: 'inherit' }}
      >
        <div className="av">{initials}</div>
        <div className="who">
          <span className="nm">{display}</span>
          <span className="rl">{user.role === 'ADMIN' ? 'Admin · acesso total' : `Member · ${user.allowedTabs.length} ${user.allowedTabs.length === 1 ? 'aba' : 'abas'}`}</span>
        </div>
      </button>
      {open && (
        <div style={{
          position: 'absolute', bottom: 'calc(100% + 6px)', left: 0, right: 0,
          background: 'var(--bg-elev)', border: '1px solid var(--border)',
          borderRadius: 8, padding: 4, zIndex: 30,
          boxShadow: 'var(--shadow-lg)',
        }}>
          <button
            onClick={logout}
            style={{
              width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: 4,
              background: 'transparent', border: 0, cursor: 'pointer',
              fontFamily: 'var(--f-mono)', fontSize: 11, color: 'var(--fg1)',
              display: 'flex', alignItems: 'center', gap: 8,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--danger-bg)'; e.currentTarget.style.color = 'var(--danger)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--fg1)'; }}
          >
            <Icon name="log-out" size={12}/> Sair
          </button>
        </div>
      )}
    </div>
  );
}

function Topbar({ title, titleEm, crumbs, onToggleCurrency, currency, onMenu }) {
  return (
    <header className="top">
      {/* Hambúrguer do drawer mobile — o CSS o esconde em desktop (>820px).
          SVG inline (3 linhas) porque o Icon set (utils.jsx) não tem 'menu';
          mesmo idioma visual do Icon: stroke currentColor, caps redondos. */}
      <button className="top-menu-btn" onClick={onMenu} aria-label="Abrir menu">
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/>
        </svg>
      </button>
      <div className="top-title">
        <div className="top-crumb">
          {crumbs.map((c, i) => (
            <React.Fragment key={i}>
              <span className={i === crumbs.length - 1 ? 'cur' : ''}>{c}</span>
              {i < crumbs.length - 1 && <span className="sep">/</span>}
            </React.Fragment>
          ))}
        </div>
        <h1 className="top-h1" style={{ fontSize: 25 }}>
          {title}{titleEm && <> <em>{titleEm}</em></>}
        </h1>
      </div>
      <div className="top-spacer"/>
      <div className="top-actions">
        <ThemeToggle/>
        {/* Mobile (≤820px): rótulos de texto somem via .hide-mobile — a linha
            de ações vira só ícones e cabe numa linha. Sino e theme-toggle
            ficam intactos. */}
        <button className="btn btn-ghost" title="Atualizar dados">
          <Icon name="refresh" size={13}/> <span className="hide-mobile">Sincronizado há 2 min</span>
        </button>
        <button className="btn btn-ghost" title="Exportar">
          <Icon name="download" size={13}/> <span className="hide-mobile">Exportar</span>
        </button>
        <button className="icon-btn" title="Notificações">
          <Icon name="bell" size={14}/>
          <span className="pip"/>
        </button>
      </div>
    </header>
  );
}

function ThemeToggle() {
  const [theme, setTheme] = useStateS(() => {
    const cur = document.documentElement.getAttribute('data-theme');
    return cur === 'light' ? 'light' : 'dark';
  });
  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('ns-theme', next); } catch (e) {}
    setTheme(next);
  }
  return (
    <button
      className="theme-toggle"
      onClick={toggle}
      title={theme === 'dark' ? 'Mudar pra modo claro' : 'Mudar pra modo escuro'}
      aria-label="Alternar tema"
    >
      <span className="knob">
        <Icon name={theme === 'dark' ? 'moon' : 'sun'} size={12}/>
      </span>
    </button>
  );
}

// ---------- Multi-select dropdown ----------
// Sentinela pra "nenhum selecionado". O modelo usa Set vazio = TODOS
// (sem filtro), então "nenhum" precisa de um marcador explícito. Esse
// token vai pro filtro (setToCSV) e o backend filtra por ele → 0 linhas,
// que é exatamente o esperado de "nenhuma opção marcada".
const NONE_TOKEN = '__NONE__';

// Normaliza pra busca: minúsculas e sem acento.
const msFold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// pick = lista grande em que se ESCOLHE (afiliado): de "Todos", clicar marca
// só aquele (não "todos menos ele"); desmarcar o último volta a "Todos".
// searchable = campo de busca no topo (lista longa). disabledReason = o
// filtro existe mas não se aplica nesta aba — o botão fica apagado com o
// motivo no title (a escolha continua na URL pras outras abas).
function MultiSelect({ label, options, selected, onChange, icon, pick, searchable, disabledReason }) {
  const [open, setOpen] = useStateS(false);
  const [q, setQ] = useStateS('');
  const ref = useRefS(null);
  useEffectS(() => {
    function onDoc(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  useEffectS(() => { if (!open) setQ(''); }, [open]);
  const isNone = selected.has(NONE_TOKEN);
  const isAll = !isNone && (selected.size === 0 || (!pick && selected.size === options.length));
  const pill = disabledReason ? (isAll ? '—' : isNone ? 'Nenhum' : String(selected.size)) : isAll ? 'Todos' : isNone ? 'Nenhum' : String(selected.size);
  const showSearch = searchable && options.length > 12;
  const fq = msFold(q.trim());
  let shown = fq ? options.filter((o) => msFold(o.label).includes(fq) || msFold(o.meta).includes(fq)) : options;
  // Escolhidos primeiro (sem busca), pra ver o que está filtrando.
  if (pick && !fq && selected.size && !isNone) shown = [...shown.filter((o) => selected.has(o.id)), ...shown.filter((o) => !selected.has(o.id))];
  const LIMIT = 150;
  const cut = shown.length > LIMIT;
  if (cut) shown = shown.slice(0, LIMIT);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="select-btn" onClick={() => { if (!disabledReason) setOpen(v => !v); }}
        disabled={!!disabledReason} aria-disabled={disabledReason ? 'true' : undefined}
        title={disabledReason || undefined} style={disabledReason ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}>
        {icon && <Icon name={icon} size={13}/>}
        <span>{label}</span>
        <span className="pill">{pill}</span>
        <Icon name="chevron-down" size={12}/>
      </button>
      {open && (
        <div className="filter-pop" style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: pick ? 'auto' : 0, right: pick ? 0 : 'auto', minWidth: pick ? 300 : 220,
          maxWidth: 'calc(100vw - 24px)',
          background: 'var(--bg-elev)', border: '1px solid var(--border)',
          borderRadius: 8, padding: 6, zIndex: 20, boxShadow: 'var(--shadow-lg)',
        }}>
          {showSearch && (
            <div style={{ padding: '2px 2px 6px' }}>
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar ${label.toLowerCase()}…`}
                aria-label={`Buscar ${label.toLowerCase()}`} style={{ width: '100%', minHeight: 32, fontSize: 13 }}/>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', marginBottom: 4 }}>
            <button className="dh-link" style={{ background: 'none', border: 0, color: 'var(--glow-cyan)', fontFamily: 'var(--f-mono)', fontSize: 10, cursor: 'pointer' }}
              onClick={() => onChange(new Set())}>{pick ? 'Limpar (todos)' : 'Todos'}</button>
            {!pick && (
              <button className="dh-link" style={{ background: 'none', border: 0, color: 'var(--fg4)', fontFamily: 'var(--f-mono)', fontSize: 10, cursor: 'pointer' }}
                onClick={() => onChange(new Set([NONE_TOKEN]))}>Nenhum</button>
            )}
            {pick && !isAll && <span style={{ fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--fg5)' }}>{selected.size} escolhido{selected.size === 1 ? '' : 's'}</span>}
          </div>
          <div style={{ maxHeight: 280, overflowY: 'auto' }}>
            {shown.length === 0 && <div style={{ padding: '8px', fontSize: 12, color: 'var(--fg5)' }}>Nada encontrado.</div>}
            {shown.map(opt => {
              const on = pick ? selected.has(opt.id) : isNone ? false : (selected.size === 0 ? true : selected.has(opt.id));
              // Toggle. Estados: Set vazio = TODOS; {NONE_TOKEN} = NENHUM;
              // senão = seleção explícita. Sair de qualquer um deles limpa
              // o token; voltar a zero itens reais = NENHUM (no modo pick,
              // volta a TODOS); marcar todos colapsa pra Set vazio (TODOS).
              const toggle = () => {
                if (pick) {
                  const next = new Set(isNone ? [] : selected);
                  next.delete(NONE_TOKEN);
                  if (next.has(opt.id)) next.delete(opt.id); else next.add(opt.id);
                  onChange(next);
                  return;
                }
                let effective;
                if (isNone) effective = new Set();
                else if (selected.size === 0) effective = new Set(options.map(o => o.id));
                else effective = new Set(selected);
                effective.delete(NONE_TOKEN);
                if (effective.has(opt.id)) effective.delete(opt.id);
                else effective.add(opt.id);
                if (effective.size === 0) { onChange(new Set([NONE_TOKEN])); return; }
                onChange(effective.size === options.length ? new Set() : effective);
              };
              return (
                <label key={opt.id} style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px',
                  fontSize: 12, color: 'var(--fg2)', cursor: 'pointer', borderRadius: 4,
                  background: on ? 'color-mix(in oklab, var(--accent) 8%, transparent)' : 'transparent',
                  transition: 'background 120ms',
                }}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={toggle}
                    style={{ accentColor: 'var(--glow-cyan)' }}
                  />
                  {opt.swatch && <span style={{ width: 10, height: 10, borderRadius: 3, background: opt.swatch, flexShrink: 0 }}/>}
                  <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{opt.label}</span>
                  {opt.meta && <span style={{ fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--fg5)', textAlign: 'right' }}>{opt.meta}</span>}
                </label>
              );
            })}
            {cut && <div style={{ padding: '6px 8px', fontSize: 11, color: 'var(--fg5)' }}>Mostrando {LIMIT} — busque pelo nome ou ID pra achar os outros.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

// Routes that already render comparison data (deltas vs previous period).
// Other routes hide the toggle since flipping it would have no visible effect.
const ROUTES_WITH_COMPARE = new Set(['overview']);
// Rotas que não aplicam Etapa/País do filtro global (a aba VSLs tem etapa própria UP01…DOWN03).
const ROUTES_WITHOUT_STAGE_COUNTRY = new Set(['vsl']);
// Leads: os filtros valem pra 1ª compra do lead; "etapa" não tem sentido pra pessoa.
const ROUTES_WITHOUT_STAGE = new Set(['leads']);
// Networks: a aba tem filtros próprios (rede, integrante, produto, tráfego);
// do filtro global só o período vale.
const ROUTES_PERIOD_ONLY = new Set(['networks', 'surveys', 'recurrences']);
// Ranking de afiliados: a tela tem a barra de filtros própria (safra, mínimo
// de FEs, plataforma, agrupar) — a barra global some nela.
// Paggins: período, moeda, loja, afiliado, etapa e testes na própria tela (motor paggins-engine.js).
const ROUTES_OWN_FILTERS = new Set(['affiliate-ranking', 'affiliate-overview', 'affiliate-refund', 'funnel-sim', 'decisions', 'paggins']);
// Filtro "Afiliado" (conta de plataforma ou pessoa unificada): vale em todas
// as abas de venda. Onde não se aplica, o seletor fica apagado com o motivo
// — a escolha continua na URL e volta a valer ao trocar de aba.
const AFFILIATE_NOT_APPLICABLE = {
  tauk: 'Call Center: a venda é da parceira de call center, não tem afiliado.',
  health: 'Saúde do dado olha a integração de cada plataforma, não um afiliado.',
  'net-profit': 'Lucro real é o modelo da operação inteira (frente + backend), sem recorte por afiliado.',
  users: 'Usuários do dashboard — não se aplica.',
};

// ---------- Date range chip with custom-range popover ----------
function DateRangeChip({ range, onChange }) {
  const [open, setOpen] = useStateS(false);
  const [draft, setDraft] = useStateS({
    from: brtDateOnly(range.start),
    to: brtDateOnly(range.end),
  });
  const ref = useRefS(null);

  // Re-seed draft whenever the external range changes (preset clicks etc.)
  // so the popover never shows a stale leftover selection.
  useEffectS(() => {
    setDraft({ from: brtDateOnly(range.start), to: brtDateOnly(range.end) });
  }, [range.start.getTime(), range.end.getTime()]);

  useEffectS(() => {
    function onDoc(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  function apply() {
    const { start, end } = brtDayRange(draft.from, draft.to);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return;
    if (start > end) return;
    onChange(start, end);
    setOpen(false);
  }

  return (
    // hide-mobile: no mobile a faixa de datas some (a informação já está no
    // dropdown de período) — corta custo vertical da FilterBar.
    <div ref={ref} className="hide-mobile" style={{ position: 'relative' }}>
      <button
        className="date-chip"
        onClick={() => setOpen(v => !v)}
        style={{ cursor: 'pointer', background: 'transparent', border: 'none', padding: 0, font: 'inherit', color: 'inherit' }}
        title="Clique pra escolher datas customizadas"
      >
        <Icon name="calendar" size={12}/>
        <span>{fmtDateShort(range.start)} → {fmtDateShort(range.end)}</span>
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: 0, minWidth: 280,
          maxWidth: 'calc(100vw - 24px)',
          background: 'var(--bg-elev)', border: '1px solid var(--border)',
          borderRadius: 8, padding: 12, zIndex: 20,
          boxShadow: 'var(--shadow-lg)',
          display: 'grid', gap: 10,
        }}>
          <div style={{ fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--fg4)' }}>
            Intervalo customizado
          </div>
          <label style={{ display: 'grid', gap: 4, fontSize: 11, color: 'var(--fg3)' }}>
            <span>De</span>
            <input
              type="date"
              value={draft.from}
              onChange={(e) => setDraft(d => ({ ...d, from: e.target.value }))}
              max={draft.to}
              style={dateInputStyle}
            />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 11, color: 'var(--fg3)' }}>
            <span>Até</span>
            <input
              type="date"
              value={draft.to}
              onChange={(e) => setDraft(d => ({ ...d, to: e.target.value }))}
              min={draft.from}
              max={brtDateOnly(new Date())}
              style={dateInputStyle}
            />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button onClick={() => setOpen(false)} className="btn btn-ghost" style={{ fontSize: 11 }}>Cancelar</button>
            <button onClick={apply} className="btn" style={{ fontSize: 11 }}>Aplicar</button>
          </div>
        </div>
      )}
    </div>
  );
}

const dateInputStyle = {
  background: 'var(--bg)',
  border: '1px solid var(--border)',
  borderRadius: 4,
  padding: '6px 8px',
  color: 'var(--fg1)',
  fontFamily: 'var(--f-mono)',
  fontSize: 12,
};

// ---------- Filter bar ----------
// Presets ordenados de mais curto pra mais longo, com nomes amigáveis
// (a UI do dropdown mostra essa label completa; o chip de range mostra
// só o intervalo curto).
const DATE_PRESETS = [
  { id: 'today',     label: 'Hoje' },
  { id: 'yesterday', label: 'Ontem' },
  { id: '7d',        label: 'Últimos 7 dias' },
  { id: '30d',       label: 'Últimos 30 dias' },
  { id: '90d',       label: 'Últimos 90 dias' },
  { id: 'mtd',       label: 'Este mês' },
  { id: 'qtd',       label: 'Este trimestre' },
  { id: 'ytd',       label: 'Este ano' },
];
const PRESET_LABEL = Object.fromEntries(DATE_PRESETS.map((p) => [p.id, p.label]));
PRESET_LABEL.custom = 'Personalizado';

function PeriodDropdown({ filters, setFilters }) {
  const [open, setOpen] = useStateS(false);
  const ref = useRefS(null);
  useEffectS(() => {
    function onDoc(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  function pick(id) {
    setFilters((f) => ({ ...f, preset: id, dateRange: rangeForPreset(id) }));
    setOpen(false);
  }
  const activeLabel = PRESET_LABEL[filters.preset] || 'Selecionar';
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        className="select-btn"
        onClick={() => setOpen((v) => !v)}
        style={{ minWidth: 'min(180px, calc(100vw - 48px))', justifyContent: 'space-between' }}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Icon name="calendar" size={12}/> {activeLabel}
        </span>
        <Icon name="chevron-down" size={12}/>
      </button>
      {open && (
        <div role="listbox" className="filter-pop" style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: 0, minWidth: 220,
          maxWidth: 'calc(100vw - 24px)',
          background: 'var(--bg-elev)', border: '1px solid var(--border)',
          borderRadius: 8, padding: 4, zIndex: 20,
          boxShadow: 'var(--shadow-lg)',
        }}>
          {DATE_PRESETS.map((p) => (
            <button
              key={p.id}
              role="option"
              aria-selected={filters.preset === p.id}
              onClick={() => pick(p.id)}
              style={{
                display: 'block', width: '100%', textAlign: 'left',
                padding: '8px 12px', fontSize: 12,
                color: filters.preset === p.id ? 'var(--glow-cyan)' : 'var(--fg2)',
                background: filters.preset === p.id ? 'color-mix(in oklab, var(--accent) 10%, transparent)' : 'transparent',
                border: 0, borderRadius: 4, cursor: 'pointer',
                fontFamily: 'inherit',
              }}
              onMouseEnter={(e) => { if (filters.preset !== p.id) e.currentTarget.style.background = 'color-mix(in oklab, var(--accent) 5%, transparent)'; }}
              onMouseLeave={(e) => { if (filters.preset !== p.id) e.currentTarget.style.background = 'transparent'; }}
            >
              {p.label}
            </button>
          ))}
          <div style={{ height: 1, background: 'var(--border-soft)', margin: '4px 0' }}/>
          <button
            role="option"
            aria-selected={filters.preset === 'custom'}
            onClick={() => { setFilters((f) => ({ ...f, preset: 'custom' })); setOpen(false); }}
            style={{
              display: 'block', width: '100%', textAlign: 'left',
              padding: '8px 12px', fontSize: 12,
              color: filters.preset === 'custom' ? 'var(--glow-cyan)' : 'var(--fg2)',
              background: filters.preset === 'custom' ? 'color-mix(in oklab, var(--accent) 10%, transparent)' : 'transparent',
              border: 0, borderRadius: 4, cursor: 'pointer',
              fontFamily: 'inherit',
            }}
            onMouseEnter={(e) => { if (filters.preset !== 'custom') e.currentTarget.style.background = 'color-mix(in oklab, var(--accent) 5%, transparent)'; }}
            onMouseLeave={(e) => { if (filters.preset !== 'custom') e.currentTarget.style.background = 'transparent'; }}
          >
            Personalizado…
          </button>
        </div>
      )}
    </div>
  );
}

function FilterBar({ filters, setFilters, options, route }) {

  // Real options come from /api/metrics/filters (loaded async by App). Fall
  // back to MOCK universe while loading so the bar isn't blank on first paint.
  const platformOpts = options?.platforms
    ? options.platforms.map((p) => ({
        id: p.id,
        label: p.label,
        swatch: p.id === 'digistore24' ? 'var(--glow-violet)' : 'var(--glow-cyan)',
      }))
    : window.MOCK.PLATFORMS.map((p) => ({
        id: p.id, label: p.name,
        swatch: p.id === 'digistore24' ? 'var(--glow-violet)' : 'var(--glow-cyan)',
      }));

  // "Oferta" agora é a família do produto (NeuroMindPro, GlycoPulse, etc.).
  // Antes existia também um filtro per-SKU mas ele confundia a UX e não
  // bate com o modelo mental do usuário ("ofertas" pensa em produto-pai,
  // não em variantes individuais).
  const familyOpts = options?.families
    ? options.families.map((f) => ({
        id: f.id, label: f.label, meta: `${f.feSkuCount} FE`,
      }))
    : [];

  const countryOpts = options?.countries
    ? options.countries.map((c) => ({
        id: c.id, label: c.label, meta: String(c.orderCount),
      }))
    : window.MOCK.COUNTRIES.map((c) => ({
        id: c.code, label: c.name, meta: c.code,
      }));

  // Etapa do funil — mapeia pra Order.productType no backend via query
  // param `stages`. Aceita o id curto (front/upsell/downsell/recuperacao)
  // ou os enum values (FRONTEND/...); o stagesParam do servidor traduz.
  const stageOpts = [
    { id: 'front', label: 'Front', meta: 'FE' },
    { id: 'upsell', label: 'Upsell', meta: 'UP' },
    { id: 'downsell', label: 'Downsell', meta: 'DW' },
    { id: 'recuperacao', label: 'Recuperação', meta: 'RC' },
  ];

  const showCompare = ROUTES_WITH_COMPARE.has(route);

  // Afiliado = pessoa (contas unificadas) ou conta de plataforma solta.
  const affiliateOpts = (options?.affiliates || []).map((a) => ({ id: a.id, label: a.label, meta: a.meta }));
  const affiliateNA = AFFILIATE_NOT_APPLICABLE[route] || null;

  // FilterBar não tem hooks: o retorno antecipado não muda a ordem de hooks.
  if (ROUTES_OWN_FILTERS.has(route)) return null;

  return (
    <div className="filters">
      <Icon name="filter" size={12} className="f-icon" />
      <span className="f-label">Período</span>
      <PeriodDropdown filters={filters} setFilters={setFilters}/>
      <DateRangeChip
        range={filters.dateRange}
        onChange={(start, end) => setFilters(f => ({
          ...f, preset: 'custom', dateRange: { start, end, preset: 'custom' },
        }))}
      />
      {showCompare && (
        <>
          {/* hide-mobile nos dois: COMPARAR/chip somem ≤820px pra reduzir
              o custo vertical da barra. */}
          <span className="f-label hide-mobile" style={{ marginLeft: 8 }}>Comparar</span>
          <button className={`chip hide-mobile ${filters.compare ? 'is-active' : ''}`}
            onClick={() => setFilters(f => ({ ...f, compare: !f.compare }))}
          >
            <Icon name="arrow-up-right" size={12}/>
            Período anterior
          </button>
        </>
      )}

      <div style={{ flex: 1 }}/>

      {!ROUTES_PERIOD_ONLY.has(route) && (<>
      <MultiSelect label="Plataforma" icon="plug" options={platformOpts} selected={filters.platforms}
        onChange={(s) => setFilters(f => ({ ...f, platforms: s }))}/>
      <MultiSelect label="Produto" icon="package" options={familyOpts} selected={filters.families}
        onChange={(s) => setFilters(f => ({ ...f, families: s }))}/>
      {!ROUTES_WITHOUT_STAGE_COUNTRY.has(route) && (<>
        {!ROUTES_WITHOUT_STAGE.has(route) && (
          <MultiSelect label="Etapa" icon="layers" options={stageOpts} selected={filters.stages || new Set()}
            onChange={(s) => setFilters(f => ({ ...f, stages: s }))}/>
        )}
        <MultiSelect label="País" icon="globe" options={countryOpts} selected={filters.countries}
          onChange={(s) => setFilters(f => ({ ...f, countries: s }))}/>
      </>)}
      <MultiSelect label="Afiliado" icon="users" options={affiliateOpts} selected={filters.affiliates || new Set()}
        pick searchable disabledReason={affiliateNA}
        onChange={(s) => setFilters(f => ({ ...f, affiliates: s }))}/>
      </>)}
    </div>
  );
}

Object.assign(window, { Sidebar, Topbar, FilterBar, PRESET_LABEL });
