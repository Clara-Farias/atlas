(function (GC) {
  // Peças de comportamento da identidade v2 (css/colecoes.css): o indicador que desliza no controle segmentado, os
  // números que contam ao entrar e a folha de detalhe à direita (Esc fecha e devolve o foco).
  // Toda tela só escreve o HTML: um observador liga cada .v2-seg e cada [data-contar] que aparecer.
  if (typeof document === 'undefined') return;
  const reduzir = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ligado = (b) => ['aria-pressed', 'aria-checked', 'aria-selected'].some((a) => b.getAttribute(a) === 'true');

  // Controle segmentado: o indicador vai até o botão ligado (com mola). Medido em offsetLeft/Width: fica certo no zoom.
  function segmentado(el) {
    if (!el || !el.isConnected) return;
    let ind = el.querySelector(':scope > .v2-seg-ind');
    if (!ind) { ind = document.createElement('span'); ind.className = 'v2-seg-ind'; ind.setAttribute('aria-hidden', 'true'); el.prepend(ind); }
    const b = [...el.querySelectorAll(':scope > button')].find(ligado);
    if (!b || !b.offsetWidth) { ind.style.opacity = '0'; el.classList.remove('v2-seg-pronto'); return; }
    ind.style.opacity = '1';
    ind.style.width = `${b.offsetWidth}px`;
    ind.style.transform = `translateX(${b.offsetLeft}px)`;
    el.classList.add('v2-seg-pronto');
  }

  // Número que conta até o valor (data-contar="123", com data-sufixo opcional). Uma vez por elemento.
  // Parte do 0 ou do valor de antes: data-contar-de="98" (quem desenha sabe o anterior) ou data-contar-chave="pulso"
  // (o último valor contado com a mesma chave, lembrado aqui). Sem nenhum dos dois, do 0, como sempre.
  const lembrados = new Map();
  function contar(el) {
    if (el.dataset.contado) return;
    // Atrás da tela de abertura (GC.abertura, index.html) ninguém veria a contagem: conta quando ela sai.
    if (GC.abertura && GC.abertura.ativa()) {
      if (!el.dataset.contarEspera) { el.dataset.contarEspera = '1'; GC.abertura.depois(() => { delete el.dataset.contarEspera; if (el.isConnected) contar(el); }); }
      return;
    }
    el.dataset.contado = '1';
    const alvo = Number(el.dataset.contar);
    const chave = el.dataset.contarChave;
    const lembrado = chave != null ? lembrados.get(chave) : undefined;
    if (chave != null && Number.isFinite(alvo)) lembrados.set(chave, alvo);
    if (!Number.isFinite(alvo) || reduzir()) return;
    const deAttr = el.dataset.contarDe != null && el.dataset.contarDe !== '' ? Number(el.dataset.contarDe) : Number.NaN;
    const de = Number.isFinite(deAttr) ? deAttr : Number.isFinite(lembrado) ? lembrado : 0;
    if (de === alvo) return;
    const casas = (String(el.dataset.contar).split('.')[1] || '').length;
    const fmt = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + (el.dataset.sufixo || '');
    const final = el.textContent;
    const dur = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--conta')) || 700;
    const t0 = performance.now();
    const passo = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - (1 - k) ** 3;
      el.textContent = k < 1 ? fmt(de + (alvo - de) * e) : final;
      if (k < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  function varrer(raiz) {
    if (!raiz || raiz.nodeType !== 1) return;
    if (raiz.matches('.v2-seg')) segmentado(raiz);
    raiz.querySelectorAll('.v2-seg').forEach(segmentado);
    if (raiz.matches('[data-contar]')) contar(raiz);
    raiz.querySelectorAll('[data-contar]').forEach(contar);
  }
  // Clique num botão do segmentado: a tela troca o aria-*; o observador de atributos move o indicador.
  function iniciar() {
    varrer(document.body);
    new MutationObserver((lista) => {
      lista.forEach((m) => {
        if (m.type === 'attributes') { const s = m.target.closest && m.target.closest('.v2-seg'); if (s) segmentado(s); } else m.addedNodes.forEach(varrer);
      });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-checked', 'aria-selected'] });
    window.addEventListener('resize', () => document.querySelectorAll('.v2-seg').forEach(segmentado));
  }
  if (document.body) iniciar(); else document.addEventListener('DOMContentLoaded', iniciar, { once: true });

  // Folha de detalhe à direita. abrir({ titulo, sub, corpo, pe, aoFechar }) devolve { el, fechar }. Uma por vez.
  let aberta = null;
  function folha({ titulo = '', sub = '', corpo = '', pe = '', topo = '', aoFechar = null, rotulo = 'Detalhe' } = {}) {
    if (aberta) aberta.fechar(true);
    const volta = document.activeElement;
    const fundo = document.createElement('div');
    fundo.className = 'v2-folha-fundo';
    const el = document.createElement('aside');
    el.className = 'v2-folha';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', rotulo);
    el.innerHTML = `<div class="v2-folha-cab">${topo}<button type="button" class="btn-circ fechar" aria-label="Fechar o detalhe"><i class="ti ti-x" aria-hidden="true"></i></button>`
      + `${titulo ? `<h3>${titulo}</h3>` : ''}${sub ? `<div class="sub">${sub}</div>` : ''}</div>`
      + `<div class="v2-folha-corpo">${corpo}</div>${pe ? `<div class="v2-folha-pe">${pe}</div>` : ''}`;
    document.body.append(fundo, el);
    // Na captura da janela: roda antes do Esc geral do app (que escuta na captura do documento) e o cala.
    const tecla = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); fechar(); } };
    function fechar(semFoco) {
      window.removeEventListener('keydown', tecla, true);
      fundo.classList.remove('vis'); el.classList.remove('vis');
      setTimeout(() => { fundo.remove(); el.remove(); }, reduzir() ? 0 : 550);
      if (aberta && aberta.el === el) aberta = null;
      if (!semFoco && volta && volta.focus) volta.focus();
      if (aoFechar) aoFechar();
    }
    fundo.addEventListener('click', () => fechar());
    el.querySelector('.fechar').addEventListener('click', () => fechar());
    window.addEventListener('keydown', tecla, true);
    requestAnimationFrame(() => { fundo.classList.add('vis'); el.classList.add('vis'); el.querySelector('.fechar').focus(); varrer(el); });
    aberta = { el, fechar };
    return aberta;
  }

  GC.pecasV2 = { segmentado, contar, varrer, folha, fecharFolha: () => aberta && aberta.fechar() };
})(window.GC = window.GC || {});
