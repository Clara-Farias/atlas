(function (GC) {
  // Seção "Onde ser atendido" do Portal do Cidadão (#sec-regiao, rota #/onde; fase 5 das melhorias da versão da
  // Clara). Com o bairro escolhido: a regional, a UBS e o CRAS mais perto (GC.ondeSerAtendido) e o telefone da
  // Prefeitura. Sem bairro: as regionais com os bairros e as unidades de cada uma (GC.regionaisAtendimento).
  // Só desenha: quem chama é js/portal-cidadao.js, a cada atualização da página.
  const esc = (t) => GC.escaparHtml(t);
  const ic = (n) => `<i class="ti ti-${n}" aria-hidden="true"></i>`;
  const nomeBairro = (id) => ((GC.data.bairros || []).find((b) => b.id === id) || { nome: id }).nome;
  const tel = () => (GC.telefonePrefeitura ? GC.telefonePrefeitura() : '156');

  GC.htmlRegiaoPortal = function (bairroId) {
    if (!GC.regionaisAtendimento) return '';
    // Mesmo cabeçalho das outras seções: a nota em mono em cima e o título sem ícone.
    const cab = `<header class="p-secao-cab"><div><p class="p-rotulo">Perto de você</p><h2 id="t-regiao">Onde ser atendido</h2></div></header>`;
    const unidade = (u, rot, agendar) => (u ? `<li class="pr-unidade">${ic(rot === 'UBS' ? 'stethoscope' : 'heart-handshake')}
        <span><b>${esc(u.nome)}</b><small>${rot} · ${esc(nomeBairro(u.bairroId))}${u.noBairro ? ' (no seu bairro)' : ''}</small></span>
        <a class="p-link" href="${agendar}/${encodeURIComponent(u.id)}">Marcar atendimento</a></li>` : '');
    const o = bairroId ? GC.ondeSerAtendido(bairroId) : null;
    if (o) {
      return `${cab}
        <p class="p-secao-sub">Você está na <b>${esc(o.regional ? o.regional.nome : 'cidade')}</b>. Os lugares mais perto de ${esc(o.bairro.nome)}:</p>
        <ul class="pr-unidades">${unidade(o.ubs, 'UBS', '#/agendar/ubs_consulta')}${unidade(o.cras, 'CRAS', '#/agendar/cras_atendimento')}</ul>
        <p class="pr-pe">${ic('phone')} Para o resto, ligue <a href="tel:${esc(tel().replace(/\D/g, ''))}"><b>${esc(tel())}</b></a> ou <a class="p-link" href="#/servicos/todos">veja todos os serviços</a>.</p>`;
    }
    const regionais = GC.regionaisAtendimento();
    return `${cab}
      <p class="p-secao-sub">A cidade tem ${regionais.length} regionais. Escolha o seu bairro no topo da página para ver a UBS e o CRAS mais perto.</p>
      <ul class="pr-regionais">${regionais.map((r) => `<li class="p-card pr-regional"><h3>${esc(r.nome)}</h3>
        <p><small>${r.bairros.length === 1 ? 'Bairro' : 'Bairros'}:</small> ${esc(r.bairros.map(nomeBairro).join(', '))}</p>
        ${r.ubs.length || r.cras.length ? `<p><small>Unidades:</small> ${esc([...r.ubs, ...r.cras].map((u) => u.nome).join(', '))}</p>` : '<p><small>Sem UBS ou CRAS na regional: atende a mais perto.</small></p>'}</li>`).join('')}</ul>`;
  };
})(window.GC = window.GC || {});
