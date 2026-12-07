// Dica dos botões só de ícone (menu recolhido, controles do mapa, busca, avatar…).
// Um balão só, preso ao <body>, que aparece ao passar o mouse (depois de uma pausa curta) e na hora
// com o foco do teclado. O texto é o nome acessível do botão (aria-label; sem ele, o title), e o atalho
// que estiver entre parênteses no title vira <kbd>: "Buscar e agir (Ctrl K ou /)".
// O title nativo sai do botão na primeira vez que ele recebe o mouse ou o foco (fica em data-dica-titulo):
// assim o navegador não mostra a dica dele por cima desta. Quem troca o title depois (tema, menu) não
// precisa saber disto: a próxima passada lê de novo.
// Só escuta eventos (delegação no document): não muda quem desenha os botões.
(function (GC) {
  // ---- regras puras (testadas em tests/dica-botao.test.js) ----

  // Botão "só de ícone": o texto visível, tirando números (contadores e selos), fica vazio.
  GC.soIcone = (textoVisivel) => !String(textoVisivel || '').replace(/[\d\s·•]+/g, '').trim();

  const TECLA = /\b(Ctrl|Cmd|Alt|Shift|Esc|Enter)\b|⌘|⌥|⇧/;
  // { texto, teclas }: o rótulo sem o parêntese do atalho e as teclas, uma por combinação.
  // O texto sem o "(...)" do fim, sem regex (a versão com regex retrocedia em texto longo).
  const semParenteseFinal = (s) => {
    const t = s.trimEnd();
    if (!t.endsWith(')')) return s;
    const i = t.lastIndexOf('(');
    if (i < 0 || t.slice(i + 1, -1).includes(')')) return s;
    return t.slice(0, i);
  };
  GC.textoDicaBotao = (rotulo, titulo) => {
    const limpar = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    let texto = limpar(rotulo) || limpar(titulo);
    let teclas = [];
    const fonte = limpar(titulo) || texto;
    const m = fonte.match(/\(([^()]*)\)\s*$/);
    if (m && TECLA.test(m[1])) {
      teclas = limpar(m[1]).split(/ ou |,/).map(limpar).filter(Boolean);
      texto = limpar(semParenteseFinal(texto));
    }
    return { texto, teclas };
  };

  if (typeof document === 'undefined' || !document.addEventListener) return;

  const ALVOS = 'button, a[href], [role="button"]';
  const FORA = '.maplibregl-marker, .termo, [data-sem-dica]';
  const ESPERA_MOUSE_MS = 400;
  let dica = null;
  let aberto = null;
  let espera = null;
  let calado = null; // clicado: não volta a mostrar até o mouse sair dele

  function alvoDe(no) {
    const el = no && no.closest ? no.closest(ALVOS) : null;
    if (!el || el.closest(FORA) || el.disabled) return null;
    if (!GC.soIcone(el.innerText)) return null;
    if (el.hasAttribute('title')) {
      el.dataset.dicaTitulo = el.getAttribute('title');
      el.removeAttribute('title');
      // Sem aria-label, o nome acessível vinha do title (o rótulo do trilho recolhido fica escondido):
      // passa para o aria-label antes de o title sair.
      if (!el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby')) el.setAttribute('aria-label', el.dataset.dicaTitulo);
    }
    const t = GC.textoDicaBotao(el.getAttribute('aria-label'), el.dataset.dicaTitulo);
    return t.texto ? { el, ...t } : null;
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function lado(el) {
    if (el.closest('.menu')) return 'direita';
    if (el.closest('.maplibregl-ctrl')) return 'esquerda';
    return 'baixo';
  }

  function mostrar(a) {
    clearTimeout(espera);
    if (!a.el.isConnected) return;
    if (!dica) {
      dica = document.createElement('div');
      dica.className = 'dica-botao';
      dica.setAttribute('role', 'tooltip');
      dica.setAttribute('aria-hidden', 'true'); // o nome já está no aria-label do botão
      document.body.appendChild(dica);
    }
    const kbd = a.teclas.length
      ? `<span class="dica-botao-teclas">${a.teclas.map((k) => `<kbd>${esc(k)}</kbd>`).join('<span>ou</span>')}</span>`
      : '';
    dica.innerHTML = `<span>${esc(a.texto)}</span>${kbd}`;
    dica.classList.remove('visivel');
    dica.hidden = false;
    const r = a.el.getBoundingClientRect();
    // Tudo em pixels da tela; no fim, divide pela escala do painel (zoom no <html>).
    const z = (GC.escalaTela ? GC.escalaTela() : 1);
    const w = dica.offsetWidth * z;
    const h = dica.offsetHeight * z;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const M = 8;
    let left;
    let top;
    const l = lado(a.el);
    if (l === 'direita' && r.right + M + w <= vw - M) { left = r.right + M; top = r.top + r.height / 2 - h / 2; }
    else if (l === 'esquerda' && r.left - M - w >= M) { left = r.left - M - w; top = r.top + r.height / 2 - h / 2; }
    else {
      left = r.left + r.width / 2 - w / 2;
      top = r.bottom + M + h <= vh - M ? r.bottom + M : r.top - M - h;
    }
    dica.style.left = `${Math.round(Math.max(M, Math.min(vw - w - M, left)) / z)}px`;
    dica.style.top = `${Math.round(Math.max(M, Math.min(vh - h - M, top)) / z)}px`;
    aberto = a.el;
    requestAnimationFrame(() => { if (aberto === a.el && dica) dica.classList.add('visivel'); });
  }

  function esconder() {
    clearTimeout(espera);
    if (dica) { dica.classList.remove('visivel'); dica.hidden = true; }
    aberto = null;
  }

  document.addEventListener('pointerover', (ev) => {
    if (ev.pointerType === 'touch') return;
    const a = alvoDe(ev.target);
    if (!a || a.el === aberto || a.el === calado) return;
    clearTimeout(espera);
    // Já tinha uma dica à vista (passando de um botão ao vizinho): troca na hora.
    if (aberto) mostrar(a);
    else espera = setTimeout(() => mostrar(a), ESPERA_MOUSE_MS);
  });
  document.addEventListener('pointerout', (ev) => {
    const el = ev.target && ev.target.closest ? ev.target.closest(ALVOS) : null;
    if (!el || (ev.relatedTarget && el.contains(ev.relatedTarget))) return;
    if (el === calado) calado = null;
    if (el === aberto || !aberto) esconder();
  });
  document.addEventListener('focusin', (ev) => {
    const a = alvoDe(ev.target);
    if (!a) return;
    let teclado = true;
    try { teclado = a.el.matches(':focus-visible'); } catch (e) { /* navegador antigo: mostra */ }
    if (teclado) mostrar(a);
  });
  document.addEventListener('focusout', (ev) => { if (ev.target === aberto) esconder(); });
  document.addEventListener('pointerdown', (ev) => {
    const el = ev.target && ev.target.closest ? ev.target.closest(ALVOS) : null;
    calado = el;
    esconder();
  }, true);
  // Esc só esconde a dica; não para o evento (o Esc geral do painel continua valendo).
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && aberto) esconder(); });
  window.addEventListener('scroll', esconder, true);
  window.addEventListener('resize', esconder);
})(window.GC = window.GC || {});
