(function (GC) {
  // Fotos de campo das demandas (antes, durante e depois). As imagens moram fora do registro das demandas, uma chave
  // por foto (gc.fotos.<cidade>.<id>), para o registro continuar leve e o evento storage das demandas não carregar
  // imagem; o índice (gc.fotos.<cidade>) guarda só { id, t, tarefaId }. A demanda guarda a referência
  // (t.campo.fotos, js/tarefas.js). Ficam só neste navegador: o protótipo não tem servidor.
  // Spec: docs/specs/2026-11-18-vila-dourada-portal-do-servidor-2-design.md (fase 1).
  const DIA = 1440 * 60000;
  // Teto por momento de cada demanda (o registro das demandas confere) e da cidade (aqui).
  GC.LIMITES_FOTOS_CAMPO = { porMomento: 4, porCidade: 120, apagarFechadasHaDias: 30, lado: 640 };
  GC.ERRO_FOTO_CAMPO = 'Não coube no aparelho. Tente uma foto só, ou conclua com o motivo.';

  // armazenamento: { ler(k), gravar(k, v) } (v null apaga). tarefaFechadaEm(tarefaId) → ms em que a demanda
  // fechou, ou null se continua aberta (padrão: GC.tarefas).
  GC.criarFotosCampo = function ({ armazenamento, prefixo = 'gc.fotos', agora = () => (GC.agora ? GC.agora() : Date.now()), tarefaFechadaEm } = {}) {
    const memoria = {};
    const A = armazenamento || {
      ler: (k) => (k in memoria ? memoria[k] : null),
      gravar: (k, v) => { if (v == null) delete memoria[k]; else memoria[k] = v; return true; },
    };
    const fechadaEm = tarefaFechadaEm || ((id) => {
      const t = GC.tarefas && GC.tarefas.buscar(id);
      if (!t) return 0; // a demanda sumiu: a foto pode sair
      return GC.tarefaAberta(t) ? null : (t.feitaEm || t.criadaEm || 0);
    });
    const indice = () => { const v = A.ler(prefixo); return Array.isArray(v) ? v : []; };
    let seq = 0;

    // Abre espaço no teto da cidade: apaga as mais antigas de demandas fechadas há mais de 30 dias.
    function abrirEspaco(lista) {
      const L = GC.LIMITES_FOTOS_CAMPO;
      if (lista.length < L.porCidade) return lista;
      const limite = agora() - L.apagarFechadasHaDias * DIA;
      const apagaveis = lista.filter((f) => { const em = fechadaEm(f.tarefaId); return em != null && em < limite; }).sort((a, b) => a.t - b.t);
      const sobra = new Set(apagaveis.slice(0, lista.length - L.porCidade + 1).map((f) => f.id));
      sobra.forEach((id) => A.gravar(`${prefixo}.${id}`, null));
      return lista.filter((f) => !sobra.has(f.id));
    }

    // guardar(dataUrl, { tarefaId }) → id, ou null quando não coube (teto da cidade sem nada para apagar, ou o
    // navegador recusou: QuotaExceededError).
    function guardar(dataUrl, { tarefaId = null } = {}) {
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
      const lista = abrirEspaco(indice());
      if (lista.length >= GC.LIMITES_FOTOS_CAMPO.porCidade) return null;
      // Só para não repetir o id entre abas; não é segredo. Sem crypto (testes), fica 0.
      const sorteio = () => { try { return globalThis.crypto.getRandomValues(new Uint16Array(1))[0] % 1296; } catch (e) { return 0; } };
      const id = `fc-${agora().toString(36)}${(++seq).toString(36)}${sorteio().toString(36)}`;
      try {
        if (A.gravar(`${prefixo}.${id}`, dataUrl) === false) return null;
        lista.push({ id, t: agora(), tarefaId });
        if (A.gravar(prefixo, lista) === false) { A.gravar(`${prefixo}.${id}`, null); return null; }
      } catch (e) {
        try { A.gravar(`${prefixo}.${id}`, null); } catch (e2) { /* nada a desfazer */ }
        return null;
      }
      return id;
    }
    const ler = (id) => (id ? A.ler(`${prefixo}.${id}`) || null : null);
    function remover(id) {
      if (!id) return false;
      A.gravar(`${prefixo}.${id}`, null);
      A.gravar(prefixo, indice().filter((f) => f.id !== id));
      return true;
    }
    return { guardar, ler, remover, quantas: () => indice().length, chave: prefixo };
  };

  // Reduz a foto no navegador (lado maior `lado` px, JPEG) antes de guardar. Devolve uma Promise com o data URL.
  GC.reduzirFoto = function (arquivo, { lado = GC.LIMITES_FOTOS_CAMPO.lado, qualidade = 0.6 } = {}) {
    return new Promise((resolve, reject) => {
      if (!arquivo || !/^image\//.test(arquivo.type || '')) { reject(new Error('foto')); return; }
      const leitor = new FileReader();
      leitor.onerror = reject;
      leitor.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const k = Math.min(1, lado / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k);
          c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', qualidade));
        };
        img.src = leitor.result;
      };
      leitor.readAsDataURL(arquivo);
    });
  };

  // Instância do navegador, por cidade. Sem localStorage (testes), só memória.
  const local = (() => { try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch (e) { return null; } })();
  GC.CHAVE_FOTOS_CAMPO = `gc.fotos.${GC.cidade ? GC.cidade.id : 'media'}`;
  GC.fotosCampo = GC.criarFotosCampo(local ? {
    prefixo: GC.CHAVE_FOTOS_CAMPO,
    armazenamento: {
      ler(k) { const v = local.getItem(k); if (v == null) return null; if (v.startsWith('data:')) return v; try { return JSON.parse(v); } catch (e) { return null; } },
      // A imagem vai como texto puro; o índice, em JSON. Cheio (QuotaExceededError): devolve false.
      gravar(k, v) { try { if (v == null) local.removeItem(k); else local.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch (e) { return false; } },
    },
  } : { prefixo: GC.CHAVE_FOTOS_CAMPO });
})(window.GC = window.GC || {});
