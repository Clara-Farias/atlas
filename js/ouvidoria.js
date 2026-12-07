(function (GC) {
  // Ouvidoria do Portal do Cidadão (spec: docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md).
  // O morador manda um elogio, uma reclamação, uma sugestão ou um pedido de informação a uma secretaria; a
  // secretaria responde no painel (tela #/ouvidoria e caixa do secretário) e o morador avalia a resposta.
  // Registro compartilhado entre o portal e o painel (localStorage em gc.ouvidoria.<cidade>, abas pelo evento
  // storage), no molde das cobranças: toda mudança relê antes de gravar.
  // Regras:
  // - Nada responde sozinho. Sem painel aberto, a manifestação só anda de "recebida" para "na secretaria".
  //   Só com ?simular=1 no portal a secretaria simulada responde (GC.simularOuvidoria), para a demonstração de uma aba.
  // - O registro guarda o contaId (pseudônimo cid-…), nunca o nome. Anônima: sem contaId e sem acompanhamento.
  // - Quem responde aparece pelo cargo e pela secretaria. Prazo de 30 dias, prorrogável uma vez (js/prazos.js).
  // Só lógica, sem DOM.

  const DIA = 24 * 60 * 60000;
  const MIN = 60000;
  GC.TIPOS_OUVIDORIA = {
    reclamacao: { nome: 'Reclamação', icone: 'message-report', frase: 'uma reclamação' },
    elogio: { nome: 'Elogio', icone: 'heart-handshake', frase: 'um elogio' },
    sugestao: { nome: 'Sugestão', icone: 'bulb', frase: 'uma sugestão' },
    informacao: { nome: 'Pedido de informação', icone: 'info-circle', frase: 'um pedido de informação' },
  };
  GC.SITUACOES_OUVIDORIA = { recebida: 'Recebida', na_secretaria: 'Na secretaria', respondida: 'Respondida', encerrada: 'Encerrada' };
  GC.MAX_TEXTO_OUVIDORIA = 1000;
  GC.MAX_ASSUNTO_OUVIDORIA = 80;
  GC.MIN_RESPOSTA_OUVIDORIA = 10;
  // Assuntos sugeridos por secretaria (o morador também pode escrever o dele).
  GC.ASSUNTOS_OUVIDORIA = {
    saude: ['Espera no atendimento', 'Falta de remédio', 'Atendimento da equipe', 'Marcação de consulta'],
    educacao: ['Vaga na escola ou creche', 'Merenda', 'Transporte escolar', 'Atendimento da escola'],
    infraestrutura: ['Obra parada ou atrasada', 'Calçada e acessibilidade', 'Iluminação', 'Atendimento da equipe'],
    limpeza: ['Coleta de lixo', 'Varrição', 'Coleta seletiva', 'Atendimento da equipe'],
    mobilidade: ['Ônibus atrasado ou lotado', 'Ponto de ônibus', 'Sinalização', 'Atendimento do motorista'],
    seguranca: ['Guarda municipal', 'Iluminação e segurança', 'Câmeras', 'Atendimento da equipe'],
    defesa_civil: ['Área de risco', 'Vistoria', 'Alertas de chuva', 'Atendimento da equipe'],
  };
  // Respostas prontas para "Agradecer" um elogio no painel e para a secretaria simulada (?simular=1).
  GC.RESPOSTA_ELOGIO_OUVIDORIA = 'Obrigado pelo elogio. Levamos a sua mensagem à equipe: reconhecimento assim faz diferença para quem atende a cidade.';
  const RESPOSTA_SIMULADA = {
    reclamacao: 'Recebemos a sua reclamação e conversamos com a equipe responsável. Vamos acompanhar o caso nas próximas semanas. Se o problema continuar, responda por aqui.',
    elogio: GC.RESPOSTA_ELOGIO_OUVIDORIA,
    sugestao: 'Obrigado pela sugestão. Ela foi levada à equipe de planejamento da secretaria, que avalia as propostas a cada mês.',
    informacao: 'Segue a informação pedida: o atendimento é de segunda a sexta, das 7h às 17h, e o telefone da Prefeitura atende todos os dias.',
  };
  GC.respostaSimuladaOuvidoria = (m) => RESPOSTA_SIMULADA[m && m.tipo] || RESPOSTA_SIMULADA.reclamacao;

  const ABERTAS = ['recebida', 'na_secretaria'];
  const texto = (t) => String(t == null ? '' : t).trim();
  const falha = (motivo) => ({ ok: false, motivo });
  const areaValida = (id) => !!(GC.data && GC.data.areas.some((a) => a.id === id));
  GC.secretariaDaArea = (id) => ((GC.data && GC.data.areas.find((a) => a.id === id)) || { secretaria: { nome: 'Prefeitura' } }).secretaria.nome;
  GC.ouvidoriaAberta = (m) => !!m && ABERTAS.includes(m.situacao);
  GC.ouvidoriaVencida = (m, t = GC.agora()) => GC.ouvidoriaAberta(m) && t > m.prazoEm;
  // Dias inteiros até o prazo (negativo: passou).
  GC.diasParaOuvidoria = (m, t = GC.agora()) => Math.ceil((m.prazoEm - t) / DIA);

  // Manifestações que já estavam no registro quando a demonstração começa (tempo em dias atrás). Sem nome:
  // só o contaId de uma pessoa fictícia (js/data-cidadaos.js), quando ela se identificou.
  const SEMENTE = [
    { tipo: 'reclamacao', area: 'saude', bairro: ['vila_nova', 15], assunto: 'Espera no atendimento', haDias: 20, contaId: null,
      texto: 'Esperei quase quatro horas para ser atendido na UBS com febre alta. A senha travou duas vezes.',
      resposta: { haDias: 12, texto: 'Pedimos desculpas pela espera. O sistema de senhas foi trocado e a UBS ganhou um clínico a mais no período da manhã.' },
      avaliacao: { nota: 4, resolvido: true, haDias: 11 } },
    { tipo: 'elogio', area: 'educacao', bairro: ['vila_nova', 15], assunto: 'Atendimento da escola', haDias: 15, contaId: 'cid-ana',
      texto: 'A diretora da escola do meu filho resolveu a troca de turma em um dia. Muito atenciosa.',
      resposta: { haDias: 13, texto: GC.RESPOSTA_ELOGIO_OUVIDORIA }, avaliacao: { nota: 5, resolvido: true, haDias: 13 } },
    { tipo: 'sugestao', area: 'mobilidade', bairro: ['centro', 14], assunto: 'Ponto de ônibus', haDias: 10, contaId: null,
      texto: 'O ponto em frente à rodoviária precisa de cobertura: na chuva todo mundo se molha.',
      resposta: { haDias: 6, texto: 'A cobertura do ponto entrou no plano de abrigos de 2027. Obrigado pela sugestão.' },
      avaliacao: { nota: 3, resolvido: false, haDias: 5 } },
    { tipo: 'reclamacao', area: 'limpeza', bairro: ['bela_vista', 7], assunto: 'Coleta de lixo', haDias: 9, contaId: null,
      texto: 'O caminhão do lixo pulou a minha rua três vezes neste mês.',
      resposta: { haDias: 7, texto: 'A rota foi corrigida e a sua rua voltou para a coleta de terça, quinta e sábado.' },
      avaliacao: { nota: 5, resolvido: true, haDias: 6 } },
    { tipo: 'reclamacao', area: 'infraestrutura', bairro: ['lagoa_azul', 13], assunto: 'Calçada e acessibilidade', haDias: 6, contaId: 'cid-rafael',
      texto: 'A rampa da calçada perto da escola está quebrada. Cadeirante não consegue passar.' },
    { tipo: 'informacao', area: 'saude', bairro: ['jardim_das_flores', 8], assunto: 'Marcação de consulta', haDias: 27, contaId: null,
      texto: 'Como faço para marcar consulta com dermatologista pela Prefeitura?' },
    { tipo: 'reclamacao', area: 'saude', bairro: ['alto_da_serra', 6], assunto: 'Falta de remédio', haDias: 2, contaId: 'cid-joaquim',
      texto: 'Faz duas semanas que não tem o remédio de pressão na farmácia da UBS.' },
    { tipo: 'reclamacao', area: 'seguranca', bairro: ['porto_dourado', 16], assunto: 'Iluminação e segurança', haDias: 33, contaId: null,
      texto: 'A praça do bairro fica sem guarda à noite e tem tido assaltos.',
      prorrogada: { haDias: 4, motivo: 'A ronda da praça depende do novo contrato de vigilância, que sai em dezembro.' } },
  ];
  const SEQ_SEMENTE = 30; // a primeira manifestação nova é a OUV-<ano>-000031
  const quemDaArea = (area) => ({ cargo: 'Secretário(a)', area });
  const protocoloDe = (ano, n) => `OUV-${ano}-${String(n).padStart(6, '0')}`;

  function semente(agora) {
    const t = agora();
    const ano = new Date(t).getFullYear();
    const bs = (GC.data && GC.data.bairros) || [];
    const bairroDe = ([id, k]) => (bs.find((b) => b.id === id) || bs[k % Math.max(1, bs.length)] || { id }).id;
    const lista = SEMENTE.map((s, k) => {
      const criadaEm = t - s.haDias * DIA;
      const m = {
        protocolo: protocoloDe(ano, SEQ_SEMENTE - SEMENTE.length + 1 + k), tipo: s.tipo, area: s.area, unidadeId: null,
        bairroId: bairroDe(s.bairro), assunto: s.assunto, texto: s.texto, contaId: s.contaId, identificada: !!s.contaId,
        criadaEm, prazoEm: criadaEm + GC.PRAZO_OUVIDORIA_DIAS * DIA, prorrogadaEm: null, motivoProrrogacao: null,
        situacao: 'na_secretaria', resposta: null, avaliacao: null, inicial: true,
        historico: [
          { t: criadaEm, situacao: 'recebida', texto: 'Manifestação recebida pela ouvidoria' },
          { t: criadaEm + 2 * MIN, situacao: 'na_secretaria', texto: `Encaminhada à ${GC.secretariaDaArea(s.area)}` },
        ],
      };
      if (s.prorrogada) {
        m.prorrogadaEm = t - s.prorrogada.haDias * DIA;
        m.motivoProrrogacao = s.prorrogada.motivo;
        m.prazoEm += GC.PRAZO_OUVIDORIA_DIAS * DIA;
        m.historico.push({ t: m.prorrogadaEm, situacao: 'na_secretaria', texto: `A secretaria pediu mais ${GC.PRAZO_OUVIDORIA_DIAS} dias: ${s.prorrogada.motivo}` });
      }
      if (s.resposta) {
        const em = t - s.resposta.haDias * DIA;
        m.resposta = { texto: s.resposta.texto, em, quem: quemDaArea(s.area) };
        m.situacao = 'respondida';
        m.historico.push({ t: em, situacao: 'respondida', texto: `A ${GC.secretariaDaArea(s.area)} respondeu`, quem: quemDaArea(s.area) });
      }
      if (s.avaliacao) {
        const em = t - s.avaliacao.haDias * DIA;
        m.avaliacao = { nota: s.avaliacao.nota, resolvido: s.avaliacao.resolvido, comentario: '', em };
        m.situacao = 'encerrada';
        m.historico.push({ t: em, situacao: 'encerrada', texto: 'O morador avaliou a resposta' });
      }
      return m;
    });
    return { seq: SEQ_SEMENTE, lista };
  }

  GC.criarOuvidoria = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), chave = 'gc.ouvidoria' } = {}) {
    const memoria = {};
    const A = armazenamento || {
      ler: (k) => memoria[k],
      gravar: (k, v) => { memoria[k] = JSON.parse(JSON.stringify(v)); },
    };
    const ouvintes = new Set();
    const emitir = (tipo, m) => ouvintes.forEach((fn) => fn({ tipo, manifestacao: m }));
    function ler() {
      const v = A.ler(chave);
      if (v && Array.isArray(v.lista) && Number.isFinite(v.seq)) return v;
      const s = semente(agora);
      A.gravar(chave, s);
      return s;
    }
    // Relê, aplica a mudança na manifestação e grava. fn devolve { ok, motivo } ou nada (ok).
    function mudar(protocolo, fn, evento) {
      const s = ler();
      const m = s.lista.find((x) => x.protocolo === protocolo);
      if (!m) return falha('nao_encontrada');
      const r = fn(m) || { ok: true };
      if (!r.ok) return r;
      A.gravar(chave, s);
      emitir(evento, m);
      return { ok: true, manifestacao: m };
    }
    const passo = (m, situacao, txt, quem) => m.historico.push(Object.assign({ t: agora(), situacao, texto: txt }, quem ? { quem } : {}));

    return {
      todas: () => ler().lista.slice(),
      buscar: (protocolo) => ler().lista.find((x) => x.protocolo === texto(protocolo).toUpperCase()) || null,
      // Da conta (só as identificadas): o que "Minhas manifestações" mostra, da mais nova para a mais antiga.
      daConta: (contaId) => (contaId ? ler().lista.filter((x) => x.contaId === contaId).sort((a, b) => b.criadaEm - a.criadaEm) : []),
      lista({ area = null, areas = null, situacao = null } = {}) {
        const sits = situacao ? [].concat(situacao) : null;
        return ler().lista.filter((x) => (!area || x.area === area) && (!areas || areas.includes(x.area)) && (!sits || sits.includes(x.situacao)));
      },

      // Manifestação nova. dados: { tipo, area, unidadeId?, bairroId, assunto, texto, contaId?, anonima? }.
      // Anônima (ou sem conta): vai sem contaId e sem acompanhamento além do protocolo.
      abrir(dados = {}) {
        if (!GC.TIPOS_OUVIDORIA[dados.tipo]) return falha('tipo');
        if (!areaValida(dados.area)) return falha('area');
        const assunto = texto(dados.assunto).slice(0, GC.MAX_ASSUNTO_OUVIDORIA);
        if (!assunto) return falha('assunto');
        const corpo = texto(dados.texto);
        if (corpo.length < 10) return falha('texto');
        if (corpo.length > GC.MAX_TEXTO_OUVIDORIA) return falha('texto_longo');
        if (dados.bairroId && !GC.data.bairros.some((b) => b.id === dados.bairroId)) return falha('bairro');
        const s = ler();
        const t = agora();
        s.seq += 1;
        const contaId = dados.anonima ? null : (dados.contaId || null);
        const m = {
          protocolo: protocoloDe(new Date(t).getFullYear(), s.seq), tipo: dados.tipo, area: dados.area, unidadeId: dados.unidadeId || null,
          bairroId: dados.bairroId || null, assunto, texto: corpo, contaId, identificada: !!contaId,
          criadaEm: t, prazoEm: t + GC.PRAZO_OUVIDORIA_DIAS * DIA, prorrogadaEm: null, motivoProrrogacao: null,
          situacao: 'recebida', historico: [{ t, situacao: 'recebida', texto: 'Manifestação recebida pela ouvidoria' }],
          resposta: null, avaliacao: null,
        };
        s.lista.push(m);
        A.gravar(chave, s);
        emitir('nova', m);
        return { ok: true, manifestacao: m };
      },
      // A manifestação chega à secretaria (o portal faz sozinho: é só o caminho, ninguém responde).
      chegar(protocolo) {
        return mudar(protocolo, (m) => {
          if (m.situacao !== 'recebida') return falha('estado');
          m.situacao = 'na_secretaria';
          passo(m, 'na_secretaria', `Encaminhada à ${GC.secretariaDaArea(m.area)}`);
          return null;
        }, 'situacao');
      },
      // Todas as recebidas chegam à secretaria. Devolve quantas andaram.
      chegarTodas() {
        return ler().lista.filter((m) => m.situacao === 'recebida').map((m) => this.chegar(m.protocolo)).filter((r) => r.ok).length;
      },
      // A secretaria responde. quem: { cargo, area, id? } (o portal mostra o cargo e a secretaria).
      responder(protocolo, { texto: resp } = {}, quem = {}) {
        return mudar(protocolo, (m) => {
          if (!GC.ouvidoriaAberta(m)) return falha('estado');
          const r = texto(resp);
          if (r.length < GC.MIN_RESPOSTA_OUVIDORIA) return falha('texto');
          if (r.length > GC.MAX_TEXTO_OUVIDORIA) return falha('texto_longo');
          const q = { cargo: quem.cargo || 'Secretário(a)', area: m.area };
          if (quem.id) q.id = quem.id;
          m.resposta = { texto: r, em: agora(), quem: q };
          m.situacao = 'respondida';
          passo(m, 'respondida', `A ${GC.secretariaDaArea(m.area)} respondeu`, q);
          return null;
        }, 'resposta');
      },
      // Mais 30 dias, uma vez só, com motivo.
      prorrogar(protocolo, { motivo } = {}, quem = {}) {
        return mudar(protocolo, (m) => {
          if (!GC.ouvidoriaAberta(m)) return falha('estado');
          if (m.prorrogadaEm) return falha('ja_prorrogada');
          const mo = texto(motivo);
          if (mo.length < 5) return falha('motivo');
          m.prorrogadaEm = agora();
          m.motivoProrrogacao = mo.slice(0, 300);
          m.prazoEm += GC.PRAZO_OUVIDORIA_DIAS * DIA;
          passo(m, m.situacao, `A secretaria pediu mais ${GC.PRAZO_OUVIDORIA_DIAS} dias: ${m.motivoProrrogacao}`, { cargo: quem.cargo || 'Secretário(a)', area: m.area });
          return null;
        }, 'prorrogacao');
      },
      // Passar a outra secretaria: muda a área e recomeça "na secretaria" (o prazo continua o mesmo).
      encaminhar(protocolo, { area, motivo } = {}, quem = {}) {
        return mudar(protocolo, (m) => {
          if (!GC.ouvidoriaAberta(m)) return falha('estado');
          if (!areaValida(area) || area === m.area) return falha('area');
          const de = m.area;
          m.area = area;
          m.situacao = 'na_secretaria';
          passo(m, 'na_secretaria', `Passou da ${GC.secretariaDaArea(de)} para a ${GC.secretariaDaArea(area)}${texto(motivo) ? `: ${texto(motivo)}` : ''}`, { cargo: quem.cargo || 'Secretário(a)', area: de });
          return null;
        }, 'encaminhada');
      },
      // O morador avalia a resposta: só a identificada, da conta dele, depois de respondida, uma vez.
      avaliar(protocolo, { nota, resolvido, comentario } = {}, contaId = null) {
        return mudar(protocolo, (m) => {
          if (!m.contaId || m.contaId !== contaId) return falha('conta');
          if (m.situacao !== 'respondida') return falha(m.avaliacao ? 'ja_avaliada' : 'estado');
          const n = Number(nota);
          if (!Number.isInteger(n) || n < 1 || n > 5) return falha('nota');
          if (typeof resolvido !== 'boolean') return falha('resolvido');
          m.avaliacao = { nota: n, resolvido, comentario: texto(comentario).slice(0, 300), em: agora() };
          m.situacao = 'encerrada';
          passo(m, 'encerrada', 'O morador avaliou a resposta');
          return null;
        }, 'avaliacao');
      },
      // "Apagar meus dados": as manifestações da conta ficam anônimas (o que já foi feito continua valendo).
      tirarConta(contaId) {
        if (!contaId) return 0;
        const s = ler();
        const delas = s.lista.filter((m) => m.contaId === contaId);
        delas.forEach((m) => { m.contaId = null; m.identificada = false; });
        if (delas.length) { A.gravar(chave, s); emitir('recarga', null); }
        return delas.length;
      },
      // Números da tela do painel: abertas, vencidas, respondidas e a nota média das avaliações.
      estatisticas({ areas = null, t = agora() } = {}) {
        const l = ler().lista.filter((m) => !areas || areas.includes(m.area));
        const av = l.filter((m) => m.avaliacao);
        return {
          total: l.length,
          abertas: l.filter(GC.ouvidoriaAberta).length,
          vencidas: l.filter((m) => GC.ouvidoriaVencida(m, t)).length,
          respondidas: l.filter((m) => m.resposta).length,
          avaliadas: av.length,
          notaMedia: av.length ? Math.round((av.reduce((s, m) => s + m.avaliacao.nota, 0) / av.length) * 10) / 10 : null,
          resolvidoPct: av.length ? Math.round((av.filter((m) => m.avaliacao.resolvido).length / av.length) * 100) : null,
        };
      },
      recarregar() { emitir('recarga', null); },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
  };

  // Secretaria simulada (só a demonstração com ?simular=1 e sem painel aberto): responde o que está na secretaria
  // há mais de aposMs. Sem simular, ou com o painel aberto, não faz nada. Devolve quantas respondeu.
  GC.simularOuvidoria = function (reg, { simular = false, painelAberto = false, agora = GC.agora(), aposMs = 20000 } = {}) {
    if (!reg || !simular || painelAberto) return 0;
    return reg.lista({ situacao: 'na_secretaria' })
      .filter((m) => !m.inicial && agora - m.historico[m.historico.length - 1].t >= aposMs)
      .map((m) => reg.responder(m.protocolo, { texto: GC.respostaSimuladaOuvidoria(m) }, { cargo: 'Secretário(a)' }))
      .filter((r) => r.ok).length;
  };

  // Instância do navegador, por cidade.
  if (typeof window !== 'undefined' && window.localStorage) {
    const chave = `gc.ouvidoria.${GC.cidade ? GC.cidade.id : 'media'}`;
    GC.CHAVE_OUVIDORIA = chave;
    GC.ouvidoria = GC.criarOuvidoria({
      chave,
      armazenamento: {
        ler(k) { try { return JSON.parse(window.localStorage.getItem(k)); } catch (e) { return null; } },
        gravar(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* cheio ou bloqueado: vale só nesta aba */ } },
      },
    });
  } else GC.ouvidoria = GC.criarOuvidoria();
})(window.GC = window.GC || {});
