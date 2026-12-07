(function (GC) {
  // Participação e avisos no celular do Portal do Cidadão, fase 3 (spec: docs/specs/2026-11-18-vila-dourada-portal-do-cidadao-2-design.md).
  // - Seção #sec-participar (GC.htmlParticiparPortal): votações e consultas abertas e o resultado das encerradas.
  // - Na folha #p-folha, seção #aba-conta (dividida com js/portal-conta.js e js/portal-servicos.js pelo data-dono):
  //     #/participar/<ciclo>   votar (até 3 propostas) ou responder a consulta, com comentário opcional
  //     #/avisos-celular       inscrição simulada em SMS e WhatsApp e "Mensagens que você receberia"
  // Votar e se inscrever pedem a conta; ver o resultado, não. O portal mostra só números agregados.
  const esc = (t) => GC.escaparHtml(t);
  const ic = (nome) => `<i class="ti ti-${nome}" aria-hidden="true"></i>`;
  const dataBr = (iso) => iso.split('-').reverse().join('/');
  const nomeBairro = (id) => ((GC.data.bairros.find((b) => b.id === id) || {}).nome || '');
  const faltam = (iso) => {
    const d = Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${GC.relogio.hoje}T12:00:00Z`)) / 86400000);
    return d <= 0 ? 'fecha hoje' : d === 1 ? 'fecha amanhã' : `fecha em ${d} dias`;
  };
  const barra = (pct) => `<span class="pq-barra" aria-hidden="true"><span style="width:${Math.max(0, Math.min(100, pct))}%"></span></span>`;

  function htmlResultado(c) {
    const r = GC.participacao.resultado(c.id);
    if (!r) return '';
    if (r.tipo === 'prioridades') {
      return `<ol class="pq-resultado">${r.opcoes.map((o) => `<li><span class="pq-op">${esc(o.titulo)}${o.estimativaMi ? ` <small>estimativa ${esc(GC.reaisMi ? GC.reaisMi(o.estimativaMi) : `R$ ${o.estimativaMi} mi`)}</small>` : ''}</span>${barra(o.pct)}<b>${o.pct}%</b></li>`).join('')}</ol>`;
    }
    return r.perguntas.map((p) => `<p class="pq-pergunta">${esc(p.texto)}</p><ol class="pq-resultado">${p.alternativas.map((a) => `<li><span class="pq-op">${esc(a.texto)}</span>${barra(a.pct)}<b>${a.pct}%</b></li>`).join('')}</ol>`).join('');
  }

  // Seção da página: as abertas do bairro do morador (e as da cidade inteira) e os resultados das encerradas.
  GC.htmlParticiparPortal = function (bairroId, contaId = null) {
    const p = GC.participacao;
    const cab = `<header class="p-secao-cab"><div><p class="p-rotulo">Participe</p><h2 id="t-participar">Sua opinião conta</h2></div></header>`;
    if (!p) return '';
    const ciclos = p.ciclos({ bairroId: bairroId || null });
    const abertas = ciclos.filter((c) => c.situacao === 'aberto' && (bairroId || !c.bairroId));
    const encerradas = ciclos.filter((c) => c.situacao === 'encerrado').slice(0, 2);
    const cartao = (c) => {
      const votou = p.jaVotou(c.id, contaId);
      return `<li class="p-card pq-ciclo">
        <p class="pq-tipo">${ic(c.tipo === 'consulta' ? 'list-check' : 'checkbox')} ${esc(GC.TIPOS_PARTICIPACAO[c.tipo])}${c.bairroId ? ` · ${esc(nomeBairro(c.bairroId))}` : ' · cidade toda'}</p>
        <h3>${esc(c.titulo)}</h3>
        <p class="pq-frase">${esc(p.frase(c.id))}</p>
        <p class="pq-prazo">${ic('clock')} ${c.situacao === 'aberto' ? esc(faltam(c.fechaEm)) : `encerrada em ${esc(dataBr(c.fechaEm))}`}</p>
        <a class="p-btn${votou || c.situacao !== 'aberto' ? ' p-btn-sec' : ''}" href="#/participar/${esc(c.id)}">${c.situacao !== 'aberto' ? `${ic('chart-bar')} Ver o resultado` : votou ? `${ic('circle-check')} Você já participou · ver parcial` : `${ic('hand-finger')} ${c.tipo === 'consulta' ? 'Responder' : 'Votar'}`}</a></li>`;
    };
    return `${cab}
      ${bairroId ? '' : `<p class="p-secao-sub">Escolha o seu bairro para ver a votação de prioridades dele. <button type="button" class="p-link" data-trocar-bairro>Escolher meu bairro</button></p>`}
      ${abertas.length ? `<ul class="pq-ciclos">${abertas.map(cartao).join('')}</ul>` : `<p class="p-vazio">${ic('checkbox')} Nenhuma votação aberta agora.</p>`}
      ${encerradas.length ? `<h3 class="p-outros-tit">Resultados</h3><ul class="pq-ciclos">${encerradas.map(cartao).join('')}</ul>` : ''}
      <p class="p-servicos-pe"><a class="p-link" href="#/avisos-celular">${ic('device-mobile-message')} Receber avisos do seu bairro por SMS ou WhatsApp</a></p>`;
  };

  // ctx: { $, toast, bairroAtual, avisosAtuais, aoMudar }
  GC.criarPortalParticipacao = function (ctx) {
    const { $, toast } = ctx;
    const p = GC.participacao;
    const av = GC.avisosCelular;
    const conta = () => (GC.contaCidadao ? GC.contaCidadao.atual() : null);
    const el = () => $('aba-conta');
    let rota = [];
    let enviado = false;
    const cab = (titulo, sub, extra = '') => `<div class="p-cab">${extra}<h1 id="t-folha" tabindex="-1">${esc(titulo)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;
    const voltar = `<p><a class="p-link" href="#/participar">${ic('arrow-left')} Voltar ao portal</a></p>`;
    const pedirConta = (oQue) => `<section class="p-card ps-entrar"><p>${ic('user-circle')} Para ${esc(oQue)}, entre com a conta da Prefeitura. Vale um voto por conta.</p><a class="p-btn" href="#/entrar">${ic('login-2')} Entrar</a></section>`;

    function htmlCiclo(id) {
      const c = p.ciclo(id);
      if (!c) return `${cab('Votação não encontrada', '')}${voltar}`;
      const k = conta();
      const votou = k && p.jaVotou(c.id, k.id);
      const sub = `${c.bairroId ? nomeBairro(c.bairroId) : 'Cidade toda'} · ${c.situacao === 'aberto' ? faltam(c.fechaEm) : `encerrada em ${dataBr(c.fechaEm)}`}`;
      const topo = cab(c.titulo, sub, `<p class="pp-tipo">${ic(c.tipo === 'consulta' ? 'list-check' : 'checkbox')} ${esc(GC.TIPOS_PARTICIPACAO[c.tipo])}</p>`);
      const resultado = `<section class="p-card"><h2>${ic('chart-bar')} ${c.situacao === 'aberto' ? 'Parcial' : 'Resultado'}</h2><p class="pq-frase">${esc(p.frase(c.id))}</p>${htmlResultado(c)}</section>`;
      const aviso = `<p class="pc-privacidade">${ic('lock')} O portal mostra só os totais. O comentário vai para a secretaria sem o seu nome nem o seu código. Nesta demonstração, vale a conta deste aparelho: num sistema de verdade, o voto pediria a conta verificada.</p>`;
      if (c.situacao !== 'aberto') return `${topo}<p>${esc(c.texto)}</p>${resultado}${voltar}`;
      if (enviado || votou) return `${topo}<section class="p-card pp-enviado"><p>${ic('circle-check')} <b>${enviado ? 'Obrigado! Sua opinião foi registrada.' : 'Você já participou desta votação.'}</b></p><p class="p-dica">O resultado final sai em ${esc(dataBr(c.fechaEm))}.</p></section>${resultado}${voltar}`;
      if (!k) return `${topo}<p>${esc(c.texto)}</p>${pedirConta(c.tipo === 'consulta' ? 'responder' : 'votar')}${resultado}${voltar}`;
      const campos = c.tipo === 'prioridades'
        ? `<fieldset class="pq-escolhas"><legend>Escolha até ${c.maxEscolhas} ${c.maxEscolhas === 1 ? 'proposta' : 'propostas'}</legend>${c.opcoes.map((o) => `<label class="pq-escolha"><input type="checkbox" name="escolha" value="${esc(o.id)}"><span>${esc(o.titulo)}${o.estimativaMi ? `<small>Custo estimado: ${esc(GC.reaisMi ? GC.reaisMi(o.estimativaMi) : `R$ ${o.estimativaMi} mi`)}</small>` : ''}</span></label>`).join('')}</fieldset>`
        : c.perguntas.map((q) => `<fieldset class="pq-escolhas"><legend>${esc(q.texto)}</legend>${q.alternativas.map((a, i) => `<label class="pq-escolha"><input type="radio" name="resp-${esc(q.id)}" value="${i}" required><span>${esc(a)}</span></label>`).join('')}</fieldset>`).join('');
      return `${topo}<p>${esc(c.texto)}</p>
        <section class="p-card"><form class="pc-form" data-pq-form="votar">
          ${campos}
          <label class="p-campo">Comentário (opcional, só a secretaria lê) <textarea name="comentario" rows="3" maxlength="${GC.MAX_COMENTARIO_PARTICIPACAO}"></textarea></label>
          ${aviso}
          <p class="pp-erro" role="alert"></p>
          <button type="submit" class="p-btn">${ic('send')} ${c.tipo === 'consulta' ? 'Enviar respostas' : 'Votar'}</button>
        </form></section>${resultado}`;
    }

    function htmlAvisosCelular() {
      const k = conta();
      const topo = cab('Avisos no celular', 'Receba por SMS ou WhatsApp os avisos da Prefeitura para o seu bairro: chuva forte, falta de água, mudança de ônibus.', `<p class="pc-selo">${ic('presentation')} Demonstração · nada é enviado</p>`);
      if (!k) return `${topo}${pedirConta('se inscrever')}`;
      const i = av.daConta(k.id);
      const bairros = GC.data.bairros.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      const marcadoB = (id) => (i ? i.bairros.includes(id) : id === k.bairroId);
      const msgs = i ? GC.mensagensSimuladas(i, ctx.avisosAtuais()) : [];
      return `${topo}
        ${i ? `<section class="p-card"><h2>${ic('message-2')} Mensagens que você receberia agora</h2>
          <p class="p-dica">Para o número fictício ${esc(i.numero)}. É só uma prévia: nada sai deste portal.</p>
          ${msgs.length ? `<ul class="pq-msgs">${msgs.map((m) => `<li class="${esc(m.canal)}"><span class="pq-canal">${ic(m.canal === 'sms' ? 'message' : 'brand-whatsapp')} ${esc(GC.CANAIS_AVISO_CELULAR[m.canal])}</span><p>${esc(m.texto)}</p></li>`).join('')}</ul>`
            : `<p class="p-vazio">${ic('circle-check')} Nenhum aviso dos seus temas para os seus bairros agora.</p>`}</section>` : ''}
        <section class="p-card"><h2>${ic('device-mobile-message')} ${i ? 'Suas escolhas' : 'Quero receber'}</h2>
          <form class="pc-form" data-pq-form="avisos">
            <fieldset class="pq-escolhas pq-linha"><legend>Por onde</legend>${Object.entries(GC.CANAIS_AVISO_CELULAR).map(([id, nome]) => `<label class="pq-escolha"><input type="checkbox" name="canal" value="${id}"${!i || i.canais.includes(id) ? ' checked' : ''}><span>${esc(nome)}</span></label>`).join('')}</fieldset>
            <fieldset class="pq-escolhas"><legend>Sobre o quê</legend>${Object.entries(GC.TEMAS_AVISO_CELULAR).map(([id, t]) => `<label class="pq-escolha"><input type="checkbox" name="tema" value="${id}"${!i || i.temas.includes(id) ? ' checked' : ''}><span>${esc(t.nome)}</span></label>`).join('')}</fieldset>
            <details class="pq-bairros"${i && i.bairros.length > 1 ? ' open' : ''}><summary>${ic('map-pin')} Bairros: ${esc((i ? i.bairros : [k.bairroId]).map(nomeBairro).join(', '))}</summary>
              <div class="pq-escolhas">${bairros.map((b) => `<label class="pq-escolha"><input type="checkbox" name="bairro" value="${b.id}"${marcadoB(b.id) ? ' checked' : ''}><span>${esc(b.nome)}</span></label>`).join('')}</div></details>
            <p class="po-privacidade">${ic('lock')} <span>Nenhum telefone de verdade é pedido: a conta usa um número fictício. A Prefeitura vê só quantas pessoas estão inscritas em cada bairro.</span></p>
            <p class="pp-erro" role="alert"></p>
            <div class="pp-pe">${i ? `<button type="button" class="p-btn p-btn-sec" data-pq="cancelar">${ic('bell-off')} Parar de receber</button>` : ''}<button type="submit" class="p-btn">${ic('bell-ringing')} ${i ? 'Salvar escolhas' : 'Quero receber'}</button></div>
          </form></section>`;
    }

    function htmlAtual() {
      if (rota[0] === 'participar') return htmlCiclo(decodeURIComponent(rota[1] || ''));
      if (rota[0] === 'avisos-celular') return htmlAvisosCelular();
      return '';
    }
    function desenhar(focar) {
      const raiz = el();
      if (raiz.dataset.dono !== 'participacao') return;
      raiz.innerHTML = htmlAtual();
      ligar(raiz);
      if (focar) { const t = $('t-folha'); if (t) t.focus({ preventScroll: true }); const caixa = raiz.closest('.p-folha-caixa'); if (caixa) caixa.scrollTop = 0; }
    }
    const ERROS = { escolha: 'Escolha pelo menos uma proposta.', escolhas_demais: 'Escolha no máximo 3 propostas.', resposta: 'Responda todas as perguntas.', ja_votou: 'Você já participou desta votação.', fechado: 'Esta votação já fechou.', conta: 'Entre com a conta da Prefeitura.', canal: 'Escolha SMS, WhatsApp ou os dois.', bairro: 'Escolha pelo menos um bairro.', tema: 'Escolha pelo menos um tema.' };
    function ligar(raiz) {
      const f = raiz.querySelector('[data-pq-form="votar"]');
      if (f) {
        const c = p.ciclo(decodeURIComponent(rota[1]));
        if (c && c.tipo === 'prioridades') f.querySelectorAll('input[name="escolha"]').forEach((cb) => { cb.onchange = () => {
          const n = f.querySelectorAll('input[name="escolha"]:checked').length;
          f.querySelectorAll('input[name="escolha"]:not(:checked)').forEach((x) => { x.disabled = n >= c.maxEscolhas; });
        }; });
        f.onsubmit = (e) => {
          e.preventDefault();
          const fd = new FormData(f);
          const k = conta();
          const respostas = {};
          if (c.tipo === 'consulta') c.perguntas.forEach((q) => { respostas[q.id] = fd.get(`resp-${q.id}`); });
          const r = p.votar(c.id, { contaId: k ? k.id : null, escolhas: fd.getAll('escolha'), respostas, comentario: fd.get('comentario') });
          if (!r.ok) { f.querySelector('.pp-erro').textContent = ERROS[r.motivo] || 'Não deu para registrar. Tente de novo.'; return; }
          enviado = true;
          toast('Obrigado! Sua opinião foi registrada.');
          desenhar(true);
          ctx.aoMudar();
        };
      }
      const fa = raiz.querySelector('[data-pq-form="avisos"]');
      if (fa) fa.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(fa);
        const r = av.inscrever(conta().id, { canais: fd.getAll('canal'), temas: fd.getAll('tema'), bairros: fd.getAll('bairro') });
        if (!r.ok) { fa.querySelector('.pp-erro').textContent = ERROS[r.motivo] || 'Não deu para salvar.'; return; }
        toast('Pronto! Veja acima as mensagens que você receberia.');
        desenhar(true);
        ctx.aoMudar();
      };
      const cancelar = raiz.querySelector('[data-pq="cancelar"]');
      if (cancelar) cancelar.onclick = () => { av.cancelar(conta().id); toast('Você não recebe mais avisos no celular.'); desenhar(false); ctx.aoMudar(); };
    }
    if (p) p.assinar(() => { if (rota[0] === 'participar') desenhar(false); });

    return {
      trata: (partes) => (partes[0] === 'participar' && !!partes[1]) || partes[0] === 'avisos-celular',
      mostrar(partes, { focar = false } = {}) {
        const antes = rota.join('/');
        rota = partes;
        el().dataset.dono = 'participacao';
        if (antes !== rota.join('/')) enviado = false;
        desenhar(focar || antes !== rota.join('/'));
      },
      titulo: () => (rota[0] === 'avisos-celular' ? 'Avisos no celular' : 'Participe'),
      recarregar() { if (rota.length) desenhar(false); },
    };
  };
})(window.GC = window.GC || {});
