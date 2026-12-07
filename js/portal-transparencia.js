(function (GC) {
  // Transparência no Portal do Cidadão: a seção #sec-transparencia ("Dinheiro e obras do bairro") e a ficha
  // pública da obra (#/transparencia/obra/<id>, na folha). Só monta HTML com o que GC.transparenciaCidadao
  // (js/transparencia-cidadao.js) devolve: nenhum número próprio, nenhum dado interno, nenhum emoji.
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome) => `<i class="ti ti-${nome}" aria-hidden="true"></i>`;
  const reais = (n) => `R$ ${Math.round(n).toLocaleString('pt-BR')}`;
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const mesAno = (iso) => (iso ? `${MESES[+iso.slice(5, 7) - 1]} de ${iso.slice(0, 4)}` : '');
  const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
  const fonte = (t) => `<p class="pt-fonte">${ic('info-circle')} Dados da ${esc(t.fonte)}, atualizados em ${esc(dataBr(t.atualizadoEm))}. Os mesmos números que a Prefeitura usa no painel de gestão.</p>`;

  function htmlObraCartao(o) {
    return `<li><a class="pt-obra" href="#/transparencia/obra/${esc(o.id)}">
      <span class="pt-obra-cab"><b>${esc(o.titulo)}</b><span class="pt-sit ${esc(o.situacao)}">${esc(o.rotulo)}</span></span>
      ${o.avancoPct != null ? `<span class="pt-avanco" role="img" aria-label="${o.avancoPct}% feito"><span style="width:${Math.max(0, Math.min(100, o.avancoPct))}%"></span></span>` : ''}
      <small>${o.avancoPct != null ? `${o.avancoPct}% feito · ` : ''}${o.situacao === 'entregue' ? `entregue em ${esc(mesAno(o.previsao))}` : `previsão ${esc(mesAno(o.previsao))}`}</small></a></li>`;
  }

  // Seção da página. bairroId: o bairro do morador (null: pede para escolher).
  GC.htmlTransparenciaPortal = function (bairroId) {
    const cab = (titulo, extra = '') => `<header class="p-secao-cab"><div><p class="p-rotulo">Transparência</p><h2 id="t-transparencia">${esc(titulo)}</h2></div>${extra}</header>`;
    if (!bairroId) {
      return `${cab('Para onde vai o dinheiro')}
        <p class="p-secao-sub">Escolha o seu bairro para ver quanto a Prefeitura gasta nele, em cada área, e como andam as obras.</p>
        <button type="button" class="p-btn" data-trocar-bairro>${ic('map-pin')} Escolher meu bairro</button>`;
    }
    const t = GC.transparenciaCidadao ? GC.transparenciaCidadao(bairroId) : null;
    if (!t) return `${cab('Para onde vai o dinheiro')}<p class="p-secao-sub">Os dados de orçamento deste bairro ainda não estão disponíveis.</p>`;
    const max = Math.max(...t.areas.map((a) => Math.max(a.porHab, a.mediaPorHab)), 1);
    const pct = (v) => ((v / max) * 100).toFixed(1);
    const barras = t.areas.map((a) => `<li>
        <span class="pt-area-nome">${esc(a.nome)}</span>
        <span class="pt-barra-caixa" aria-hidden="true"><span class="pt-barra ${esc(a.faixa)}" style="width:${pct(a.porHab)}%"></span><span class="pt-media" style="left:${pct(a.mediaPorHab)}%"></span></span>
        <span class="pt-area-valor"><b>${esc(reais(a.porHab))}</b> <small>média ${esc(reais(a.mediaPorHab))}</small></span></li>`).join('');
    const obras = t.obras;
    return `${cab(`Dinheiro e obras de ${t.bairro.nome}`)}
      <div class="pt-grade">
        <section class="p-card pt-dinheiro" aria-labelledby="t-pt-dinheiro">
          <h3 id="t-pt-dinheiro">${ic('coin')} Para onde vai o dinheiro</h3>
          <p class="pt-frase">${esc(GC.fraseTransparencia(t))}</p>
          <p class="pt-leg"><span class="pt-leg-barra" aria-hidden="true"></span> ${esc(t.bairro.nome)} <span class="pt-leg-media" aria-hidden="true"></span> média da cidade · por morador, neste ano</p>
          <ul class="pt-barras" aria-label="Gasto por morador em cada área">${barras}</ul>
          <details class="pt-tabela"><summary>${ic('table')} Ver em tabela</summary>
            <table><caption class="p-so-leitor">Gasto da Prefeitura em ${esc(t.bairro.nome)} neste ano, por área</caption>
              <thead><tr><th scope="col">Área</th><th scope="col">No bairro</th><th scope="col">Por morador</th><th scope="col">Média da cidade</th></tr></thead>
              <tbody>${t.areas.map((a) => `<tr><th scope="row">${esc(a.nome)}</th><td>${esc(GC.reaisMi(a.mi))}</td><td>${esc(reais(a.porHab))}</td><td>${esc(reais(a.mediaPorHab))}</td></tr>`).join('')}
              <tr><th scope="row">Total</th><td>${esc(GC.reaisMi(t.empenhadoMi))}</td><td>${esc(reais(t.porHab))}</td><td>${esc(reais(t.mediaPorHab))}</td></tr></tbody></table></details>
          <p class="pt-cidade-toda">${ic('building-community')} <span><b>O que é da cidade toda:</b> mais ${esc(GC.reaisMi(t.cidadeTodaMi))} não dá para pôr num bairro só (a sede da Prefeitura, a folha da administração, a frota central). Esse dinheiro também atende ${esc(t.bairro.nome)}.</span></p>
          <dl class="pt-ano">
            <div><dt>Previsto para o ano</dt><dd>${esc(GC.reaisMi(t.cidade.previstoMi))}</dd></div>
            <div><dt>Já comprometido (empenhado)</dt><dd>${esc(GC.reaisMi(t.cidade.empenhadoMi))} <small>${t.cidade.empenhadoPct}%</small></dd></div>
            <div><dt>Já pago</dt><dd>${esc(GC.reaisMi(t.cidade.pagoMi))} <small>${t.cidade.pagoPct}%</small></dd></div>
          </dl>
        </section>
        <section class="p-card pt-obras" aria-labelledby="t-pt-obras">
          <h3 id="t-pt-obras">${ic('crane')} Obras do bairro</h3>
          ${obras.length ? `<ul class="pt-obras-lista">${obras.map(htmlObraCartao).join('')}</ul>` : `<p class="p-vazio">${ic('circle-check')} Nenhuma obra da Prefeitura em ${esc(t.bairro.nome)} agora.</p>`}
        </section>
      </div>
      ${fonte(t)}`;
  };

  // Ficha pública da obra (na folha). Devolve o HTML ou o aviso de obra não encontrada.
  GC.htmlObraPortal = function (id) {
    const o = GC.obraPublica ? GC.obraPublica(id) : null;
    const voltar = `<p><a class="p-link" href="#/transparencia">${ic('arrow-left')} Dinheiro e obras do bairro</a></p>`;
    if (!o) return `<div class="p-cab"><h1 id="t-folha" tabindex="-1">Obra não encontrada</h1></div>${voltar}`;
    const t = GC.transparenciaCidadao ? GC.transparenciaCidadao((GC.obras.resumo().obras.find((x) => x.id === id) || {}).bairroId) : null;
    const remarcada = o.previsaoOriginal && o.previsao !== o.previsaoOriginal && o.situacao !== 'entregue';
    return `<div class="p-cab"><p class="pp-tipo">${ic('crane')} Obra da Prefeitura</p><h1 id="t-folha" tabindex="-1">${esc(o.titulo)}</h1>
        <p><span class="pt-sit ${esc(o.situacao)}">${esc(o.rotulo)}</span></p></div>
      <section class="p-card">
        ${o.avancoPct != null ? `<p class="pt-ficha-avanco"><b>${o.avancoPct}%</b> feito</p><span class="pt-avanco grande" role="img" aria-label="${o.avancoPct}% feito"><span style="width:${Math.max(0, Math.min(100, o.avancoPct))}%"></span></span>` : ''}
        <dl class="pt-ficha">
          <div><dt>${o.situacao === 'entregue' ? 'Entregue em' : 'Previsão de entrega'}</dt><dd>${esc(mesAno(o.previsao))}${remarcada ? ` <small>(a previsão inicial era ${esc(mesAno(o.previsaoOriginal))})</small>` : ''}</dd></div>
          ${o.contratoMi != null ? `<div><dt>Valor contratado</dt><dd>${esc(GC.reaisMi(o.contratoMi))}</dd></div>` : ''}
          ${o.pagoMi != null ? `<div><dt>Já pago à empresa</dt><dd>${esc(GC.reaisMi(o.pagoMi))}</dd></div>` : ''}
          ${o.empresa ? `<div><dt>Empresa</dt><dd>${esc(o.empresa)}</dd></div>` : ''}
        </dl>
        ${Number.isFinite(o.lat) ? `<button type="button" class="p-btn p-btn-sec" data-obra-mapa="${esc(o.id)}">${ic('map-2')} Ver no mapa</button>` : ''}
      </section>
      ${t ? fonte(t) : ''}
      ${voltar}`;
  };
})(window.GC = window.GC || {});
