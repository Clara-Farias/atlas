(function (GC) {
  // Fontes de dados e governança da Maia (spec: docs/specs/2026-11-23-vila-dourada-melhorias-da-versao-da-clara-design.md,
  // fase 4). Só lógica: as telas são js/tela-fontes.js (#/fontes) e js/tela-governanca.js (#/governanca).
  //
  // A lista de fontes sai dos temas da Maia (origem.fontes de js/ia/tema-*.js): GC.fontesDaMaia() dá fonte → temas,
  // áreas e consulta. O catálogo GC.FONTES_DADOS diz, pelo prefixo da fonte (o sistema de onde ela vem) e com
  // exceções por fonte, o sistema, o tipo de chegada, o prazo esperado entre atualizações (prazoMin) e a pasta que
  // responde por ela. O tests/fontes-dados.test.js cobra que o catálogo cobre todas as fontes declaradas.
  //
  // Frescor: fonte de uma pasta lê o mesmo GC.data.basesSecretarias[área].atualizadoHaMin do rodapé "dados de…" do
  // chat; fonte do próprio painel é tempo real; fonte de fora tem a idade escrita aqui (dado fictício).
  const H = 60;
  const D = 24 * H;
  // orgao: como a lista agrupa; externa: de fora da Prefeitura (não vira demanda de pasta).
  GC.FONTES_DADOS = {
    assistencia: { orgao: 'Assistência Social', sistema: 'CadÚnico e rede SUAS', tipo: 'Carga diária', prazoMin: D, area: null, idadeMin: 9 * H },
    compras: { orgao: 'Administração', sistema: 'Sistema de compras e contratos', tipo: 'Integração diária', prazoMin: D, area: null, idadeMin: 14 * H },
    comunicacao: { orgao: 'Painel', sistema: 'Comunicação do painel', tipo: 'No próprio painel', prazoMin: 0, area: null },
    concessao: { orgao: 'Mobilidade', sistema: 'Concessionária do ônibus', tipo: 'API a cada 15 min', prazoMin: 15, area: 'mobilidade' },
    concessionaria: { orgao: 'Concessionárias', sistema: 'Concessionária de energia', tipo: 'API a cada hora', prazoMin: H, area: null, externa: true, idadeMin: 35 },
    contabilidade: { orgao: 'Fazenda', sistema: 'Contabilidade pública (SIAFIC)', tipo: 'Carga diária', prazoMin: D, area: null, idadeMin: 11 * H },
    defesa_civil: { orgao: 'Defesa Civil', sistema: 'Sistema da Defesa Civil', tipo: 'Integração a cada 15 min', prazoMin: 15, area: 'defesa_civil' },
    educacao: { orgao: 'Educação', sistema: 'Gestão escolar', tipo: 'Carga diária', prazoMin: D, area: 'educacao' },
    eventos: { orgao: 'Gabinete', sistema: 'Agenda de grandes eventos', tipo: 'Cadastro no painel', prazoMin: 0, area: null },
    financas: { orgao: 'Fazenda', sistema: 'Tesouraria', tipo: 'Carga diária', prazoMin: D, area: null, idadeMin: 13 * H },
    fiscalizacao: { orgao: 'Painel', sistema: 'Fiscais de contrato (portal do servidor)', tipo: 'Lançamento mensal', prazoMin: 31 * D, area: null, idadeMin: 5 * D },
    gabinete: { orgao: 'Painel', sistema: 'Registros do gabinete', tipo: 'No próprio painel', prazoMin: 0, area: null },
    gestao: { orgao: 'Painel', sistema: 'Ocorrências e prazos', tipo: 'No próprio painel', prazoMin: 0, area: null },
    habitacao: { orgao: 'Infraestrutura', sistema: 'Cadastro habitacional', tipo: 'Carga semanal', prazoMin: 7 * D, area: 'infraestrutura' },
    indicadores: { orgao: 'Painel', sistema: 'Pulsos dos indicadores', tipo: 'No próprio painel', prazoMin: 0, area: null },
    infraestrutura: { orgao: 'Infraestrutura', sistema: 'Chamados de manutenção', tipo: 'Integração a cada hora', prazoMin: H, area: 'infraestrutura' },
    inmet: { orgao: 'Fontes de fora', sistema: 'INMET (previsão do tempo)', tipo: 'API a cada hora', prazoMin: H, area: null, externa: true, idadeMin: 48 },
    licenciamento: { orgao: 'Desenvolvimento econômico', sistema: 'Alvarás de funcionamento', tipo: 'Carga diária', prazoMin: D, area: null, idadeMin: 20 * H },
    limpeza: { orgao: 'Limpeza Urbana', sistema: 'Rastreamento dos caminhões', tipo: 'GPS a cada 10 min', prazoMin: 10, area: 'limpeza' },
    mobilidade: { orgao: 'Mobilidade', sistema: 'Central de tráfego', tipo: 'API a cada 5 min', prazoMin: 5, area: 'mobilidade' },
    mte: { orgao: 'Fontes de fora', sistema: 'Ministério do Trabalho (CAGED)', tipo: 'Arquivo mensal', prazoMin: 31 * D, area: null, externa: true, idadeMin: 38 * D },
    obras: { orgao: 'Infraestrutura', sistema: 'Gestão de obras', tipo: 'Medição mensal', prazoMin: 31 * D, area: 'infraestrutura' },
    operacao: { orgao: 'Painel', sistema: 'Equipes em campo', tipo: 'No próprio painel', prazoMin: 0, area: null },
    ouvidoria: { orgao: 'Atendimento', sistema: 'Central 156 e pesquisa de satisfação', tipo: 'Integração a cada 15 min', prazoMin: 15, area: null, idadeMin: 9 },
    patrimonio: { orgao: 'Infraestrutura', sistema: 'Patrimônio (prédios públicos)', tipo: 'Carga mensal', prazoMin: 31 * D, area: 'infraestrutura' },
    planejamento: { orgao: 'Planejamento', sistema: 'Cadastros do planejamento', tipo: 'Cadastro', prazoMin: 31 * D, area: null, idadeMin: 12 * D },
    plano_governo: { orgao: 'Painel', sistema: 'Plano de governo', tipo: 'No próprio painel', prazoMin: 0, area: null },
    receita: { orgao: 'Fontes de fora', sistema: 'Receita Federal (CNPJ)', tipo: 'Arquivo mensal', prazoMin: 31 * D, area: null, externa: true, idadeMin: 17 * D },
    samu: { orgao: 'Saúde', sistema: 'SAMU 192', tipo: 'GPS a cada 5 min', prazoMin: 5, area: 'saude' },
    saude: { orgao: 'Saúde', sistema: 'Prontuário e regulação (e-SUS)', tipo: 'Integração a cada 15 min', prazoMin: 15, area: 'saude' },
    secretarias: { orgao: 'Planejamento', sistema: 'Séries mensais das secretarias', tipo: 'Carga mensal', prazoMin: 31 * D, area: null, idadeMin: 6 * D },
    seguranca: { orgao: 'Segurança', sistema: 'Guarda Municipal e boletins', tipo: 'Integração a cada hora', prazoMin: H, area: 'seguranca' },
    siope: { orgao: 'Fontes de fora', sistema: 'SIOPE (FNDE)', tipo: 'Envio bimestral', prazoMin: 62 * D, area: 'educacao', externa: true, idadeMin: 41 * D },
    siops: { orgao: 'Fontes de fora', sistema: 'SIOPS (Ministério da Saúde)', tipo: 'Envio bimestral', prazoMin: 62 * D, area: 'saude', externa: true, idadeMin: 70 * D },
  };
  // Exceções por fonte (o resto do prefixo vale): o que chega de outro jeito.
  GC.FONTES_DADOS_EXCECOES = {
    'defesa_civil.sensores_pluviometricos': { sistema: 'Sensores pluviométricos', tipo: 'Telemetria a cada 5 min', prazoMin: 5 },
    'defesa_civil.areas_risco': { sistema: 'Mapeamento das áreas de risco', tipo: 'Revisão mensal', prazoMin: 31 * D },
    'mobilidade.acidentes': { sistema: 'Registro de acidentes', tipo: 'Carga diária', prazoMin: D },
    'mobilidade.gps_onibus': { sistema: 'GPS dos ônibus', tipo: 'GPS a cada 1 min', prazoMin: 5 },
    'saude.si_pni': { sistema: 'SI-PNI (vacinação)', tipo: 'Carga diária', prazoMin: D },
    'saude.sinan_notificacoes': { sistema: 'SINAN (notificações)', tipo: 'Carga diária', prazoMin: D },
    'saude.liraa': { sistema: 'LIRAa (índice do mosquito)', tipo: 'Levantamento por ciclo', prazoMin: 62 * D },
    'saude.estoque_caf': { sistema: 'Estoque da farmácia central', tipo: 'Integração a cada hora', prazoMin: H },
    'educacao.frequencia': { sistema: 'Diário de classe', tipo: 'Carga diária', prazoMin: D },
  };

  // Nome de cada fonte na tela (quando GC.nomeFonte, de js/relatorios.js, não tem um).
  GC.NOMES_FONTES_DADOS = {
    'assistencia.cadunico_bairro': 'CadÚnico por bairro', 'assistencia.rede_protecao': 'Rede de proteção social',
    'compras.aditivos': 'Aditivos de contrato', 'compras.contratos': 'Contratos', 'compras.licitacoes': 'Licitações',
    'comunicacao.publicacoes': 'Publicações nas redes', 'concessao.disponibilidade_frota': 'Frota disponível da concessão',
    'concessionaria.interrupcoes': 'Quedas de energia', 'contabilidade.convenios': 'Convênios e transferências',
    'contabilidade.execucao_despesa': 'Execução da despesa', 'contabilidade.receitas': 'Receitas',
    'defesa_civil.areas_risco': 'Áreas de risco', 'defesa_civil.ocorrencias': 'Ocorrências da Defesa Civil',
    'defesa_civil.sensores_pluviometricos': 'Sensores de chuva', 'educacao.escolas': 'Escolas e matrículas',
    'educacao.frequencia': 'Frequência escolar', 'eventos.agenda': 'Agenda de eventos', 'eventos.contagem_publico': 'Contagem de público',
    'eventos.plano_operacao': 'Plano de operação dos eventos', 'financas.pagamentos': 'Pagamentos',
    'fiscalizacao.sla_mensal': 'SLA mensal dos contratos', 'gabinete.cobrancas': 'Cobranças do gabinete',
    'gabinete.conquistas': 'Conquistas', 'gabinete.entregas': 'Agenda de entregas', 'gabinete.indicadores': 'Indicadores das secretarias',
    'gabinete.metas_pactuadas': 'Metas pactuadas', 'gabinete.ocorrencias': 'Ocorrências do painel', 'gabinete.pedidos_ajuda': 'Pedidos de ajuda entre pastas',
    'gabinete.planos_acao': 'Planos de ação', 'gestao.ocorrencias': 'Ocorrências', 'gestao.prazos_sla': 'Prazos das ocorrências',
    'habitacao.cadastro_fila': 'Fila da habitação', 'habitacao.ocupacoes': 'Ocupações', 'habitacao.reurb': 'Regularização fundiária (Reurb)',
    'indicadores.pulsos': 'Pulsos dos indicadores', 'infraestrutura.chamados_manutencao': 'Chamados de manutenção',
    'infraestrutura.ocorrencias': 'Ocorrências de infraestrutura', 'infraestrutura.vistorias_predios': 'Vistorias de prédios',
    'inmet.previsao_chuva': 'Previsão de chuva', 'licenciamento.alvaras': 'Alvarás de funcionamento', 'limpeza.rotas_coleta': 'Rotas da coleta',
    'mobilidade.acidentes': 'Acidentes de trânsito', 'mobilidade.central_trafego': 'Central de tráfego', 'mobilidade.gps_onibus': 'GPS dos ônibus',
    'mte.caged': 'Empregos (CAGED)', 'obras.contratos': 'Contratos de obra', 'obras.medicoes': 'Medições de obra',
    'operacao.equipes': 'Equipes em campo', 'ouvidoria.chamados_156': 'Chamados do 156', 'ouvidoria.pesquisa_satisfacao': 'Pesquisa de satisfação',
    'patrimonio.predios': 'Prédios públicos', 'planejamento.bairros': 'Bairros e população', 'planejamento.sazonal': 'Calendário sazonal',
    'plano_governo.metas': 'Compromissos do plano de governo', 'receita.cnpj_municipio': 'Empresas do município (CNPJ)',
    'samu.frota': 'Frota do SAMU', 'saude.agenda_ubs': 'Agenda das UBS', 'saude.atendimentos': 'Atendimentos de saúde',
    'saude.atendimentos_ubs': 'Atendimentos nas UBS', 'saude.central_leitos': 'Central de leitos', 'saude.dispensacao_ubs': 'Remédios entregues nas UBS',
    'saude.estoque_caf': 'Estoque da farmácia central', 'saude.liraa': 'Índice do mosquito (LIRAa)', 'saude.ocupacao_leitos_mensal': 'Ocupação de leitos por mês',
    'saude.pedidos_compra': 'Pedidos de compra da Saúde', 'saude.regulacao_ubs': 'Regulação das UBS', 'saude.samu_atendimentos': 'Atendimentos do SAMU',
    'saude.si_pni': 'Vacinação (SI-PNI)', 'saude.sinan_notificacoes': 'Notificações de doenças (SINAN)', 'saude.zoonoses_chamados': 'Chamados de zoonoses',
    'secretarias.series_mensais': 'Séries mensais das secretarias', 'seguranca.boletins': 'Boletins de ocorrência', 'seguranca.ocorrencias': 'Ocorrências da Guarda',
    'siope.mde': 'Gasto com educação (SIOPE)', 'siops.asps': 'Gasto com saúde (SIOPS)',
  };
  const nomeDaFonte = (id) => { const n = GC.nomeFonte ? GC.nomeFonte(id) : id; return n !== id ? n : GC.NOMES_FONTES_DADOS[id] || id; };
  const nomeArea = (id) => ((GC.data && GC.data.areas) || []).find((a) => a.id === id) || null;
  const prefixo = (id) => String(id || '').split('.')[0];
  // O catálogo de uma fonte (prefixo + exceção). null: fonte que o catálogo não conhece.
  GC.fonteDados = function (id) {
    const base = GC.FONTES_DADOS[prefixo(id)];
    if (!base) return null;
    return Object.assign({ id, nome: nomeDaFonte(id) }, base, GC.FONTES_DADOS_EXCECOES[id] || {});
  };

  // Idade do dado da fonte, em minutos, e a situação contra o prazo esperado. A fonte de uma pasta usa a mesma idade
  // do rodapé "dados de…" do chat (basesSecretarias); a do painel é tempo real.
  GC.frescorDaFonte = function (id) {
    const f = GC.fonteDados(id);
    if (!f) return null;
    const bases = (GC.data && GC.data.basesSecretarias) || {};
    let idadeMin;
    if (f.prazoMin === 0) idadeMin = 0;
    else if (f.idadeMin !== undefined) idadeMin = f.idadeMin;
    else if (f.area && bases[f.area]) idadeMin = bases[f.area].atualizadoHaMin;
    else idadeMin = 0;
    const situacao = f.prazoMin === 0 ? 'tempo_real' : idadeMin <= f.prazoMin ? 'em_dia' : 'atrasada';
    return { idadeMin, situacao, velha: idadeMin > 24 * H };
  };
  GC.SITUACOES_FONTE = { tempo_real: 'Tempo real', em_dia: 'Em dia', atrasada: 'Atrasada' };

  // Fontes declaradas nos temas da Maia: [{ id, nome, temas: [ids], areas: [ids], consulta, ...catálogo, frescor }].
  // { areas }: só as que tocam essas pastas (o setor vê as da pasta).
  GC.fontesDaMaia = function ({ areas = null } = {}) {
    const mapa = new Map();
    (GC.temasIA || []).forEach((t) => {
      const o = t.origem && typeof t.origem === 'object' ? t.origem : null;
      if (!o) return;
      (o.fontes || []).forEach((id) => {
        const x = mapa.get(id) || { id, temas: [], areas: new Set(), consulta: null };
        x.temas.push(t.id);
        (o.areas || []).forEach((a) => x.areas.add(a));
        if (!x.consulta && o.consulta && new RegExp(`\\b${id.replace('.', '\\.')}\\b`).test(o.consulta)) x.consulta = o.consulta;
        mapa.set(id, x);
      });
    });
    return [...mapa.values()].map((x) => {
      const cat = GC.fonteDados(x.id) || { orgao: 'Sem catálogo', sistema: '—', tipo: '—', prazoMin: null, area: null };
      return Object.assign({}, cat, { id: x.id, nome: nomeDaFonte(x.id), temas: x.temas, areas: [...x.areas], consulta: x.consulta, frescor: GC.frescorDaFonte(x.id) });
    }).filter((f) => !areas || (f.area ? areas.includes(f.area) : f.areas.some((a) => areas.includes(a))))
      .sort((a, b) => a.orgao.localeCompare(b.orgao) || a.nome.localeCompare(b.nome));
  };
  // Prazo da demanda "Pedir atualização": o prazo da fonte, de 2 h a 30 dias.
  GC.prazoPedidoFonte = (f) => Math.min(30 * D, Math.max(2 * H, f && f.prazoMin ? f.prazoMin : D));

  // ---- governança da Maia ----
  // Princípios travados (só leitura na tela). O tests/fontes-dados.test.js cobra cada um no código.
  GC.PRINCIPIOS_MAIA = [
    { id: 'nao_publica', titulo: 'Não publica sozinha', texto: 'Texto da Maia vira rascunho. Publicar nas redes, mandar cobrança ou comunicado sempre passa pelo clique de uma pessoa, e quem escreveu não aprova o próprio texto.' },
    { id: 'sem_dado_pessoal', titulo: 'Não mostra dado pessoal', texto: 'Nome, telefone, CPF e endereço de cidadão não aparecem nas respostas nem nas publicações: a conferência bloqueia antes de aprovar.' },
    { id: 'diz_a_fonte', titulo: 'Diz de onde veio o número', texto: 'Toda resposta com dado traz a fonte, a hora do dado e a consulta; dado com mais de 24 h aparece em destaque.' },
    { id: 'sem_pergunta', titulo: 'Não guarda o que foi perguntado', texto: 'A auditoria registra o tema, as fontes e a confiança da resposta, nunca o texto da pergunta.' },
  ];

  // Conformidade, toda derivada do que já existe:
  // - respostas da Maia com dado de mais de 24 h (auditoria maia_resposta, a mesma idade do rodapé do chat);
  // - publicações da Maia em revisão perto da data (GC.comunicacao);
  // - regras criadas pela Maia ainda em rascunho (GC.regrasAlerta).
  // dados: { auditoria: [eventos], posts: [publicações], regras: [regras], agora }.
  GC.conformidadeMaia = function ({ auditoria = [], posts = [], regras = [], agora = Date.now() } = {}) {
    const respostasVelhas = auditoria.filter((e) => e.acao === 'maia_resposta' && /dado de (\d+) min/.test(e.detalhe || '') && Number(/dado de (\d+) min/.exec(e.detalhe)[1]) > 24 * H);
    const PERTO = 3 * D * 60000;
    // Publicação da Maia: a que nasceu de uma pauta sugerida por ela (GC.pautasComunicacao). A data: a agendada ou,
    // sem agendamento, a da entrega da pauta.
    const daMaia = (p) => !!(p && p.pauta && p.pauta.tipo && p.pauta.tipo !== 'crise');
    const dataEntrega = (p) => {
      if (!p.pauta || p.pauta.tipo !== 'entrega' || !GC.entregas) return 0;
      const e = GC.entregas.lista().find((x) => x.id === p.pauta.id);
      return e ? Date.parse(`${e.dataAtual}T12:00:00`) : 0;
    };
    const quando = (p) => Number(p.agendadoPara || dataEntrega(p) || 0);
    const postsPerto = posts.filter((p) => p.estado === 'revisao' && daMaia(p) && quando(p) && quando(p) - agora <= PERTO);
    const rascunhos = regras.filter((r) => r.rascunho && (r.origem === 'maia' || /^Pergunta:/.test(r.nome || '')));
    return {
      itens: [
        { id: 'respostas_velhas', titulo: 'Respostas com dado de mais de 24 h', n: respostasVelhas.length, texto: 'A Maia respondeu com uma base que não atualiza há mais de um dia. Veja em Fontes qual está atrasada.', link: '#/fontes' },
        { id: 'publicacoes_perto', titulo: 'Publicações da Maia em revisão perto da data', n: postsPerto.length, texto: 'Pautas sugeridas pela Maia que ainda esperam aprovação e saem em até 3 dias.', link: '#/comunicacao' },
        { id: 'regras_rascunho', titulo: 'Regras da Maia ainda em rascunho', n: rascunhos.length, texto: 'Alertas pedidos na conversa que não disparam até alguém escolher o tipo e ativar.', link: '#/regras' },
      ],
      total: respostasVelhas.length + postsPerto.length + rascunhos.length,
    };
  };

  // O que cada perfil deixa a Maia fazer: [{ perfil, chaves: { 'maia.x': alcance | null } }].
  GC.matrizMaia = function () {
    const chaves = (GC.PERMISSOES || []).filter((p) => p.id.startsWith('maia.'));
    const perfis = GC.perfisAcesso ? GC.perfisAcesso.lista() : (GC.PERFIS_SISTEMA || []).filter((p) => p.pagina === 'painel');
    const comPortais = [...perfis, ...(GC.PERFIS_SISTEMA || []).filter((p) => p.pagina !== 'painel' && !perfis.includes(p))];
    return { chaves, linhas: comPortais.map((p) => ({ perfil: p, alcances: Object.fromEntries(chaves.map((c) => [c.id, (p.permissoes || {})[c.id] || null])) })) };
  };
  GC.nomeAreaFonte = (id) => (nomeArea(id) || { nome: id }).nome;
})(window.GC = window.GC || {});
