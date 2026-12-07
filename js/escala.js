(function (GC) {
  // Escala dos servidores: o regime (pela unidade), os dias de plantão, expediente, sobreaviso e folga, e as férias
  // e as ausências que o retrato passa. Só lógica, sem DOM. Carregado no painel e no
  // portal do servidor: é o que o painel sabe da vida funcional (nada de salário nem de banco de horas, que moram em
  // js/data-funcional.js, só no servidor.html). Fictício e determinístico pelo id da pessoa.
  // Spec: docs/specs/2026-11-18-vila-dourada-portal-do-servidor-2-design.md (fase 3).
  const DIA = 86400000;
  function semente(texto) {
    let h = 2166136261;
    for (let i = 0; i < texto.length; i += 1) { h ^= texto.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  GC.sementeDoTexto = semente;
  const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dataLocal = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
  GC.isoDoDia = isoDe;
  GC.diaDoIso = dataLocal;

  GC.REGIMES_FUNCIONAL = {
    plantao_12x36: { nome: 'Plantão 12x36', padrao: 'Plantão de 12 horas, das 7h às 19h, com 36 horas de folga' },
    turno: { nome: 'Turno', padrao: 'Turno das 6h às 14h20, de segunda a sábado' },
    expediente: { nome: 'Expediente', padrao: 'Das 8h às 17h, de segunda a sexta' },
  };
  GC.TIPOS_ESCALA = {
    expediente: { nome: 'Expediente', icone: 'briefcase' }, plantao: { nome: 'Plantão', icone: 'moon-stars' },
    sobreaviso: { nome: 'Sobreaviso', icone: 'phone-call' }, folga: { nome: 'Folga', icone: 'beach' }, ferias: { nome: 'Férias', icone: 'plane' },
  };
  // Regime pela unidade: SAMU, Guarda e Defesa Civil de campo em plantão 12x36; coleta em turno; o resto em expediente,
  // com sobreaviso em sábados alternados para quem é de campo (tem equipe).
  GC.regimeDe = function (u) {
    const un = (u && u.unidade) || '';
    if (/samu|guarda/i.test(un) || (u && u.area === 'defesa_civil' && u.equipeId)) return 'plantao_12x36';
    if (/coleta/i.test(un)) return 'turno';
    return 'expediente';
  };
  GC.padraoDaEscala = (u) => GC.REGIMES_FUNCIONAL[GC.regimeDe(u)].padrao + (GC.regimeDe(u) === 'expediente' && u && u.equipeId ? ', com sobreaviso em sábados alternados' : '');

  // Um dia da escala ('aaaa-mm-dd'): { dia, tipo, inicio?, fim? }. ausencias: as férias já tiradas do retrato
  // (portal).
  GC.diaDaEscala = function (u, iso, ausencias = []) {
    const aus = ausencias.find((x) => iso >= x.de && iso <= x.ate);
    if (aus) return { dia: iso, tipo: aus.tipo === 'folga' ? 'folga' : 'ferias', pedido: aus.protocolo || null };
    const regime = GC.regimeDe(u);
    const data = dataLocal(iso);
    const sem = data.getDay();
    if (regime === 'plantao_12x36') {
      const n = Math.round((data - new Date(data.getFullYear(), 0, 1)) / DIA);
      return (n + (semente(u.id) % 2)) % 2 === 0 ? { dia: iso, tipo: 'plantao', inicio: '07:00', fim: '19:00' } : { dia: iso, tipo: 'folga' };
    }
    if (regime === 'turno') return sem === 0 ? { dia: iso, tipo: 'folga' } : { dia: iso, tipo: 'expediente', inicio: '06:00', fim: '14:20' };
    if (sem >= 1 && sem <= 5) return { dia: iso, tipo: 'expediente', inicio: '08:00', fim: '17:00' };
    if (u.equipeId && sem === 6 && Math.floor((data.getDate() - 1) / 7) % 2 === semente(`${u.id}|sa`) % 2) return { dia: iso, tipo: 'sobreaviso', inicio: '08:00', fim: '18:00' };
    return { dia: iso, tipo: 'folga' };
  };
  GC.escalaDoMes = function (u, aaaamm, ausencias = []) {
    const [a, m] = aaaamm.split('-').map(Number);
    const ultimo = new Date(a, m, 0).getDate();
    return Array.from({ length: ultimo }, (_, i) => GC.diaDaEscala(u, isoDe(new Date(a, m - 1, i + 1)), ausencias));
  };

  // Disponibilidade para o painel ("Passar demanda", sala de crise): a folga do dia pela escala, que não impede nada.
  // { tipo: 'ferias' | 'folga', ate } ou null. hoje: 'aaaa-mm-dd' (padrão: o do relógio).
  GC.disponibilidadeServidor = function (u, hoje = GC.relogio ? GC.relogio.hoje : isoDe(new Date())) {
    if (!u) return null;
    return GC.diaDaEscala(u, hoje).tipo === 'folga' ? { tipo: 'folga', ate: hoje } : null;
  };
  GC.textoDisponibilidade = (d) => (!d ? '' : d.tipo === 'ferias' ? `De férias até ${d.ate.slice(8, 10)}/${d.ate.slice(5, 7)}` : 'De folga hoje');
})(window.GC = window.GC || {});
