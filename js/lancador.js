(function (GC) {
  // Lançador "Todas as funções" (nova base do painel, docs/propostas/inicio-base-v2.html): o trilho tem até seis
  // destinos; todo o resto (as telas do menu fora do trilho, as ferramentas que moravam no menu ⋯ e os modos do mapa)
  // abre daqui, em grupos, com uma busca que ignora acentos. Só a interface: quem monta a lista é js/app/telas.js
  // (o que o perfil pode abrir já vem filtrado). Estilo em css/lancador.css (classes lc-).
  // item: { id, nome, desc, icone (Tabler), grupo (um de GC.GRUPOS_LANCADOR), selo (número que pede você), abrir(),
  //   soBusca (só aparece buscando: os destinos do trilho e as opções da conta), noMenu (mostra "No menu"),
  //   busca (palavras a mais que a busca acha: "Orçamento" para Finanças) }
  GC.GRUPOS_LANCADOR = ['Acompanhar', 'Gestão', 'Cidadão e comunicação', 'Pessoas', 'Configurar', 'Conta'];
  const esc = (t) => GC.escaparHtml(t);
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // Filtra e agrupa (pura; os testes usam): [{ grupo, itens }] na ordem dos grupos, sem grupo vazio.
  GC.agruparLancador = function (itens, busca) {
    const q = semAcento(busca).trim();
    const passa = (i) => (q ? semAcento(`${i.nome} ${i.desc || ''} ${i.grupo} ${i.busca || ''}`).includes(q) : !i.soBusca);
    const grupos = GC.GRUPOS_LANCADOR.concat([...new Set(itens.map((i) => i.grupo))].filter((g) => !GC.GRUPOS_LANCADOR.includes(g)));
    return grupos.map((g) => ({ grupo: g, itens: itens.filter((i) => i.grupo === g && passa(i)) })).filter((x) => x.itens.length);
  };

  GC.criarLancador = function ({ itens }) {
    const dlg = document.createElement('dialog');
    dlg.className = 'lc';
    dlg.id = 'lancador';
    dlg.setAttribute('aria-labelledby', 'lc-tit');
    dlg.innerHTML = `<div class="lc-caixa">
      <div class="lc-topo">
        <h2 id="lc-tit">Todas as funções</h2>
        <button type="button" class="lc-fechar" aria-label="Fechar as funções"><i class="ti ti-x" aria-hidden="true"></i></button>
      </div>
      <div class="lc-busca">
        <label for="lc-q">Buscar uma função</label>
        <div class="lc-campo"><i class="ti ti-search" aria-hidden="true"></i><input id="lc-q" type="search" autocomplete="off" spellcheck="false" placeholder="Ex.: contratos, ouvidoria, prazos"></div>
      </div>
      <div class="lc-corpo" aria-live="polite"></div>
    </div>`;
    document.body.appendChild(dlg);
    const corpo = dlg.querySelector('.lc-corpo');
    const campo = dlg.querySelector('#lc-q');
    let lista = [];
    let gatilho = null;

    function desenhar() {
      const grupos = GC.agruparLancador(lista, campo.value);
      if (!grupos.length) {
        corpo.innerHTML = `<p class="lc-vazio">Nenhuma função com “${esc(campo.value.trim())}”. Tente outra palavra ou pergunte à Maia.</p>`;
        return;
      }
      corpo.innerHTML = grupos.map(({ grupo, itens: its }) => `<section class="lc-grupo" aria-labelledby="lc-g-${esc(semAcento(grupo).replace(/\W+/g, '-'))}">
        <h3 id="lc-g-${esc(semAcento(grupo).replace(/\W+/g, '-'))}">${esc(grupo)}</h3>
        <ul class="lc-tiles">${its.map((i) => `<li><button type="button" class="lc-tile" data-lc="${esc(i.id)}">
          <span class="lc-placa" aria-hidden="true"><i class="ti ti-${esc(i.icone || 'point')}"></i></span>
          <span class="lc-txt"><b>${esc(i.nome)}${i.noMenu ? ' <em class="lc-no-menu">No menu</em>' : ''}</b>${i.desc ? `<small title="${esc(i.desc)}">${esc(i.desc)}</small>` : ''}</span>
          ${i.selo ? `<span class="lc-selo" aria-label="${i.selo} ${i.selo === 1 ? 'pede' : 'pedem'} você">${i.selo}</span>` : ''}
        </button></li>`).join('')}</ul>
      </section>`).join('');
    }
    corpo.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-lc]');
      if (!b) return;
      const it = lista.find((i) => i.id === b.dataset.lc);
      fechar({ devolverFoco: false });
      if (it && it.abrir) it.abrir();
    });
    // Enter na busca abre a primeira função que sobrou.
    campo.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter') return;
      const b = corpo.querySelector('[data-lc]');
      if (b) { ev.preventDefault(); b.click(); }
    });
    campo.addEventListener('input', desenhar);
    dlg.querySelector('.lc-fechar').addEventListener('click', () => fechar());
    // Clique no véu (fora da caixa) fecha.
    dlg.addEventListener('click', (ev) => { if (ev.target === dlg) fechar(); });
    dlg.addEventListener('close', () => { document.body.classList.remove('lc-aberto'); if (gatilho && gatilho.isConnected && dlg.dataset.devolver !== 'nao') gatilho.focus(); });

    function abrir(de) {
      gatilho = de || document.activeElement;
      lista = itens();
      campo.value = '';
      desenhar();
      dlg.dataset.devolver = 'sim';
      if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); }
      document.body.classList.add('lc-aberto');
      campo.focus();
    }
    function fechar({ devolverFoco = true } = {}) {
      if (!dlg.open) return;
      dlg.dataset.devolver = devolverFoco ? 'sim' : 'nao';
      if (dlg.close) dlg.close(); else { dlg.removeAttribute('open'); dlg.dispatchEvent(new Event('close')); }
    }
    return { abrir, fechar, aberto: () => dlg.open };
  };
})(window.GC = window.GC || {});
