(function (GC) {
  // Ações de contratos e orçamento no painel (fase 2 da spec docs/specs/2026-11-18-vila-dourada-contratos-e-orcamento-design.md):
  // encaminhar o vencimento (js/contratos-registro.js) e pedir, propor, conferir, decidir e cancelar remanejamento
  // (js/orcamento-registro.js). Cada gesto confere a permissão (GC.podeNoContrato / GC.podeNoOrcamento, js/perfil.js),
  // pede confirmação quando é crítico (GC.ACOES_CRITICAS em js/desfazer.js: encerrar contrato e decidir remanejamento),
  // passa pelo "Desfazer" (app.comDesfazer) e audita (contrato_*, orcamento_*, com ref para abrir a ficha).
  // Montado por js/app/telas.js, que entrega o app, o auditar e quem redesenha as telas depois.
  const mi = (n) => `R$ ${Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`;
  const nomeP = (id) => (id === 'reserva' || !id ? 'Reserva de contingência' : ((GC.orcamento && GC.orcamento.programa(id)) || { nome: id }).nome);
  const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

  GC.ERROS_FINANCAS = {
    permissao: 'Você não tem permissão para isso.', confirmar: 'Confirme na janela que abriu.', nao_encontrado: 'Não encontrei este item. Recarregue a tela.',
    obra: 'Contrato de obra pede aditivo de prazo, não encaminhamento.', encerrado: 'Este contrato já está encerrado.', cedo: 'O vencimento só pede decisão a 90 dias do fim da vigência.',
    saida: 'Escolha uma das quatro saídas.', vigencia_maxima: 'Prorrogar não cabe: passa da vigência máxima da lei. Escolha outra saída.',
    data: 'Diga quando o novo contrato deve começar (de hoje em diante).', obs: 'Escreva o porquê em poucas palavras.', igual: 'Esta decisão já está registrada.',
    destino: 'Escolha o programa que recebe.', origem: 'Escolha de onde sai o dinheiro.', mesmo: 'A origem e o destino precisam ser diferentes.',
    valor: 'Diga um valor maior que zero.', motivo: 'Conte o motivo em poucas palavras.', outra_pasta: 'A secretaria remaneja dentro da própria pasta ou da reserva.',
    repetido: 'Já há um pedido aberto com a mesma origem e o mesmo destino.', disponivel: 'A origem não tem tanto disponível (o resto já está empenhado).',
    piso: 'Recusado: a projeção do piso legal cairia abaixo do mínimo.', estado: 'Este pedido já andou: recarregue a tela.',
    quatro_olhos: 'Quem pediu não confere, e quem conferiu não decide: fica com outro gestor.', sentido: 'Escolha favorável ou contrário.',
    nota: 'Escreva o parecer em poucas palavras.', decisao: 'Escolha aprovar, aprovar em parte ou negar.', justificativa: 'Escreva a justificativa da decisão.',
    valor_parcial: 'Na aprovação em parte, o valor fica entre zero e o pedido.', so_quem_pediu: 'Só quem pediu pode cancelar.',
  };
  // A frase do erro, com os números quando o registro os devolve (disponível, piso).
  GC.erroFinancas = (r) => {
    if (!r || r.ok) return '';
    if (r.motivo === 'disponivel' && r.disponivelMi != null) return `A origem tem só ${mi(r.disponivelMi)} disponíveis (o resto já está empenhado).`;
    if (r.motivo === 'piso' && r.projetadoPct != null) return `Recusado: a projeção do piso da ${r.limite === 'educacao' ? 'Educação' : 'Saúde'} cairia para ${String(r.projetadoPct).replace('.', ',')}%, abaixo do mínimo de ${r.minimoPct}%.`;
    return GC.ERROS_FINANCAS[r.motivo] || 'Não deu certo.';
  };

  GC.criarAcoesFinancas = function (app, { auditar = () => {}, depois = () => {} } = {}) {
    const quem = () => { const u = GC.usuarioAtual ? GC.usuarioAtual() : null; return { id: u ? u.id : null, nome: u ? u.nome : '', area: u ? u.area || null : null }; };
    const com = (fn, opcoes) => (app && app.comDesfazer ? app.comDesfazer(fn, opcoes) : fn());
    // Ação crítica: abre a janela e devolve true (a ação refaz com { confirmado: true } no "sim").
    function confirmarAntes(chave, alvo, dados, refazer) {
      if (dados.confirmado || !GC.confirmar || !GC.confirmacaoDe) return false;
      const txt = GC.confirmacaoDe(chave, alvo, dados);
      if (!txt) return false;
      GC.confirmar(Object.assign({ focoCancelar: true }, txt)).then((sim) => { if (sim) depois(refazer(Object.assign({}, dados, { confirmado: true }))); });
      return true;
    }

    function agirNoContrato(acao, id, dados = {}) {
      const c = GC.contratos ? GC.contratos.buscar(id) : null;
      if (!c || !GC.registroContratos) return { ok: false, motivo: 'nao_encontrado' };
      if (!GC.podeNoContrato(acao, c)) return { ok: false, motivo: 'permissao' };
      // O que falta (o porquê de encerrar, a data, a vigência) aparece antes da janela de confirmar.
      if (!dados.confirmado && GC.registroContratos.validarEncaminhar) {
        const v = GC.registroContratos.validarEncaminhar(id, dados);
        if (!v.ok) return v;
      }
      if (confirmarAntes('contrato.encaminhar', c, dados, (d) => agirNoContrato(acao, id, d))) return { ok: false, motivo: 'confirmar' };
      const q = quem();
      const s = GC.SAIDAS_CONTRATO[dados.saida];
      return com(() => {
        const r = GC.registroContratos.encaminhar(id, { saida: dados.saida, previsto: dados.previsto, obs: dados.obs, quem: q.id, quemNome: q.nome });
        if (r.ok) {
          const ev = r.evento;
          auditar('contrato_encaminhar', { alvo: c.objeto, areaAlvo: c.area, detalhe: [s.nome, ev.previsto ? `novo contrato em ${dataBr(ev.previsto)}` : '', ev.obs].filter(Boolean).join(' · '), ref: { tipo: 'contrato', id } });
        }
        return r;
      }, { rotulo: `${s ? s.nome : 'Decisão'}: ${c.objeto}` });
    }

    // acao: 'pedir' | 'propor' (id null; dados: { de, para, valorMi, motivo, ligacao }) | 'conferir' (dados: { sentido, nota })
    // | 'decidir' (dados: { decisao, valorAprovadoMi, justificativa }) | 'cancelar'.
    function agirNoOrcamento(acao, id, dados = {}) {
      const reg = GC.registroOrcamento;
      if (!reg || !GC.orcamento) return { ok: false, motivo: 'nao_encontrado' };
      const q = quem();
      if (acao === 'pedir' || acao === 'propor') {
        const destino = dados.para && GC.orcamento.programa(dados.para.programa);
        if (!destino) return { ok: false, motivo: 'destino' };
        if (!GC.podeNoOrcamento(acao, { area: destino.area })) return { ok: false, motivo: 'permissao' };
        return com(() => {
          const r = reg.pedir(dados, q, { proposta: acao === 'propor' });
          if (r.ok) {
            const x = r.remanejamento;
            auditar(acao === 'propor' ? 'orcamento_propor' : 'orcamento_pedir', { alvo: `${mi(x.valorMi)}: ${nomeP(x.de.reserva ? 'reserva' : x.de.programa)} → ${nomeP(x.para.programa)}`, areaAlvo: x.area, detalhe: x.motivo, ref: { tipo: 'remanejamento', id: x.id } });
          }
          return r;
        }, { rotulo: `${acao === 'propor' ? 'Propôs' : 'Pediu'} remanejamento para ${destino.nome}` });
      }
      const x = reg.buscar(id);
      if (!x) return { ok: false, motivo: 'nao_encontrado' };
      if (!GC.podeNoOrcamento(acao, x)) return { ok: false, motivo: acao === 'decidir' && x.parecer && x.parecer.quem === q.id ? 'quatro_olhos' : acao === 'conferir' && x.pedidoPor.id === q.id ? 'quatro_olhos' : 'permissao' };
      // Decidir: o que falta (justificativa, valor da aprovação em parte, disponível, piso) aparece antes da janela de
      // confirmar, para ninguém confirmar uma decisão que o registro recusaria.
      if (acao === 'decidir' && reg.validarDecisao && !dados.confirmado) {
        const v = reg.validarDecisao(id, dados, q);
        if (!v.ok) return v;
      }
      if (acao === 'decidir' && confirmarAntes('orcamento.decidir', x, dados, (d) => agirNoOrcamento(acao, id, d))) return { ok: false, motivo: 'confirmar' };
      const resumo = `${mi(x.valorMi)} para ${nomeP(x.para.programa)}`;
      return com(() => {
        let r;
        if (acao === 'conferir') r = reg.conferir(id, dados, q);
        else if (acao === 'decidir') r = reg.decidir(id, dados, q);
        else if (acao === 'cancelar') r = reg.cancelar(id, q);
        else return { ok: false, motivo: 'estado' };
        if (r.ok) {
          const y = r.remanejamento;
          const detalhe = acao === 'conferir' ? `${y.parecer.sentido === 'favoravel' ? 'Favorável' : 'Contrário'}: ${y.parecer.nota}`
            : acao === 'decidir' ? `${GC.STATUS_REMANEJAMENTO[y.status]}${y.valorAprovadoMi ? ` · ${mi(y.valorAprovadoMi)}` : ''}${y.justificativa ? ` · ${y.justificativa}` : ''}` : '';
          auditar(`orcamento_${acao}`, { alvo: resumo, areaAlvo: y.area, detalhe, ref: { tipo: 'remanejamento', id } });
        }
        return r;
      }, { rotulo: `${acao === 'conferir' ? 'Parecer' : acao === 'decidir' ? 'Decisão' : 'Cancelou'}: ${resumo}` });
    }

    // Despesa de exercícios anteriores (js/dea-registro.js; spec 2026-12-01, fase 2). acao: 'abrir' (id null; dados:
    // { credor, competencia, valorMi, area, programa, motivo, descricao, contratoId }) | 'documento' (dados: { doc }) |
    // 'atestar' | 'reenviar' | 'cancelar' | 'conferir' (dados: { parecer, nota }) | 'devolver' | 'negar' (dados: { nota })
    // | 'reconhecer' (dados: { valorMi, nota }) | 'empenhar'. Reconhecer e negar pedem confirmação.
    const NOME_ACAO_DEA = { abrir: 'Abriu', documento: 'Juntou documento', atestar: 'Atestou', reenviar: 'Mandou de novo', cancelar: 'Cancelou', conferir: 'Parecer', devolver: 'Devolveu', negar: 'Negou', reconhecer: 'Reconheceu', empenhar: 'Empenhou' };
    function agirNaDea(acao, id, dados = {}) {
      const reg = GC.registroDEA;
      if (!reg) return { ok: false, motivo: 'nao_encontrado' };
      const q = quem();
      if (acao === 'abrir') {
        if (!GC.podeNaDEA('abrir', { area: dados.area })) return { ok: false, motivo: 'permissao' };
        return com(() => {
          const r = reg.abrir(dados, q);
          if (r.ok) auditar('dea_abrir', { alvo: `${mi(r.processo.valorMi)} a ${r.processo.credor}`, areaAlvo: r.processo.area, detalhe: `${GC.MOTIVOS_DEA[r.processo.motivo].nome} · competência ${r.processo.competencia}`, ref: { tipo: 'dea', id: r.processo.id } });
          return r;
        }, { rotulo: `Abriu processo de DEA: ${dados.credor || ''}` });
      }
      const p = reg.buscar(id);
      if (!p) return { ok: false, motivo: 'nao_encontrado' };
      const chave = acao === 'documento' && dados.doc === 'atesto' ? 'atestar' : acao;
      if (!GC.podeNaDEA(chave, p)) {
        const daOrdem = q.id && p.origem && p.origem.ordemDe === q.id;
        return { ok: false, motivo: daOrdem && ['conferir', 'reconhecer', 'devolver', 'negar'].includes(acao) ? 'propria_ordem' : 'permissao' };
      }
      if (acao === 'negar' && !String(dados.nota || '').trim()) return { ok: false, motivo: 'nota' };
      if ((acao === 'reconhecer' || acao === 'negar') && confirmarAntes(`dea.${acao}`, p, dados, (d) => agirNaDea(acao, id, d))) return { ok: false, motivo: 'confirmar' };
      const resumo = `${mi(p.valorMi)} a ${p.credor}`;
      return com(() => {
        let r;
        if (acao === 'documento') r = reg.marcarDocumento(id, dados.doc, q);
        else if (acao === 'atestar') r = reg.atestar(id, q);
        else if (acao === 'reenviar') r = reg.reenviar(id, q);
        else if (acao === 'cancelar') r = reg.cancelar(id, q);
        else if (acao === 'conferir') r = reg.conferir(id, dados, q);
        else if (acao === 'devolver') r = reg.devolver(id, dados.nota, q);
        else if (acao === 'negar') r = reg.negar(id, dados.nota, q);
        else if (acao === 'reconhecer') r = reg.reconhecer(id, dados, q);
        else if (acao === 'empenhar') r = reg.empenhar(id, q);
        else return { ok: false, motivo: 'estado' };
        if (r.ok) {
          const y = r.processo;
          const detalhe = acao === 'conferir' ? `${y.parecer.sentido === 'favoravel' ? 'Favorável' : 'Contrário'}: ${y.parecer.nota}`
            : acao === 'reconhecer' ? mi(y.valorReconhecidoMi) : acao === 'devolver' ? y.devolucao.nota : acao === 'negar' ? y.justificativa
              : acao === 'documento' || acao === 'atestar' ? GC.DOCUMENTOS_DEA[acao === 'atestar' ? 'atesto' : dados.doc] : '';
          auditar(`dea_${acao === 'atestar' ? 'documento' : acao}`, { alvo: resumo, areaAlvo: y.area, detalhe, ref: { tipo: 'dea', id } });
        }
        return r;
      }, { rotulo: `${NOME_ACAO_DEA[acao] || 'DEA'}: ${resumo}` });
    }

    // Ordem com custo (js/tarefas.js): marcar o gasto como empenhado tira a ordem do risco de virar DEA.
    function agirNaOrdem(acao, tarefaId) {
      const reg = GC.tarefas;
      const t = reg && reg.buscar ? reg.buscar(tarefaId) : null;
      if (!t || !t.custo) return { ok: false, motivo: 'nao_encontrado' };
      if (acao !== 'empenhar') return { ok: false, motivo: 'estado' };
      if (!GC.podeNaDEA('custo', t)) return { ok: false, motivo: 'permissao' };
      const q = quem();
      return com(() => {
        const r = reg.marcarEmpenhada(tarefaId, q);
        if (r.ok) auditar('ordem_empenhada', { alvo: t.texto, areaAlvo: t.area, detalhe: mi(t.custo.valorMi), ref: { tipo: 'tarefa', id: tarefaId } });
        return r;
      }, { rotulo: `Empenhou: ${t.texto}` });
    }

    return { agirNoContrato, agirNoOrcamento, agirNaDea, agirNaOrdem };
  };

  // A frase do erro da DEA: os textos do registro (GC.ERROS_DEA), com o disponível quando ele vem.
  GC.erroDea = (r) => {
    if (!r || r.ok) return '';
    if (r.motivo === 'disponivel' && r.disponivelMi != null) return `O programa tem só ${mi(r.disponivelMi)} disponíveis. Peça remanejamento antes de reconhecer.`;
    if (r.motivo === 'confirmar' || r.motivo === 'permissao') return GC.ERROS_FINANCAS[r.motivo];
    return (GC.ERROS_DEA && GC.ERROS_DEA[r.motivo]) || GC.ERROS_FINANCAS[r.motivo] || 'Não deu certo.';
  };
})(window.GC = window.GC || {});
