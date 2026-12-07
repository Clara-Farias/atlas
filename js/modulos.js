(function (GC) {
  // Catálogo de módulos do jeito de usar (docs/specs/2026-11-18-vila-dourada-jeito-de-usar-design.md).
  // Um módulo é uma porta de entrada: um cartão na tela Início (#/inicio), um item no topo do menu lateral e
  // uma opção no primeiro acesso. Não há permissão nova: o módulo aparece quando a tela dele abre no perfil
  // (GC.rotaDoPerfil não troca de tela e GC.motivoNegado não nega) e quando `pode` deixa.
  // cartao(ctx) lê as MESMAS fontes da tela ou do widget do módulo; nada é calculado só para o cartão.
  // ctx: { perfil, usuario, store, areas (null = a cidade), atencao (o número do botão Alertas), gabinetes
  // (os ativos que o perfil vê), caixa() (o "Para fazer hoje" do secretário), agora }.
  // Devolve { numero, rotulo, frase, nivel: 'ok' | 'atencao' | 'critico', pedem (para o menu), acao }.

  const n = (x) => (Array.isArray(x) ? x.length : Number(x) || 0);
  const plural = (k, um, varios) => (k === 1 ? um : varios);
  const visao = (p) => (GC.visaoDe ? GC.visaoDe(p) : 'cidade');
  const nomePasta = (a) => { const x = ((GC.data && GC.data.areas) || []).find((y) => y.id === a); return x && x.secretaria ? x.secretaria.nome : 'pasta'; };
  const ehPasta = (ctx) => visao(ctx.perfil) === 'pasta';
  const DIA = 86400000;
  const nomeBairro = (id) => (((GC.data && GC.data.bairros) || []).find((b) => b.id === id) || {}).nome || '';
  const dataCurta = (t) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
  // Tipos da caixa que vão para "Agora" na lista "Hoje" (cobrança, prazo estourado ou acabando, crise).
  const AGORA_CAIXA = new Set(['cobranca', 'explicacao', 'acao_cobrada', 'tarefa_cobrada', 'pessoa_gabinete', 'tarefa_duvida', 'delegada_prefeito', 'estourada', 'vai_estourar', 'sinal_prazo', 'priorizada', 'tarefa_atrasada', 'reaberta', 'pasta_definida', 'devolvida']);

  // ---- "Esperam a sua decisão" (visão da cidade): o que só o gestor geral resolve, de todos os registros ----
  // Nenhum número novo: cada fonte é a mesma lista "Esperam você" da tela dela (aba Cobranças, remanejamentos,
  // pactos, publicações), filtrada pela permissão de decidir. A ocorrência leva a chave `o:<id>` (a mesma do módulo
  // Pendentes), então na lista "Hoje" ela aparece uma vez só, com o rótulo da decisão.
  const nomeArea = (a) => (((GC.data && GC.data.areas) || []).find((x) => x.id === a) || {}).nome || '';
  const nomePrograma = (id) => (Object.values(((GC.data && GC.data.orcamento) || {}).programas || {}).flat().find((x) => x && x.id === id) || {}).nome || '';
  const mi = (v) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  const tempo = (m) => (GC.tempoTexto ? GC.tempoTexto(m) : `${m} min`);
  GC.TIPOS_DECISAO = {
    prorrogacao: { rotulo: 'Pedido de mais prazo', acao: 'Aprovar ou recusar', urgencia: 'agora' },
    novo_prazo: { rotulo: 'Novo prazo proposto', acao: 'Aceitar ou recusar', urgencia: 'agora' },
    recurso: { rotulo: 'Pedido de recurso', acao: 'Aprovar ou negar', urgencia: 'agora' },
    ajuda: { rotulo: 'Pedido de ajuda levado a você', acao: 'Determinar ou arquivar', urgencia: 'agora' },
    remanejamento: { rotulo: 'Remanejamento para decidir', acao: 'Decidir', urgencia: 'hoje' },
    parecer: { rotulo: 'Remanejamento para dar parecer', acao: 'Dar parecer', urgencia: 'hoje' },
    dea: { rotulo: 'Dívida de ano anterior para reconhecer', acao: 'Reconhecer ou negar', urgencia: 'hoje' },
    explicacao: { rotulo: 'Explicação para ler', acao: 'Ler a resposta', urgencia: 'hoje' },
    delegada: { rotulo: 'Delegada a você', acao: 'Dar o retorno', urgencia: 'hoje' },
    retomada: { rotulo: 'A secretaria pede para retomar', acao: 'Desfazer ou manter o adiamento', urgencia: 'hoje' },
    outro_horario: { rotulo: 'A secretaria pede outro horário', acao: 'Remarcar a agenda', urgencia: 'hoje' },
    contestacao: { rotulo: 'Falso alarme contestado', acao: 'Reabrir ou manter', urgencia: 'hoje' },
    publicacao: { rotulo: 'Publicação para aprovar', acao: 'Revisar e aprovar', urgencia: 'hoje' },
    meta: { rotulo: 'Meta para pactuar', acao: 'Aceitar ou contrapor', urgencia: 'semana' },
  };
  GC.decisoesDoGestor = function (ctx) {
    const p = ctx.perfil;
    const u = ctx.usuario || null;
    const naArea = (a) => !ctx.areas || !a || ctx.areas.includes(a);
    const itens = [];
    const por = (tipo, x) => { const t = GC.TIPOS_DECISAO[tipo]; itens.push(Object.assign({ tipo, urgencia: t.urgencia, rotulo: t.rotulo, acao: t.acao, texto: '' }, x)); };
    const tituloOc = (oid, r) => ((ctx.store && ctx.store.buscar(oid)) || (r && r.retrato) || {}).titulo || 'Ocorrência';
    // Abre o detalhe da ocorrência nesta aba; sem ela, a aba Cobranças (o mesmo caminho da caixa do secretário).
    const naOcorrencia = (oid) => ({ tipo: 'caixa', item: { ocorrenciaId: oid, naAba: true } });

    // Prazo: a pasta pediu mais tempo além do livre (js/prazos.js).
    if (ctx.store && GC.prorrogacaoPendente) {
      ctx.store.ocorrencias(ctx.areas || undefined).filter((o) => o.status !== 'resolvida').forEach((o) => {
        const pr = GC.prorrogacaoPendente(o);
        if (!pr || (GC.podeNoPrazo && !GC.podeNoPrazo('decidir', o, p, u))) return;
        por('prorrogacao', { chave: `o:${o.id}`, titulo: o.titulo, texto: `${nomeArea(o.area)} pede mais ${tempo(pr.minutos)}`, abrir: naOcorrencia(o.id), em: pr.em || o.criadaEm });
      });
    }
    // Cobranças: novo prazo proposto pela secretaria ou pedido de recurso.
    if (GC.cobrancas && GC.cobrancas.grupos) {
      const g = (GC.cobrancas.grupos(p, ctx.agora).grupos.find((x) => x.id === 'esperam') || { itens: [] }).itens;
      g.filter((c) => naArea(c.area)).forEach((c) => {
        const tipo = c.estado === 'novo_prazo' ? 'novo_prazo' : 'recurso';
        if (GC.podeNaCobranca && !GC.podeNaCobranca(tipo === 'novo_prazo' ? 'decidir' : 'decidir_recurso', c, p, u)) return;
        por(tipo, { chave: `o:${c.ocorrenciaId}`, titulo: tituloOc(c.ocorrenciaId, c), texto: nomeArea(c.area), abrir: naOcorrencia(c.ocorrenciaId), em: c.em });
      });
    }
    // Pedidos de ajuda entre secretarias levados ao prefeito.
    if (GC.ajudas && GC.ajudas.grupos) {
      const g = (GC.ajudas.grupos(p, ctx.agora).grupos.find((x) => x.id === 'escalados') || { itens: [] }).itens;
      g.filter((a) => naArea(a.de) || naArea(a.para)).forEach((a) => {
        if (GC.podeNaAjuda && !GC.podeNaAjuda('determinar', a, p)) return;
        por('ajuda', { chave: `o:${a.ocorrenciaId}`, titulo: tituloOc(a.ocorrenciaId, a), texto: `${nomeArea(a.de)} pede ajuda à ${nomeArea(a.para)}`, abrir: naOcorrencia(a.ocorrenciaId), em: a.em });
      });
    }
    // Remanejamentos de orçamento: parecer (pendente) ou decisão (conferido).
    if (GC.registroOrcamento && GC.podeNoOrcamento) {
      GC.registroOrcamento.abertos().filter((r) => naArea(r.area)).forEach((r) => {
        const tipo = GC.podeNoOrcamento('decidir', r, p, u || undefined) ? 'remanejamento' : GC.podeNoOrcamento('conferir', r, p, u || undefined) ? 'parecer' : null;
        if (!tipo) return;
        const de = r.de && r.de.reserva ? 'a reserva' : nomePrograma(r.de && r.de.programa);
        const para = nomePrograma(r.para && r.para.programa);
        por(tipo, { chave: `r:${r.id}`, titulo: `${mi(r.valorMi)}${de && para ? ` de ${de} para ${para}` : ''}`, texto: nomeArea(r.area), abrir: { tipo: 'rota', rota: { tela: 'orcamento', area: null, rem: r.id } }, em: r.em });
      });
    }
    // DEA para reconhecer: na visão da cidade, só o que não tem secretário como ordenador (a Administração). O das
    // pastas é do secretário (caixa "Para fazer hoje"); o parecer é do controle interno, que vê na tela do orçamento.
    if (GC.registroDEA && GC.podeNaDEA) {
      GC.registroDEA.abertos().filter((x) => x.area === 'administracao' && naArea(null) && GC.podeNaDEA('reconhecer', x, p, u || undefined)).forEach((x) => {
        por('dea', { chave: `d:${x.id}`, titulo: `${mi(x.valorMi)} a ${x.credor}`, texto: 'Administração', abrir: { tipo: 'rota', rota: { tela: 'orcamento', area: null, dea: x.id } }, em: x.abertoEm });
      });
    }
    // Decisões do prefeito que voltaram: explicação respondida e delegação recebida.
    if (GC.acoesPrefeito && GC.acoesPrefeito.grupos) {
      const gs = GC.acoesPrefeito.grupos(p, u, ctx.agora).grupos;
      const de = (id) => (gs.find((x) => x.id === id) || { itens: [] }).itens.filter((r) => naArea(r.area));
      de('ler').forEach((r) => por('explicacao', { chave: `o:${r.ocorrenciaId}`, titulo: tituloOc(r.ocorrenciaId, r), texto: nomeArea(r.area), abrir: naOcorrencia(r.ocorrenciaId), em: r.em }));
      de('delegadas').forEach((r) => por('delegada', { chave: `o:${r.ocorrenciaId}`, titulo: tituloOc(r.ocorrenciaId, r), texto: nomeArea(r.area), abrir: naOcorrencia(r.ocorrenciaId), em: r.em }));
      // Respostas das secretarias que esperam o prefeito: retomada do adiado, outro horário na agenda, contestação.
      const TIPO_RESPOSTA = { adiamento: 'retomada', agenda: 'outro_horario', contestacao: 'contestacao' };
      de('respostas').forEach((r) => TIPO_RESPOSTA[r.tipo] && por(TIPO_RESPOSTA[r.tipo], { chave: `o:${r.ocorrenciaId}`, titulo: tituloOc(r.ocorrenciaId, r), texto: nomeArea(r.area), abrir: naOcorrencia(r.ocorrenciaId), em: r.em }));
    }
    // Publicações em revisão que esta pessoa pode aprovar (a mesma conta do módulo Comunicação).
    if (GC.comunicacao && GC.podeNaComunicacao) {
      GC.comunicacao.lista().filter((x) => GC.podeNaComunicacao('aprovar', x)).forEach((x) => {
        por('publicacao', { chave: `p:${x.id}`, titulo: x.titulo || 'Publicação', abrir: { tipo: 'rota', rota: { tela: 'comunicacao', pub: x.id } }, em: x.em });
      });
    }
    // Metas propostas pelas secretarias esperando o aceite (js/pactos.js).
    if (GC.pactos && GC.ladoPacto && GC.ladoPacto(p) === 'prefeito') {
      const nomeInd = (id) => ((GC.CATALOGO_INDICADORES || []).find((i) => i.id === id) || { nome: id }).nome;
      GC.pactos.pendentes('prefeito').filter((x) => naArea(x.area) && (!GC.podePactuar || GC.podePactuar('aceitar', x.area, p, u))).forEach((x) => {
        por('meta', { chave: `m:${x.indicadorId}`, titulo: nomeInd(x.indicadorId), texto: `${nomeArea(x.area)} propõe ${x.proposta.valor} até ${x.proposta.prazo}`, abrir: { tipo: 'rota', rota: { tela: 'secretaria', area: x.area } }, em: x.proposta.em });
      });
    }
    // Uma linha por coisa (a primeira decisão da ocorrência vale); a mais antiga primeiro dentro da urgência.
    const vistos = new Set();
    const ordem = { agora: 0, hoje: 1, semana: 2 };
    return itens.filter((i) => (vistos.has(i.chave) ? false : vistos.add(i.chave)))
      .sort((a, b) => ordem[a.urgencia] - ordem[b.urgencia] || (a.em || 0) - (b.em || 0));
  };
  // Quem tem alguma decisão da cidade para tomar (a assessoria e o "só acompanha" não têm).
  const decideNaCidade = (p) => visao(p) === 'cidade'
    && ['orcamento.decidir', 'cobranca.decidir', 'prazo.decidir', 'ajuda.determinar', 'pacto.aceitar'].some((k) => GC.pode && GC.pode(k, null, { perfil: p }));

  const MODULOS = [
    {
      id: 'decisoes', nome: 'Esperam a sua decisão', emoji: '⚖', descricao: 'O que só você resolve: prazos, recursos, remanejamentos, metas e publicações.',
      // Mora no topo da tela Início (um bloco com a lista, não um cartão); sem item no menu.
      rota: () => ({ tela: 'inicio' }), abrir: 'decisoes', semMenu: true,
      pode: decideNaCidade,
      cartao(ctx) {
        const itens = GC.decisoesDoGestor(ctx);
        const k = itens.length;
        const agora = itens.filter((i) => i.urgencia === 'agora').length;
        return {
          numero: k, rotulo: plural(k, 'espera a sua decisão', 'esperam a sua decisão'),
          frase: !k ? 'Nada esperando a sua decisão agora.' : agora ? `${agora} ${plural(agora, 'é de prazo e pede resposta agora', 'são de prazo e pedem resposta agora')}.` : 'Nenhuma tem prazo correndo: dá para decidir ao longo do dia.',
          nivel: agora ? 'critico' : k ? 'atencao' : 'ok', pedem: k, acao: k ? 'Decidir' : 'Ver o início', itens,
        };
      },
      itensHoje(ctx) {
        return GC.decisoesDoGestor(ctx).map((i) => ({ chave: i.chave, urgencia: i.urgencia, rotulo: i.rotulo, titulo: i.titulo, texto: i.texto, acao: i.acao, abrir: i.abrir }));
      },
    },
    {
      id: 'alertas', nome: 'Pendentes', emoji: '🔔', descricao: 'Ocorrências que pedem uma decisão ou uma cobrança sua.',
      rota: () => ({ tela: 'alertas' }),
      // O mesmo número e a mesma frase do botão Alertas e do Resumo do dia (GC.textoPrecisamDeVoce): as ocorrências
      // de Pendentes mais o que espera na aba Cobranças.
      cartao(ctx) {
        const oc = n(ctx.atencao);
        const todas = ctx.store ? ctx.store.atencao(ctx.areas || undefined).todas : null;
        const altas = todas ? todas.filter((o) => o.severidade === 'critica').length : null;
        const t = GC.textoPrecisamDeVoce ? GC.textoPrecisamDeVoce(oc, n(ctx.cobrancas), altas) : { total: oc, detalhe: oc === 1 ? '1 ocorrência' : `${oc} ocorrências` };
        const k = t.total;
        // Gráfico do Início: as ocorrências pela urgência (rótulo de GC.nomeUrgencia) e o que espera em Cobranças.
        const urg = (sev) => (GC.nomeUrgencia ? GC.nomeUrgencia(sev) : sev).toLowerCase();
        const grafico = todas && k ? { tipo: 'partes', partes: [
          ...['critica', 'alta', 'media'].map((sev) => ({ n: todas.filter((o) => o.severidade === sev).length, cor: sev, rotulo: urg(sev) })),
          { n: Math.max(0, k - todas.length), cor: 'neutro', rotulo: 'em cobranças' },
        ].filter((x) => x.n) } : null;
        return {
          grafico,
          numero: k, rotulo: plural(k, 'precisa de você', 'precisam de você'),
          frase: k ? `${t.detalhe.charAt(0).toUpperCase()}${t.detalhe.slice(1)}.` : 'Nada pedindo a sua decisão agora.',
          // Com urgência alta entre elas, crítico (vem à frente no Início); senão, atenção.
          nivel: altas ? 'critico' : k ? 'atencao' : 'ok', pedem: k, acao: k ? `Ver ${k === 1 ? 'a pendente' : `as ${k}`}` : 'Abrir a Central de alertas',
        };
      },
      itensHoje(ctx) {
        const lista = ctx.store ? ctx.store.atencao(ctx.areas || undefined).todas : [];
        return lista.map((o) => ({
          chave: `o:${o.id}`, urgencia: o.severidade === 'critica' || (GC.estourada && GC.estourada(o)) ? 'agora' : 'hoje',
          rotulo: 'Precisa de você', titulo: o.titulo, texto: nomeBairro(o.bairroId), acao: 'Ver e decidir', abrir: { tipo: 'ocorrencia', id: o.id },
        }));
      },
    },
    {
      id: 'caixa', nome: 'Para fazer hoje', emoji: '✅', descricao: 'A sua lista do dia: cobranças, prazos que vão estourar, demandas e pedidos.',
      // Mora no Resumo do dia, sobre o mapa: o cartão abre o resumo (abrir), sem item no menu.
      rota: () => ({ tela: 'painel' }), abrir: 'resumo-dia', semMenu: true,
      pode: (p) => visao(p) === 'pasta',
      cartao(ctx) {
        const c = ctx.caixa ? ctx.caixa() : null;
        const k = c ? n(c.total) : 0;
        return {
          numero: k, rotulo: plural(k, 'item para hoje', 'itens para hoje'),
          frase: k ? 'Cobranças, prazos que vão estourar e demandas da pasta.' : 'Nada pendente para hoje.',
          nivel: k ? 'atencao' : 'ok', pedem: k, acao: 'Ver a lista do dia',
        };
      },
      // A lista "Hoje": os itens da caixa, na ordem dela (o mais urgente primeiro).
      itensHoje(ctx) {
        const c = ctx.caixa ? ctx.caixa() : null;
        return (c ? c.itens : []).map((it) => {
          const tipo = GC.TIPOS_CAIXA[it.tipo] || { rotulo: 'Para fazer', passo: 'Abrir' };
          const ref = it.ouvidoriaProtocolo || it.contratoId || it.remanejamentoId || it.deaId || it.ordemTarefa || it.gabineteId || it.indicadorId || it.titulo;
          return {
            chave: it.tarefaId ? `t:${it.tarefaId}` : it.ocorrenciaId ? `o:${it.ocorrenciaId}` : `c:${it.tipo}:${ref}`,
            urgencia: it.daCrise || AGORA_CAIXA.has(it.tipo) ? 'agora' : it.venceEm && it.venceEm > ctx.agora + DIA ? 'semana' : 'hoje',
            rotulo: tipo.rotulo, titulo: it.titulo, texto: it.texto || '', acao: it.passo || tipo.passo, abrir: { tipo: 'caixa', item: it },
          };
        });
      },
    },
    {
      id: 'demandas', nome: 'Demandas', emoji: '📋', descricao: 'O que passaram para você e para a sua equipe, com prazo.',
      rota: () => ({ tela: 'tarefas', id: null }),
      cartao(ctx) {
        const todas = GC.tarefasUnificadas ? GC.tarefasUnificadas({ tarefas: GC.tarefas, gabinetes: ctx.gabinetesRegistro || null }) : [];
        const vis = GC.tarefasVisiveis ? GC.tarefasVisiveis(todas, ctx.perfil, ctx.usuario) : todas;
        const abertas = vis.filter((t) => t.status === 'a_fazer' || t.status === 'fazendo');
        const atrasadas = abertas.filter((t) => t.prazoEm && t.prazoEm < ctx.agora);
        return {
          numero: abertas.length, rotulo: plural(abertas.length, 'em aberto', 'em aberto'),
          frase: atrasadas.length ? `${atrasadas.length} ${plural(atrasadas.length, 'passou do prazo', 'passaram do prazo')}.` : abertas.length ? 'Todas dentro do prazo.' : 'Nenhuma demanda em aberto.',
          nivel: atrasadas.length ? 'critico' : 'ok', pedem: atrasadas.length, acao: 'Ver as demandas',
        };
      },
      // A cidade vê só as atrasadas (são de todas as pastas); a pasta, também as que vencem na semana.
      itensHoje(ctx) {
        const todas = GC.tarefasUnificadas ? GC.tarefasUnificadas({ tarefas: GC.tarefas, gabinetes: ctx.gabinetesRegistro || null }) : [];
        const vis = (GC.tarefasVisiveis ? GC.tarefasVisiveis(todas, ctx.perfil, ctx.usuario) : todas).filter((t) => (t.status === 'a_fazer' || t.status === 'fazendo') && t.prazoEm);
        const daCidade = !ehPasta(ctx);
        return vis.filter((t) => t.prazoEm < ctx.agora || (!daCidade && t.prazoEm < ctx.agora + 7 * DIA))
          .sort((a, b) => a.prazoEm - b.prazoEm)
          .map((t) => ({
            chave: `t:${t.id}`, urgencia: t.prazoEm < ctx.agora ? 'agora' : t.prazoEm < ctx.agora + DIA ? 'hoje' : 'semana',
            rotulo: t.prazoEm < ctx.agora ? 'Demanda atrasada' : 'Demanda', titulo: t.texto, texto: `Prazo: ${dataCurta(t.prazoEm)}`,
            acao: t.prazoEm < ctx.agora ? 'Fazer ou pedir novo prazo' : 'Ver a demanda', abrir: { tipo: 'rota', rota: { tela: 'tarefas', id: t.id } },
          }));
      },
    },
    {
      id: 'entregas', nome: 'Agenda de entregas', emoji: '📦', descricao: 'Obras e serviços que vão ser entregues, e o que está fora do prazo.',
      rota: () => ({ tela: 'entregas' }),
      cartao(ctx) {
        const r = GC.entregas.resumo({ areas: ctx.areas });
        const k = n(r.proximas30);
        const fora = n(r.atencao);
        // Gráfico do Início: as entregas dos próximos 30 dias numa linha (as fora do prazo marcadas).
        const FORA = ['parada', 'atrasada', 'em_risco'];
        const grafico = k ? { tipo: 'linha', dias: 30, fim: dataCurta(Date.parse(`${r.hoje}T12:00:00Z`) + 30 * DIA),
          pontos: r.proximas30.map((e) => ({ d: Math.max(0, e.diasParaEntrega), fora: FORA.includes(e.situacao), titulo: e.titulo })) } : null;
        return {
          grafico,
          numero: k, rotulo: plural(k, 'entrega em 30 dias', 'entregas em 30 dias'),
          frase: fora ? `${fora} fora do prazo (atrasada, parada ou em risco).` : 'Nenhuma fora do prazo.',
          nivel: n(r.paradas) || n(r.atrasadas) ? 'critico' : fora ? 'atencao' : 'ok', pedem: 0, acao: 'Ver a agenda',
        };
      },
    },
    {
      id: 'metas', nome: 'Plano de governo', emoji: '🎯', descricao: 'Os compromissos da gestão e como cada um anda.',
      rota: (p) => ({ tela: 'metas', area: visao(p) === 'pasta' ? p.area : null }),
      cartao(ctx) {
        const secs = (GC.data && GC.data.secretarias) || {};
        const metas = Object.keys(secs).filter((a) => !ctx.areas || ctx.areas.includes(a)).flatMap((a) => secs[a].metas || []);
        const criticos = metas.filter((m) => m.status === 'critico').length;
        const atencao = metas.filter((m) => m.status === 'atencao').length;
        const grafico = metas.length ? { tipo: 'partes', partes: [
          { n: criticos, cor: 'critica', rotulo: plural(criticos, 'crítico', 'críticos') },
          { n: atencao, cor: 'alta', rotulo: 'em atenção' },
          { n: metas.length - criticos - atencao, cor: 'positivo', rotulo: 'os outros' },
        ].filter((x) => x.n) } : null;
        return {
          grafico,
          numero: criticos, rotulo: plural(criticos, 'compromisso crítico', 'compromissos críticos'),
          frase: `${metas.length} ${plural(metas.length, 'compromisso', 'compromissos')}; ${atencao} em atenção.`,
          nivel: criticos ? 'critico' : atencao ? 'atencao' : 'ok', pedem: 0, acao: 'Ver o plano',
        };
      },
    },
    {
      id: 'orcamento', nome: 'Orçamento', emoji: '🏦', descricao: 'Quanto já foi gasto do orçamento, perto do esperado para o mês.',
      rota: (p) => ({ tela: 'orcamento', area: visao(p) === 'pasta' ? p.area : null }),
      cartao(ctx) {
        const e = GC.orcamento.execucao(ctx.areas && ctx.areas.length === 1 ? { area: ctx.areas[0] } : { areas: ctx.areas });
        const atras = n(e.atrasadas);
        // O executado (liquidado) da pasta, ou da cidade somada: o mesmo número da tela de Orçamento.
        const alvo = e.areas.length === 1 ? e.areas[0] : e.cidade;
        const pct = alvo.liquidadoPct;
        return {
          grafico: { tipo: 'meta', valor: Math.round(pct), esperado: Math.round(e.esperadoPct), rotulo: `esperado ${Math.round(e.esperadoPct)}%` },
          numero: `${Math.round(pct)}%`, rotulo: 'executado',
          frase: `O esperado para o mês é ${Math.round(e.esperadoPct)}%.${atras ? ` ${atras} ${plural(atras, 'pasta abaixo', 'pastas abaixo')} do esperado.` : ''}`,
          nivel: atras ? 'atencao' : 'ok', pedem: 0, acao: 'Ver o orçamento',
        };
      },
    },
    {
      id: 'contratos', nome: 'Contratos', emoji: '📑', descricao: 'Contratos que vencem, que esperam decisão ou que estão fora do combinado.',
      rota: () => ({ tela: 'contratos', id: null }),
      cartao(ctx) {
        const r = GC.contratos.resumo({ areas: ctx.areas });
        const k = n(r.precisamDecisao);
        return {
          numero: k, rotulo: plural(k, 'espera decisão', 'esperam decisão'),
          frase: `${n(r.vence90)} ${plural(n(r.vence90), 'vence', 'vencem')} em 90 dias; ${n(r.foraSla)} fora do combinado.`,
          nivel: k ? 'atencao' : 'ok', pedem: k, acao: 'Ver os contratos',
        };
      },
    },
    {
      id: 'ouvidoria', nome: 'Ouvidoria', emoji: '💬', descricao: 'Reclamações, elogios e sugestões dos moradores para responder.',
      rota: () => ({ tela: 'ouvidoria' }),
      pode: (p) => !!GC.alcance && !!GC.alcance('ouvidoria.ver', { perfil: p }),
      cartao(ctx) {
        const s = GC.ouvidoria.estatisticas({ areas: ctx.areas, t: ctx.agora });
        return {
          numero: s.abertas, rotulo: plural(s.abertas, 'aberta', 'abertas'),
          frase: s.vencidas ? `${s.vencidas} ${plural(s.vencidas, 'passou', 'passaram')} do prazo de resposta.` : 'Nenhuma passou do prazo de resposta.',
          nivel: s.vencidas ? 'critico' : s.abertas ? 'atencao' : 'ok', pedem: s.vencidas, acao: 'Ver a ouvidoria',
        };
      },
    },
    {
      id: 'comunicacao', nome: 'Comunicação', emoji: '📢', descricao: 'Publicações para as redes da Prefeitura.',
      rota: () => ({ tela: 'comunicacao' }),
      pode: (p) => GC.pode('comunicacao.escrever', null, { perfil: p }) || GC.pode('comunicacao.sugerir', null, { perfil: p }),
      cartao() {
        const l = GC.comunicacao && GC.podeNaComunicacao ? GC.comunicacao.lista().filter((x) => GC.podeNaComunicacao('aprovar', x)) : [];
        return {
          numero: l.length, rotulo: plural(l.length, 'espera aprovação', 'esperam aprovação'),
          frase: l.length ? 'Publicações em revisão que você pode aprovar.' : 'Nenhuma publicação esperando você.',
          nivel: l.length ? 'atencao' : 'ok', pedem: l.length, acao: 'Ver as publicações',
        };
      },
      itensHoje() {
        const l = GC.comunicacao && GC.podeNaComunicacao ? GC.comunicacao.lista().filter((x) => GC.podeNaComunicacao('aprovar', x)) : [];
        return l.map((x) => ({ chave: `p:${x.id}`, urgencia: 'hoje', rotulo: 'Publicação para aprovar', titulo: x.titulo || 'Publicação', texto: '', acao: 'Revisar e aprovar', abrir: { tipo: 'rota', rota: { tela: 'comunicacao', pub: x.id } } }));
      },
    },
    {
      id: 'crise', nome: 'Gabinete de crise', emoji: '🚨', descricao: 'As salas de crise abertas e o que cada pasta está fazendo nelas.',
      rota: () => ({ tela: 'crise', id: null }),
      cartao(ctx) {
        const k = n(ctx.gabinetes);
        return {
          numero: k, rotulo: plural(k, 'gabinete aberto', 'gabinetes abertos'),
          frase: k ? ctx.gabinetes.map((g) => g.titulo).slice(0, 2).join(' · ') : 'Nenhuma sala de crise aberta.',
          nivel: k ? 'critico' : 'ok', pedem: 0, acao: k ? 'Entrar na sala' : 'Ver os gabinetes',
        };
      },
      itensHoje(ctx) {
        return (ctx.gabinetes || []).map((g) => ({ chave: `g:${g.id}`, urgencia: 'agora', rotulo: 'Gabinete de crise aberto', titulo: g.titulo, texto: '', acao: 'Entrar na sala', abrir: { tipo: 'rota', rota: { tela: 'crise', id: g.id } } }));
      },
    },
    {
      id: 'secretaria', nome: 'Secretarias', emoji: '🏛', descricao: 'Como cada secretaria está: prazos, indicadores e ocorrências.',
      nomeDo: (p) => (visao(p) === 'pasta' ? 'Minha secretaria' : 'Secretarias'),
      rota: (p) => (visao(p) === 'pasta' ? { tela: 'secretaria', area: p.area } : { tela: 'secretarias' }),
      cartao(ctx) {
        if (ehPasta(ctx) || !ctx.store || !ctx.store.pulsos) {
          return {
            numero: null, rotulo: '',
            frase: ehPasta(ctx) ? `A página da ${nomePasta(ctx.perfil.area)}: prazos, indicadores e ocorrências.` : 'O desempenho de cada secretaria, lado a lado.',
            nivel: 'ok', pedem: 0, acao: ehPasta(ctx) ? 'Abrir a minha secretaria' : 'Ver as secretarias',
          };
        }
        // A mesma situação dos chips da tela Secretarias (store.pulsos: em_dia, atencao, critico).
        const ps = ctx.store.pulsos().filter((x) => !ctx.areas || ctx.areas.includes(x.area));
        const crit = ps.filter((x) => x.status === 'critico').length;
        const at = ps.filter((x) => x.status === 'atencao').length;
        const k = crit + at;
        return {
          grafico: { tipo: 'partes', forma: 'quadros', partes: [
            { n: crit, cor: 'critica', rotulo: plural(crit, 'crítica', 'críticas') },
            { n: at, cor: 'alta', rotulo: 'em atenção' },
            { n: ps.length - k, cor: 'neutro', rotulo: 'em dia' },
          ].filter((x) => x.n) },
          numero: k, rotulo: plural(k, 'em atenção ou crítica', 'em atenção ou críticas'),
          frase: !k ? `As ${ps.length} secretarias estão em dia.` : `${crit} ${plural(crit, 'crítica', 'críticas')} e ${at} em atenção, de ${ps.length}.`,
          nivel: crit ? 'critico' : at ? 'atencao' : 'ok', pedem: 0, acao: 'Ver as secretarias',
        };
      },
    },
    {
      id: 'relatorios', nome: 'Relatórios', emoji: '📄', descricao: 'Relatório pronto para ler, imprimir ou mandar.',
      rota: (p) => (visao(p) === 'pasta' ? { tela: 'relatorios', tipo: 'secretaria', alvo: p.area, periodo: '30' } : { tela: 'relatorios', tipo: 'executivo', alvo: '-', periodo: '30' }),
      cartao(ctx) {
        return { numero: null, rotulo: '', frase: ehPasta(ctx) ? 'O relatório da pasta dos últimos 30 dias.' : 'O relatório da cidade dos últimos 30 dias.', nivel: 'ok', pedem: 0, acao: 'Abrir o relatório' };
      },
    },
    {
      id: 'sazonal', nome: 'Calendário sazonal', emoji: '📅', descricao: 'As épocas do ano (chuva, dengue, férias) e o que preparar antes.',
      rota: () => ({ tela: 'sazonal' }),
      cartao() { return { numero: null, rotulo: '', frase: 'As épocas do ano e o que preparar antes de cada uma.', nivel: 'ok', pedem: 0, acao: 'Ver o calendário' }; },
    },
    {
      id: 'mapa', nome: 'Mapa da cidade', emoji: '🗺', descricao: 'A cidade no mapa, com as ocorrências e as camadas.',
      rota: () => ({ tela: 'painel' }),
      cartao(ctx) {
        const k = ctx.store ? ctx.store.ocorrencias(ctx.areas || undefined).filter((o) => o.status !== 'resolvida').length : 0;
        return { numero: k, rotulo: plural(k, 'ocorrência aberta', 'ocorrências abertas'), frase: 'Ver onde está cada uma, por bairro.', nivel: 'ok', pedem: 0, acao: 'Ver no mapa' };
      },
    },
  ];
  GC.MODULOS = MODULOS;
  GC.moduloPorId = (id) => MODULOS.find((m) => m.id === id) || null;
  GC.nomeDoModulo = (m, p = GC.perfil) => (m.nomeDo ? m.nomeDo(p) : m.nome);

  // O módulo cabe no perfil? A tela dele abre (sem troca nem acesso negado) e o `pode` deixa.
  GC.moduloDisponivel = function (m, p = GC.perfil) {
    if (!m || !p) return false;
    const v = visao(p);
    if (v !== 'cidade' && v !== 'pasta') return false;
    if (m.pode && !m.pode(p)) return false;
    const rota = m.rota(p);
    if (GC.motivoNegado && GC.motivoNegado(rota, p)) return false;
    const r = GC.rotaDoPerfil ? GC.rotaDoPerfil(rota, p) : rota;
    return !!r && r.tela === rota.tela;
  };
  GC.modulosDoPerfil = (p = GC.perfil) => MODULOS.filter((m) => GC.moduloDisponivel(m, p));

  // Jeitos prontos: uma frase no primeiro acesso preenche o modo e os módulos.
  // modulos: a ordem de preferência; só ficam os que o perfil abre.
  GC.JEITOS_USO = [
    { id: 'cidade', frase: 'Acompanho a cidade inteira', fraseDaPasta: 'Gosto de ver tudo no mapa', icone: 'map-2', efeito: 'O mapa no centro, com os pinos e os painéis por cima.', modo: 'mapa', modulos: ['decisoes', 'alertas', 'mapa', 'crise', 'secretaria', 'entregas', 'metas', 'orcamento', 'relatorios'] },
    { id: 'pasta', frase: 'Cuido da minha pasta', icone: 'briefcase', efeito: 'Um cartão para cada coisa da pasta, sem mapa à vista.', modo: 'cartoes', modulos: ['caixa', 'alertas', 'demandas', 'entregas', 'orcamento', 'ouvidoria', 'secretaria', 'contratos'], visoes: ['pasta'] },
    { id: 'executo', frase: 'Faço o que me passam', icone: 'checklist', efeito: 'Só a lista do dia e as suas demandas.', modo: 'lista', modulos: ['caixa', 'demandas', 'alertas'], visoes: ['pasta'] },
    { id: 'simples', frase: 'Prefiro algo bem simples', icone: 'hand-finger', efeito: 'Poucos cartões grandes, letra maior e os termos explicados.', modo: 'cartoes', max: 4, letra: 'grande', explicar: true, modulos: ['caixa', 'alertas', 'demandas', 'entregas', 'metas', 'comunicacao', 'sazonal'],
      // Na visão da cidade: o que só o prefeito decide, o que pede atenção, o plano e o dinheiro.
      modulosDaCidade: ['decisoes', 'alertas', 'metas', 'orcamento', 'comunicacao', 'entregas'] },
  ];
  // Os jeitos que o perfil vê (a assessoria de comunicação: só "cidade" e "simples").
  GC.jeitosDoPerfil = (p = GC.perfil) => GC.JEITOS_USO.filter((j) => !j.visoes || j.visoes.includes(visao(p)));
  GC.fraseDoJeito = (j, p = GC.perfil) => (visao(p) === 'pasta' && j.fraseDaPasta ? j.fraseDaPasta : j.frase);
  // O que um jeito dá a este perfil: { jeito, modo, modulos } (só módulos que o perfil abre).
  GC.aplicarJeito = function (id, p = GC.perfil) {
    const j = GC.JEITOS_USO.find((x) => x.id === id) || GC.JEITOS_USO[0];
    const meus = GC.modulosDoPerfil(p).map((m) => m.id);
    let modulos = (visao(p) === 'cidade' && j.modulosDaCidade ? j.modulosDaCidade : j.modulos).filter((x) => meus.includes(x));
    // Perfil com poucas telas (a assessoria): completa com o que ele abre.
    if (modulos.length < 2) modulos = [...new Set([...modulos, ...meus])];
    const r = { jeito: j.id, modo: j.modo, modulos: modulos.slice(0, j.max || GC.MAX_MODULOS_INICIO || 8) };
    // O jeito simples também traz a leitura mais fácil; os outros voltam ao padrão.
    r.letra = j.letra || 'normal';
    r.explicar = !!j.explicar;
    return r;
  };
  // O jeito que vem marcado: visão da cidade → cidade (a assessoria, com poucas telas → simples);
  // secretário → pasta; diretor de unidade → executo.
  GC.jeitoInicial = function (p = GC.perfil, u = null) {
    if (visao(p) === 'cidade') return GC.telasDoPerfil && GC.telasDoPerfil(p) ? 'simples' : 'cidade';
    return u && GC.nivelDe && GC.nivelDe(u) === 'unidade' ? 'executo' : 'pasta';
  };
  GC.modulosSugeridos = (p = GC.perfil, u = null) => GC.aplicarJeito(GC.jeitoInicial(p, u), p).modulos;
  // Os módulos que valem: os guardados (sem os que o perfil perdeu) ou os sugeridos.
  GC.modulosEscolhidos = function (uso, p = GC.perfil, u = null) {
    const meus = GC.modulosDoPerfil(p).map((m) => m.id);
    if (uso && Array.isArray(uso.modulos)) return uso.modulos.filter((x) => meus.includes(x));
    return GC.modulosSugeridos(p, u);
  };

  // Menu lateral: os escolhidos no topo, na ordem da pessoa; o resto recolhido em "Mais funções".
  // itens: o que GC.menuDoPerfil devolve. modulos null (ninguém escolheu): o menu de sempre, nada recolhido.
  const mesmaTela = (a, b) => a.tela === b.tela;
  GC.menuDoUso = function (itens, modulos, p = GC.perfil) {
    const lista = itens.filter((i) => !i.grupo);
    if (!Array.isArray(modulos)) return { topo: lista, recolhidos: [] };
    const topo = modulos.map((id) => GC.moduloPorId(id)).filter((m) => m && !m.semMenu && GC.moduloDisponivel(m, p)).map((m) => {
      const rota = m.rota(p);
      const doMenu = lista.find((i) => mesmaTela(i.rota, rota));
      return Object.assign({}, doMenu || { rota, emoji: m.emoji, nome: GC.nomeDoModulo(m, p) }, { modulo: m.id });
    });
    const recolhidos = lista.filter((i) => !topo.some((t) => mesmaTela(t.rota, i.rota)));
    return { topo, recolhidos };
  };

  // Na visão da cidade, as decisões que esperam o gestor geral entram no topo mesmo sem ser escolhidas, quando há
  // alguma (como o gabinete aberto). Escolhidas, ficam sempre (vazias, dizem que nada espera).
  function comDecisoes(ctx, modulos) {
    const ids = modulos.filter((x) => x !== 'decisoes');
    const dec = GC.moduloPorId('decisoes');
    if (!dec || !GC.moduloDisponivel(dec, ctx.perfil)) return ids;
    if (modulos.includes('decisoes') || GC.decisoesDoGestor(ctx).length) ids.unshift('decisoes');
    return ids;
  }
  // Os cartões da tela Início, na ordem escolhida. Com gabinete aberto, ele vem primeiro, escolhido ou não; depois,
  // as decisões do gestor geral (js/tela-inicio.js desenha essa como um bloco com a lista, não como cartão).
  GC.cartoesDoInicio = function (ctx, modulos) {
    const ids = comDecisoes(ctx, [...modulos]);
    if (n(ctx.gabinetes) && !ids.includes('crise') && GC.moduloDisponivel(GC.moduloPorId('crise'), ctx.perfil)) ids.unshift('crise');
    else if (n(ctx.gabinetes) && ids.includes('crise')) { ids.splice(ids.indexOf('crise'), 1); ids.unshift('crise'); }
    return ids.map((id) => GC.moduloPorId(id)).filter(Boolean).map((m) => GC.cartaoDoModulo(m, ctx));
  };
  GC.cartaoDoModulo = function (m, ctx) {
    let c;
    try { c = m.cartao(ctx); } catch (e) { c = { numero: null, rotulo: '', frase: m.descricao, nivel: 'ok', pedem: 0, acao: `Abrir ${m.nome}` }; }
    return Object.assign({ id: m.id, nome: GC.nomeDoModulo(m, ctx.perfil), emoji: m.emoji, rota: m.rota(ctx.perfil), abrir: m.abrir || null }, c);
  };
  // Início: os cartões que pedem atenção ficam grandes, do crítico para o de atenção (dentro do nível, a ordem
  // de quem escolheu; o gabinete aberto continua primeiro, ele é crítico); os em dia viram uma linha em "Em dia".
  // Sem nenhum pedindo atenção, todos grandes, na ordem escolhida.
  const PESO_NIVEL = { critico: 0, atencao: 1, ok: 2 };
  GC.separarCartoesInicio = function (cartoes) {
    const pedem = cartoes.filter((c) => c.nivel === 'critico' || c.nivel === 'atencao');
    // Nada pedindo atenção: nenhum cartão grande; todos viram a linha "Em dia" (o Início fica enxuto).
    if (!pedem.length) return { grandes: [], emDia: cartoes.slice() };
    const grandes = pedem.map((c, i) => [c, i]).sort((a, b) => PESO_NIVEL[a[0].nivel] - PESO_NIVEL[b[0].nivel] || a[1] - b[1]).map(([c]) => c);
    return { grandes, emDia: cartoes.filter((c) => !pedem.includes(c)) };
  };
  // A linha curta de um cartão em dia: o número com o rótulo, ou a frase quando não há número (ou é zero).
  GC.linhaEmDia = (c) => (c.numero != null && c.numero !== 0 && c.rotulo ? `${c.numero} ${c.rotulo}` : String(c.frase || '').replace(/\.$/, ''));

  // "Ouvir o resumo" do Início: o que a pessoa leria no topo, em frases curtas e na ordem da tela (manchete,
  // decisões com a primeira delas, os que pedem atenção). Só o que já está nos cartões; nada calculado à parte.
  GC.textoResumoFalado = function ({ usuario = null, agora = Date.now(), manchete = null, cartoes = [] } = {}) {
    const h = new Date(agora).getHours();
    const nome = usuario && usuario.nome ? `, ${usuario.nome.split(' ')[0]}` : '';
    const frases = [`${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}${nome}.`];
    if (manchete && manchete.texto) frases.push(`${manchete.texto}${manchete.sub ? `. ${manchete.sub}` : ''}.`);
    const dec = cartoes.find((c) => c.id === 'decisoes');
    if (dec) {
      const itens = dec.itens || [];
      frases.push(!itens.length ? 'Nada espera a sua decisão agora.'
        : `${itens.length} ${itens.length === 1 ? 'coisa espera' : 'coisas esperam'} a sua decisão. A primeira: ${itens[0].rotulo}, ${itens[0].titulo}.`);
    }
    const { grandes } = GC.separarCartoesInicio(cartoes.filter((c) => c.id !== 'decisoes'));
    const pedem = grandes.filter((c) => c.nivel !== 'ok' && c.numero != null && c.numero !== 0).slice(0, 4);
    pedem.forEach((c) => frases.push(`${c.nome}: ${c.numero} ${c.rotulo}.`));
    return frases.join(' ');
  };

  // A lista "Hoje" do modo Lista: os itens dos módulos escolhidos (e do gabinete aberto), um por coisa, em três
  // grupos: agora (cobrança, prazo estourado, crise), hoje e esta semana. Dentro do grupo, a ordem de quem deu o item.
  GC.GRUPOS_HOJE = [{ id: 'agora', nome: 'Agora' }, { id: 'hoje', nome: 'Hoje' }, { id: 'semana', nome: 'Esta semana' }];
  GC.itensDeHoje = function (ctx, modulos, { max = 40 } = {}) {
    const ids = [...new Set([...(n(ctx.gabinetes) ? ['crise'] : []), ...comDecisoes(ctx, [...modulos])])];
    const vistos = new Set();
    const todos = [];
    ids.map((id) => GC.moduloPorId(id)).filter((m) => m && m.itensHoje && GC.moduloDisponivel(m, ctx.perfil)).forEach((m) => {
      let itens = [];
      try { itens = m.itensHoje(ctx) || []; } catch (e) { itens = []; }
      itens.forEach((it) => { if (vistos.has(it.chave)) return; vistos.add(it.chave); todos.push(Object.assign({ modulo: m.id }, it)); });
    });
    // Sinais da Maia (js/ia/sinais.js): o das próximas 24 h em Hoje, o da semana em Esta semana; o do mês fica de fora.
    const sinais = typeof ctx.sinais === 'function' ? ctx.sinais() : ctx.sinais || [];
    sinais.filter((s) => s.horizonteH <= 7 * 24).forEach((s) => todos.push({
      modulo: null, tipo: 'sinal', chave: `s:${s.id}`, urgencia: s.horizonteH <= 24 ? 'hoje' : 'semana',
      rotulo: 'A Maia vê chegando', titulo: s.titulo, texto: s.quando, acao: 'Ver o que fazer', abrir: { tipo: 'sinal', sinal: s },
    }));
    const grupos = GC.GRUPOS_HOJE.map((g) => ({ id: g.id, nome: g.nome, itens: todos.filter((i) => i.urgencia === g.id) }));
    let resta = max;
    grupos.forEach((g) => { g.itens = g.itens.slice(0, Math.max(0, resta)); resta -= g.itens.length; });
    return { grupos: grupos.filter((g) => g.itens.length), total: todos.length };
  };

  // Quanto cada tela pede de atenção (o selo do menu e o contador de "Mais funções"): { tela: número }.
  GC.atencaoPorTela = function (ctx, p = GC.perfil) {
    const r = {};
    // Módulo sem item no menu (o "Para fazer hoje", que abre sobre o mapa) não empresta o número a outro item.
    GC.modulosDoPerfil(p).filter((m) => !m.semMenu).forEach((m) => {
      const c = GC.cartaoDoModulo(m, ctx);
      if (c.pedem) r[c.rota.tela] = (r[c.rota.tela] || 0) + c.pedem;
    });
    return r;
  };
})(window.GC = window.GC || {});

(function (GC) {
  // Resumo do dia por mensagem (jeito de usar, fase 3; simulado: nada é enviado). Monta, a partir da mesma lista
  // "Hoje" (GC.itensDeHoje, já no recorte do perfil), o que iria por e-mail ou WhatsApp: as três coisas mais urgentes,
  // cada uma com o link que abre o painel direto nela. Sem dado de cidadão nem nome de morador.
  const DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const dd = (t) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
  GC.mensagemResumoUso = function ({ usuario = null, hoje = { grupos: [], total: 0 }, canal = 'whatsapp', agora = Date.now(), base = 'index.html' } = {}) {
    const nome = usuario && usuario.nome ? usuario.nome.split(' ')[0] : '';
    const itens = hoje.grupos.flatMap((g) => g.itens).slice(0, 3);
    const link = (it) => {
      const a = it.abrir || {};
      const hash = a.tipo === 'rota' && GC.hashDe ? GC.hashDe(a.rota) : '#/inicio';
      return `${base}${hash}`;
    };
    const quando = `${DIA[new Date(agora).getDay()]}, ${dd(agora)}`;
    const ola = `Bom dia${nome ? `, ${nome}` : ''}.`;
    if (!itens.length) {
      const linhas = [`${ola} Nada pedindo você hoje (${quando}).`, `Se quiser conferir: ${base}#/inicio`];
      return { canal, assunto: `Seu dia na Prefeitura · ${dd(agora)}`, linhas, vazio: true };
    }
    const resto = hoje.total - itens.length;
    if (canal === 'email') {
      const linhas = [
        `${ola} Estas são as coisas que pedem você hoje (${quando}):`,
        ...itens.map((it, i) => `${i + 1}. ${it.rotulo}: ${it.titulo}${it.texto ? ` (${it.texto})` : ''}. ${it.acao}: ${link(it)}`),
        ...(resto > 0 ? [`E mais ${resto} no painel: ${base}#/inicio`] : []),
      ];
      return { canal, assunto: `Seu dia na Prefeitura · ${dd(agora)}`, linhas, vazio: false };
    }
    // WhatsApp: até 5 linhas.
    const linhas = [`${ola} Hoje (${dd(agora)}) ${hoje.total === 1 ? '1 coisa pede' : `${hoje.total} coisas pedem`} você:`,
      ...itens.map((it, i) => `${i + 1}. ${it.titulo}: ${link(it)}`)];
    if (resto > 0) linhas.push(`E mais ${resto}: ${base}#/inicio`);
    return { canal, assunto: '', linhas: linhas.slice(0, 5), vazio: false };
  };
})(window.GC = window.GC || {});
