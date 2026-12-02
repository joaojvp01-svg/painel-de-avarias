/* Camada de dados do site.
   - Fontes: a nuvem (Upstash, pela função /api/dados), os arquivos publicados em /data
     e, sem nuvem configurada, as atualizações guardadas neste navegador (IndexedDB).
     A versão mais recente entre elas é a que aparece no painel.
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

  /* ---------- nuvem (Vercel + Upstash) ---------- */
  const nuvem = { configurado: false, senhaDefinida: false, meta: {} };
  const b64 = {
    deBytes(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
    paraBytes(t) { const s = atob(t), u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); return u8; },
  };
  const gzip = async (texto) => new Uint8Array(await new Response(new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  const gunzip = async (u8) => new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  const lerSenha = () => { try { return localStorage.getItem('painel-avarias-senha') || ''; } catch (e) { return ''; } };
  const gravaSenha = (v) => { try { v ? localStorage.setItem('painel-avarias-senha', v) : localStorage.removeItem('painel-avarias-senha'); } catch (e) { /* sem armazenamento */ } };
  async function api(caminho, opcoes) {
    const r = await fetch('api/dados' + caminho, { cache: 'no-store', ...opcoes });
    let corpo = {};
    try { corpo = await r.json(); } catch (e) { /* resposta sem JSON */ }
    if (!r.ok) { const e = new Error(corpo.erro || `Servidor respondeu ${r.status}`); e.status = r.status; throw e; }
    return corpo;
  }
  const maisNovo = (a, b) => !!(a && a.atualizado_em && (!b || !b.atualizado_em || a.atualizado_em > b.atualizado_em));

  async function carrega() {
    DATASETS.forEach((id) => fontes.set(id, { status: 'loading', data: [], meta: null, origem: null }));
    let metaSite = {};
    const [rSite, rNuvem] = await Promise.allSettled([
      fetch('data/meta.json', { cache: 'no-cache' }).then((r) => r.json()),
      api(''),
    ]);
    if (rSite.status === 'fulfilled') metaSite = rSite.value || {};
    if (rNuvem.status === 'fulfilled') {
      nuvem.configurado = !!rNuvem.value.configurado;
      nuvem.senhaDefinida = !!rNuvem.value.senha;
      nuvem.meta = rNuvem.value.meta || {};
    } else { nuvem.configurado = false; nuvem.meta = {}; }

    await Promise.all(DATASETS.map(async (id) => {
      let local = null;
      try { local = await idb.get(id); } catch (e) { local = null; }
      const cands = [
        { origem: 'nuvem', meta: nuvem.meta[id] },
        { origem: 'site', meta: metaSite[id] },
        { origem: 'local', meta: local && local.meta },
      ].filter((c) => c.meta && c.meta.atualizado_em).sort((a, b) => (a.meta.atualizado_em < b.meta.atualizado_em ? 1 : -1));
      if (!cands.some((c) => c.origem === 'site')) cands.push({ origem: 'site', meta: null });
      for (const c of cands) {
        try {
          let rows;
          if (c.origem === 'local') rows = local.rows;
          else if (c.origem === 'nuvem') rows = JSON.parse(await gunzip(b64.paraBytes((await api('?id=' + id)).gz)));
          else { const r = await fetch(`data/${id}.json`, { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); rows = await r.json(); }
          fontes.set(id, { status: 'ok', data: rows, meta: c.meta, origem: c.origem });
          if (c.origem !== 'local' && local) idb.del(id);   // a cópia local ficou para trás
          return;
        } catch (e) { console.warn('não carregou', id, c.origem, e); }
      }
      fontes.set(id, { status: 'error', data: [], meta: null, origem: null });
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
    nuvem() { return { configurado: nuvem.configurado, senhaDefinida: nuvem.senhaDefinida, temSenha: !!lerSenha() }; },
    async confereSenha(v) {
      await api('?acao=senha', { method: 'POST', headers: { 'x-senha': v } });
      gravaSenha(v);
    },
    esqueceSenha() { gravaSenha(''); },
    /* Grava uma base. Com a nuvem configurada, todos passam a ver os novos números;
       sem ela, a atualização fica só neste navegador. Retorna 'nuvem' ou 'local'. */
    async salva(id, rows, origemTxt) {
      const ate = rows.reduce((m, r) => ((r.data_implantacao || r.data || '') > m ? (r.data_implantacao || r.data) : m), '');
      let meta = { atualizado_em: new Date().toISOString(), ate, linhas: rows.length, enviado: origemTxt };
      if (nuvem.configurado) {
        const gz = b64.deBytes(await gzip(JSON.stringify(rows)));
        const r = await api('', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-senha': lerSenha() },
          body: JSON.stringify({ id, gz, meta }),
        });
        meta = r.meta;
        nuvem.meta[id] = meta;
        await idb.del(id);
        fontes.set(id, { status: 'ok', data: rows, meta, origem: 'nuvem' });
        avisa();
        return 'nuvem';
      }
      try { await idb.set(id, { rows, meta }); } catch (e) { /* navegador sem armazenamento: vale só nesta visita */ }
      fontes.set(id, { status: 'ok', data: rows, meta, origem: 'local' });
      avisa();
      return 'local';
    },
    /* Envia para a nuvem uma atualização que ficou só neste navegador. */
    async publicaLocal(id) {
      const f = fontes.get(id);
      if (!f || f.origem !== 'local') return;
      return this.salva(id, f.data, (f.meta && f.meta.enviado) || 'atualização local');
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
