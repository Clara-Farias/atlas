(function (GC) {
  // Votação de prioridades e consulta pública (fase 3 da spec docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md).
  // Registro compartilhado entre o portal e o painel (gc.participacao.<cidade>, abas pelo evento storage). Os ciclos
  // de fábrica vêm de js/data-participacao.js; o registro guarda os criados pelo gestor geral, os encerrados antes
  // da hora, os votos e os comentários.
  // Regras: uma conta, um voto por ciclo (vale a conta deste aparelho; num sistema real o voto pediria a conta
  // verificada: isto não resiste a fraude); ciclo fora do prazo ou encerrado não aceita voto; o resultado é só
  // contagem e percentual; o comentário vai para a secretaria sem o contaId. Só lógica, sem DOM.

  const falha = (motivo) => ({ ok: false, motivo });
  const texto = (t) => String(t == null ? '' : t).trim();
  const hojeIso = () => (GC.relogio && GC.relogio.hoje) || new Date().toISOString().slice(0, 10);
  const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);

  GC.criarParticipacao = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), chave = 'gc.participacao', hoje = hojeIso } = {}) {
    const memoria = {};
    const A = armazenamento || { ler: (k) => memoria[k], gravar: (k, v) => { memoria[k] = JSON.parse(JSON.stringify(v)); } };
    const ouvintes = new Set();
    const emitir = (tipo, x) => ouvintes.forEach((fn) => fn({ tipo, item: x }));
    const ler = () => { const v = A.ler(chave); return v && Array.isArray(v.votos) ? v : { criados: [], encerrados: {}, votos: [], comentarios: [], seq: 0 }; };
    const gravar = (s, tipo, x) => { A.gravar(chave, s); emitir(tipo, x); };

    function situacao(c, s = ler()) {
      if (s.encerrados[c.id] || hoje() > c.fechaEm) return 'encerrado';
      if (hoje() < c.abreEm) return 'em_breve';
      return 'aberto';
    }
    const comSituacao = (c, s) => Object.assign({}, c, { situacao: situacao(c, s), encerradoEm: s.encerrados[c.id] || null });

    const api = {
      ciclos({ bairroId, situacao: sit } = {}) {
        const s = ler();
        return [...(GC.PARTICIPACAO_FABRICA || []), ...s.criados].map((c) => comSituacao(c, s))
          .filter((c) => (bairroId === undefined || !c.bairroId || c.bairroId === bairroId) && (!sit || c.situacao === sit))
          .sort((a, b) => (a.situacao === 'aberto' ? 0 : 1) - (b.situacao === 'aberto' ? 0 : 1) || a.fechaEm.localeCompare(b.fechaEm));
      },
      ciclo(id) { const s = ler(); const c = [...(GC.PARTICIPACAO_FABRICA || []), ...s.criados].find((x) => x.id === id); return c ? comSituacao(c, s) : null; },
      jaVotou: (cicloId, contaId) => !!contaId && ler().votos.some((v) => v.cicloId === cicloId && v.contaId === contaId),
      // Voto: { contaId, escolhas (prioridades), respostas: { perguntaId: índice } (consulta), comentario }.
      votar(cicloId, { contaId, escolhas = [], respostas = {}, comentario = '' } = {}) {
        const c = api.ciclo(cicloId);
        if (!c) return falha('ciclo');
        if (c.situacao !== 'aberto') return falha('fechado');
        if (!contaId) return falha('conta');
        if (api.jaVotou(cicloId, contaId)) return falha('ja_votou');
        const voto = { cicloId, contaId, em: agora() };
        if (c.tipo === 'prioridades') {
          const lista = [...new Set(escolhas)];
          if (!lista.length) return falha('escolha');
          if (lista.length > (c.maxEscolhas || 3)) return falha('escolhas_demais');
          if (!lista.every((id) => c.opcoes.some((o) => o.id === id))) return falha('escolha');
          voto.escolhas = lista;
        } else {
          const r = {};
          for (const p of c.perguntas) {
            const i = Number(respostas[p.id]);
            if (!Number.isInteger(i) || i < 0 || i >= p.alternativas.length) return falha('resposta');
            r[p.id] = i;
          }
          voto.respostas = r;
        }
        const com = texto(comentario).slice(0, GC.MAX_COMENTARIO_PARTICIPACAO);
        const s = ler();
        s.votos.push(voto);
        // O comentário fica separado e sem a conta: a secretaria lê o texto, nunca quem escreveu.
        if (com) s.comentarios.push({ cicloId, texto: com, em: agora() });
        gravar(s, 'voto', { cicloId });
        return { ok: true };
      },
      // Só contagens e percentuais (a base de fábrica mais os votos do registro).
      resultado(cicloId) {
        const c = api.ciclo(cicloId);
        if (!c) return null;
        const votos = ler().votos.filter((v) => v.cicloId === cicloId);
        if (c.tipo === 'prioridades') {
          const opcoes = c.opcoes.map((o) => ({ id: o.id, titulo: o.titulo, area: o.area, estimativaMi: o.estimativaMi, votos: (o.base || 0) + votos.filter((v) => (v.escolhas || []).includes(o.id)).length }));
          const totalVotos = opcoes.reduce((n, o) => n + o.votos, 0);
          opcoes.forEach((o) => { o.pct = pct(o.votos, totalVotos); });
          opcoes.sort((a, b) => b.votos - a.votos);
          // Pessoas: os votos de fábrica contam como pessoas que escolheram em média 2 propostas.
          const pessoas = Math.round(c.opcoes.reduce((n, o) => n + (o.base || 0), 0) / 2) + votos.length;
          return { cicloId, tipo: c.tipo, pessoas, totalVotos, opcoes, lider: opcoes[0] || null };
        }
        const perguntas = c.perguntas.map((p) => {
          const alt = p.alternativas.map((t, i) => ({ texto: t, votos: ((p.base || [])[i] || 0) + votos.filter((v) => v.respostas && v.respostas[p.id] === i).length }));
          const total = alt.reduce((n, a) => n + a.votos, 0);
          alt.forEach((a) => { a.pct = pct(a.votos, total); });
          return { id: p.id, texto: p.texto, total, alternativas: alt };
        });
        return { cicloId, tipo: c.tipo, pessoas: perguntas.length ? perguntas[0].total : 0, perguntas, lider: null };
      },
      // Frase pública do resultado ("312 pessoas · Iluminação nova liderando com 41%").
      frase(cicloId) {
        const r = api.resultado(cicloId);
        if (!r) return '';
        const n = `${r.pessoas.toLocaleString('pt-BR')} ${r.pessoas === 1 ? 'pessoa' : 'pessoas'}`;
        if (r.lider) return `${n} · ${r.lider.titulo} na frente, com ${r.lider.pct}% dos votos`;
        const p = r.perguntas[0];
        const top = p ? p.alternativas.slice().sort((a, b) => b.votos - a.votos)[0] : null;
        return top ? `${n} · "${top.texto}" com ${top.pct}%` : n;
      },
      comentarios: (cicloId) => ler().comentarios.filter((x) => x.cicloId === cicloId).map((x) => ({ texto: x.texto, em: x.em })).sort((a, b) => b.em - a.em),
      // Gestor geral (painel): cria e encerra. dados: { tipo, titulo, texto, bairroId, area, fechaEm, opcoes: [títulos] | perguntas: [{ texto, alternativas }] }.
      criar(dados = {}) {
        if (!GC.TIPOS_PARTICIPACAO[dados.tipo]) return falha('tipo');
        const titulo = texto(dados.titulo).slice(0, 80);
        if (titulo.length < 4) return falha('titulo');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.fechaEm || '') || dados.fechaEm < hoje()) return falha('prazo');
        if (dados.bairroId && !GC.data.bairros.some((b) => b.id === dados.bairroId)) return falha('bairro');
        const s = ler();
        s.seq += 1;
        const c = { id: `part-${s.seq}-${agora().toString(36)}`, tipo: dados.tipo, titulo, texto: texto(dados.texto).slice(0, 400), bairroId: dados.bairroId || null,
          area: dados.area || null, abreEm: hoje(), fechaEm: dados.fechaEm, criado: true };
        if (dados.tipo === 'prioridades') {
          const ops = (dados.opcoes || []).map(texto).filter(Boolean).slice(0, 8);
          if (ops.length < 2) return falha('opcoes');
          c.maxEscolhas = Math.min(3, ops.length - 1) || 1;
          c.opcoes = ops.map((t, i) => ({ id: `op${i + 1}`, titulo: t.slice(0, 80), area: null, estimativaMi: null, base: 0 }));
        } else {
          const ps = (dados.perguntas || []).map((p) => ({ texto: texto(p.texto), alternativas: (p.alternativas || []).map(texto).filter(Boolean) })).filter((p) => p.texto && p.alternativas.length >= 2);
          if (!ps.length) return falha('perguntas');
          c.perguntas = ps.slice(0, 5).map((p, i) => ({ id: `p${i + 1}`, texto: p.texto.slice(0, 160), alternativas: p.alternativas.slice(0, 6), base: [] }));
        }
        s.criados.push(c);
        gravar(s, 'criado', c);
        return { ok: true, ciclo: c };
      },
      encerrar(id) {
        const c = api.ciclo(id);
        if (!c) return falha('ciclo');
        if (c.situacao === 'encerrado') return falha('fechado');
        const s = ler();
        s.encerrados[id] = agora();
        gravar(s, 'encerrado', c);
        return { ok: true, ciclo: api.ciclo(id) };
      },
      // "Apagar meus dados": o voto continua no total, sem a conta.
      tirarConta(contaId) {
        if (!contaId) return 0;
        const s = ler();
        const dela = s.votos.filter((v) => v.contaId === contaId);
        dela.forEach((v) => { v.contaId = null; });
        if (dela.length) gravar(s, 'recarga', null);
        return dela.length;
      },
      recarregar() { emitir('recarga', null); },
      assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
    return api;
  };

  if (typeof window !== 'undefined' && window.localStorage) {
    const chave = `gc.participacao.${GC.cidade ? GC.cidade.id : 'media'}`;
    GC.CHAVE_PARTICIPACAO = chave;
    GC.participacao = GC.criarParticipacao({
      chave,
      armazenamento: {
        ler(k) { try { return JSON.parse(window.localStorage.getItem(k)); } catch (e) { return null; } },
        gravar(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* cheio: vale só nesta aba */ } },
      },
    });
  } else GC.participacao = GC.criarParticipacao();
})(window.GC = window.GC || {});
