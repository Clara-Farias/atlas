(function (GC) {
  // Modo resumido das telas (spec: docs/specs/2026-11-23-vila-dourada-melhorias-da-versao-da-clara-design.md, fase 3).
  // O Jeito de usar (js/uso.js) tem o campo detalhe: 'completo' | 'resumido'. No resumido, cada tela daqui esconde os
  // blocos de detalhe e encurta as listas. As telas não mudam: os blocos são declarados aqui, por seletor, e um
  // observador marca os elementos com data-rt-oculto (css/resumo-telas.css) a cada vez que a tela se redesenha.
  // Uma faixa abaixo do cabeçalho diz o que ficou de fora, com "Ver a tela completa" (só nesta visita à tela) e
  // "Personalizar" (#/jeito, onde a pessoa põe um bloco de volta só para ela: usoPainel.salvarBloco).
  // Bloco novo: um item em GC.BLOCOS_TELAS[<tela>].blocos com { id, nome, seletor }; tela nova: a chave é o id da
  // tela (o de #tela-<id>, o mesmo da rota).
  GC.BLOCOS_TELAS = {
    secretarias: {
      nome: 'Secretarias',
      blocos: [
        { id: 'ranking', nome: 'colunas extras do ranking', seletor: '.desemp-ranking :is(.col-equipe, .col-tempo, .col-serie, .col-resolvidas), .desemp-cc-serie' },
        { id: 'recentes', nome: 'resolvidas recentemente', seletor: '.desemp-recentes-card' },
      ],
    },
    secretaria: {
      nome: 'Secretaria',
      blocos: [
        { id: 'evolucao', nome: 'gráfico do ano', seletor: '.sec-evolucao' },
        { id: 'unidades', nome: 'unidades', seletor: '.sec-unidades' },
        { id: 'equipes', nome: 'equipes agora', seletor: '.sec-equipes' },
        { id: 'pactuadas', nome: 'metas pactuadas', seletor: '.sec-metas' },
      ],
    },
    crise: {
      nome: 'Gabinetes de crise',
      blocos: [
        { id: 'decisoes', nome: 'decisões além das 3 primeiras', seletor: '.cr-decisoes > li:nth-child(n+4), .cr-lista-decisoes .cr-ver-mais' },
        { id: 'contexto', nome: 'previsão e áreas de risco', seletor: '.cr-contexto' },
        { id: 'equipe', nome: 'equipe da sala', seletor: '.cr2 .cr-equipe-card' },
        { id: 'registro', nome: 'registro da crise', seletor: '.cr2-registro-card' },
      ],
    },
    relatorios: {
      nome: 'Relatórios',
      blocos: [
        { id: 'montar', nome: '"Montar o relatório"', seletor: '.rel-montar' },
        { id: 'detalhes', nome: 'tabelas detalhadas', seletor: '.rel-detalhes' },
      ],
    },
    entregas: {
      nome: 'Agenda de entregas',
      blocos: [
        { id: 'filtros', nome: 'filtros e meses', seletor: '.en-barra-filtros' },
        { id: 'tempo', nome: 'linha do tempo', seletor: '.en-tempo' },
      ],
    },
    sazonal: {
      nome: 'Calendário sazonal',
      blocos: [
        { id: 'ano', nome: 'o ano inteiro', seletor: '.sz-ano' },
        { id: 'compromissos', nome: 'tabela de compromissos', seletor: 'section.rel-cartao:has(.sz-metas)' },
      ],
    },
    tarefas: {
      nome: 'Demandas',
      blocos: [
        { id: 'filtros', nome: 'busca e filtros', seletor: '.tf-filtros' },
        { id: 'mais', nome: 'além de 5 por grupo', seletor: '.tf-lista > :nth-child(n+6)' },
      ],
    },
    alertas: {
      nome: 'Central de alertas',
      blocos: [
        { id: 'filtros', nome: 'filtros e busca', seletor: '.alr-filtros' },
        { id: 'novidades', nome: 'novidades', seletor: '.alr-novidades' },
        { id: 'recorrentes', nome: 'casos recorrentes', seletor: '.alr-recorrentes' },
        { id: 'maia', nome: 'previsão da Maia', seletor: '.alr-maia' },
        { id: 'lote', nome: 'seleção em lote', seletor: '.alr-lote, .alr-tabela :is(th, td):has(> input[type="checkbox"])' },
        { id: 'mais', nome: 'além das 10 primeiras', seletor: '.alr-tabela tbody > tr:nth-child(n+11)' },
      ],
    },
    orcamento: {
      nome: 'Orçamento',
      blocos: [
        { id: 'recursos', nome: 'recursos de fora do tesouro', seletor: '#orc-recursos' },
        { id: 'remanejamentos', nome: 'remanejamentos decididos', seletor: '#orc-remanejamentos > h4, #orc-remanejamentos > h4 + .orc-rm-lista' },
      ],
    },
  };

  const usuario = () => (GC.usuarioAtual ? GC.usuarioAtual() : null);
  // O resumido vale para a pessoa agora? (o jeito de usar, com a trava do perfil)
  GC.resumidoAgora = (uso = GC.usoAtual ? GC.usoAtual() : null) => !!uso && uso.detalhe === 'resumido';

  // Os blocos escondidos numa tela: todos os declarados, menos os que a pessoa pôs de volta (uso.blocos).
  GC.blocosOcultos = function (tela, uso) {
    const def = GC.BLOCOS_TELAS[tela];
    if (!def || !uso || uso.detalhe !== 'resumido') return [];
    const meus = (uso.blocos || {})[tela] || {};
    return def.blocos.filter((b) => !meus[b.id]);
  };
  // "ficaram de fora o gráfico do ano, unidades e equipes agora"
  GC.textoBlocosOcultos = function (blocos) {
    const n = blocos.map((b) => b.nome);
    if (!n.length) return '';
    return n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`;
  };

  // Liga o resumido no painel. telaAtual(): { id, el } da tela à vista (ou null).
  GC.ligarResumoTelas = function ({ telaAtual }) {
    const completoNaVisita = new Set(); // telas que a pessoa abriu completas nesta visita
    let ultima = null;
    const esc = (t) => (GC.escaparHtml ? GC.escaparHtml(t) : String(t));

    function faixaHtml(id, ocultos, travado) {
      return `<i class="ti ti-layout-list" aria-hidden="true"></i>
        <p><b>Modo resumido.</b> Ficaram de fora: ${esc(GC.textoBlocosOcultos(ocultos))}.</p>
        <span class="rt-acoes">
          <button type="button" class="btn-sec" data-rt="completo">Ver a tela completa</button>
          <a class="btn-sec" href="#/jeito/tela:${esc(id)}" data-rt="personalizar">${travado ? 'Escolher o que aparece' : 'Personalizar'}</a>
        </span>`;
    }

    function aplicar() {
      const t = telaAtual();
      if (!t || !t.el) return;
      if (t.id !== ultima) { completoNaVisita.clear(); ultima = t.id; }
      const uso = GC.usoAtual ? GC.usoAtual() : null;
      const ocultos = completoNaVisita.has(t.id) ? [] : GC.blocosOcultos(t.id, uso);
      const seletor = ocultos.map((b) => b.seletor).join(', ');
      // Tira as marcas de antes e põe as de agora (só atributos: o observador olha os filhos, não os atributos).
      t.el.querySelectorAll('[data-rt-oculto]').forEach((x) => { if (!seletor || !x.matches(seletor)) x.removeAttribute('data-rt-oculto'); });
      if (seletor) {
        try { t.el.querySelectorAll(seletor).forEach((x) => { if (!x.hasAttribute('data-rt-oculto')) x.setAttribute('data-rt-oculto', ''); }); } catch (e) { /* seletor que o navegador não entende: não esconde */ }
      }
      let faixa = t.el.querySelector(':scope [data-rt-faixa]');
      if (!ocultos.length) { if (faixa) faixa.remove(); return; }
      const chave = `${t.id}|${ocultos.map((b) => b.id).join(',')}`;
      if (faixa && faixa.dataset.rtFaixa === chave) return;
      if (faixa) faixa.remove();
      faixa = document.createElement('div');
      faixa.className = 'rt-faixa';
      faixa.setAttribute('role', 'note');
      faixa.dataset.rtFaixa = chave;
      faixa.innerHTML = faixaHtml(t.id, ocultos, !!(uso.travas && uso.travas.detalhe));
      // Logo abaixo do cabeçalho da tela (o primeiro .sec-topo, ou o topo dos relatórios e das demandas).
      const cab = t.el.querySelector('.sec-topo, .rel-topo');
      const ancora = cab ? cab.closest('.tf-topo') || cab : null;
      if (ancora && ancora.parentNode) ancora.after(faixa); else t.el.prepend(faixa);
    }

    let pendente = false;
    const agendar = () => { if (pendente) return; pendente = true; requestAnimationFrame(() => { pendente = false; aplicar(); }); };
    const raiz = document.getElementById('sobre');
    if (raiz && typeof MutationObserver === 'function') new MutationObserver(agendar).observe(raiz, { childList: true, subtree: true });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rt="completo"]');
      if (!b) return;
      const t = telaAtual();
      if (!t) return;
      completoNaVisita.add(t.id);
      aplicar();
    });
    if (GC.usoPainel) GC.usoPainel.assinar(agendar);
    return { aplicar: agendar, completoNaVisita: (id) => completoNaVisita.has(id) };
  };
})(window.GC = window.GC || {});
