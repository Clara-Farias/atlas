// Validação dos formulários na linha, no lugar do balão do navegador. Vale para todo <form> sem `novalidate`
// (os com `novalidate` têm validação própria: entrar, prazos, personalização…) e para todo campo com as regras
// nativas (required, type, min, max, minlength, pattern).
// - Nunca marca erro enquanto a pessoa digita num campo que ela ainda não deixou.
// - Confere ao sair do campo pela primeira vez (o obrigatório vazio também).
// - O erro some ao voltar ao campo ou na primeira tecla; volta a conferir na próxima saída.
// - Ao enviar com erro, mostra a mensagem em cada campo e leva o foco ao primeiro.
// Mensagem própria de um campo: data-erro="…". Tirar um trecho: data-sem-validacao.
(function () {
  const GC = (window.GC = window.GC || {});

  const dataBr = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v).split('-').reverse().join('/') : v);

  // Texto do erro: começa pelo que fazer, nunca pelo "inválido".
  function mensagemDoCampo(c) {
    const v = c.validity || {};
    const tipo = String(c.type || '').toLowerCase();
    const tag = String(c.tagName || '').toLowerCase();
    const attr = (n) => (c.getAttribute ? c.getAttribute(n) : null);
    if (v.valid) return '';
    if (v.customError) return c.validationMessage || 'Confira este campo.';
    if (attr('data-erro')) return attr('data-erro');
    if (v.valueMissing) {
      if (tag === 'select' || tipo === 'select-one' || tipo === 'select-multiple') return 'Escolha uma opção.';
      if (tipo === 'radio') return 'Escolha uma das opções.';
      if (tipo === 'checkbox') return 'Marque esta caixa para seguir.';
      if (tipo === 'file') return 'Escolha um arquivo.';
      if (tipo === 'email') return 'Digite o e-mail.';
      if (tipo === 'date') return 'Escolha a data.';
      return 'Preencha este campo.';
    }
    if (v.typeMismatch) {
      if (tipo === 'email') return 'Digite um e-mail como nome@exemplo.com.';
      if (tipo === 'url') return 'Digite um endereço que comece com https://.';
      return 'Confira o formato.';
    }
    if (v.badInput) return tipo === 'number' ? 'Digite só números.' : 'Digite a data completa.';
    if (v.tooShort) {
      const n = Number(attr('minlength') || c.minLength);
      return `Use pelo menos ${n} ${n === 1 ? 'caractere' : 'caracteres'}.`;
    }
    if (v.tooLong) return `Use até ${Number(attr('maxlength') || c.maxLength)} caracteres.`;
    if (v.rangeUnderflow) return tipo === 'date' ? `Escolha uma data a partir de ${dataBr(attr('min'))}.` : `Use um valor a partir de ${attr('min')}.`;
    if (v.rangeOverflow) return tipo === 'date' ? `Escolha uma data até ${dataBr(attr('max'))}.` : `Use um valor até ${attr('max')}.`;
    if (v.stepMismatch) return `Use um valor de ${attr('step')} em ${attr('step')}.`;
    if (v.patternMismatch) return attr('title') || 'Confira o formato pedido.';
    return c.validationMessage || 'Confira este campo.';
  }
  GC.mensagemDoCampo = mensagemDoCampo;

  if (typeof document === 'undefined' || !document.addEventListener) return;

  const CAMPOS = 'input, select, textarea';
  const SEM = /^(hidden|submit|button|reset|image)$/;
  let seq = 0;
  let focoNosso = false; // o foco que o envio leva ao primeiro erro não apaga a mensagem

  function elegivel(el) {
    if (!el || !el.matches || !el.matches(CAMPOS) || SEM.test(el.type)) return false;
    const f = el.form;
    // Com novalidate o formulário cuida de si; data-validar devolve a conferência ao sair do campo (o envio chama reportValidity()).
    return !!f && (!f.noValidate || f.hasAttribute('data-validar')) && !el.closest('[data-sem-validacao]') && el.willValidate;
  }

  // Rádios e caixas do mesmo nome são um campo só: o erro vai para o grupo.
  function grupo(el) {
    if (el.type !== 'radio' || !el.name || !el.form) return [el];
    return [...el.form.querySelectorAll('input[type="radio"]')].filter((r) => r.name === el.name);
  }
  function lugarDaMensagem(el) {
    if (el.type === 'radio') return el.closest('fieldset, [role="radiogroup"]') || el.closest('label') || el.parentElement;
    return el.closest('label') || null;
  }

  function mostrar(el, texto) {
    const campos = grupo(el);
    const dono = campos[0];
    let id = dono.dataset.erroId;
    let msg = id ? document.getElementById(id) : null;
    if (!msg) {
      id = `campo-erro-${++seq}`;
      msg = document.createElement('small');
      msg.className = 'campo-erro';
      msg.id = id;
      msg.setAttribute('role', 'alert');
      const lugar = lugarDaMensagem(dono);
      if (lugar) lugar.appendChild(msg); else dono.insertAdjacentElement('afterend', msg);
    }
    msg.innerHTML = `<i class="ti ti-alert-circle" aria-hidden="true"></i><span></span>`;
    msg.lastChild.textContent = texto;
    campos.forEach((c) => {
      c.dataset.erroId = id;
      c.setAttribute('aria-invalid', 'true');
      const desc = (c.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      if (!desc.includes(id)) c.setAttribute('aria-describedby', [...desc, id].join(' '));
    });
  }

  function limpar(el) {
    const campos = grupo(el);
    const id = campos[0].dataset.erroId;
    if (!id) return;
    const msg = document.getElementById(id);
    if (msg) msg.remove();
    campos.forEach((c) => {
      delete c.dataset.erroId;
      c.removeAttribute('aria-invalid');
      const desc = (c.getAttribute('aria-describedby') || '').split(/\s+/).filter((x) => x && x !== id);
      if (desc.length) c.setAttribute('aria-describedby', desc.join(' ')); else c.removeAttribute('aria-describedby');
    });
  }

  function conferir(el) {
    if (el.validity.valid) { limpar(el); return true; }
    mostrar(el, mensagemDoCampo(el));
    return false;
  }

  // Sair do campo confere. Não confere quando a janela perdeu o foco (trocou de aba) nem quando o campo vazio foi
  // deixado para clicar num botão que não envia (Cancelar, Fechar): ali a pessoa está desistindo, não errando.
  document.addEventListener('focusout', (e) => {
    const el = e.target;
    if (!elegivel(el)) return;
    if (!document.hasFocus()) return;
    const para = e.relatedTarget;
    const vazio = el.type === 'radio' || el.type === 'checkbox' ? false : !String(el.value || '').trim();
    if (vazio && para && para.matches && para.matches('button, [role="button"]')
      && (para.type === 'button' || para.type === 'reset' || para.formNoValidate || para.form !== el.form
        || /^(voltar|cancelar|fechar)$/.test(para.value || ''))) return;
    // Num grupo de rádios, só confere quando o foco sai do grupo.
    if (el.type === 'radio' && para && para.type === 'radio' && para.name === el.name && para.form === el.form) return;
    el.dataset.tocado = '1';
    conferir(el);
  }, true);

  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (focoNosso || !el || !el.dataset || !el.dataset.erroId) return;
    limpar(el);
  }, true);

  const aoMexer = (e) => {
    const el = e.target;
    if (el && el.dataset && el.dataset.erroId) limpar(el);
  };
  document.addEventListener('input', aoMexer, true);
  document.addEventListener('change', aoMexer, true);

  // Envio com erro: o navegador dispara `invalid` em cada campo, na ordem da página. Troca o balão pela mensagem na
  // linha e leva o foco ao primeiro (também vale para o reportValidity() das telas).
  let primeiro = null;
  document.addEventListener('invalid', (e) => {
    const el = e.target;
    if (!el || !el.matches || !el.matches(CAMPOS) || !el.form || el.closest('[data-sem-validacao]')) return;
    e.preventDefault();
    el.dataset.tocado = '1';
    mostrar(el, mensagemDoCampo(el));
    if (primeiro) return;
    primeiro = el;
    setTimeout(() => {
      const alvo = primeiro;
      primeiro = null;
      if (!alvo.isConnected) return;
      focoNosso = true;
      try { alvo.focus({ preventScroll: true }); } finally { focoNosso = false; }
      // Sacudida curta no primeiro campo com erro (identidade-visual/proposta-v2.md, movimento); o CSS a tira com reduzir movimento.
      alvo.classList.remove('campo-tremer');
      void alvo.offsetWidth;
      alvo.classList.add('campo-tremer');
      setTimeout(() => alvo.classList.remove('campo-tremer'), 400); // por tempo: aba em segundo plano não dispara animationend
      const suave = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      alvo.scrollIntoView({ block: 'center', behavior: suave ? 'smooth' : 'auto' });
    }, 0);
  }, true);

  GC.formularios = { conferir, mostrar, limpar };
})();
