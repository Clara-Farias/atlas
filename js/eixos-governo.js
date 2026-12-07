(function (GC) {
  // Eixos estratégicos do plano de governo (spec: docs/specs/2026-11-23-vila-dourada-melhorias-da-versao-da-clara-design.md,
  // fase 2). O eixo agrupa compromissos. Cada eixo tem as pastas que ele leva inteiras (`areas`: cada pasta é o
  // eixo padrão de uma só) e os compromissos avulsos que vieram de outras pastas (`metas`: ids de
  // GC.metasGoverno). Assim uma secretaria pode ter compromissos em mais de um eixo: o compromisso vai para o eixo
  // que o cita em `metas`; senão, para o eixo padrão da pasta dele; sem os dois, "Outros compromissos". Os eixos de GC.EIXOS_FABRICA são o padrão de fábrica e não
  // mudam: o registro (gc.eixosGoverno.<cidade>) guarda só os alterados, os criados e os removidos.
  // Nenhum número novo: GC.resumoEixo faz a média do que GC.metasGoverno.lista() já calcula e pinta com os mesmos
  // limites do compromisso (GC.LIMITES_META_GOVERNO). O dinheiro vem de GC.orcamento.execucao({ areas }).
  // Tela: vista "Por eixo" e "Editar eixos" em js/tela-metas.js; quem muda: meta_governo.editar (gestor geral).
  GC.EIXOS_FABRICA = [
    { id: 'pessoas', nome: 'Cuidar das pessoas', objetivo: 'Atendimento de saúde mais perto de casa e com menos espera.', icone: 'heart-handshake', areas: ['saude'], metas: [] },
    { id: 'educacao', nome: 'Educação que transforma', objetivo: 'Escola com vaga, estrutura e professor em sala.', icone: 'school', areas: ['educacao'], metas: [] },
    { id: 'segura', nome: 'Cidade segura e preparada', objetivo: 'Menos ocorrências e resposta rápida a chuva e desastre.', icone: 'shield-check', areas: ['seguranca', 'defesa_civil'], metas: [] },
    { id: 'funciona', nome: 'Cidade que funciona', objetivo: 'Ruas, transporte e limpeza que funcionam todo dia.', icone: 'building-community', areas: ['infraestrutura', 'mobilidade', 'limpeza'], metas: [] },
  ];
  GC.LIMITES_EIXO = { nome: 60, objetivo: 160, eixos: 8 };
  // Ícones que o eixo pode usar (Tabler).
  GC.ICONES_EIXO = ['heart-handshake', 'school', 'shield-check', 'building-community', 'leaf', 'briefcase', 'users', 'home',
    'bus', 'tree', 'coin', 'palette', 'ball-football', 'first-aid-kit', 'bulb', 'target-arrow'];
  GC.EIXO_SEM = { id: '-', nome: 'Outros compromissos', objetivo: 'Compromissos que não estão em nenhum eixo.', icone: 'dots', areas: [], metas: [] };

  const copia = (x) => JSON.parse(JSON.stringify(x));
  const limpo = (t, max) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, max);
  const areasValidas = () => (GC.data && GC.data.areas ? GC.data.areas.map((a) => a.id) : []);
  const campos = (e) => ({ nome: e.nome, objetivo: e.objetivo, icone: e.icone, areas: e.areas.slice(), metas: (e.metas || []).slice() });
  // Compromisso pelo id (o registro do plano, quando carregado; nos testes sem ele, ninguém é avulso).
  const metaPorId = (id) => (GC.metasGoverno && GC.metasGoverno.buscar ? GC.metasGoverno.buscar(id) : null);
  const igual = (a, b) => JSON.stringify(campos(a)) === JSON.stringify(campos(b));

  // opcoes: { fabrica, armazenamento?: { ler() → objeto | null, gravar(objeto) } }. Sem armazenamento, só memória.
  GC.criarEixosGoverno = function (opcoes = {}) {
    const FABRICA = opcoes.fabrica || GC.EIXOS_FABRICA;
    const arm = opcoes.armazenamento || null;
    const vazio = () => ({ versao: 1, seq: 0, alterados: {}, criados: [], removidos: [] });
    let estado = vazio();
    const ouvintes = new Set();
    const emitir = (tipo) => ouvintes.forEach((fn) => fn({ tipo }));

    function ler() {
      if (!arm) return;
      try {
        const s = arm.ler();
        if (!s) estado = vazio();
        else if (s.versao === 1) {
          estado = {
            versao: 1, seq: Number(s.seq) || 0,
            alterados: s.alterados && typeof s.alterados === 'object' ? s.alterados : {},
            criados: Array.isArray(s.criados) ? s.criados : [],
            removidos: Array.isArray(s.removidos) ? s.removidos : [],
          };
        }
      } catch (e) { /* salvo corrompido: fica o de fábrica */ }
    }
    function gravar() {
      if (!arm) return;
      try { arm.gravar(estado); } catch (e) { /* sem espaço ou bloqueado: segue em memória */ }
    }
    ler();

    // Pastas que não existem nesta cidade saem do eixo (a lista vale nas três cidades).
    const naCidade = (e) => Object.assign(e, { areas: e.areas.filter((a) => areasValidas().includes(a)), metas: (e.metas || []).slice() });
    function lista() {
      const fab = FABRICA.filter((e) => !estado.removidos.includes(e.id)).map((e) => (estado.alterados[e.id]
        ? Object.assign(copia(e), copia(estado.alterados[e.id]), { id: e.id, fabrica: true, alterado: true })
        : Object.assign(copia(e), { fabrica: true, alterado: false })));
      return [...fab, ...estado.criados.map((e) => Object.assign(copia(e), { fabrica: false, alterado: false }))].map(naCidade);
    }
    const buscar = (id) => lista().find((e) => e.id === id) || null;
    const doArea = (area) => lista().find((e) => e.areas.includes(area)) || null;
    const semEixo = () => areasValidas().filter((a) => !doArea(a));
    // O eixo de um compromisso: o que o cita como avulso; senão, o padrão da pasta dele.
    function daMeta(m, eixos = lista()) {
      if (!m) return null;
      return eixos.find((e) => (e.metas || []).includes(m.id)) || eixos.find((e) => e.areas.includes(m.area)) || null;
    }

    // Confere o conjunto inteiro (o editor salva todos de uma vez). eixos: [{ id?, nome, objetivo, icone, areas }].
    function validar(eixos) {
      const L = GC.LIMITES_EIXO;
      if (!Array.isArray(eixos) || !eixos.length) return { ok: false, motivo: 'nenhum' };
      if (eixos.length > L.eixos) return { ok: false, motivo: 'demais' };
      const vistas = new Set();
      const nomes = new Set();
      const avulsos = new Set();
      const limpos = [];
      for (const e of eixos) {
        const nome = limpo(e.nome, L.nome);
        if (!nome) return { ok: false, motivo: 'nome' };
        if (nomes.has(nome.toLowerCase())) return { ok: false, motivo: 'nome_repetido', nome };
        nomes.add(nome.toLowerCase());
        const areas = [...new Set((e.areas || []).filter((a) => areasValidas().includes(a)))];
        const repetida = areas.find((a) => vistas.has(a));
        if (repetida) return { ok: false, motivo: 'pasta_repetida', area: repetida };
        areas.forEach((a) => vistas.add(a));
        // Avulso: um compromisso que existe, num eixo só. Se a pasta dele já é deste eixo, não precisa ser avulso.
        const metas = [];
        for (const id of [...new Set((e.metas || []).map(String))]) {
          if (avulsos.has(id)) return { ok: false, motivo: 'meta_repetida', meta: id };
          const m = metaPorId(id);
          if (GC.metasGoverno && (!m || m.removida)) continue;
          if (m && areas.includes(m.area)) continue;
          avulsos.add(id);
          metas.push(id);
        }
        const icone = /^[a-z0-9-]{2,40}$/.test(e.icone || '') ? e.icone : 'target-arrow';
        limpos.push({ id: e.id || null, nome, objetivo: limpo(e.objetivo, L.objetivo), icone, areas, metas });
      }
      return { ok: true, eixos: limpos };
    }

    // Grava o conjunto: fábrica que ficou igual não guarda nada, fábrica que sumiu vira removida, sem id (ou id que
    // não existe) vira criada. Devolve { ok, mudou: { alterados, criados, removidos } } ou { ok: false, motivo }.
    function salvarTodos(eixos) {
      const v = validar(eixos);
      if (!v.ok) return v;
      const antes = lista();
      const novo = vazio();
      novo.seq = estado.seq;
      v.eixos.forEach((e) => {
        const fab = FABRICA.find((f) => f.id === e.id);
        if (fab) { if (!igual(naCidade(copia(fab)), e)) novo.alterados[e.id] = campos(e); return; }
        const criado = estado.criados.find((c) => c.id === e.id);
        novo.criados.push(Object.assign({ id: criado ? criado.id : `ex-${++novo.seq}`, criadoEm: criado ? criado.criadoEm : (GC.agora ? GC.agora() : Date.now()) }, campos(e)));
      });
      novo.removidos = FABRICA.filter((f) => !v.eixos.some((e) => e.id === f.id)).map((f) => f.id);
      const depois = JSON.stringify(novo);
      if (depois === JSON.stringify(Object.assign({}, estado, { seq: novo.seq }))) return { ok: false, motivo: 'sem_mudanca' };
      estado = novo;
      gravar();
      const ids = (l) => l.map((e) => e.id);
      const mudou = {
        criados: lista().filter((e) => !ids(antes).includes(e.id)).map((e) => e.nome),
        removidos: antes.filter((e) => !ids(lista()).includes(e.id)).map((e) => e.nome),
        alterados: lista().filter((e) => { const a = antes.find((x) => x.id === e.id); return a && !igual(a, e); }).map((e) => e.nome),
      };
      emitir('salvos');
      return { ok: true, mudou };
    }

    // Volta tudo ao de fábrica.
    function restaurar() {
      if (!Object.keys(estado.alterados).length && !estado.criados.length && !estado.removidos.length) return { ok: false, motivo: 'sem_mudanca' };
      estado = vazio();
      gravar();
      emitir('restaurados');
      return { ok: true };
    }
    const mudado = () => !!(Object.keys(estado.alterados).length || estado.criados.length || estado.removidos.length);

    return {
      lista, buscar, doArea, daMeta, semEixo, validar, salvarTodos, restaurar, mudado,
      recarregar() { ler(); emitir('recarga'); },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
  };

  // Resumo de um eixo a partir dos compromissos dele (já calculados por GC.metasGoverno.lista() e já separados por
  // eixo: GC.eixosComResumo faz isso). Concluído vale 100 no feito e no esperado. A cor segue os limites do
  // compromisso (pontos atrás do esperado). areas: as pastas que têm compromisso no eixo. dinheiro: o pago contra a
  // dotação atual dessas pastas (o "executado" do orçamento, que não é o esperado do compromisso).
  GC.resumoEixo = function (eixo, doEixo) {
    const L = GC.LIMITES_META_GOVERNO || { criticoPp: 40, atencaoPp: 15 };
    doEixo = doEixo || [];
    const n = doEixo.length;
    const media = (f) => (n ? Math.round(doEixo.reduce((s, m) => s + f(m), 0) / n) : 0);
    const feitoPct = media((m) => (m.status === 'concluida' ? 100 : m.progressoPct));
    const esperadoPct = media((m) => (m.status === 'concluida' ? 100 : m.esperadoPct));
    const atrasoPp = Math.max(0, esperadoPct - feitoPct);
    const porStatus = { critico: 0, atencao: 0, em_dia: 0, concluida: 0 };
    doEixo.forEach((m) => { porStatus[m.status] = (porStatus[m.status] || 0) + 1; });
    const status = !n ? null : porStatus.concluida === n ? 'concluida'
      : atrasoPp > L.criticoPp ? 'critico' : atrasoPp > L.atencaoPp ? 'atencao' : 'em_dia';
    const areas = [...new Set(doEixo.map((m) => m.area))];
    let dinheiro = null;
    if (GC.orcamento && GC.orcamento.execucao && areas.length) {
      try {
        const c = GC.orcamento.execucao({ areas }).cidade;
        if (c) dinheiro = { pagoMi: c.pagoMi, dotacaoMi: c.dotacaoAtualMi, pagoPct: c.pagoPct };
      } catch (e) { dinheiro = null; }
    }
    return { id: eixo.id, nome: eixo.nome, total: n, feitoPct, esperadoPct, atrasoPp, status, porStatus, metas: doEixo, areas, dinheiro };
  };

  // Eixos com o resumo, na ordem do registro, mais "Outros compromissos" quando algum compromisso não tem eixo.
  // Os números do eixo são sempre do plano inteiro (a lista `metas` que chega). Com `areas` (o recorte de uma
  // secretaria), só entram os eixos em que ela tem compromisso, e cada um ganha `daPasta`: o resumo só dos
  // compromissos dela naquele eixo.
  GC.eixosComResumo = function (metas, { areas = null } = {}) {
    const reg = GC.eixosGoverno;
    if (!reg) return [];
    const eixos = reg.lista();
    const grupos = new Map(eixos.map((e) => [e.id, []]));
    const fora = [];
    (metas || []).forEach((m) => { const e = reg.daMeta(m, eixos); if (e) grupos.get(e.id).push(m); else fora.push(m); });
    const todos = eixos.map((e) => ({ e, l: grupos.get(e.id) }));
    if (fora.length) todos.push({ e: Object.assign({}, GC.EIXO_SEM, { areas: [...new Set(fora.map((m) => m.area))] }), l: fora });
    return todos
      .filter(({ l }) => l.length && (!areas || l.some((m) => areas.includes(m.area))))
      .map(({ e, l }) => {
        const r = Object.assign({ eixo: e }, GC.resumoEixo(e, l));
        if (areas) r.daPasta = GC.resumoEixo(e, l.filter((m) => areas.includes(m.area)));
        return r;
      });
  };

  const local = (() => { try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch (e) { return null; } })();
  GC.CHAVE_EIXOS = `gc.eixosGoverno.${GC.cidade ? GC.cidade.id : 'media'}`;
  GC.eixosGoverno = GC.criarEixosGoverno(local ? {
    armazenamento: {
      ler() { try { return JSON.parse(local.getItem(GC.CHAVE_EIXOS)); } catch (e) { return null; } },
      gravar(o) { try { local.setItem(GC.CHAVE_EIXOS, JSON.stringify(o)); } catch (e) { /* sem armazenamento */ } },
    },
  } : {});
  if (local && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', (e) => { if (e.key === GC.CHAVE_EIXOS) GC.eixosGoverno.recarregar(); });
  }
})(window.GC = window.GC || {});
