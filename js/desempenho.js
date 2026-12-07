(function (GC) {
  // Bloco "Atendimento · 30 dias" da visão geral das secretarias: números do mês, ranking
  // ordenável das secretarias, o que está ruim (clicável) e resolvidas recentemente.
  const esc = (t) => GC.escaparHtml(t);
  const area = (id) => GC.data.areas.find((a) => a.id === id);
  const horas = (h) => `${h.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`;
  const AMOSTRA_PEQUENA = 20; // abaixo disso, variação em número e não em %

  // Variação contra o mês anterior; "melhor" diz para que lado é bom.
  // pilula: a tendência da v2 (.tend: menta melhorou, pêssego piorou), usada nas placas.
  function variacaoTexto(atual, anterior, unidade, melhor, pilula = false) {
    const d = atual - anterior;
    if (Math.abs(d) < 0.05) return pilula ? '<span class="tend neutro">= mês anterior</span>' : '<i class="igual">= mês anterior</i>';
    const subiu = d > 0;
    const bom = melhor === 'mais' ? subiu : !subiu;
    let valor;
    if (unidade === '%' && anterior < AMOSTRA_PEQUENA) valor = `${Math.abs(Math.round(d))}`;
    else if (unidade === '%') valor = `${Math.round(Math.abs((d / anterior) * 100))}%`;
    else if (unidade === 'p.p.') valor = `${Math.abs(Math.round(d))} p.p.`;
    else valor = horas(Math.abs(d));
    const dica = `Mês anterior: ${unidade === 'h' ? horas(anterior) : `${anterior}${unidade === 'p.p.' ? '%' : ''}`}`;
    if (pilula) return `<span class="tend${bom ? '' : ' ruim'}" title="${dica}">${subiu ? '▲' : '▼'} ${valor} <span class="sr-only">ante o mês anterior</span></span>`;
    return `<i class="${bom ? 'melhor' : 'pior'}" title="Mês anterior: ${unidade === 'h' ? horas(anterior) : `${anterior}${unidade === 'p.p.' ? '%' : ''}`}">${subiu ? '▲' : '▼'} ${valor}</i>`;
  }

  GC.variacaoTexto = variacaoTexto;

  // Minigráfico dos 12 meses do indicador principal da secretaria (SVG inline). Sólido = o que aconteceu;
  // tracejado na cor da Maia = a projeção dos próximos meses (a mesma da página da secretaria).
  function sparkline(area, largura = 64) {
    const s = (GC.data.secretarias || {})[area];
    if (!s || !s.serie) return '';
    const v = s.serie.meses;
    const proj = s.serie.projecao || [];
    const todos = [...v, ...proj];
    const min = Math.min(...todos, s.serie.meta);
    const max = Math.max(...todos, s.serie.meta);
    const W = largura; const H = 18;
    const passo = W / (todos.length - 1 || 1);
    const x = (i) => (i * passo).toFixed(1);
    const y = (n) => (max === min ? H / 2 : H - 2 - ((n - min) / (max - min)) * (H - 4)).toFixed(1);
    const pts = v.map((n, i) => `${x(i)},${y(n)}`).join(' ');
    const ult = v.length - 1;
    const ptsProj = proj.length ? [`${x(ult)},${y(v[ult])}`, ...proj.map((n, i) => `${x(ult + 1 + i)},${y(n)}`)].join(' ') : '';
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(s.serie.rotulo)}: 12 meses${proj.length ? ' e a projeção' : ''}">
      <line x1="0" x2="${W}" y1="${y(s.serie.meta)}" y2="${y(s.serie.meta)}" class="spark-meta"/>
      <polyline points="${pts}" class="spark-linha"/>${ptsProj ? `<polyline points="${ptsProj}" class="spark-proj"/>` : ''}<circle cx="${x(ult)}" cy="${y(v[ult])}" r="2" class="spark-fim"/></svg>`;
  }
  GC.sparklineSecretaria = sparkline;

  function metasEmDia(id) {
    const m = ((GC.data.secretarias || {})[id] || {}).metas || [];
    return {
      ok: m.filter((x) => x.status === 'em_dia' || x.status === 'concluida').length,
      total: m.length,
      critico: m.some((x) => x.status === 'critico'),
      status: m.map((x) => x.status),
    };
  }
  const STATUS_META = { concluida: 'concluído', em_dia: 'em dia', atencao: 'atenção', critico: 'crítico' };

  const COLUNAS = [
    { id: 'nome', rotulo: 'Secretaria', valor: (s) => area(s.area).nome, texto: true },
    { id: 'abertas', rotulo: 'Abertas', titulo: 'Ocorrências abertas agora', valor: (s) => s.abertas, cls: 'col-abertas' },
    { id: 'atrasadas', rotulo: 'Fora do prazo', titulo: 'Ocorrências fora do prazo agora', valor: (s) => s.atrasadas, cls: 'col-fora' },
    { id: 'resolvidas', rotulo: 'Resolvidas', titulo: 'Resolvidas em 30 dias', valor: (s) => s.resolvidas, cls: 'col-resolvidas' },
    { id: 'noPrazo', rotulo: 'No prazo', titulo: 'Resolvidas dentro do prazo para resolver (30 dias)', valor: (s) => s.noPrazoPct, cidade: true },
    // Equipe em campo dentro do prazo (js/prazos.js, fase 3). Sem meta própria: a meta é a do "no prazo".
    { id: 'equipe', rotulo: 'Equipe no prazo', titulo: 'Equipe em campo dentro do prazo (30 dias)', valor: (s) => s.atendidoPct, cidade: true, cls: 'col-equipe' },
    { id: 'tempo', rotulo: 'Tempo médio', titulo: 'Tempo médio até resolver (30 dias)', valor: (s) => s.tempoMedioH, cidade: true, cls: 'col-tempo' },
    { id: 'metas', rotulo: 'Plano', titulo: 'Compromissos do plano de governo em dia', valor: (s) => metasEmDia(s.area).ok / (metasEmDia(s.area).total || 1), cls: 'col-metas' },
    { id: 'serie', rotulo: '12 meses', titulo: 'Indicador principal da secretaria; a linha clara é a meta', cls: 'col-serie', semOrdem: true },
  ];
  // Ordem padrão: pior "no prazo" primeiro (como vem do store).
  const ordens = new WeakMap();

  // Situação da secretaria (a mesma do Início e da página da secretaria): bolinha + palavra (identidade v2).
  const SIT = { em_dia: ['ok', 'Em dia'], atencao: ['atencao', 'Atenção'], critico: ['critico', 'Crítico'] };
  const htmlSit = (st) => { const [c, t] = SIT[st] || SIT.em_dia; return `<span class="v2-sit ${c}"><i></i>${t}</span>`; };
  GC.htmlSituacaoSecretaria = htmlSit;
  const plural = (n, um, varios) => `${n} ${Number(n) === 1 ? um : varios}`;

  // Colunas da tabela. Na visão geral (v2) entra a situação logo depois do nome.
  function colunasDe(v2) {
    if (!v2) return COLUNAS;
    const peso = { critico: 2, atencao: 1 };
    const sit = { id: 'situacao', rotulo: 'Situação', titulo: 'Situação da secretaria agora', valor: (s) => peso[v2.situacoes[s.area]] || 0, cls: 'col-sit' };
    return [COLUNAS[0], sit, ...COLUNAS.slice(1)];
  }

  function ordenar(lista, ordem, cols) {
    if (!ordem) return lista;
    const c = cols.find((x) => x.id === ordem.col);
    if (!c) return lista;
    const fator = ordem.asc ? 1 : -1;
    return lista.slice().sort((a, b) => {
      const va = c.valor(a); const vb = c.valor(b);
      return (c.texto ? String(va).localeCompare(String(vb), 'pt-BR') : va - vb) * fator;
    });
  }

  // "No prazo" na v2: a barra com a marca da meta.
  const barraPrazo = (s, meta) => `<span class="v2-prog desemp-prog" title="Meta ${meta}%"><i class="${s.noPrazoPct < meta ? 'ruim' : ''}" style="width:${s.noPrazoPct}%"></i><span class="esp" style="left:${meta}%"></span></span>`;

  function celula(s, c, d, v2) {
    const meta = s.metaPrazoPct || 85;
    switch (c.id) {
      case 'nome': return `<td class="col-nome">${area(s.area).secretaria.emoji} ${esc(area(s.area).nome)}</td>`;
      case 'situacao': return `<td class="col-sit">${htmlSit(v2.situacoes[s.area])}</td>`;
      case 'abertas': return `<td class="col-abertas">${s.abertas}</td>`;
      case 'atrasadas': return `<td class="col-fora ${s.atrasadas ? 'abaixo' : 'zero'}">${s.atrasadas ? `⏰ ${s.atrasadas}` : '0'}</td>`;
      case 'resolvidas': return `<td class="col-resolvidas">${s.resolvidas}</td>`;
      case 'noPrazo':
        if (v2) return `<td class="col-prazo"><span class="desemp-prazo"><span class="${s.noPrazoPct < meta ? 'abaixo' : ''}">${s.noPrazoPct}%</span>${barraPrazo(s, meta)}</span></td>`;
        return `<td class="col-prazo"><span class="${s.noPrazoPct < meta ? 'abaixo' : ''}">${s.noPrazoPct}%</span>
        <span class="mini-barra" title="meta ${meta}%"><i class="${s.noPrazoPct < meta ? 'ruim' : 'bom'}" style="width:${s.noPrazoPct}%"></i><b style="left:${meta}%"></b></span></td>`;
      case 'equipe': return `<td class="col-equipe">${s.atendidoPct}%</td>`;
      case 'tempo': return `<td class="col-tempo">${horas(s.tempoMedioH)}</td>`;
      case 'metas': {
        // Texto neutro; a cor fica nos quadradinhos (um por meta) e só vira alerta com meta crítica.
        const m = metasEmDia(s.area);
        const dica = m.status.map((x, i) => `compromisso ${i + 1}: ${STATUS_META[x] || x}`).join(' · ');
        return `<td class="col-metas${m.critico ? ' critico' : ''}" title="${esc(dica)}">${m.ok}/${m.total}
          <span class="metas-seg" aria-hidden="true">${m.status.map((x) => `<i class="st-${x}"></i>`).join('')}</span></td>`;
      }
      case 'serie': return `<td class="col-serie">${sparkline(s.area)}</td>`;
      default: return '<td></td>';
    }
  }

  // escolher: a linha escolhe a secretaria (visão geral) e a página abre pelo botão "Abrir" da linha;
  // sem ele (widget), a linha abre a página.
  function tabela(el, d, selecionada, escolher, v2) {
    const cols = colunasDe(v2);
    const ordem = ordens.get(el) || null;
    const lista = ordenar(d.secretarias, ordem, cols);
    const cab = cols.map((c) => {
      const ativa = ordem && ordem.col === c.id;
      // Seta clara nas colunas que ordenam (mostra que dá para clicar); cheia na coluna ativa.
      const seta = ativa ? (ordem.asc ? ' ▲' : ' ▼') : ' <span class="ord-seta" aria-hidden="true">↕</span>';
      const extra = c.cidade && d.escopoCidade ? ' <small>(cidade)</small>' : '';
      const cls = [c.cls, c.texto ? 'col-nome' : ''].filter(Boolean).join(' ');
      if (c.semOrdem) return `<th class="${cls}" title="${esc(c.titulo || '')}">${c.rotulo}</th>`;
      return `<th class="${cls}" aria-sort="${ativa ? (ordem.asc ? 'ascending' : 'descending') : 'none'}"><button type="button" data-ordem="${c.id}" title="${esc(c.titulo || 'Ordenar')}">${c.rotulo}${extra}${seta}</button></th>`;
    }).join('');
    const linhas = lista.map((s) => {
      const st = v2 ? v2.situacoes[s.area] : null;
      const cls = [
        // Na v2 a linha não se pinta: a faixa de 3 px marca só o que pede atenção (crítico ou atenção).
        v2 ? (st === 'critico' || st === 'atencao' ? `pede pede-${st}` : '') : (s.pior && !d.escopoCidade ? 'pior' : ''),
        s.noFiltro ? '' : 'fora-filtro',
        selecionada === s.area ? 'selecionada' : '',
        d.escopoCidade && !s.resolvidas && !s.abertas ? 'sem-casos' : '',
      ].filter(Boolean).join(' ');
      const nome = area(s.area).secretaria.nome;
      if (escolher) {
        const sel = selecionada === s.area;
        return `<tr class="${cls}" data-area="${s.area}" tabindex="0" aria-selected="${sel}" title="${sel ? 'Fechar o resumo' : `Ver o resumo: ${esc(nome)}`}">
          ${cols.map((c) => celula(s, c, d, v2)).join('')}<td class="col-abrir"><button type="button" class="btn-abrir-sec" data-abrir="${s.area}" aria-label="Abrir a página: ${esc(nome)}" title="Abrir a página da secretaria"><span class="abrir-txt">Abrir</span>${GC.icone ? GC.icone('chevron-right') : '›'}</button></td></tr>`;
      }
      return `<tr class="${cls}" data-area="${s.area}" tabindex="0" title="Abrir a página: ${esc(nome)}">
        ${cols.map((c) => celula(s, c, d, v2)).join('')}<td class="col-ir" aria-hidden="true">›</td></tr>`;
    }).join('');
    const ultima = escolher ? '<th class="col-abrir"><span class="sr-only">Página</span></th>' : '<th class="col-ir"></th>';
    return `<div class="desemp-tabela-rolagem"><table class="desemp-tabela${escolher ? ' escolhe' : ''}${v2 ? ' v2-tbl desemp-v2' : ''}"><thead><tr>${cab}${ultima}</tr></thead><tbody>${linhas}</tbody></table></div>`;
  }

  // Cartões (visão geral, forma "cartões"): uma secretaria por cartão, o "no prazo" como número grande.
  // O clique abre o resumo, como a linha da tabela.
  function cartoes(el, d, selecionada, v2, entrada = true) {
    const cols = colunasDe(v2);
    const lista = ordenar(d.secretarias, ordens.get(el) || null, cols);
    return `<div class="v2-cards desemp-cards${entrada ? '' : ' sem-entrada'}">${lista.map((s, i) => {
      const a = area(s.area);
      const st = v2.situacoes[s.area] || 'em_dia';
      const meta = s.metaPrazoPct || 85;
      const m = metasEmDia(s.area);
      const sel = selecionada === s.area;
      const serie = ((GC.data.secretarias || {})[s.area] || {}).serie;
      return `<button type="button" class="v2-cc desemp-cc${sel ? ' sel' : ''}${st !== 'em_dia' ? ` pede pede-${st}` : ''}" data-area="${s.area}" aria-pressed="${sel}" style="--i:${i}"
          title="${sel ? 'Fechar o resumo' : `Ver o resumo: ${esc(a.secretaria.nome)}`}">
        <span class="v2-cc-topo"><span class="v2-qd" aria-hidden="true">${a.secretaria.emoji}</span><h4>${esc(a.nome)}</h4><span class="dir">${htmlSit(st)}</span></span>
        <span class="desemp-cc-num"><span class="grande${s.noPrazoPct < meta ? ' abaixo' : ''}">${s.noPrazoPct}%</span><small>resolvidas no prazo<br>meta ${meta}%</small></span>
        ${barraPrazo(s, meta)}
        <span class="meta"><span>${plural(s.abertas, 'aberta', 'abertas')}</span><span class="${s.atrasadas ? 'abaixo' : ''}">${s.atrasadas ? '⏰ ' : ''}${s.atrasadas} fora do prazo</span><span${m.critico ? ' class="abaixo"' : ''}>${m.ok}/${m.total} compromissos em dia</span></span>
        ${serie ? `<span class="desemp-cc-serie">${sparkline(s.area, 220)}<small>${esc(serie.rotulo)} · 12 meses e a projeção</small></span>` : ''}
      </button>`;
    }).join('')}</div>`;
  }

  // "O que está ruim": lista na lateral (widget) ou, na visão geral (faixa: true), o balão da Maia no topo.
  function ruimHtml(d, faixa) {
    const acoes = d.ruimAcoes || [];
    if (faixa) {
      const orbe = `<span class="maia-orbe" aria-hidden="true">${GC.icone ? GC.icone('@maia') : '🛞'}</span>`;
      if (!d.ruim.length) return `<div class="balao-maia desemp-maia desemp-maia-ok">${orbe}<div><p><b>Nada fora da meta neste recorte.</b> Nenhuma secretaria fora do prazo nem indicador piorando.</p></div></div>`;
      const n = d.ruim.length;
      const itens = d.ruim.map((f, i) => {
        const a = acoes[i];
        const dica = a && a.area ? 'Ver o resumo desta secretaria' : a && a.bairro ? 'Ver este bairro' : '';
        return a ? `<li><button type="button" class="btn-sec" data-ruim="${i}" title="${dica}">${esc(f)}</button></li>` : `<li><span class="desemp-maia-texto">${esc(f)}</span></li>`;
      }).join('');
      return `<div class="balao-maia desemp-maia">${orbe}<div><p><b>${n === 1 ? 'Um ponto pede atenção agora.' : `${n} pontos pedem atenção agora.`}</b></p><ul class="desemp-maia-itens">${itens}</ul></div></div>`;
    }
    const itens = d.ruim.map((f, i) => {
      const a = acoes[i];
      const dica = a && a.area ? 'Ver esta secretaria' : a && a.bairro ? 'Ver este bairro' : '';
      return a ? `<li><button type="button" data-ruim="${i}" title="${dica}">${esc(f)} <span aria-hidden="true">›</span></button></li>` : `<li>${esc(f)}</li>`;
    }).join('');
    if (!d.ruim.length) return '<div class="painel-card desemp-ok"><h3>✅ Nada fora da meta</h3><p class="painel-vazio">Nada fora do prazo nem indicadores piorando neste recorte.</p></div>';
    return `<div class="painel-card desemp-ruim"><h3>⚠️ O que está ruim</h3><ul>${itens}</ul></div>`;
  }

  // Números do mês na v2: placas pastel; a do prazo vira pêssego abaixo da meta.
  function placas(r, meta, d) {
    const fraco = r.noPrazoPct < meta;
    return `<div class="desemp-kpis desemp-placas">
        <div class="placa ceu"><small>Resolvidas</small><b>${r.resolvidas}</b><span>em 30 dias</span>${variacaoTexto(r.resolvidas, r.resolvidasAnt, '%', 'mais', true)}</div>
        <div class="placa ${fraco ? 'pessego' : 'menta'}"><small>No prazo${d.escopoCidade ? ' (cidade)' : ''}</small><b>${r.noPrazoPct}%</b><span>meta ${meta}%${r.atendidoPct != null ? ` · equipe em campo no prazo: ${r.atendidoPct}%` : ''}</span>${variacaoTexto(r.noPrazoPct, r.noPrazoPctAnt, 'p.p.', 'mais', true)}</div>
        <div class="placa lavanda"><small>Tempo médio${d.escopoCidade ? ' (cidade)' : ''}</small><b>${horas(r.tempoMedioH)}</b><span>até resolver</span>${variacaoTexto(r.tempoMedioH, r.tempoMedioHAnt, 'h', 'menos', true)}</div>
      </div>`;
  }

  // semKpis: a visão geral já mostra esses números no painel da secretaria escolhida.
  // Na visão geral (js/tela-secretarias.js): aoEscolherArea faz a linha escolher a secretaria (a página abre
  // pelo botão "Abrir" da linha), alvoRuim recebe o balão da Maia no topo da tela, situacoes liga a identidade v2
  // (coluna Situação, placas, faixa de 3 px) e forma escolhe 'tabela' ou 'cartoes'; cabExtra vai ao lado do título.
  GC.desenharDesempenho = function (el, d, opcoes) {
    const { aoClicarArea, aoVerResolvida, aoAcaoRuim, aoEscolherArea = null, alvoRuim = null, selecionada = null, semKpis = false,
      situacoes = null, forma = 'tabela', cabExtra = '' } = opcoes;
    const r = d.resumo;
    const meta = (d.secretarias[0] && d.secretarias[0].metaPrazoPct) || 85;
    const acoes = d.ruimAcoes || [];
    const escolher = !!aoEscolherArea;
    const v2 = situacoes ? { situacoes } : null;
    const cards = !!v2 && forma === 'cartoes';
    const dica = escolher ? (cards ? 'o cartão abre o resumo' : 'a linha abre o resumo · “Abrir” leva à página') : 'clique na linha para abrir a página';
    const recentes = `<div class="painel-card desemp-recentes-card">
            <h3>✅ Resolvidas recentemente</h3>
            ${d.recentes.length ? `<ul class="desemp-recentes">${d.recentes.map((x, i) => `<li><button type="button" data-recente="${i}">
              <b>${esc(x.titulo)}</b><small>${esc(area(x.area).nome)} · ${x.haMin < 1 ? 'agora' : `há ${GC.tempoTexto(x.haMin)}`} · ${x.atrasoMin ? `<span class="abaixo">⏰ ${GC.tempoTexto(x.atrasoMin)} fora do prazo</span>` : 'no prazo'}</small>
            </button></li>`).join('')}</ul>` : '<p class="painel-vazio">Nada resolvido neste recorte ainda.</p>'}
          </div>`;
    // Os cartões entram em cascata só na primeira vez: a cidade anda e a tela se redesenha a cada passo.
    const jaTinha = !!el.querySelector('.desemp-cards');
    if (alvoRuim) alvoRuim.innerHTML = ruimHtml(d, true);
    const kpis = semKpis ? '' : v2 ? placas(r, meta, d) : `<div class="desemp-kpis">
        <div><b>${r.resolvidas}</b><small>resolvidas</small>${variacaoTexto(r.resolvidas, r.resolvidasAnt, '%', 'mais')}</div>
        <div><b>${r.noPrazoPct}%</b><small>no prazo${d.escopoCidade ? ' (cidade)' : ''} · meta ${meta}%</small>${variacaoTexto(r.noPrazoPct, r.noPrazoPctAnt, 'p.p.', 'mais')}${r.atendidoPct != null ? `<small class="desemp-equipe">equipe em campo no prazo: ${r.atendidoPct}%</small>` : ''}</div>
        <div><b>${horas(r.tempoMedioH)}</b><small>tempo médio${d.escopoCidade ? ' (cidade)' : ''}</small>${variacaoTexto(r.tempoMedioH, r.tempoMedioHAnt, 'h', 'menos')}</div>
      </div>`;
    el.innerHTML = `
      ${kpis}
      <div class="desemp-grade${alvoRuim ? ' empilhada' : ''}">
        <div class="painel-card desemp-ranking${cards ? ' desemp-ranking-cartoes' : ''}">
          <div class="desemp-cab"><h3>Ranking das secretarias <small>${dica}</small></h3>${cabExtra}</div>
          ${cards ? cartoes(el, d, selecionada, v2, !jaTinha) : tabela(el, d, selecionada, escolher, v2)}
        </div>
        ${alvoRuim ? recentes : `<div class="desemp-lado">${ruimHtml(d, false)}${recentes}</div>`}
      </div>`;
    const naLinha = (tr) => (escolher ? aoEscolherArea(selecionada === tr.dataset.area ? null : tr.dataset.area) : aoClicarArea(tr.dataset.area));
    el.querySelectorAll('tr[data-area], .desemp-cc[data-area]').forEach((tr) => {
      tr.onclick = () => naLinha(tr);
      if (tr.tagName !== 'TR') return; // o cartão é um botão: Enter e espaço já clicam
      tr.onkeydown = (e) => {
        if (e.target !== tr) return; // Enter no botão "Abrir" é do botão
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); naLinha(tr); }
      };
    });
    el.querySelectorAll('[data-abrir]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); aoClicarArea(b.dataset.abrir); };
    });
    el.querySelectorAll('[data-ordem]').forEach((b) => {
      b.onclick = () => {
        const atual = ordens.get(el);
        const col = b.dataset.ordem;
        // 1º clique: maior primeiro (nome: A→Z); 2º inverte; 3º volta à ordem padrão.
        const inicioAsc = col === 'nome';
        let prox;
        if (!atual || atual.col !== col) prox = { col, asc: inicioAsc };
        else if (atual.asc === inicioAsc) prox = { col, asc: !inicioAsc };
        else prox = null;
        if (prox) ordens.set(el, prox); else ordens.delete(el);
        GC.desenharDesempenho(el, d, opcoes);
        const foco = el.querySelector(`[data-ordem="${col}"]`);
        if (foco) foco.focus();
      };
    });
    const ondeRuim = alvoRuim || el;
    ondeRuim.querySelectorAll('[data-ruim]').forEach((b) => { b.onclick = () => aoAcaoRuim && aoAcaoRuim(acoes[+b.dataset.ruim]); });
    el.querySelectorAll('[data-recente]').forEach((b) => { b.onclick = () => aoVerResolvida(d.recentes[+b.dataset.recente]); });
  };
})(window.GC = window.GC || {});
