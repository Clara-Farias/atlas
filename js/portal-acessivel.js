(function (GC) {
  // Barra de acessibilidade do Portal do Cidadão (fase 5 das melhorias da versão da Clara): tamanho da letra
  // (A, A+, A++), alto contraste e "Ouvir os avisos". Põe data-letra e data-contraste no <html>, os mesmos nomes do
  // painel; o portal tem as regras próprias em css/portal-acessivel.css (nunca no mapa: o MapLibre erra o clique com
  // zoom). "Ouvir" usa a dona única da fala (GC.falaMaia, js/voz.js). A escolha fica em gc.portal.acessivel, só
  // neste aparelho.
  const CHAVE = 'gc.portal.acessivel';
  const LETRAS = [['normal', 'A', 'Letra normal'], ['grande', 'A+', 'Letra grande'], ['maior', 'A++', 'Letra maior']];
  const ler = () => { try { return Object.assign({ letra: 'normal', contraste: 'normal' }, JSON.parse(window.localStorage.getItem(CHAVE)) || {}); } catch (e) { return { letra: 'normal', contraste: 'normal' }; } };
  const gravar = (v) => { try { window.localStorage.setItem(CHAVE, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } };
  const ic = (n) => `<i class="ti ti-${n}" aria-hidden="true"></i>`;

  // O que "Ouvir os avisos" lê: a manchete da capa e os avisos da seção, sem botões nem selos.
  GC.textoAvisosPortal = function () {
    const partes = [];
    const t = document.getElementById('t-inicio');
    const sub = document.getElementById('p-inicio-sub');
    if (t) partes.push(t.textContent.trim());
    if (sub && sub.textContent.trim()) partes.push(sub.textContent.trim());
    const av = document.getElementById('sec-avisos');
    const txt = GC.textoParaFala ? GC.textoParaFala(av, 900) : (av ? av.textContent.replace(/\s+/g, ' ').trim() : '');
    if (txt) partes.push(txt);
    return partes.filter(Boolean).join('. ').replace(/\.\./g, '.');
  };

  function montar() {
    const barra = document.getElementById('p-acess');
    if (!barra) return;
    let v = ler();
    const h = document.documentElement;
    const aplicar = () => {
      h.dataset.letra = v.letra;
      h.dataset.contraste = v.contraste;
    };
    aplicar();
    const temVoz = !!(GC.falaMaia && GC.falaMaia.suportada);
    barra.innerHTML = `<div class="p-acess-in">
      <span class="p-acess-rot" id="p-acess-letra">Tamanho da letra</span>
      <span class="p-acess-grupo" role="group" aria-labelledby="p-acess-letra">${LETRAS.map(([id, rot, nome]) => `<button type="button" class="p-acess-btn p-acess-${id}" data-letra="${id}" aria-pressed="${v.letra === id}" aria-label="${nome}">${rot}</button>`).join('')}</span>
      <button type="button" class="p-acess-btn p-acess-larga" data-contraste aria-pressed="${v.contraste === 'reforcado'}">${ic('contrast')} Alto contraste</button>
      ${temVoz ? `<button type="button" class="p-acess-btn p-acess-larga" data-ouvir aria-pressed="false">${ic('volume')} <span>Ouvir os avisos</span></button>` : ''}
    </div>`;
    const marcar = () => {
      barra.querySelectorAll('[data-letra]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.letra === v.letra)));
      barra.querySelector('[data-contraste]').setAttribute('aria-pressed', String(v.contraste === 'reforcado'));
    };
    barra.addEventListener('click', (e) => {
      const l = e.target.closest('[data-letra]');
      if (l) { v = Object.assign({}, v, { letra: l.dataset.letra }); gravar(v); aplicar(); marcar(); return; }
      if (e.target.closest('[data-contraste]')) { v = Object.assign({}, v, { contraste: v.contraste === 'reforcado' ? 'normal' : 'reforcado' }); gravar(v); aplicar(); marcar(); return; }
      const o = e.target.closest('[data-ouvir]');
      if (o) {
        const marcarOuvir = (falando) => { o.setAttribute('aria-pressed', String(falando)); o.innerHTML = `${ic(falando ? 'player-stop' : 'volume')} <span>${falando ? 'Parar de ouvir' : 'Ouvir os avisos'}</span>`; };
        if (o.getAttribute('aria-pressed') === 'true') { GC.falaMaia.parar(); marcarOuvir(false); return; }
        if (GC.falaMaia.falar(GC.textoAvisosPortal() || 'Nenhum aviso agora.', { aoFim: () => marcarOuvir(false) })) marcarOuvir(true);
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})(window.GC = window.GC || {});
