(function (GC) {
  // Participação do Portal do Cidadão, fase 3 (spec: docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md).
  // Padrão de fábrica das votações e consultas (o registro js/participacao.js guarda as criadas, as encerradas e os
  // votos). Votação de prioridades: uma por bairro grande, com as mesmas seis propostas e estimativas por bairro.
  // Consulta pública: perguntas com alternativas. `base` é a contagem que já estava lá quando a demonstração
  // começa (votos presenciais e de antes), tirada do id para dar sempre o mesmo número. Datas pela âncora.
  // Só dados, sem DOM.

  const d = (iso) => (GC.relogio ? GC.relogio.data(iso) : iso);
  const bs = (GC.data && GC.data.bairros) || [];
  const sorteio = (txt) => { let h = 2166136261; for (const c of txt) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) % 1000; };
  // Os seis bairros mais populosos de cada cidade ganham a votação de prioridades.
  const grandes = bs.slice().sort((a, b) => (b.populacao || 0) - (a.populacao || 0)).slice(0, 6);
  const PROPOSTAS = [
    ['iluminacao_praca', 'Iluminação nova na praça do bairro', 'infraestrutura', 0.8],
    ['recapeamento', 'Recapeamento da rua principal', 'infraestrutura', 2.4],
    ['academia', 'Academia ao ar livre', 'infraestrutura', 0.3],
    ['onibus', 'Mais horários de ônibus à noite', 'mobilidade', 1.1],
    ['ubs_reforma', 'Reforma da UBS', 'saude', 1.8],
    ['pontos_cobertos', 'Cobertura nos pontos de ônibus', 'mobilidade', 0.6],
  ];
  const prioridades = grandes.map((b) => ({
    id: `pri-${b.id}`, tipo: 'prioridades', titulo: `Prioridades para 2027 · ${b.nome}`,
    texto: `Escolha até 3 propostas que a Prefeitura deve fazer primeiro no bairro ${b.nome} no ano que vem. O resultado entra no planejamento do orçamento de 2027.`,
    bairroId: b.id, area: null, abreEm: d('2026-10-26'), fechaEm: d('2026-11-30'), maxEscolhas: 3,
    opcoes: PROPOSTAS.map(([id, titulo, area, mi]) => ({ id, titulo, area, estimativaMi: Math.round(mi * (0.8 + sorteio(b.id + id) / 2500) * 10) / 10,
      base: 20 + (sorteio(`${b.id}:${id}`) % 90) })),
  }));
  const consultas = [
    { id: 'cons-onibus-domingo', tipo: 'consulta', titulo: 'Ônibus aos domingos', area: 'mobilidade', bairroId: null,
      texto: 'A Secretaria de Mobilidade quer mudar a tabela de domingo. Responda duas perguntas: leva menos de um minuto.',
      abreEm: d('2026-11-02'), fechaEm: d('2026-11-07'),
      perguntas: [
        { id: 'horario', texto: 'Em que horário você mais usa ônibus no domingo?', alternativas: ['Antes das 9h', 'Das 9h às 14h', 'Das 14h às 19h', 'Depois das 19h'], base: [41, 88, 102, 37] },
        { id: 'troca', texto: 'Você aceitaria esperar mais de dia para ter ônibus até mais tarde?', alternativas: ['Sim', 'Não', 'Tanto faz'], base: [131, 74, 63] },
      ] },
    { id: 'cons-feira-noturna', tipo: 'consulta', titulo: 'Feira noturna no Centro', area: null, bairroId: null,
      texto: 'Você frequentaria uma feira de comida e artesanato às sextas, das 18h às 23h, na Praça Central?',
      abreEm: d('2026-10-01'), fechaEm: d('2026-10-25'),
      perguntas: [
        { id: 'iria', texto: 'Você iria à feira noturna?', alternativas: ['Toda semana', 'De vez em quando', 'Não iria'], base: [212, 341, 97] },
      ] },
  ];
  GC.PARTICIPACAO_FABRICA = [...prioridades, ...consultas];
  GC.TIPOS_PARTICIPACAO = { prioridades: 'Votação de prioridades', consulta: 'Consulta pública' };
  GC.MAX_COMENTARIO_PARTICIPACAO = 500;
})(window.GC = window.GC || {});
