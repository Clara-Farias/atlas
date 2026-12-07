(function (GC) {
  // "Explicar os termos" (jeito de usar, fase 2): o que cada palavra técnica quer dizer, em uma linha, no tom de voz.
  // As telas marcam a palavra com GC.termo(id, texto); com "Explicar os termos" ligado (html[data-explicar], pelo
  // js/uso.js), ela ganha um "?" e, ao passar o mouse, focar ou tocar, a explicação aparece num balão.
  // Desligado, é texto comum (css/leitura.css). O tests/glossario.test.js cobra que todo GC.termo usado em js/ tenha
  // explicação aqui.
  GC.GLOSSARIO = {
    dotacao: { nome: 'Dotação', texto: 'O dinheiro que o orçamento do ano reserva para a secretaria ou o programa.' },
    empenhado: { nome: 'Empenhado', texto: 'O dinheiro já reservado para um gasto contratado. Ainda não foi pago.' },
    liquidado: { nome: 'Liquidado', texto: 'O serviço foi entregue e conferido. É o que chamamos de "executado".' },
    executado: { nome: 'Executado', texto: 'O que já foi entregue e conferido (o liquidado), em relação ao previsto no ano.' },
    pago: { nome: 'Pago', texto: 'O dinheiro que já saiu do caixa da Prefeitura.' },
    disponivel: { nome: 'Disponível', texto: 'O que sobra da dotação e ainda não foi reservado para nenhum gasto.' },
    dea: { nome: 'Exercícios anteriores (DEA)', texto: 'Conta de um ano que já fechou, paga com o orçamento de agora depois de a Prefeitura reconhecer a dívida.' },
    remanejamento: { nome: 'Remanejamento', texto: 'Tirar dinheiro de um programa do orçamento para pôr em outro.' },
    projecao: { nome: 'Projeção', texto: 'Onde o gasto deve chegar em dezembro, se o ritmo dos últimos meses continuar.' },
    aditivo: { nome: 'Aditivo', texto: 'Mudança num contrato já assinado: mais valor, mais prazo ou outra condição. A lei limita o acréscimo de valor.' },
    sla: { nome: 'SLA', texto: 'A qualidade combinada no contrato, medida todo mês (por exemplo, % de lâmpadas trocadas no prazo).' },
    glosa: { nome: 'Glosa', texto: 'Desconto no pagamento quando o serviço não foi entregue como o contrato pede.' },
    vigencia: { nome: 'Vigência', texto: 'O período em que o contrato vale. Depois disso, é preciso prorrogar ou contratar de novo.' },
    pp: { nome: 'p.p. (pontos percentuais)', texto: 'A diferença entre duas porcentagens. De 60% para 75% são 15 p.p.' },
    piso: { nome: 'Piso', texto: 'O mínimo que a lei manda gastar: 25% da receita na Educação e 15% na Saúde.' },
    lrf: { nome: 'LRF', texto: 'A Lei de Responsabilidade Fiscal, que limita, por exemplo, quanto a Prefeitura gasta com pessoal.' },
    rcl: { nome: 'RCL', texto: 'Receita corrente líquida: o que a Prefeitura arrecada no ano, base dos limites da LRF.' },
    pactuada: { nome: 'Meta pactuada', texto: 'A meta combinada entre o prefeito e a secretaria para um indicador.' },
    ocorrencia: { nome: 'Ocorrência', texto: 'Um problema na cidade que uma secretaria precisa resolver, com prazo.' },
    regra_alerta: { nome: 'Regra de alerta', texto: 'A condição que faz o painel avisar sozinho, como "leitos acima de 90%".' },
    gabinete: { nome: 'Gabinete de crise', texto: 'A sala onde as secretarias se juntam para cuidar de uma situação grave, como uma enchente.' },
  };

  const esc = (t) => (GC.escaparHtml ? GC.escaparHtml(t) : String(t));
  // A palavra marcada. Com "Explicar os termos" ligado na hora de desenhar, ela entra na ordem do Tab.
  GC.termo = function (id, texto) {
    const g = GC.GLOSSARIO[id];
    const t = texto == null ? (g ? g.nome : id) : texto;
    if (!g) return esc(t);
    const ligado = typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset.explicar;
    return `<span class="termo" data-termo="${esc(id)}"${ligado ? ` tabindex="0" aria-label="${esc(`${t}: ${g.texto}`)}"` : ''}>${esc(t)}</span>`;
  };

  // O balão: um só, preso ao <body> (fora de qualquer contêiner com zoom).
  if (typeof document === 'undefined' || !document.addEventListener) return;
  let dica = null;
  let aberto = null;
  const ligado = () => !!document.documentElement.dataset.explicar;
  function mostrar(el) {
    const g = GC.GLOSSARIO[el.dataset.termo];
    if (!g || !ligado()) return;
    if (!dica) { dica = document.createElement('div'); dica.className = 'termo-dica'; dica.setAttribute('role', 'tooltip'); document.body.appendChild(dica); }
    dica.innerHTML = `<b>${esc(g.nome)}</b>${esc(g.texto)}`;
    dica.hidden = false;
    const r = el.getBoundingClientRect();
    const z = (GC.escalaTela ? GC.escalaTela() : 1); // em pixels da tela; no fim, divide pela escala do painel
    const w = dica.offsetWidth * z;
    const h = dica.offsetHeight * z;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const top = r.top - h - 8 >= 8 ? r.top - h - 8 : r.bottom + 8;
    dica.style.left = `${left / z}px`;
    dica.style.top = `${top / z}px`;
    aberto = el;
  }
  function esconder() { if (dica) dica.hidden = true; aberto = null; }
  const alvo = (ev) => (ev.target && ev.target.closest ? ev.target.closest('.termo[data-termo]') : null);
  document.addEventListener('mouseover', (ev) => { const t = alvo(ev); if (t) mostrar(t); });
  document.addEventListener('mouseout', (ev) => { if (alvo(ev)) esconder(); });
  document.addEventListener('focusin', (ev) => { const t = alvo(ev); if (t) mostrar(t); });
  document.addEventListener('focusout', (ev) => { if (alvo(ev)) esconder(); });
  // No toque: tocar mostra; tocar de novo (ou fora) esconde.
  document.addEventListener('click', (ev) => { const t = alvo(ev); if (t && ligado()) { if (aberto === t) esconder(); else mostrar(t); } else if (aberto) esconder(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && aberto) esconder(); });
  window.addEventListener('scroll', esconder, true);
})(window.GC = window.GC || {});
