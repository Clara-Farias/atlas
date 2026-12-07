(function (GC) {
  // Ronda: o roteiro do telão no painel, para decidir (spec: docs/specs/2026-11-30-vila-dourada-ronda-design.md).
  // Abre com as cenas de abertura do telão (crise, "A cidade agora") e passa por TODOS os alertas de Pendentes,
  // um por vez, com a câmera do telão. Quem passa o passo é a pessoa (← →); o cartão traz as ações da store e
  // "Detalhes e mais ações" abre o detalhe de sempre. Decidido = o alerta mudou desde o começo da Ronda, por
  // qualquer caminho (cartão, detalhe, Maia, outra aba); o Desfazer volta atrás e ele deixa de contar.

  // ---- Lógica pura (testes em tests/ronda.test.js) ----

  // Passos: as cenas de abertura que têm o que mostrar e depois os alertas, na ordem da lista de Pendentes.
  GC.roteiroRonda = function (alertas, abertura = []) {
    const vistos = new Set();
    const ids = alertas.filter((id) => (vistos.has(id) ? false : vistos.add(id)));
    return [...abertura.map((id) => ({ tipo: 'cena', id })), ...ids.map((id) => ({ tipo: 'alerta', id }))];
  };

  // O que conta como decisão de quem cobra: ações do gabinete (cobrar, priorizar, gabinete), cobrança ou
  // registro do prefeito em vigor (GC.tratada), pasta trocada e falso alarme. O andamento da secretaria
  // (equipe a caminho, no local, delegada a um diretor) não conta. Resolvida sem decisão: saiu.
  GC.assinaturaRonda = function (o) {
    if (!o) return 'saiu';
    if (o.status === 'resolvida' && !o.falsoAlarme) return 'saiu';
    const feitas = (GC.acoesFeitas ? GC.acoesFeitas(o) : []).slice().sort().join(',');
    return [feitas, GC.tratada && GC.tratada(o) ? 't' : '', o.area || '', o.falsoAlarme ? 'f' : ''].join('|');
  };

  // Situação de cada alerta da Ronda frente à assinatura do começo: 'decidido' | 'saiu' | 'falta'.
  GC.estadoNaRonda = function (inicio, agora) {
    if (agora === 'saiu') return 'saiu';
    return agora !== inicio ? 'decidido' : 'falta';
  };

  // Placar: total = os alertas que continuam na Ronda (os que saíram sem decisão não contam).
  GC.placarRonda = function (passos, estado) {
    const alertas = passos.filter((p) => p.tipo === 'alerta');
    let decididos = 0; let sairam = 0;
    alertas.forEach((p) => { const e = estado(p.id); if (e === 'decidido') decididos++; else if (e === 'saiu') sairam++; });
    const total = alertas.length - sairam;
    return { total, decididos, faltam: total - decididos, sairam };
  };

  // Próximo alerta que falta depois do passo `desde` (sem dar a volta); -1 = acabou.
  GC.proximoPendenteRonda = function (passos, desde, estado) {
    for (let i = desde + 1; i < passos.length; i++) if (passos[i].tipo === 'alerta' && estado(passos[i].id) === 'falta') return i;
    return -1;
  };

  // A Ronda é da visão da cidade (quem cobra) e precisa do mapa: no modo Cartões ela abre sobre o mapa em tela
  // cheia (como o telão); no modo Lista e no perfil sem mapa (a assessoria), não há Ronda.
  GC.rondaDisponivel = function (perfil = GC.perfil) {
    if (GC.visaoDe && GC.visaoDe(perfil) !== 'cidade') return false;
    if (GC.perfilSemMapa && GC.perfilSemMapa(perfil)) return false;
    if (GC.modoDeUso && GC.modoDeUso() === 'lista') return false;
    return true;
  };

  // Destaques do Resumo do dia que entram na abertura da Ronda: os que não são alerta (a Ronda já passa por eles).
  const FORA_DA_RONDA = ['alertas', 'caixa', 'antecipa'];
  GC.destaquesDaRonda = (lista) => (Array.isArray(lista) ? lista : []).filter((d) => d && !FORA_DA_RONDA.includes(d.tipo)).slice(0, 4);
  const ICONE_DESTAQUE = { metas: 'target', remanejamentos: 'arrows-exchange', comunicacao: 'speakerphone', chuva: 'cloud-rain', sinal: 'radar', melhorou: 'trending-up', piorou: 'trending-down' };

  // Ações da store como botões grandes no cartão (o resto fica no detalhe).
  const ACOES = {
    cobrar: { rotulo: '📣 Cobrar a secretaria', dica: 'Resposta com prazo, por escrito' },
    gabinete: { rotulo: '🚨 Gabinete de crise', dica: 'Reúne as secretarias com tarefas' },
    priorizar: { rotulo: '⚡ Priorizar', dica: 'O tempo que falta cai pela metade' },
  };
  const FEITO = {
    cobrar: 'Cobrança enviada à secretaria.',
    priorizar: 'Priorizada: o prazo da secretaria encurtou.',
    gabinete: 'Gabinete de crise convocado.',
  };
  GC.textoFeitoRonda = function (antes, depois) {
    const novas = (GC.acoesFeitas ? GC.acoesFeitas(depois) : []).filter((a) => !(GC.acoesFeitas ? GC.acoesFeitas(antes) : []).includes(a));
    const ultima = novas[novas.length - 1];
    if (ultima && FEITO[ultima]) return FEITO[ultima];
    if (depois && depois.falsoAlarme) return 'Marcado como falso alarme.';
    if (antes && depois && antes.area !== depois.area) return 'Passado para outra secretaria.';
    return 'Decisão registrada.';
  };

  // ---- Interface ----
  // mapa: a API do mapa (sobrevoar, marcarAlvo, girarDevagar, pararCamera, visaoGeral, acender, pintarNiveis, temaTemporario).
  // lista() → ids de Pendentes no recorte do mapa, em ordem; buscar(id) → a ocorrência com pino ou null;
  // buscarQualquer(id) → a ocorrência em qualquer situação (para saber se saiu); descrever(o) → o mesmo do telão;
  // dados() → o que as cenas leem; agir(id, tipo); detalhar(id); ocupado() → o detalhe ou uma janela tem o Esc;
  // destaques() → os destaques do Resumo do dia; aoDestaque(d) leva até o assunto (a Ronda sai antes);
  // aoMudar(ligado); armazenamento: { ler(), gravar(config) }.
  GC.criarRonda = function ({ mapa, lista, buscar, buscarQualquer, descrever, dados, agir, detalhar, destaques, aoDestaque, ocupado, aoMudar, armazenamento }) {
    const GIRO = 14; // graus de giro lento em volta do ponto
    const GIRO_MS = 30000;
    const AVANCO_MS = 1600; // depois do "Feito", a Ronda vai sozinha ao próximo que falta
    const esc = (t) => GC.escaparHtml(String(t == null ? '' : t));
    const config = Object.assign({ mapaEscuro: true }, (armazenamento && armazenamento.ler()) || {});
    const gravar = () => { if (armazenamento) armazenamento.gravar({ mapaEscuro: !!config.mapaEscuro }); };
    const semMovimento = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const el = document.createElement('div');
    el.className = 'telao ronda';
    el.hidden = true;
    el.innerHTML = `
      <div class="ronda-topo" role="region" aria-label="Ronda pelos alertas">
        <span class="ronda-marca"><i class="ti ti-route" aria-hidden="true"></i> Ronda</span>
        <span class="ronda-placar" aria-live="polite"></span>
        <div class="ronda-trilha" role="group" aria-label="Passos da Ronda"></div>
        <button type="button" class="ronda-btn ronda-tema" aria-pressed="false"></button>
        <button type="button" class="ronda-btn ronda-sair" aria-label="Sair da Ronda e explorar o mapa (Esc)"><i class="ti ti-map-2" aria-hidden="true"></i> <span class="ronda-sair-txt">Explorar o mapa</span> <kbd>Esc</kbd></button>
      </div>
      <div class="telao-cartao ronda-cartao" role="region" aria-label="Passo da Ronda" aria-live="polite"></div>`;
    document.body.appendChild(el);
    const cartao = el.querySelector('.ronda-cartao');
    const trilha = el.querySelector('.ronda-trilha');
    const placarEl = el.querySelector('.ronda-placar');
    const btnTema = el.querySelector('.ronda-tema');

    let ativo = false;
    let passos = [];
    let indice = 0;
    let inicio = {}; // id → assinatura no começo da Ronda (ou quando entrou)
    let novas = new Set();
    let geracao = 0;
    let giro = null;
    let avanco = null;
    let feitoEm = null; // { id, texto }: o "Feito" à vista no cartão
    let ultimo = {}; // id → ocorrência da última vez que a Ronda olhou (para o texto do "Feito")
    let pintado = false;
    let desenhado = ''; // assinatura do último desenho do cartão (atualizar() só redesenha se mudou)

    const assinaturaDe = (id) => GC.assinaturaRonda((buscarQualquer || buscar)(id));
    const estado = (id) => GC.estadoNaRonda(inicio[id], assinaturaDe(id));
    const placar = () => GC.placarRonda(passos, estado);
    // Retrato do alerta para o texto do "Feito" (o que mudou desde que a Ronda chegou nele).
    const fotografar = (o) => { if (o) ultimo[o.id] = Object.assign({}, o, { acoesFeitas: GC.acoesFeitas ? GC.acoesFeitas(o).slice() : [] }); };
    const cenaPorId = (id) => (GC.cenasTelao || []).find((c) => c.id === id);

    // ---- Câmera ----
    const espacoEsquerda = () => {
      const r = cartao.getBoundingClientRect();
      if (r.right > window.innerWidth * 0.6) return 0; // celular: o cartão é a folha de baixo
      return Math.round(r.right / (GC.escalaTela ? GC.escalaTela() : 1)) + 32;
    };
    // Celular: o cartão é a folha de baixo; o ponto fica no espaço acima dela.
    const espacoBaixo = () => {
      const r = cartao.getBoundingClientRect();
      if (r.right <= window.innerWidth * 0.6) return 0;
      return Math.round((window.innerHeight - r.top) / (GC.escalaTela ? GC.escalaTela() : 1));
    };
    function pararCamera() {
      geracao++;
      clearTimeout(giro);
      if (mapa.pararCamera) mapa.pararCamera();
    }
    function soltarPonto() {
      if (mapa.marcarAlvo) mapa.marcarAlvo(null);
      document.body.classList.remove('telao-focando');
    }
    function pintar(niveis) {
      if (!niveis && !pintado) return;
      if (mapa.pintarNiveis) mapa.pintarNiveis(niveis || null);
      pintado = !!niveis;
    }
    function irAoPonto(o) {
      pararCamera();
      const meu = geracao;
      if (mapa.marcarAlvo) mapa.marcarAlvo(o.id);
      document.body.classList.add('telao-focando');
      mapa.sobrevoar(o.id, { espacoEsquerda, espacoBaixo }).then((chegou) => {
        if (chegou && ativo && meu === geracao && !semMovimento()) mapa.girarDevagar(GIRO * (indice % 2 ? -1 : 1), GIRO_MS);
      });
    }
    function irParaCidade() {
      pararCamera();
      soltarPonto();
      if (mapa.acender) mapa.acender(null);
      mapa.visaoGeral(1.6, { esquerda: espacoEsquerda() });
    }

    // ---- Topo: placar e trilha ----
    function desenharTopo() {
      const p = placar();
      placarEl.innerHTML = p.total
        ? `<b>${p.decididos}</b> de ${p.total} ${p.total === 1 ? 'decidido' : 'decididos'}`
        : 'Nenhum alerta pede você agora';
      trilha.innerHTML = passos.map((ps, i) => {
        if (ps.tipo === 'cena') {
          const c = cenaPorId(ps.id);
          return `<button type="button" class="rt-passo cena${i === indice ? ' atual' : ''}" data-ir="${i}" aria-label="${esc(c ? c.nome : 'Abertura')}"${i === indice ? ' aria-current="step"' : ''}></button>`;
        }
        const o = (buscarQualquer || buscar)(ps.id);
        const e = estado(ps.id);
        const n = passos.slice(0, i + 1).filter((x) => x.tipo === 'alerta').length;
        const rot = `Alerta ${n}: ${o ? o.titulo : 'saiu da lista'}${e === 'decidido' ? ' (decidido)' : e === 'saiu' ? ' (saiu)' : ''}`;
        return `<button type="button" class="rt-passo ${e}${o ? ` sev-${o.severidade}` : ''}${i === indice ? ' atual' : ''}" data-ir="${i}" aria-label="${esc(rot)}"${i === indice ? ' aria-current="step"' : ''}${e === 'saiu' ? ' disabled' : ''}></button>`;
      }).join('');
    }

    // ---- Cartão ----
    const htmlNav = (proxRotulo) => {
      const temAntes = indice > 0;
      return `<div class="ronda-nav">
        <button type="button" class="ronda-btn" data-ronda="anterior"${temAntes ? '' : ' disabled'}><i class="ti ti-chevron-left" aria-hidden="true"></i> Anterior <kbd>←</kbd></button>
        ${proxRotulo ? `<span class="ronda-seguir"><small>A seguir</small> ${esc(proxRotulo)}</span>` : '<span class="ronda-seguir"></span>'}
        <button type="button" class="ronda-btn principal" data-ronda="proximo">Próximo <kbd>→</kbd></button>
      </div>`;
    };
    // O que vem depois: o próximo alerta que falta ou, sem nenhum, o fim.
    function rotuloSeguinte() {
      const i = GC.proximoPendenteRonda(passos, indice, estado);
      if (i < 0) return 'Fim da Ronda';
      const o = buscar(passos[i].id);
      return o ? o.titulo : '';
    }
    // Os destaques do dia (chuva, metas, publicações...) na abertura: o que o Resumo do dia diria e a Ronda não passa.
    let destaquesVistos = [];
    function htmlDestaques() {
      destaquesVistos = destaques ? GC.destaquesDaRonda(destaques()) : [];
      if (!destaquesVistos.length) return '';
      const botao = (d, i) => `<li><button type="button" class="ronda-destaque" data-destaque="${i}">
          <i class="ti ti-${ICONE_DESTAQUE[d.tipo] || 'point'}" aria-hidden="true"></i><span><b>${esc(d.rotulo)}</b>${d.detalhe ? `<small>${esc(d.detalhe)}</small>` : ''}</span></button></li>`;
      return `<div class="ronda-destaques"><p>Também hoje</p><ul>${destaquesVistos.map(botao).join('')}</ul></div>`;
    }
    function desenharCena(c) {
      let r = null;
      try {
        r = c.montar({ dados: dados(), fila: { total: placar().total, criterio: 'atencao', alertas: placar().total }, memoria: {} });
      } catch (erro) { console.error(erro); }
      if (!r) return false;
      pintar(r.niveis);
      const p = placar();
      cartao.className = `telao-cartao ronda-cartao cidade cena cena-${c.id}`;
      cartao.innerHTML = `<div class="tc-topo"><span class="tc-sev">${esc(r.rotulo || c.nome)}</span>${r.sub ? `<span class="tc-area">${esc(r.sub)}</span>` : ''}</div>
        <b class="tc-titulo">${esc(r.titulo)}</b>
        ${r.html || ''}
        ${c.id === 'numeros' ? htmlDestaques() : ''}
        <div class="ronda-nav">
          <button type="button" class="ronda-btn" data-ronda="anterior"${indice > 0 ? '' : ' disabled'}><i class="ti ti-chevron-left" aria-hidden="true"></i> Anterior</button>
          <span class="ronda-seguir">${p.faltam ? `${p.faltam} ${p.faltam === 1 ? 'alerta espera' : 'alertas esperam'} você` : ''}</span>
          <button type="button" class="ronda-btn principal" data-ronda="proximo">${p.faltam && passos.slice(indice + 1).every((x) => x.tipo === 'alerta') ? 'Começar' : 'Próximo'} <kbd>→</kbd></button>
        </div>`;
      return true;
    }
    function desenharAlerta(o) {
      const d = descrever(o);
      const e = estado(o.id);
      const alertas = passos.filter((x) => x.tipo === 'alerta');
      const pos = alertas.findIndex((x) => x.id === o.id);
      const nova = novas.has(o.id);
      const acoes = GC.acoesDisponiveis ? GC.acoesDisponiveis(o) : [];
      const meta = [`📍 ${esc(d.onde)}`, d.afetados ? `👥 ${d.afetados.toLocaleString('pt-BR')} pessoas afetadas` : '', ...d.motivos.map(esc)]
        .filter(Boolean).map((t) => `<span>${t}</span>`).join('');
      const feito = feitoEm && feitoEm.id === o.id ? feitoEm.texto : (e === 'decidido' ? 'Você já decidiu nesta Ronda.' : '');
      cartao.className = `telao-cartao ronda-cartao ${o.severidade}${e === 'decidido' ? ' decidido' : ''}`;
      cartao.innerHTML = `<div class="tc-topo"><span class="tc-sev">${nova ? 'Nova · ' : ''}${esc(d.gravidade)}</span><span class="tc-area">${esc(d.area)}</span>${pos >= 0 ? `<span class="tc-fila">Alerta ${pos + 1} de ${alertas.length}</span>` : ''}</div>
        <b class="tc-titulo">${esc(o.titulo)}</b>
        <div class="tc-meta">${meta}</div>
        ${GC.htmlPrazoTelao(d.prazo)}
        ${d.acao ? `<div class="tc-acao">${esc(d.acao)}</div>` : ''}
        ${feito ? `<div class="ronda-feito" role="status"><i class="ti ti-circle-check" aria-hidden="true"></i> ${esc(feito)}</div>` : ''}
        <div class="ronda-acoes">
          ${acoes.map((a, i) => (ACOES[a] ? `<button type="button" class="ronda-acao${i === 0 ? ' principal' : ''}" data-acao="${a}"><b>${esc(ACOES[a].rotulo)}</b><small>${esc(ACOES[a].dica)}</small></button>` : '')).join('')}
          <button type="button" class="ronda-acao mais" data-ronda="detalhes"><b>Detalhes e mais ações</b><small>Delegar, pedir explicação, adiar e o histórico</small></button>
          <button type="button" class="ronda-btn so-icone" data-ronda="ponto" aria-label="Ir até o ponto no mapa" title="Ir até o ponto no mapa"><i class="ti ti-focus-centered" aria-hidden="true"></i></button>
        </div>
        ${htmlNav(rotuloSeguinte())}`;
    }
    function desenharFim() {
      const p = placar();
      soltarPonto();
      cartao.className = 'telao-cartao ronda-cartao cidade fim';
      cartao.innerHTML = `<div class="tc-topo"><span class="tc-sev">Ronda concluída</span></div>
        <b class="tc-titulo">${p.total ? `Você passou pelos ${p.total} ${p.total === 1 ? 'alerta' : 'alertas'}` : 'Nenhum alerta pede você agora'}</b>
        <div class="tn-grade tres">
          <div class="tn-num campo${p.decididos ? '' : ' zero'}"><b>${p.decididos}</b><span>${p.decididos === 1 ? 'decidido' : 'decididos'}</span></div>
          <div class="tn-num atrasada${p.faltam ? '' : ' zero'}"><b>${p.faltam}</b><span>${p.faltam === 1 ? 'ficou para depois' : 'ficaram para depois'}</span></div>
          <div class="tn-num${p.sairam ? '' : ' zero'}"><b>${p.sairam}</b><span>${p.sairam === 1 ? 'resolvido pela secretaria' : 'resolvidos pela secretaria'}</span></div>
        </div>
        <div class="ronda-nav">
          <button type="button" class="ronda-btn" data-ronda="anterior"${passos.length ? '' : ' disabled'}><i class="ti ti-chevron-left" aria-hidden="true"></i> Anterior</button>
          <span class="ronda-seguir"></span>
          ${p.faltam ? '<button type="button" class="ronda-btn" data-ronda="rever">Rever os que ficaram</button>' : ''}
          <button type="button" class="ronda-btn principal" data-ronda="sair">Voltar ao mapa</button>
        </div>`;
      irParaCidade();
    }

    // Mostra o passo `i` (passos.length = o fim). Alerta que saiu é pulado na direção do movimento.
    function ir(i, { direcao = 1, camera = true } = {}) {
      clearTimeout(avanco);
      feitoEm = null;
      pintar(null);
      while (i >= 0 && i < passos.length) {
        const ps = passos[i];
        if (ps.tipo === 'cena') { const c = cenaPorId(ps.id); if (c) { indice = i; if (desenharCena(c)) { if (camera) irParaCidade(); break; } } }
        else { const o = buscar(ps.id); if (o) { indice = i; fotografar(o); desenharAlerta(o); if (camera) irAoPonto(o); break; } }
        i += direcao;
      }
      if (i < 0) return ir(0, { direcao: 1, camera });
      if (i >= passos.length) { indice = passos.length; desenharFim(); }
      desenhado = assinaturaCartao();
      desenharTopo();
    }
    const proximo = () => ir(indice + 1, { direcao: 1 });
    const anterior = () => ir(Math.min(indice, passos.length) - 1, { direcao: -1 });

    // ---- Cliques ----
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.ir) return ir(+b.dataset.ir, { direcao: 1 });
      if (b.dataset.destaque) { const d = destaquesVistos[+b.dataset.destaque]; sair(); if (d && aoDestaque) aoDestaque(d); return; }
      if (b.dataset.acao) {
        const ps = passos[indice];
        if (ps && ps.tipo === 'alerta') agir(ps.id, b.dataset.acao);
        return;
      }
      const r = b.dataset.ronda;
      if (r === 'proximo') return proximo();
      if (r === 'anterior') return anterior();
      if (r === 'sair') return sair();
      if (r === 'rever') { const i = GC.proximoPendenteRonda(passos, -1, estado); return ir(i < 0 ? 0 : i); }
      if (r === 'detalhes') { const ps = passos[indice]; if (ps && ps.tipo === 'alerta') detalhar(ps.id); return; }
      if (r === 'ponto') { const ps = passos[indice]; const o = ps && buscar(ps.id); if (o) irAoPonto(o); }
    });
    el.querySelector('.ronda-sair').onclick = sair;

    // Tema do mapa: noturno de fábrica, como o telão; T troca e fica guardado.
    function marcarTema() {
      btnTema.innerHTML = `<i class="ti ti-${config.mapaEscuro ? 'sun' : 'moon'}" aria-hidden="true"></i> ${config.mapaEscuro ? 'Mapa claro' : 'Mapa noturno'} <kbd>T</kbd>`;
      btnTema.setAttribute('aria-pressed', String(!!config.mapaEscuro));
    }
    const aplicarTema = () => { if (mapa.temaTemporario) mapa.temaTemporario(config.mapaEscuro ? 'escuro' : 'claro'); };
    function trocarTema() { config.mapaEscuro = !config.mapaEscuro; marcarTema(); gravar(); if (ativo) aplicarTema(); }
    btnTema.onclick = trocarTema;
    marcarTema();

    // Teclado: ← → andam, T troca o mapa, Esc sai (o detalhe e as janelas ficam com o Esc deles).
    document.addEventListener('keydown', (ev) => {
      if (!ativo || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const a = document.activeElement;
      const digitando = a && (['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) || a.isContentEditable);
      if (digitando || (ocupado && ocupado())) return;
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); sair(); return; }
      if (ev.repeat) return;
      if (ev.key === 'ArrowRight') { ev.preventDefault(); ev.stopImmediatePropagation(); proximo(); }
      else if (ev.key === 'ArrowLeft') { ev.preventDefault(); ev.stopImmediatePropagation(); anterior(); }
      else if (ev.key === 't' || ev.key === 'T') { ev.preventDefault(); ev.stopImmediatePropagation(); trocarTema(); }
    }, true);

    // ---- O que muda enquanto a Ronda está aberta ----
    // Chamado a cada render() do painel: placar, alertas novos (no fim), "Feito" do alerta da vez e o relógio do prazo.
    const assinaturaCartao = () => {
      const ps = passos[indice];
      if (!ps) return `fim|${JSON.stringify(placar())}`;
      if (ps.tipo === 'cena') return `cena|${ps.id}`;
      const o = buscar(ps.id);
      if (!o) return `saiu|${ps.id}`;
      const d = descrever(o);
      return [ps.id, estado(ps.id), GC.assinaturaRonda(o), (GC.acoesDisponiveis ? GC.acoesDisponiveis(o) : []).join(','), d.prazo.tempo, d.prazo.estado, d.acao, feitoEm ? feitoEm.texto : ''].join('|');
    };
    function atualizar() {
      if (!ativo) return;
      // Alerta que entrou em Pendentes depois do começo: vai para o fim, com o selo "Nova".
      lista().forEach((id) => {
        if (passos.some((p) => p.tipo === 'alerta' && p.id === id)) return;
        passos.push({ tipo: 'alerta', id });
        inicio[id] = assinaturaDe(id);
        novas.add(id);
      });
      // Desfeito: o "Feito" sai e a Ronda não avança.
      if (feitoEm && estado(feitoEm.id) !== 'decidido') { feitoEm = null; clearTimeout(avanco); }
      const ps = passos[indice];
      if (ps && ps.tipo === 'alerta') {
        const o = buscar(ps.id);
        if (!o) { desenharTopo(); return ir(indice + 1); } // resolvida ou filtrada enquanto estava na tela
        const antes = ultimo[ps.id];
        if (estado(ps.id) === 'decidido' && (!feitoEm || feitoEm.id !== ps.id) && antes && GC.assinaturaRonda(antes) !== GC.assinaturaRonda(o)) {
          feitoEm = { id: ps.id, texto: GC.textoFeitoRonda(antes, o) };
          clearTimeout(avanco);
          const meu = indice;
          avanco = setTimeout(() => {
            if (!ativo || indice !== meu || (ocupado && ocupado())) return;
            const prox = GC.proximoPendenteRonda(passos, indice, estado);
            ir(prox < 0 ? passos.length : prox);
          }, AVANCO_MS);
        }
        fotografar(o);
      }
      const agora = assinaturaCartao();
      if (agora !== desenhado) {
        desenhado = agora;
        if (ps && ps.tipo === 'alerta') { const o = buscar(ps.id); if (o) desenharAlerta(o); }
        else if (indice >= passos.length) desenharFim();
      }
      desenharTopo();
    }

    // ---- Entrar e sair ----
    function entrar() {
      if (ativo) return;
      ativo = true;
      const ids = lista();
      const abertura = (GC.cenasTelao || []).filter((c) => c.abertura).sort((a, b) => a.ordem - b.ordem)
        .filter((c) => !c.disponivel || c.disponivel(dados())).map((c) => c.id);
      // Depois da abertura, o que a Maia vê chegando nas próximas 24 h (js/telao/cena-sinais.js), se houver.
      const sinais = (GC.cenasTelao || []).find((c) => c.id === 'sinais');
      if (sinais && sinais.disponivel(dados())) abertura.push('sinais');
      passos = GC.roteiroRonda(ids, abertura);
      inicio = {};
      ultimo = {};
      novas = new Set();
      passos.forEach((p) => { if (p.tipo === 'alerta') inicio[p.id] = assinaturaDe(p.id); });
      el.hidden = false;
      document.body.classList.add('ronda-ativa');
      if (GC.fecharDashboard) GC.fecharDashboard();
      if (aoMudar) aoMudar(true);
      aplicarTema();
      // Depois do layout sem os painéis: a câmera mede o cartão para deixar o ponto no espaço livre.
      // (setTimeout, não requestAnimationFrame: com a aba em segundo plano o quadro não vem e o cartão ficava vazio.)
      setTimeout(() => { if (ativo) ir(0); }, 60);
      setTimeout(() => { const b = cartao.querySelector('.ronda-btn.principal, .ronda-acao.principal'); if (b) b.focus({ preventScroll: true }); }, 450);
    }
    function sair() {
      if (!ativo) return;
      ativo = false;
      clearTimeout(avanco);
      pararCamera();
      soltarPonto();
      pintar(null);
      el.hidden = true;
      document.body.classList.remove('ronda-ativa');
      if (mapa.temaTemporario) mapa.temaTemporario(null);
      if (mapa.acender) mapa.acender(null);
      mapa.visaoGeral();
      if (aoMudar) aoMudar(false);
    }

    return { entrar, sair, atualizar, ativo: () => ativo, placar: () => (ativo ? placar() : null) };
  };
})(window.GC = window.GC || {});
