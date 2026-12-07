/* global React */
// Análise › Paggins — vendas da Paggins como o time de dados publica (dados_oficiais.dq_paggins_vendas,
// /api/metrics/paggins → lib/services/paggins.ts). Substitui a aba provisória.
//
// A tela é o motor paggins-engine.js (JS puro, dentro de um Shadow DOM) e a conta é a de
// lib/services/pagginsCalculo.ts (window.NSPagginsCalc), a mesma da tela validada pelo Douglas.
// Aqui só buscamos a base inteira da publicação (todas as linhas: a tela tem período próprio e compara
// com o período anterior no navegador) e montamos o motor. Filtros próprios: a barra global some nesta
// rota (ROUTES_OWN_FILTERS em shell.jsx).

const { useState: useStatePg, useEffect: useEffectPg, useRef: useRefPg } = React;

function PagginsPage() {
  const boxRef = useRefPg(null);
  const [estado, setEstado] = useStatePg({ carregando: true, erro: null, aviso: null });

  useEffectPg(() => {
    let vivo = true;
    let tela = null;
    window.NSApi.fetchPaggins()
      .then((dados) => {
        if (!vivo || !boxRef.current) return;
        if (!dados || !dados.disponivel) {
          setEstado({ carregando: false, erro: null, aviso: 'Os pedidos da Paggins ainda não chegaram ao banco: aparecem depois da próxima publicação do time de dados.' });
          return;
        }
        if (!dados.linhas || !dados.linhas.length) {
          setEstado({ carregando: false, erro: null, aviso: 'Ainda não há pedidos da Paggins na publicação do time de dados.' });
          return;
        }
        setEstado({ carregando: false, erro: null, aviso: null });
        tela = window.NSPaggins.montar(boxRef.current, {
          linhas: dados.linhas,
          publicacao: dados.publicacao,
          colunasFaltando: dados.colunasFaltando || [],
          css: '/styles/paggins.css',
          onErro: (e) => { if (vivo) setEstado({ carregando: false, erro: e.message || String(e), aviso: null }); },
        });
      })
      .catch((e) => { if (vivo) setEstado({ carregando: false, erro: e.message || String(e), aviso: null }); });
    return () => { vivo = false; if (tela) tela.destroy(); };
  }, []);

  return (
    <div className="content">
      {estado.carregando && (
        <>
          <SkelMiniKpis/>
          <SkelTablePanel/>
        </>
      )}
      {(estado.erro || estado.aviso) && (
        <div className="panel" style={{ padding: 20, color: 'var(--fg3)' }}>
          {estado.erro ? `Não consegui abrir a tela da Paggins: ${estado.erro}` : estado.aviso}
        </div>
      )}
      <div ref={boxRef}/>
    </div>
  );
}

Object.assign(window, { PagginsPage });
