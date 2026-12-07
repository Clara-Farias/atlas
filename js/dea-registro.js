(function (GC) {
  // Registro dos processos de DEA (despesa de exercícios anteriores). Spec:
  // docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md.
  // Mesmo molde de js/orcamento-registro.js: a secretaria abre (pendente), o controle interno confere (conferido), o
  // ordenador da pasta reconhece (reconhecido) e o empenho fecha (empenhado). Quatro olhos: quem abriu não confere,
  // quem conferiu não reconhece, e quem deu a ordem que gerou a despesa (origem.ordemDe) não confere nem reconhece.
  // A única recusa dura é a prescrição (5 anos); o reconhecimento confere o disponível do programa que paga.
  // Reconhecido e empenhado entram no empenhado do programa (porPrograma, que GC.orcamento.execucao lê).
  // Só lógica, sem DOM; localStorage em gc.dea.<cidade> (sem armazenamento, memória), abas pelo evento storage.
  // Quem pode fica fora daqui (fase 2: GC.podeNaDEA); este arquivo confere só as regras do objeto.
  const texto = (t, max = 400) => String(t == null ? '' : t).trim().slice(0, max);
  const r2 = (n) => Math.round(n * 100) / 100;
  const falha = (motivo, extra = {}) => Object.assign({ ok: false, motivo }, extra);
  const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
  // Contam no orçamento de agora: reservado (reconhecido) e empenhado.
  const NO_ORCAMENTO = ['reconhecido', 'empenhado'];

  GC.ERROS_DEA = {
    credor: 'Diga a quem a Prefeitura deve.',
    competencia: 'Diga o mês do serviço (de um ano que já fechou).',
    prescrita: 'A competência tem mais de 5 anos: a dívida prescreveu.',
    valor: 'Diga o valor devido.',
    programa: 'Escolha o programa que paga.',
    motivo: 'Escolha o motivo.',
    contrato: 'Esse contrato não é desta secretaria.',
    estado: 'Esse processo já mudou. Atualize a tela.',
    mesma_pessoa: 'Quem abriu o processo não pode dar o parecer, e quem deu o parecer não pode reconhecer.',
    propria_ordem: 'Quem deu a ordem que gerou a despesa não confere nem reconhece a dívida.',
    documentos: 'Faltam documentos para o parecer favorável.',
    disponivel: 'O programa não tem disponível para isso. Peça remanejamento antes.',
    nota: 'Escreva o porquê.',
    nao_encontrado: 'Processo não encontrado.',
  };

  GC.criarRegistroDEA = function ({ armazenamento, agora = () => (GC.agora ? GC.agora() : Date.now()), hoje = () => (GC.relogio ? GC.relogio.hoje : '2026-11-05'), chave = 'gc.dea', exemplos = null } = {}) {
    const memoria = {};
    const A = armazenamento || { ler: (k) => memoria[k], gravar: (k, v) => { memoria[k] = JSON.parse(JSON.stringify(v)); } };
    const ler = () => {
      const v = A.ler(chave);
      if (v && Array.isArray(v.lista)) return v;
      const novo = { seq: 0, lista: exemplos ? exemplos() : [] };
      if (novo.lista.length) A.gravar(chave, novo);
      return novo;
    };
    let estado = ler();
    const ouvintes = new Set();
    const emitir = (tipo, p) => ouvintes.forEach((fn) => fn({ tipo, processo: p }));
    const alinhar = () => { if (GC.orcamento && GC.orcamento.alinhar) GC.orcamento.alinhar(); };
    const gravar = () => A.gravar(chave, estado);
    const nota = (p, quem, t) => p.historico.push({ t: agora(), quem: (quem && quem.nome) || '', texto: t });

    const lista = () => estado.lista.slice();
    const buscar = (id) => estado.lista.find((p) => p.id === id) || null;

    // Programa (ou unidade sem programa, como a Administração) da execução de agora.
    const alvoOrcamento = (id) => {
      if (!GC.orcamento || !GC.orcamento.execucao) return null;
      const ex = GC.orcamento.execucao();
      return ex.programas.find((x) => x.id === id) || ex.areas.find((a) => !a.pasta && a.id === id) || null;
    };

    // Prescrição: competência de um ano que já fechou e com até 5 anos.
    function conferirCompetencia(comp) {
      if (!MES.test(comp || '')) return falha('competencia');
      const h = hoje();
      if (comp.slice(0, 4) >= h.slice(0, 4)) return falha('competencia');
      const limite = `${+h.slice(0, 4) - GC.PRESCRICAO_DEA_ANOS}${h.slice(4, 7)}`;
      if (comp < limite) return falha('prescrita');
      return null;
    }

    // d: { credor, competencia, valorMi, area, programa, motivo, descricao, contratoId?, origem? }
    function abrir(d = {}, quem = {}) {
      estado = ler();
      const credor = texto(d.credor, 120);
      if (!credor) return falha('credor');
      const c = conferirCompetencia(d.competencia);
      if (c) return c;
      const valorMi = r2(Number(d.valorMi));
      if (!(valorMi > 0)) return falha('valor');
      if (!GC.MOTIVOS_DEA[d.motivo]) return falha('motivo');
      const prog = alvoOrcamento(d.programa);
      if (!prog || (d.area && prog.area !== d.area)) return falha('programa');
      if (d.contratoId) {
        const ct = GC.contratos ? GC.contratos.buscar(d.contratoId) : null;
        if (!ct || (ct.area || 'administracao') !== prog.area) return falha('contrato');
      }
      const o = d.origem || {};
      const origem = o.tipo === 'ordem'
        ? { tipo: 'ordem', ref: o.ref || null, ordemDe: o.ordemDe || null, ordemEm: o.ordemEm || null }
        : { tipo: d.contratoId ? 'contrato' : 'avulsa' };
      const p = {
        id: `dea-u${++estado.seq}-${agora().toString(36)}`, credor, competencia: d.competencia, valorMi, area: prog.area, programa: prog.id,
        contratoId: d.contratoId || null, origem, motivo: d.motivo, descricao: texto(d.descricao, 600),
        documentos: { atesto: { feito: false }, nota: { feito: false }, dotacaoOrigem: { feito: false } },
        status: 'pendente', abertoPor: { id: quem.id || null, nome: quem.nome || '' }, abertoEm: agora(), historico: [],
      };
      nota(p, quem, 'Abriu o processo');
      estado.lista.push(p);
      gravar();
      emitir('abrir', p);
      return { ok: true, processo: p };
    }

    function mudar(id, fn, evento, { orcamento = false } = {}) {
      estado = ler();
      const p = buscar(id);
      if (!p) return falha('nao_encontrado');
      const r = fn(p);
      if (r && !r.ok) return r;
      gravar();
      if (orcamento) alinhar();
      emitir(evento, p);
      return { ok: true, processo: p };
    }

    // Quem deu a ordem ou já agiu numa etapa anterior não age na seguinte.
    const daOrdem = (p, quem) => !!(quem.id && p.origem && p.origem.ordemDe === quem.id);

    const marcarDocumento = (id, doc, quem = {}) => mudar(id, (p) => {
      if (!GC.DOCUMENTOS_DEA[doc]) return falha('documentos');
      if (!['pendente', 'devolvido'].includes(p.status)) return falha('estado');
      p.documentos[doc] = { feito: true, quem: quem.nome || '', em: agora() };
      nota(p, quem, `Juntou: ${GC.DOCUMENTOS_DEA[doc].toLowerCase()}`);
      return null;
    }, 'documento');
    const atestar = (id, quem = {}) => marcarDocumento(id, 'atesto', quem);

    // A secretaria corrige e manda de novo depois de devolvido.
    const reenviar = (id, quem = {}) => mudar(id, (p) => {
      if (p.status !== 'devolvido') return falha('estado');
      p.status = 'pendente';
      nota(p, quem, 'Mandou de novo');
      return null;
    }, 'reenviar');

    // parecer: 'favoravel' | 'contrario'. Favorável pede os três documentos.
    const conferir = (id, { parecer, nota: n } = {}, quem = {}) => mudar(id, (p) => {
      if (p.status !== 'pendente') return falha('estado');
      if (quem.id && p.abertoPor && p.abertoPor.id === quem.id) return falha('mesma_pessoa');
      if (daOrdem(p, quem)) return falha('propria_ordem');
      if (!['favoravel', 'contrario'].includes(parecer)) return falha('nota');
      const t = texto(n);
      if (!t) return falha('nota');
      if (parecer === 'favoravel' && Object.keys(GC.DOCUMENTOS_DEA).some((k) => !p.documentos[k].feito)) return falha('documentos');
      p.parecer = { sentido: parecer, quem: quem.id || null, quemNome: quem.nome || '', em: agora(), nota: t };
      p.status = 'conferido';
      nota(p, quem, `Parecer ${parecer === 'favoravel' ? 'favorável' : 'contrário'}`);
      return null;
    }, 'conferir');

    const devolver = (id, n, quem = {}) => mudar(id, (p) => {
      if (!['pendente', 'conferido'].includes(p.status)) return falha('estado');
      const t = texto(n);
      if (!t) return falha('nota');
      p.status = 'devolvido';
      p.devolucao = { quem: quem.id || null, quemNome: quem.nome || '', em: agora(), nota: t };
      delete p.parecer;
      nota(p, quem, `Devolveu: ${t}`);
      return null;
    }, 'devolver');

    // Reconhecer reserva o valor no programa que paga: confere o disponível de agora.
    const reconhecer = (id, { valorMi, nota: n } = {}, quem = {}) => mudar(id, (p) => {
      if (p.status !== 'conferido') return falha('estado');
      if (quem.id && p.parecer && p.parecer.quem === quem.id) return falha('mesma_pessoa');
      if (daOrdem(p, quem)) return falha('propria_ordem');
      const v = valorMi == null ? p.valorMi : r2(Number(valorMi));
      if (!(v > 0) || v > p.valorMi) return falha('valor');
      const prog = alvoOrcamento(p.programa);
      if (!prog || v > prog.disponivelMi + 1e-9) return falha('disponivel', { disponivelMi: prog ? prog.disponivelMi : 0 });
      Object.assign(p, { status: 'reconhecido', reconhecidoPor: { id: quem.id || null, nome: quem.nome || '' }, reconhecidoEm: agora(), valorReconhecidoMi: v });
      if (texto(n)) p.notaReconhecimento = texto(n);
      nota(p, quem, v < p.valorMi ? `Reconheceu R$ ${v} mi de R$ ${p.valorMi} mi` : 'Reconheceu a dívida');
      return null;
    }, 'reconhecer', { orcamento: true });

    const empenhar = (id, quem = {}) => mudar(id, (p) => {
      if (p.status !== 'reconhecido') return falha('estado');
      Object.assign(p, { status: 'empenhado', empenhadoEm: agora() });
      nota(p, quem, 'Empenhou');
      return null;
    }, 'empenhar', { orcamento: true });

    const negar = (id, n, quem = {}) => mudar(id, (p) => {
      if (!['pendente', 'conferido'].includes(p.status)) return falha('estado');
      if (daOrdem(p, quem)) return falha('propria_ordem');
      const t = texto(n);
      if (!t) return falha('nota');
      Object.assign(p, { status: 'negado', negadoPor: { id: quem.id || null, nome: quem.nome || '' }, negadoEm: agora(), justificativa: t });
      nota(p, quem, `Negou: ${t}`);
      return null;
    }, 'negar');

    const cancelar = (id, quem = {}) => mudar(id, (p) => {
      if (!['pendente', 'devolvido'].includes(p.status)) return falha('estado');
      if (quem.id && p.abertoPor && p.abertoPor.id && p.abertoPor.id !== quem.id) return falha('mesma_pessoa');
      p.status = 'cancelado';
      nota(p, quem, 'Cancelou o processo');
      return null;
    }, 'cancelar');

    // { programa | unidade: { reservadoMi (reconhecido), empenhadoMi } } do ano: o que GC.orcamento.execucao soma.
    function porPrograma() {
      const o = {};
      estado.lista.filter((p) => NO_ORCAMENTO.includes(p.status)).forEach((p) => {
        const x = o[p.programa] || (o[p.programa] = { reservadoMi: 0, empenhadoMi: 0 });
        const v = p.valorReconhecidoMi != null ? p.valorReconhecidoMi : p.valorMi;
        if (p.status === 'empenhado') x.empenhadoMi = r2(x.empenhadoMi + v); else x.reservadoMi = r2(x.reservadoMi + v);
      });
      return o;
    }

    return {
      lista, buscar, abrir, marcarDocumento, atestar, reenviar, conferir, devolver, reconhecer, empenhar, negar, cancelar, porPrograma,
      abertos: () => estado.lista.filter((p) => GC.STATUS_DEA[p.status].aberto),
      daArea: (area) => estado.lista.filter((p) => p.area === area),
      doContrato: (id) => estado.lista.filter((p) => p.contratoId === id),
      pedeApuracao: (p) => !!(GC.MOTIVOS_DEA[p.motivo] && GC.MOTIVOS_DEA[p.motivo].pedeApuracao),
      recarregar() { estado = ler(); alinhar(); emitir('recarga', null); },
      ouvir(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
  };

  // Instância do navegador, por cidade (com os exemplos). Sem localStorage (testes), memória e sem exemplos.
  const local = (() => { try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch (e) { return null; } })();
  GC.CHAVE_DEA = `gc.dea.${GC.cidade ? GC.cidade.id : 'media'}`;
  GC.registroDEA = GC.criarRegistroDEA(local ? {
    chave: GC.CHAVE_DEA,
    exemplos: GC.exemplosDEA,
    armazenamento: {
      ler(k) { try { return JSON.parse(local.getItem(k)); } catch (e) { return null; } },
      gravar(k, v) { try { if (v == null) local.removeItem(k); else local.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
    },
  } : { chave: GC.CHAVE_DEA });
  // Abas pelo evento storage: quem ouve é js/app/telas.js (como os outros registros de finanças).
  if (GC.orcamento && GC.orcamento.alinhar && GC.data.secretarias) GC.orcamento.alinhar();
})(window.GC = window.GC || {});
