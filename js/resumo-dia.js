(function (GC) {
  // Resumo do dia: o cartão que abre o painel com o que o prefeito precisa saber em 10 segundos.
  // Quatro destaques (alertas que precisam dele, chuva prevista, o que melhorou, o que piorou),
  // as decisões mais urgentes e o gabinete de crise (o ativo, ou o preventivo sugerido pela chuva).
  const esc = (t) => GC.escaparHtml(t);
  const nomeArea = (id) => (GC.data.areas.find((a) => a.id === id) || { nome: id }).nome;
  const nomeBairro = (id) => (GC.data.bairros.find((b) => b.id === id) || { nome: id }).nome;
  const MAX_DECISOES = 2;

  // Só dados → objeto pronto para a tela (testável sem DOM).
  // atencao: lista de store.atencao().todas; areas: secretarias filtradas (vazio = todas).
  // caixa: a caixa de entrada do secretário (GC.caixaDeEntrada, js/caixa-entrada.js); com ela, o cartão é
  // "Para fazer hoje". vaoEstourar: ocorrências sem equipe com o prazo acabando nas próximas 2 h (GC.vaoEstourar).
  // metasParaPactuar: propostas de meta das secretarias esperando o prefeito (js/pactos.js).
  // metasVencidas: pactos com o prazo vencido e apurado, sem proposta do próximo ciclo (pactos.vencidasSemNovoPacto).
  // "N precisam de você": a mesma conta e a mesma frase do botão Alertas (js/app/cabecalho.js) e do cartão
  // Pendentes do Início (js/modulos.js): as ocorrências da aba Pendentes mais o que espera na aba Cobranças.
  // A urgência alta é contada entre essas ocorrências (o topo conta todas as abertas), e a frase diz isso ("delas").
  GC.textoPrecisamDeVoce = function (ocorrencias, cobrancas = 0, altas = null) {
    const total = ocorrencias + cobrancas;
    const pl = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;
    const rotulo = total ? `${total} ${total === 1 ? 'precisa' : 'precisam'} de você` : 'Nada precisa de você';
    const alta = altas == null || !ocorrencias ? '' : !altas ? (ocorrencias === 1 ? 'nenhuma de urgência alta' : 'nenhuma delas de urgência alta') : ocorrencias === 1 ? 'de urgência alta' : altas === 1 ? '1 de urgência alta' : `${altas} delas de urgência alta`;
    let detalhe;
    if (!total) detalhe = 'tudo encaminhado';
    else if (!cobrancas) detalhe = alta ? `${pl(ocorrencias, 'ocorrência', 'ocorrências')}, ${alta}` : pl(ocorrencias, 'ocorrência', 'ocorrências');
    else if (!ocorrencias) detalhe = `${pl(cobrancas, 'cobrança esperando', 'cobranças esperando')} você`;
    else detalhe = `${pl(ocorrencias, 'ocorrência', 'ocorrências')}${alta ? ` (${alta})` : ''} e ${pl(cobrancas, 'cobrança', 'cobranças')}`;
    return { total, rotulo, detalhe };
  };
  const destaquePrecisam = (ocorrencias, altas, cobrancas) => {
    const t = GC.textoPrecisamDeVoce(ocorrencias, cobrancas, altas);
    return { tipo: 'alertas', tom: t.total ? 'critico' : 'ok', rotulo: t.rotulo, detalhe: t.detalhe };
  };

  GC.resumoDoDia = function ({ cobrancas = 0, atencao = [], tendencias = [], risco = null, gabinetesAtivos = [], areas = [], bairros = [], agora = Date.now(), sugerirGabinete = true, caixa = null, vaoEstourar = [], metasParaPactuar = [], metasVencidas = [], remanejamentos = [], comunicacao = null, semAlertas = false, abertas = null, resumido = false, plano = null, orcamento = null, sinal = null }) {
    const naArea = (a) => !areas.length || areas.includes(a);
    const tend = tendencias.filter((t) => naArea(t.area));
    const maior = (lista) => lista.slice().sort((x, y) => Math.abs(y.variacao) - Math.abs(x.variacao))[0] || null;
    const melhorou = maior(tend.filter((t) => t.positivo));
    const piorou = maior(tend.filter((t) => !t.positivo));
    const criticas = atencao.filter((o) => o.severidade === 'critica').length;

    const resumoCaixa = (c) => Object.keys(GC.TIPOS_CAIXA || {}).filter((t) => c.porTipo[t]).slice(0, 2)
      .map((t) => `${c.porTipo[t]} ${GC.TIPOS_CAIXA[t].rotulo.toLowerCase()}`).join(' · ');
    // semAlertas: perfil que não age em ocorrência (a assessoria de comunicação): sem o destaque de alertas.
    const destaques = semAlertas ? [] : caixa ? [{
      tipo: 'caixa', tom: caixa.total ? 'critico' : 'ok',
      rotulo: caixa.total ? `${caixa.total} ${caixa.total === 1 ? 'coisa' : 'coisas'} para fazer hoje` : 'Nada pendente agora',
      detalhe: caixa.total ? resumoCaixa(caixa) : 'a pasta está em dia',
    }] : [destaquePrecisam(atencao.length, criticas, cobrancas)];
    if (risco) {
      const p = risco.previsao;
      const mm = p.janelas[p.janelas.length - 1].mm;
      const alvo = risco.preventivo || risco.altas[0] || null;
      destaques.push({
        tipo: 'chuva', tom: risco.altas.length ? 'atencao' : 'info', alvoRisco: alvo ? alvo.id : null,
        rotulo: `Chuva: ${mm} mm em 24 h`,
        detalhe: alvo ? `risco alto em ${alvo.nome}${alvo.horasAte ? ` em ~${alvo.horasAte} h` : ''}` : 'sem área em risco alto',
      });
    }
    // Sinal da Maia (js/ia/sinais.js): o que vem aí antes de virar alerta. Só o primeiro; os outros ficam no Início e na conversa.
    if (sinal) {
      destaques.push({ tipo: 'sinal', tom: sinal.confianca === 'baixa' ? 'info' : 'atencao', sinal, rotulo: `A Maia vê chegando: ${sinal.titulo}`, detalhe: [sinal.quando, sinal.impacto && sinal.impacto.texto].filter(Boolean).join(' · ') });
    }
    if (vaoEstourar.length && !semAlertas) {
      const n = vaoEstourar.length;
      destaques.push({ tipo: 'antecipa', tom: 'atencao', alvo: vaoEstourar[0].id, rotulo: `${n} ${n === 1 ? 'vai' : 'vão'} estourar em 2 h`, detalhe: `sem equipe · a primeira: ${vaoEstourar[0].titulo}` });
    }
    const venceram = (n) => `${n} ${n === 1 ? 'meta venceu' : 'metas venceram'} sem novo pacto`;
    if (metasParaPactuar.length) {
      const n = metasParaPactuar.length;
      const a = metasParaPactuar[0].area;
      destaques.push({ tipo: 'metas', tom: 'atencao', area: a, rotulo: `${n} ${n === 1 ? 'meta espera' : 'metas esperam'} você pactuar`, detalhe: `a primeira: ${nomeArea(a)}${metasVencidas.length ? ` · ${venceram(metasVencidas.length)}` : ''}` });
    } else if (metasVencidas.length) {
      const a = metasVencidas[0].area;
      destaques.push({ tipo: 'metas', tom: 'atencao', area: a, rotulo: venceram(metasVencidas.length), detalhe: `a primeira: ${nomeArea(a)}` });
    }
    // Remanejamentos de orçamento esperando quem vê (parecer ou decisão; js/orcamento-registro.js).
    if (remanejamentos.length) {
      const n = remanejamentos.length;
      const decidir = remanejamentos.filter((r) => r.status === 'conferido').length;
      destaques.push({ tipo: 'remanejamentos', tom: 'atencao', rotulo: decidir ? `${decidir} ${decidir === 1 ? 'remanejamento espera' : 'remanejamentos esperam'} sua decisão` : `${n} ${n === 1 ? 'remanejamento espera' : 'remanejamentos esperam'} seu parecer`, detalhe: `o primeiro: ${nomeArea(remanejamentos[0].area)}${decidir && n > decidir ? ` · ${n - decidir} para conferir` : ''}` });
    }
    // Comunicação (js/comunicacao.js): para quem pode aprovar, as publicações de outras pessoas em revisão.
    if (comunicacao && comunicacao.esperam) {
      const n = comunicacao.esperam;
      destaques.push({ tipo: 'comunicacao', tom: 'atencao', alvo: comunicacao.primeira ? comunicacao.primeira.id : null, rotulo: `${n} ${n === 1 ? 'publicação espera' : 'publicações esperam'} aprovação`, detalhe: comunicacao.primeira ? `a primeira: ${comunicacao.primeira.titulo}` : 'na Comunicação' });
    }
    if (melhorou) destaques.push({ tipo: 'melhorou', tom: 'ok', area: melhorou.area, rotulo: `Melhorou · ${melhorou.rotulo}`, detalhe: melhorou.valor });
    if (piorou) destaques.push({ tipo: 'piorou', tom: 'critico', area: piorou.area, rotulo: `Piorou · ${piorou.rotulo}`, detalhe: piorou.valor });

    const decisoes = atencao.slice(0, MAX_DECISOES).map((o) => ({
      id: o.id, titulo: o.titulo, severidade: o.severidade, bairro: nomeBairro(o.bairroId),
      motivo: (GC.motivosAtencao(o)[0] || {}).texto || '', acoes: GC.acoesDisponiveis(o), ocorrencia: o,
    }));

    // Gabinete: o ativo mais recente; sem nenhum, sugere o preventivo da área de risco alto ainda não atingida.
    let gabinete = null;
    const g = gabinetesAtivos[gabinetesAtivos.length - 1];
    if (g) {
      const feitas = g.tarefas.filter((t) => t.status === 'concluida').length;
      gabinete = { tipo: 'ativo', id: g.id, titulo: g.titulo, detalhe: `${feitas}/${g.tarefas.length} demandas concluídas${gabinetesAtivos.length > 1 ? ` · ${gabinetesAtivos.length} gabinetes ativos` : ''}` };
    } else if (sugerirGabinete && risco && risco.preventivo) {
      const a = risco.preventivo;
      gabinete = { tipo: 'sugerido', areaRiscoId: a.id, titulo: `Risco de ${a.tipo} em ${a.nome}`, detalhe: `${a.familias} famílias · chuva passa do limite em ~${a.horasAte} h` };
    }

    // Manchete (as abertas no recorte, quando vierem): urgência alta e fora do prazo, e onde se concentram os atrasos.
    const { manchete, sub } = GC.mancheteDoDia(abertas);
    // No modo resumido: o plano por eixo e o orçamento, uma linha cada (os mesmos números das telas).
    const linhas = [];
    if (resumido && plano && plano.length) {
      const atras = plano.filter((r) => r.status === 'critico' || r.status === 'atencao').sort((x, y) => y.atrasoPp - x.atrasoPp);
      const r = atras[0];
      linhas.push({ tipo: 'plano', rotulo: 'Plano de governo', texto: r ? `${r.eixo.nome} é o eixo mais atrás: ${r.feitoPct}% feito, deveria estar em ${r.esperadoPct}%` : 'Todos os eixos no ritmo do prazo' });
    }
    if (resumido && orcamento) {
      const pct = (v) => `${String(v).replace('.', ',')}%`;
      const atrasado = orcamento.esperadoPct - orcamento.liquidadoPct >= 10;
      linhas.push({ tipo: 'orcamento', rotulo: 'Orçamento', texto: `${pct(orcamento.liquidadoPct)} executado, o esperado para o mês era ${pct(orcamento.esperadoPct)}${atrasado ? ' (abaixo)' : ''}` });
    }

    const data = new Date(agora).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });
    return { data, manchete, sub, linhas, destaques, decisoes, caixa, totalDecisoes: caixa ? caixa.total : atencao.length, gabinete, escopo: [...areas.map(nomeArea), ...bairros.map(nomeBairro)].join(', ') || null };
  };

  // Qual cartão da doca abre sozinho ao entrar no painel: um só, ou nenhum. 'resumo' | 'desde' | null.
  // - Nos modos sem mapa (Cartões e Lista) a porta é a tela Início: nada abre por cima do mapa escondido.
  // - Modo resumido: o Resumo do dia, sempre.
  // - Secretário: o Resumo do dia quando a caixa tem algo; senão, as novidades, se ficou fora.
  // - Visão da cidade: as novidades só quando ficou fora de verdade (houve visita e passou de
  //   GC.AUSENCIA_ABRE_DESDE_VISITA_MIN) e há novidade; senão, o Resumo do dia (a primeira visita também).
  // ronda: a preferência "Abrir o mapa na Ronda" ligada, a Ronda disponível e algum alerta em Pendentes (quem chama
  // confere os três). Vence os outros cartões na visão da cidade: a abertura dela já traz os números e os destaques do dia.
  GC.cartaoDeEntrada = function ({ modo = 'mapa', resumido = false, visao = 'cidade', caixaTotal = 0, visitaAnteriorEm = null, novidades = 0, agora = Date.now(), ausenciaMin = GC.AUSENCIA_ABRE_DESDE_VISITA_MIN || 30, ronda = false } = {}) {
    if (modo !== 'mapa') return null;
    if (resumido) return 'resumo';
    if (ronda && visao === 'cidade') return 'ronda';
    const ficouFora = visitaAnteriorEm != null && agora - visitaAnteriorEm >= ausenciaMin * 60000;
    if (visao === 'pasta') return caixaTotal ? 'resumo' : ficouFora && novidades ? 'desde' : null;
    if (visao !== 'cidade') return null;
    return ficouFora && novidades ? 'desde' : 'resumo';
  };

  // Manchete do dia a partir das ocorrências abertas no recorte (null: sem manchete). "5 ocorrências de urgência
  // alta, 6 fora do prazo" e "Limpeza Urbana e Saúde concentram os atrasos".
  GC.mancheteDoDia = function (abertas) {
    if (!Array.isArray(abertas)) return { manchete: null, sub: null };
    if (!abertas.length) return { manchete: 'Nenhuma ocorrência aberta', sub: null };
    const n = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;
    const altas = abertas.filter((o) => o.severidade === 'critica').length;
    const fora = abertas.filter((o) => GC.estourada && GC.estourada(o));
    const partes = [altas ? n(altas, 'ocorrência de urgência alta', 'ocorrências de urgência alta') : n(abertas.length, 'ocorrência aberta', 'ocorrências abertas'),
      fora.length ? `${fora.length} fora do prazo` : 'nenhuma fora do prazo'];
    const porArea = {};
    fora.forEach((o) => { porArea[o.area] = (porArea[o.area] || 0) + 1; });
    const top = Object.entries(porArea).sort((a, b) => b[1] - a[1]);
    const nomes = top.filter(([, k], i) => i < 2 && (i === 0 || k >= 2)).map(([a]) => nomeArea(a));
    const sub = !fora.length ? null : nomes.length === 1 ? (top.length === 1 ? `Todas na ${nomes[0]}` : `${nomes[0]} concentra os atrasos`) : `${nomes.join(' e ')} concentram os atrasos`;
    return { manchete: partes.join(', '), sub };
  };

  // ---- cartão sobre o mapa: abre acima da doca (base do mapa), só no clique do botão "Resumo do dia" ----
  const ICONE = { alertas: '🔔', caixa: '🔔', antecipa: '⏳', sinal: '✨', metas: '🎯', remanejamentos: '🔄', comunicacao: '📢', chuva: '🌧', melhorou: '📈', piorou: '📉' };
  const MAX_CAIXA = 6;
  const SEV = GC.NOME_URGENCIA; // gravidade da ocorrência: o mesmo rótulo em todo o painel

  // el: o cartão; botao: o botão da doca; contador: o número no botão. Começa sempre recolhido.
  GC.criarResumoDia = function (el, cb, { botao = null, contador = null } = {}) {
    let recolhido = true;
    let ultimo = null;
    let ultimoHtml = '';

    function corpo(r) {
      const destaques = r.destaques.map((d, i) => `
        <button type="button" class="rd-destaque tom-${d.tom}" data-destaque="${i}" title="${esc(d.rotulo)} · ${esc(d.detalhe)}">
          <span class="rd-ic">${ICONE[d.tipo]}</span><span><b>${esc(d.rotulo)}</b><small>${esc(d.detalhe)}</small></span></button>`).join('');
      const decisoes = r.decisoes.length ? `
        <div class="rd-sub"><h3>Exigem decisão agora</h3>${cb.temRonda && cb.temRonda() ? '<button type="button" class="rd-ronda" data-rd="ronda"><i class="ti ti-route" aria-hidden="true"></i> Começar a Ronda</button>' : ''}<button type="button" class="btn-maia-tela" data-maia="Por onde começar hoje?" data-maia-foco="resumoDia">🛞 Por onde começar?</button>${r.totalDecisoes > r.decisoes.length ? `<button type="button" class="rd-link" data-rd="alertas">Ver todas (${r.totalDecisoes})</button>` : ''}</div>
        <ul class="rd-decisoes">${r.decisoes.map((d) => `
          <li data-id="${esc(d.id)}">
            <button type="button" class="rd-abrir" data-abrir="${esc(d.id)}" title="${esc(d.titulo)} · ${esc(d.bairro)}${d.motivo ? ` · ${esc(d.motivo)}` : ''}"><span class="sev-txt ${d.severidade}">${SEV[d.severidade]}</span> <b>${esc(d.titulo)}</b>
              <small>${esc(d.bairro)}${d.motivo ? ` · ${esc(d.motivo)}` : ''}</small></button>
            <span class="rd-acoes">${GC.botoesAcao(d.ocorrencia, { compacto: true })}</span>
          </li>`).join('')}</ul>` : '';
      // Gestor do setor: a caixa de entrada no lugar das decisões do prefeito.
      const caixa = !r.caixa ? '' : !r.caixa.total ? '' : `
        <div class="rd-sub"><h3>Para fazer hoje</h3>${r.caixa.total > MAX_CAIXA ? `<span class="rd-mais">e mais ${r.caixa.total - MAX_CAIXA}</span>` : ''}</div>
        <ul class="rd-caixa">${r.caixa.itens.slice(0, MAX_CAIXA).map((it, i) => `
          <li class="rd-cx-${it.tipo}"><button type="button" class="rd-abrir" data-caixa="${i}" title="${esc(it.titulo)} · ${esc(it.texto)}">
            <span class="rd-cx-tipo">${it.daCrise ? '<span class="selo-crise">Crise</span> ' : ''}${esc(GC.TIPOS_CAIXA[it.tipo].rotulo)}</span> <b>${esc(it.titulo)}</b>
            <small>${it.bairroId ? `${esc(nomeBairro(it.bairroId))} · ` : ''}${esc(it.texto)}</small></button>
            <span class="rd-cx-passo">${esc(it.passo || GC.TIPOS_CAIXA[it.tipo].passo)}</span></li>`).join('')}</ul>`;
      const g = r.gabinete;
      const gabinete = !g ? '' : `
        <button type="button" class="rd-gabinete ${g.tipo}" data-rd="gabinete">
          <span class="rd-ic">🚨</span><span><b>${g.tipo === 'ativo' ? `Gabinete de crise ativo: ${esc(g.titulo)}` : `Sugestão: gabinete preventivo · ${esc(g.titulo)}`}</b>
          <small>${esc(g.detalhe)}</small></span><span class="rd-ir">${g.tipo === 'ativo' ? 'Entrar na sala' : 'Abrir gabinete'}</span></button>`;
      return `
        <header class="rd-cab"><h2>☀ Resumo do dia <small>${esc(r.data)}${r.escopo ? ` · ${esc(r.escopo)}` : ''}</small></h2>
          <button type="button" class="rd-x" data-rd="recolher" aria-label="Ocultar resumo do dia" title="Ocultar resumo do dia">−</button></header>
        ${r.manchete ? `<p class="rd-manchete"><b>${esc(r.manchete)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</p>` : ''}
        ${r.linhas && r.linhas.length ? `<ul class="rd-linhas">${r.linhas.map((l) => `<li><button type="button" class="rd-linha" data-rd-linha="${esc(l.tipo)}"><b>${esc(l.rotulo)}</b> <span>${esc(l.texto)}</span></button></li>`).join('')}</ul>` : ''}
        <div class="rd-destaques">${destaques}</div>${gabinete}${r.caixa ? caixa : decisoes}`;
    }

    function ligar(r) {
      const em = (sel, fn) => el.querySelectorAll(sel).forEach((b) => { b.onclick = (ev) => fn(b, ev); });
      em('[data-rd="recolher"]', () => alternar(true));
      em('[data-rd="alertas"]', () => cb.aoVerAlertas());
      em('[data-rd="ronda"]', () => cb.aoRonda());
      em('[data-rd="gabinete"]', () => cb.aoGabinete(r.gabinete));
      em('[data-destaque]', (b) => cb.aoDestaque(r.destaques[+b.dataset.destaque]));
      em('[data-abrir]', (b) => cb.aoAbrirAlerta(b.dataset.abrir));
      em('[data-rd-linha]', (b) => { if (cb.aoLinha) cb.aoLinha(b.dataset.rdLinha); });
      em('[data-caixa]', (b) => { if (cb.aoItemCaixa) cb.aoItemCaixa(r.caixa.itens[+b.dataset.caixa]); });
      em('.rd-decisoes [data-acao]', (b, ev) => { ev.stopPropagation(); cb.aoAgir(b.closest('li').dataset.id, b.dataset.acao); });
    }

    function alternar(valor = !recolhido) {
      if (valor === recolhido) return;
      recolhido = valor;
      el.hidden = recolhido;
      if (botao) { botao.setAttribute('aria-expanded', String(!recolhido)); botao.classList.toggle('ativo', !recolhido); }
      if (cb.aoAlternar) cb.aoAlternar(!recolhido);
      if (!recolhido && ultimo) { ultimoHtml = ''; atualizar(ultimo); }
    }
    if (botao) botao.addEventListener('click', () => alternar());

    // O relógio chama a cada passo: só redesenha quando o conteúdo muda (o botão não some sob o clique).
    function atualizar(r) {
      ultimo = r;
      if (contador) { contador.textContent = r.totalDecisoes; contador.hidden = !r.totalDecisoes; }
      if (recolhido) return; // fechado: só o contador do botão acompanha
      const html = corpo(r);
      if (html === ultimoHtml) return;
      ultimoHtml = html;
      el.innerHTML = html;
      ligar(r);
    }

    return { atualizar, alternar, aberto: () => !recolhido };
  };
})(window.GC = window.GC || {});
