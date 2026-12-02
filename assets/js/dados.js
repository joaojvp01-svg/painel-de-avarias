/* Camada de dados do site.
   - Lê os arquivos publicados em /data (ocorrencias.json, itens.json, avarias_cd.json, meta.json).
   - Guarda no navegador (IndexedDB) as atualizações feitas pela aba "Atualizar dados";
     a versão mais recente (publicada ou local) é a que aparece no painel.
   - Calcula os indicadores (dash.calc) e avisa as telas (dash.onData) quando algo muda. */
const dash = (() => {
  const DATASETS = ['ocorrencias', 'itens', 'avarias_cd'];
  const fontes = new Map();   // id -> { status, data, meta, origem }
  const calcs = new Map();    // id -> { inputs, fn }
  let cache = new Map();      // id -> resultado de calc
  const ouvintes = [];

  /* ---------- IndexedDB ---------- */
  const idb = (() => {
    let dbp = null;
    const abre = () => dbp || (dbp = new Promise((res, rej) => {
      if (!('indexedDB' in window)) return rej(new Error('sem IndexedDB'));
      const r = indexedDB.open('painel-avarias-cd-barueri', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('datasets');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
    const tx = async (modo, f) => {
      const db = await abre();
      return new Promise((res, rej) => {
        const t = db.transaction('datasets', modo), s = t.objectStore('datasets');
        const r = f(s);
        t.oncomplete = () => res(r && r.result);
        t.onerror = () => rej(t.error);
      });
    };
    return {
      get: (k) => tx('readonly', (s) => s.get(k)).catch(() => null),
      set: (k, v) => tx('readwrite', (s) => s.put(v, k)),
      del: (k) => tx('readwrite', (s) => s.delete(k)).catch(() => null),
    };
  })();

  const avisa = () => { cache = new Map(); for (const f of ouvintes) { try { f(); } catch (e) { console.error(e); } } };

  async function carrega() {
    DATASETS.forEach((id) => fontes.set(id, { status: 'loading', data: [], meta: null, origem: null }));
    let metaSite = {};
    try { metaSite = await (await fetch('data/meta.json', { cache: 'no-cache' })).json(); } catch (e) { /* sem meta */ }
    await Promise.all(DATASETS.map(async (id) => {
      let site = null, local = null;
      try { local = await idb.get(id); } catch (e) { local = null; }
      const mSite = metaSite[id] || null;
      const localMaisNovo = local && (!mSite || (local.meta && local.meta.atualizado_em > mSite.atualizado_em));
      if (!localMaisNovo) {
        try {
          const r = await fetch(`data/${id}.json`, { cache: 'no-cache' });
          if (!r.ok) throw new Error(r.status);
          site = await r.json();
        } catch (e) { site = null; }
      }
      if (localMaisNovo) fontes.set(id, { status: 'ok', data: local.rows, meta: local.meta, origem: 'local' });
      else if (site) fontes.set(id, { status: 'ok', data: site, meta: mSite, origem: 'site' });
      else if (local) fontes.set(id, { status: 'ok', data: local.rows, meta: local.meta, origem: 'local' });
      else fontes.set(id, { status: 'error', data: [], meta: null, origem: null });
    }));
    avisa();
  }

  function data(id) {
    if (fontes.has(id)) return fontes.get(id);
    const c = calcs.get(id);
    if (!c) return { status: 'missing', data: [] };
    if (cache.has(id)) return cache.get(id);
    const ins = c.inputs.map(data);
    let out;
    if (ins.some((x) => x.status === 'error')) out = { status: 'error', data: [] };
    else if (ins.some((x) => x.status !== 'ok')) out = { status: 'loading', data: [] };
    else {
      try { out = { status: 'ok', data: c.fn(...ins.map((x) => x.data)) }; }
      catch (e) { console.error('cálculo', id, e); out = { status: 'error', data: [] }; }
    }
    cache.set(id, out);
    return out;
  }

  let redim = null;
  window.addEventListener('resize', () => { clearTimeout(redim); redim = setTimeout(() => { for (const f of ouvintes) f(); }, 150); });

  return {
    DATASETS,
    calc(id, { inputs, fn }) { calcs.set(id, { inputs, fn }); },
    data,
    onData(fn) { ouvintes.push(fn); fn(); },
    setLink(nome) { try { history.replaceState(null, '', '#' + nome); } catch (e) { location.hash = nome; } },
    meta(id) { const f = fontes.get(id); return f ? { ...(f.meta || {}), origem: f.origem } : null; },
    pendentes() { return DATASETS.filter((id) => (fontes.get(id) || {}).origem === 'local'); },
    async salva(id, rows, origemTxt) {
      const ate = rows.reduce((m, r) => ((r.data_implantacao || r.data || '') > m ? (r.data_implantacao || r.data) : m), '');
      const meta = { atualizado_em: new Date().toISOString(), ate, linhas: rows.length, enviado: origemTxt };
      try { await idb.set(id, { rows, meta }); } catch (e) { /* navegador sem armazenamento: vale só nesta visita */ }
      fontes.set(id, { status: 'ok', data: rows, meta, origem: 'local' });
      avisa();
    },
    async descartaLocal(id) { await idb.del(id); await carrega(); },
    metaArquivo() {
      const o = {};
      for (const id of DATASETS) { const f = fontes.get(id); if (f && f.meta) o[id] = { atualizado_em: f.meta.atualizado_em, ate: f.meta.ate, linhas: f.data.length }; }
      return o;
    },
    iniciar: carrega,
  };
})();
