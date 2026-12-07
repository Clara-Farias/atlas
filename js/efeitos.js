// Efeitos de vitrine (identidade-visual/proposta-v2.md; spec
// docs/specs/2026-11-30-vila-dourada-mais-efeitos-design.md). Ideias do React Bits reescritas em JS puro.
// Carregado no <head>, logo depois de js/personalizacao.js: põe data-efeitos no <html> antes da tela de abertura.
// O CSS fica em css/efeitos.css, todo sob html[data-efeitos="completos"] e prefers-reduced-motion: no-preference.
// Nunca por cima do mapa nem na sala de crise: os seletores daqui só pegam a vitrine (Início, abertura, Maia).
(function () {
  const GC = (window.GC = window.GC || {});
  GC.NIVEIS_EFEITOS = ['completos', 'leves'];
  // Cópia da escolha só neste aparelho: a tela de abertura roda antes de js/uso.js saber de quem é o painel.
  const CHAVE = 'gc.efeitos';
  const temDoc = typeof document !== 'undefined';
  const consulta = (q) => !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia(q).matches);
  const poucoMovimento = () => consulta('(prefers-reduced-motion: reduce)');
  const ponteiroFino = () => consulta('(hover: hover) and (pointer: fine)');

  let escolha = 'completos';
  try { const g = localStorage.getItem(CHAVE); if (GC.NIVEIS_EFEITOS.includes(g)) escolha = g; } catch (e) { /* sem armazenamento */ }

  // O que vale agora: quem pede menos movimento no sistema fica sempre no leve. Na crise (body.em-crise, faixa do
  // modo de crise em js/app/modo-crise.js) a vitrine também para: nada se mexe à toa com a sala aberta.
  const emCrise = () => !!(temDoc && document.body && document.body.classList.contains('em-crise'));
  const nivel = () => (poucoMovimento() || emCrise() ? 'leves' : escolha);
  const ativos = () => nivel() === 'completos';
  function marcar() { if (temDoc && document.documentElement) document.documentElement.dataset.efeitos = nivel(); }
  // Chamado por GC.aplicarLeitura (js/uso.js) com o `efeitos` do jeito de usar.
  function aplicar(valor) {
    if (GC.NIVEIS_EFEITOS.includes(valor) && valor !== escolha) {
      escolha = valor;
      try { localStorage.setItem(CHAVE, valor); } catch (e) { /* sem armazenamento */ }
    }
    marcar();
  }

  // ---- Texto que entra (item 20) ----
  // Pedaços de um texto: palavras e os espaços entre elas (o espaço não anima, só segura a quebra de linha).
  function partes(texto) { return String(texto == null ? '' : texto).split(/(\s+)/).filter((p) => p !== ''); }
  const MAX_PECAS = { letra: 40, palavra: 20 };
  function peca(i, max) {
    const s = document.createElement('span');
    s.className = 'ef-peca';
    s.style.setProperty('--ef-i', String(Math.min(i, max)));
    return s;
  }
  // Parte o texto do elemento em pedaços que sobem e saem do desfoque, um depois do outro, uma vez.
  // Os elementos de dentro (o número em <em> da manchete, um link) entram inteiros, como um pedaço só.
  // O leitor de tela lê o mesmo texto: só entram <span> sem quebra.
  function texto(el, { por = 'palavra' } = {}) {
    if (!temDoc || !el || !ativos() || el.dataset.efTexto) return false;
    el.dataset.efTexto = por;
    const max = MAX_PECAS[por] || MAX_PECAS.palavra;
    const frag = document.createDocumentFragment();
    let i = 0;
    [...el.childNodes].forEach((no) => {
      if (no.nodeType !== 3) { const s = peca(i++, max); s.appendChild(no); frag.appendChild(s); return; }
      partes(no.nodeValue).forEach((p) => {
        if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
        if (por !== 'letra') { const s = peca(i++, max); s.textContent = p; frag.appendChild(s); return; }
        const palavra = document.createElement('span');
        palavra.className = 'ef-palavra';
        [...p].forEach((c) => { const s = peca(i++, max); s.textContent = c; palavra.appendChild(s); });
        frag.appendChild(palavra);
      });
    });
    el.replaceChildren(frag);
    el.classList.add('ef-texto', `ef-por-${por === 'letra' ? 'letra' : 'palavra'}`);
    return true;
  }

  // ---- Tela de abertura ----
  // A abertura tem um movimento só: a moldura que sobe (css/mapa-modos.css). O brilho do logo (máscara repintada a
  // cada quadro), o campo que respirava e o nome letra a letra saíram em 1º/12: disputavam o processador com a
  // montagem do painel e a entrada travava. O gancho fica para o index.html e o login continuarem chamando.
  function abertura() { /* sem movimento além da moldura */ }

  // ---- Luz no cartão e cartão que inclina (itens 23 e 24) ----
  // Por delegação no documento: o Início se redesenha a cada render sem perder o efeito.
  const COM_LUZ = '.in-base .in-cartao, .in-base .in-cartao-base, .in-base .in-decisoes, .in-base .in-capa-base, .in-v2 .in-placa-num';
  const INCLINA = '.in-base .in-cartao, .in-v2 .in-placa-num';
  const GRAUS = 3;
  // Identidade v2: as placas de número do Início inclinam até 6° e sobem; os botões da saudação seguem o ponteiro
  // de leve (12% na horizontal, 20% na vertical, como no protótipo docs/propostas/identidade-v2.html).
  const GC_GRAUS_PLACA = 6;
  const IMA = '.in-v2 .in-magnetico';
  let ima = null;
  function soltarIma() { if (!ima) return; ima.style.setProperty('--ef-tx', '0px'); ima.style.setProperty('--ef-ty', '0px'); ima = null; }
  let atual = null;
  function soltar() {
    if (!atual) return;
    atual.classList.remove('ef-luz-on');
    atual.style.setProperty('--ef-rx', '0deg');
    atual.style.setProperty('--ef-ry', '0deg');
    atual = null;
  }
  function ligarLuz() {
    let pendente = null;
    let quadro = null;
    document.addEventListener('pointermove', (ev) => {
      if (ev.pointerType && ev.pointerType !== 'mouse') return;
      pendente = ev;
      if (quadro) return;
      quadro = requestAnimationFrame(() => {
        quadro = null;
        const e = pendente;
        if (!ativos() || !ponteiroFino()) { soltar(); return; }
        const m = e.target && e.target.closest ? e.target.closest(IMA) : null;
        if (m !== ima) soltarIma();
        if (m) {
          ima = m;
          const rm = m.getBoundingClientRect();
          const zm = GC.escalaDe ? GC.escalaDe(m) : 1;
          m.style.setProperty('--ef-tx', `${(((e.clientX - rm.left - rm.width / 2) * 0.12) / zm).toFixed(1)}px`);
          m.style.setProperty('--ef-ty', `${(((e.clientY - rm.top - rm.height / 2) * 0.2) / zm).toFixed(1)}px`);
        }
        const alvo = e.target && e.target.closest ? e.target.closest(COM_LUZ) : null;
        if (alvo !== atual) soltar();
        if (!alvo) return;
        atual = alvo;
        const r = alvo.getBoundingClientRect();
        if (!r.width || !r.height) return;
        alvo.classList.add('ef-luz-on');
        if (alvo.matches(INCLINA)) {
          const g = alvo.matches('.in-placa-num') ? GC_GRAUS_PLACA : GRAUS;
          const nx = (e.clientX - r.left) / r.width - 0.5;
          const ny = (e.clientY - r.top) / r.height - 0.5;
          alvo.style.setProperty('--ef-ry', `${(nx * 2 * g).toFixed(2)}deg`);
          alvo.style.setProperty('--ef-rx', `${(-ny * 2 * g).toFixed(2)}deg`);
        }
      });
    }, { passive: true });
    document.addEventListener('pointerleave', () => { soltar(); soltarIma(); });
    window.addEventListener('blur', () => { soltar(); soltarIma(); });
  }

  GC.efeitos = { nivel, ativos, aplicar, partes, texto, abertura, GRAUS_PLACA: GC_GRAUS_PLACA, GRAUS_CARTAO: GRAUS };

  marcar();
  if (temDoc) {
    // Quem muda a preferência de movimento no sistema com o painel aberto.
    try { window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', marcar); } catch (e) { /* navegador antigo */ }
    // Entrar e sair da crise troca o nível na hora.
    const vigiarCrise = () => { if (document.body && typeof MutationObserver === 'function') new MutationObserver(marcar).observe(document.body, { attributes: true, attributeFilter: ['class'] }); };
    if (document.body) vigiarCrise(); else document.addEventListener('DOMContentLoaded', () => { vigiarCrise(); marcar(); });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligarLuz);
    else ligarLuz();
  }
})();
