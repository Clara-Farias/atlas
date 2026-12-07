(function (GC) {
  // Ordens com custo: as demandas que levam "Gera gasto?" (t.custo, js/tarefas.js). Só leitura sobre o registro das
  // demandas; nada é guardado aqui. Spec: docs/specs/2026-12-01-vila-dourada-despesa-de-exercicios-anteriores-design.md.
  // A ordem que alguém mandou fazer e que está em execução ou feita, sem empenho, vira despesa de exercícios
  // anteriores em 1º/01 se ninguém empenhar antes. É o caso que o cliente pediu (01/12): o prefeito manda consertar e
  // não havia orçamento por trás.
  // Fase 1: só as demandas. Priorizar, determinar ajuda e as demandas da sala de crise entram na fase 2.
  const r2 = (n) => Math.round(n * 100) / 100;
  const nomeArea = (id) => (((GC.data && GC.data.areas) || []).find((a) => a.id === id) || { nome: id }).nome;

  // { ref, area, programa, programaNome, valorMi, semOrcamento, ordemDe, ordemDeNome, ordemEm, texto, situacao, executada, empenhado }
  function lista({ area = null, areas = null } = {}) {
    const reg = GC.tarefas;
    if (!reg || !reg.lista) return [];
    const recorte = areas || (area ? [area] : null);
    return reg.lista().filter((t) => t.custo && t.status !== 'cancelada' && (!recorte || recorte.includes(t.area))).map((t) => {
      const prog = GC.orcamento && GC.orcamento.programa ? GC.orcamento.programa(t.custo.programa) : null;
      return {
        ref: { tipo: 'tarefa', id: t.id }, area: t.area, areaNome: nomeArea(t.area), programa: t.custo.programa, programaNome: prog ? prog.nome : t.custo.programa,
        valorMi: r2(t.custo.valorMi), semOrcamento: !!t.custo.semOrcamento, ordemDe: t.criadaPor ? t.criadaPor.id : null,
        ordemDeNome: t.criadaPor ? t.criadaPor.nome : '', ordemEm: t.criadaEm, texto: t.texto, situacao: t.status,
        executada: t.status === 'feita', emExecucao: t.status === 'fazendo' || t.status === 'feita', empenhado: !!t.custo.empenhado,
      };
    }).sort((a, b) => (b.semOrcamento - a.semOrcamento) || (b.valorMi - a.valorMi));
  }

  // Em execução ou feitas, sem empenho: o que vira DEA no ano que vem. Ordem a fazer ainda não gastou nada.
  const riscoDea = (opcoes = {}) => lista(opcoes).filter((o) => o.emExecucao && !o.empenhado);

  // Por pasta, para o sinal da Maia: { area: { n, valorMi, semOrcamento } }.
  function porPasta(opcoes = {}) {
    const o = {};
    riscoDea(opcoes).forEach((x) => {
      const p = o[x.area] || (o[x.area] = { area: x.area, n: 0, valorMi: 0, semOrcamento: 0, ordens: [] });
      p.n += 1;
      p.valorMi = r2(p.valorMi + x.valorMi);
      if (x.semOrcamento) p.semOrcamento += 1;
      p.ordens.push(x);
    });
    return Object.values(o).sort((a, b) => b.valorMi - a.valorMi);
  }

  GC.ordensCusto = { lista, riscoDea, porPasta };
})(window.GC = window.GC || {});
