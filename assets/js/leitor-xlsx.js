/* Leitura de planilhas .xlsx direto no navegador (sem bibliotecas) e regras de cada planilha.
   Usado pela aba "Atualizar dados" e pelo script de geração inicial dos dados. */

/* ---------- leitor de .xlsx ---------- */
const XL = (() => {
  const ent = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const decode = (s) => s.indexOf('&') < 0 ? s : s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ent[e] ?? m));

  async function abre(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('O arquivo não é um Excel (.xlsx) válido.');
    const n = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    if (p === 0xffffffff) throw new Error('Arquivo grande demais para ler aqui. Salve de novo no Excel e tente outra vez.');
    const td = new TextDecoder();
    const arq = new Map();
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const metodo = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
      const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      const nome = td.decode(buf.subarray(p + 46, p + 46 + nl));
      arq.set(nome.replace(/^\//, ''), { metodo, csize, usize, off });
      p += 46 + nl + xl + cl;
    }
    const stream = (nome) => {
      const e = arq.get(nome.replace(/^\//, ''));
      if (!e) return null;
      const ini = e.off + 30 + dv.getUint16(e.off + 26, true) + dv.getUint16(e.off + 28, true);
      let s = new Blob([buf.subarray(ini, ini + e.csize)]).stream();
      if (e.metodo === 8) s = s.pipeThrough(new DecompressionStream('deflate-raw'));
      return { s: s.pipeThrough(new TextDecoderStream()), usize: e.usize };
    };
    const texto = async (nome) => {
      const st = stream(nome); if (!st) return null;
      let out = ''; const rd = st.s.getReader();
      for (;;) { const { done, value } = await rd.read(); if (done) break; out += value; }
      return out;
    };
    const wb = await texto('xl/workbook.xml') || '';
    const rels = await texto('xl/_rels/workbook.xml.rels') || '';
    const alvo = new Map();
    for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
      const id = (m[1].match(/\bId="([^"]+)"/) || [])[1], t = (m[1].match(/\bTarget="([^"]+)"/) || [])[1];
      if (id && t) alvo.set(id, t.startsWith('/') ? t.slice(1) : 'xl/' + t);
    }
    const abas = [];
    for (const m of wb.matchAll(/<(?:\w+:)?sheet\b([^>]*)\/?>/g)) {
      const nome = (m[1].match(/\bname="([^"]*)"/) || [])[1], rid = (m[1].match(/\br:id="([^"]+)"/) || [])[1];
      if (rid && alvo.has(rid)) abas.push({ nome: decode(nome || ''), caminho: alvo.get(rid) });
    }
    const ss = [];
    const sst = await texto('xl/sharedStrings.xml');
    if (sst) for (const m of sst.matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)) {
      let t = ''; for (const x of m[1].matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)) t += x[1];
      ss.push(decode(t));
    }
    return { abas, stream, ss };
  }

  const colIdx = (letras) => { let n = 0; for (const c of letras) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1; };

  // percorre as linhas de uma aba sem carregar o XML inteiro; filtro(textoDaLinha) pode pular linhas cedo
  async function linhas(x, caminho, aoLinha, { filtro, progresso } = {}) {
    const st = x.stream(caminho); if (!st) return;
    const rd = st.s.getReader();
    let buf = '', pre = null, fimTag = '', reCel = null, reV = null, reT = null, lidos = 0, idx = 0;
    const processa = (seg) => {
      idx++;
      if (filtro && idx > 1 && !filtro(seg)) return;
      const lin = []; let pos = 0;
      reCel.lastIndex = 0;
      for (let m; (m = reCel.exec(seg));) {
        const at = m[1], corpo = m[2] || '';
        const r = at.match(/\br="([A-Z]+)\d+"/);
        const c = r ? colIdx(r[1]) : pos; pos = c + 1;
        const t = (at.match(/\bt="(\w+)"/) || [])[1];
        let v = null;
        if (t === 'inlineStr') { let s = ''; reT.lastIndex = 0; for (let k; (k = reT.exec(corpo));) s += k[1]; v = decode(s); }
        else { const vv = corpo.match(reV); if (vv) { v = vv[1]; if (t === 's') v = x.ss[+v] ?? ''; else if (t === 'str' || t === 'e') v = decode(v); else if (t === 'b') v = v === '1'; else { const nn = Number(v); v = Number.isFinite(nn) ? nn : decode(v); } } }
        lin[c] = v;
      }
      aoLinha(lin, idx);
    };
    for (;;) {
      const { done, value } = await rd.read();
      if (value) { buf += value; lidos += value.length; }
      if (pre === null) {
        const sd = buf.match(/<(\w+:)?sheetData\b/);
        if (sd) {
          pre = sd[1] || '';
          fimTag = `</${pre}row>`;
          reCel = new RegExp(`<${pre}c\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${pre}c>)`, 'g');
          reV = new RegExp(`<${pre}v>([\\s\\S]*?)</${pre}v>`);
          reT = new RegExp(`<${pre}t(?:\\s[^>]*)?>([\\s\\S]*?)</${pre}t>`, 'g');
          buf = buf.slice(sd.index);
        } else if (!done) continue;
        else return;
      }
      let ini = 0;
      for (;;) {
        const f = buf.indexOf(fimTag, ini);
        if (f < 0) break;
        processa(buf.slice(ini, f));
        ini = f + fimTag.length;
      }
      buf = buf.slice(ini);
      if (progresso) progresso(Math.min(1, lidos / (st.usize || 1)));
      if (done) break;
    }
  }
  return { abre, linhas };
})();

/* ---------- regras: planilha Consolidado → pedidos implantados ---------- */
const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
function tipoOcorrencia(o) {
  const u = String(o).toUpperCase();
  if (!/NF|NOTA FISCAL|FATURAMENTO/.test(u)) return null;
  if (u.includes('FAVOR FATURAR') || u.includes('FATURAR O PEDIDO')) return null;
  if (/AVARIAD|AVARAIAD/.test(u)) return 'Avaria';
  if (/FALTANT|FALTA OU EXTRAVIO|N[ÃA]O RECONHECIMENTO/.test(u)) return 'Falta';
  if (u.includes('FABRICA')) return 'Avaria';
  if (u.includes('REPOSI')) return 'Falta';
  return null;
}
function detalheOcorrencia(o) {
  const u = String(o).toUpperCase();
  if (/AVARIAD|AVARAIAD/.test(u)) return 'Mercadoria avariada';
  if (/N[ÃA]O RECONHECIMENTO/.test(u)) return 'Não reconhecimento de entrega';
  if (/FALTA OU EXTRAVIO/.test(u)) return 'Falta ou extravio';
  if (/FALTANT/.test(u)) return 'Mercadoria faltante';
  if (u.includes('FABRICA')) return 'Problema de fabricação';
  if (u.includes('REPOSI')) return 'Reposição sem motivo informado';
  return '';
}
const isoSerial = (v) => {
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10);
  if (typeof v === 'string') {
    let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return null;
};
const chaveTxt = (v) => { if (v == null) return ''; if (typeof v === 'number') return String(v); return String(v).trim(); };
const num3 = (v) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && /^\s*-?[\d.]+,?\d*\s*$/.test(v) ? Number(v.replace(/\./g, '').replace(',', '.')) : NaN); return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null; };

async function lerConsolidado(files, progresso) {
  if (!Array.isArray(files)) files = [files];
  const nfdata = new Map(), cand = [];
  let abasLidas = 0;
  for (let fi = 0; fi < files.length; fi++) {
    const x = await XL.abre(files[fi]);
    for (let a = 0; a < x.abas.length; a++) {
      const aba = x.abas[a];
      let col = null;
      await XL.linhas(x, aba.caminho, (lin, i) => {
        if (i === 1) {
          const h = lin.map(semAcento);
          const acha = (f, pad) => { const k = h.findIndex(f); return k >= 0 ? k : pad; };
          col = {
            obs: acha((s) => s && s.startsWith('observa'), 11),
            nf: acha((s) => s === 'nota fiscal', 12),
            valor: acha((s) => s && s.includes('total nota fiscal'), 13),
            pliq: acha((s) => s && s.includes('peso') && s.includes('liquido'), 5),
            pbru: acha((s) => s && s.includes('peso') && s.includes('bruto'), 6),
            pedido: acha((s) => s === 'pedido', 2),
            razao: acha((s) => s === 'razao social', 1),
            codcli: acha((s) => s === 'cliente', 0),
            fat: acha((s) => s && s.includes('faturamento'), 15),
          };
          if (h.some((s) => s && s.startsWith('observa'))) abasLidas++;
          return;
        }
        const nf = chaveTxt(lin[col.nf]);
        const dfat = isoSerial(lin[col.fat]);
        if (nf && dfat && !nfdata.has(nf)) nfdata.set(nf, dfat);
        const o = lin[col.obs];
        if (typeof o === 'string' && tipoOcorrencia(o)) cand.push({ aba: aba.nome, lin, col });
      }, { progresso: (f) => progresso && progresso((fi + (a + f) / x.abas.length) / files.length) });
    }
  }
  const out = [], vistos = new Set();
  for (const { aba, lin, col } of cand) {
    const o = String(lin[col.obs]).trim(), t = tipoOcorrencia(o);
    const m = o.match(/N[º°oª]?\.?\s*(\d{5,7})((?:\s*[,eE/]\s*\d{5,7})*)/);
    const nfs = m ? [m[1], ...(m[2].match(/\d{5,7}/g) || [])] : [];
    const d = o.match(/(\d{1,2})\/(\d{1,2})\/+(\d{2,4})/);
    let dobs = null;
    if (d) {
      let y = +d[3]; if (y < 100) y += 2000;
      const dt = new Date(Date.UTC(y, +d[2] - 1, +d[1]));
      if (dt.getUTCFullYear() === y && dt.getUTCMonth() === +d[2] - 1 && dt.getUTCDate() === +d[1]) dobs = dt.toISOString().slice(0, 10);
    }
    const drep = isoSerial(lin[col.fat]);
    let dnf, fonte;
    if (nfs.length && nfdata.has(nfs[0])) { dnf = nfdata.get(nfs[0]); fonte = 'Dt. faturamento da NF na planilha'; }
    else if (dobs) { dnf = dobs; fonte = 'Data escrita na OBS'; }
    else { dnf = drep; fonte = 'Sem data na OBS: usada a data da implantação'; }
    let key = chaveTxt(lin[col.nf]);
    if (vistos.has(key)) key = key + '-' + vistos.size;
    vistos.add(key);
    if (!(dnf || '').startsWith('2026') && !(drep || '').startsWith('2026')) continue;
    const ped = lin[col.pedido];
    out.push({
      nf_implantacao: key, pedido_implantado: ped == null ? '—' : chaveTxt(ped), tipo: t, detalhe: detalheOcorrencia(o),
      cliente: String(lin[col.razao] ?? '').replace(/\s+/g, ' ').trim() || '—', codigo_cliente: chaveTxt(lin[col.codcli]) || '—',
      nf_original: nfs.join(', ') || '—', data_nf_original: dnf, mes_nf_original: dnf ? dnf.slice(0, 7) : null, fonte_data: fonte,
      data_implantacao: drep, aba, peso_liquido_kg: num3(lin[col.pliq]), peso_bruto_kg: num3(lin[col.pbru]),
      valor_implantacao: num3(lin[col.valor]), observacao: o,
    });
  }
  out.sort((a, b) => ((a.data_implantacao || '') + '|' + a.nf_implantacao).localeCompare((b.data_implantacao || '') + '|' + b.nf_implantacao));
  return { linhas: out, abas: abasLidas };
}

/* ---------- regras: relatório de itens Lincros → itens dos pedidos implantados ---------- */
function embalagem(desc) {
  const m = String(desc).toUpperCase().match(/(\d+(?:[.,]\d+)?)\s*(?:\+\s*(\d+(?:[.,]\d+)?)\s*)?(KG|G)\b(?:\s*\((\d+)\s*UN\))?/);
  if (!m) return { kg: null, mult: 1 };
  const v = parseFloat(m[1].replace(',', '.')) + (m[2] ? parseFloat(m[2].replace(',', '.')) : 0);
  if (m[3] === 'G') return { kg: v / 1000, mult: m[4] ? +m[4] : 1 };
  return { kg: v, mult: 1 };
}
function linhaProduto(d) {
  const u = String(d).toUpperCase();
  if (u.includes('PROGATO') || u.includes('AREIA')) return 'Areia sanitária';
  if (/COOKIE|BITES|PETISCO|BIFINHO/.test(u)) return 'Petiscos';
  if (/GOURMET|SACHE|SACHÊ/.test(u)) return 'Úmidos (sachês)';
  if (u.includes('GATO')) return 'Ração gatos';
  if (/CAES|CÃES|CAO|CÃO/.test(u)) return 'Ração cães';
  return 'Outros';
}
function faixaEmb(k) {
  if (k == null) return 'Não identificada';
  if (k <= 1) return 'Até 1 kg';
  if (k <= 3) return '1,5 a 3 kg';
  if (k <= 10.1) return '7,5 a 10,1 kg';
  if (k <= 12) return '12 kg';
  if (k <= 15) return '15 kg';
  return '16 a 20 kg';
}
const numBr = (v) => typeof v === 'number' ? v : (Number(String(v ?? '0').replace(/\./g, '').replace(',', '.')) || 0);

async function lerItens(files, ocorrencias, itensAtuais, progresso) {
  const byn = new Map(ocorrencias.map((o) => [o.nf_implantacao, o]));
  const novos = new Map();
  let linhasBarueri = 0, arquivosOk = 0;
  for (let f = 0; f < files.length; f++) {
    const x = await XL.abre(files[f]);
    let aceita = false;
    for (const aba of x.abas) {
      let h = null, achou = false;
      await XL.linhas(x, aba.caminho, (lin, i) => {
        if (i === 1) {
          const n = lin.map((s) => String(s ?? '').trim());
          const k = (nome) => n.indexOf(nome);
          h = { un: k('Nome Unidade Negócio'), nf: k('Código Nota Fiscal Negócio'), prod: k('Código Produto'), desc: k('Descrição Produto'), qtd: k('Quantidade Item'), valor: k('Valor Produto'), rota: k('Código Rota Negócio'), transp: k('Nome Transportadora') };
          achou = h.nf >= 0 && h.prod >= 0 && h.un >= 0;
          return;
        }
        if (!achou || lin[h.un] !== 'CD BARUERI') return;
        linhasBarueri++;
        const nf = chaveTxt(lin[h.nf]);
        if (!byn.has(nf)) return;
        const cod = chaveTxt(lin[h.prod]), key = nf + '|' + cod;
        const rota = parseInt(lin[h.rota], 10) || 0;
        if (novos.has(key) && novos.get(key).rota > rota) return;
        novos.set(key, { nf, cod, rota, desc: String(lin[h.desc] ?? '').trim(), qtd: Math.trunc(numBr(lin[h.qtd])), valor: numBr(lin[h.valor]), transp: lin[h.transp] ?? '' });
      }, { filtro: (seg) => seg.includes('CD BARUERI'), progresso: (p) => progresso && progresso((f + p) / files.length) });
      if (achou) { aceita = true; break; }
    }
    if (aceita) arquivosOk++;
  }
  if (!arquivosOk) throw new Error('Não encontrei as colunas do relatório de itens da Lincros (DetalhesItemRota).');
  const base = new Map(itensAtuais.map((r) => [r.nf_implantacao + '|' + r.codigo_produto, r]));
  const porNf = new Map();
  for (const v of novos.values()) { if (!porNf.has(v.nf)) porNf.set(v.nf, []); porNf.get(v.nf).push(v); }
  for (const [nf, its] of porNf) {
    for (const k of [...base.keys()]) if (k.startsWith(nf + '|')) base.delete(k);
    const o = byn.get(nf);
    const calc = its.map((v) => { const e = embalagem(v.desc); return (e.kg || 0) * e.mult * v.qtd; });
    const s = calc.reduce((a, b) => a + b, 0), alvo = o.peso_liquido_kg || s, fat = s ? alvo / s : 0;
    its.forEach((v, i) => {
      const e = embalagem(v.desc);
      base.set(nf + '|' + v.cod, {
        chave: nf + '|' + v.cod, nf_implantacao: nf, tipo: o.tipo, data_implantacao: o.data_implantacao, mes_nf_original: o.mes_nf_original,
        codigo_produto: v.cod, descricao: v.desc, categoria: linhaProduto(v.desc), embalagem_kg: e.kg, faixa: faixaEmb(e.kg), quantidade: v.qtd,
        peso_kg: Math.round((s ? calc[i] * fat : alvo / its.length) * 1000) / 1000, valor_item: Math.round(v.valor * 100) / 100, transportadora: v.transp,
      });
    });
  }
  const out = [...base.values()].sort((a, b) => ((a.data_implantacao || '') + a.nf_implantacao + a.codigo_produto).localeCompare((b.data_implantacao || '') + b.nf_implantacao + b.codigo_produto));
  return { linhas: out, nfsNovas: porNf.size, linhasBarueri, arquivos: arquivosOk };
}

/* ---------- regras: planilhas de avaria do CD (Dourado-SP / Paraná-PR) → avarias por motivo ---------- */
function motivoCD(t) {
  const u = semAcento(t);
  if (!u) return 'Não informado';
  if (u.startsWith('moviment')) return 'Movimentação';
  if (u.startsWith('qualidade')) return 'Qualidade';
  if (u.startsWith('devolu')) return 'Devolução de cliente';
  if (u.startsWith('recebimento')) return 'Recebimento';
  if (u.startsWith('motorista')) return 'Motorista';
  return String(t).trim().toUpperCase() === 'PETZ' ? 'PETZ' : String(t).trim();
}
function fabricaDe(nome, titulo) {
  const s = (String(nome) + ' ' + String(titulo ?? '')).toUpperCase();
  if (/(^|[^A-Z])PR([^A-Z]|$)|PARAN/.test(s)) return 'Paraná';
  if (/(^|[^A-Z])SP([^A-Z]|$)|DOURADO/.test(s)) return 'Dourado';
  return null;
}
async function lerAvariasCD(files, progresso) {
  const porFab = new Map();
  for (let fi = 0; fi < files.length; fi++) {
    const x = await XL.abre(files[fi]);
    const aba = x.abas.find((a) => semAcento(a.nome) === 'lista') || x.abas[0];
    let h = null, titulo = null;
    const linhas = [];
    await XL.linhas(x, aba.caminho, (lin, i) => {
      if (!h) {
        if (i === 1) titulo = lin[0];
        const n = lin.map((s) => semAcento(s));
        if (n.includes('cod') && n.includes('titulo')) {
          const k = (nome) => n.indexOf(nome);
          h = { cod: k('cod'), desc: k('40'), kg: k('kg'), un: k('un'), total: k('total'), valor: k('valor total'), titulo: k('titulo'), data: k('data'), status: k('status'), tipo: k('tipo') };
        }
        return;
      }
      const cod = lin[h.cod];
      if (!cod || cod === '#N/A') return;
      const data = isoSerial(lin[h.data]);
      if (!data || data.slice(0, 4) !== '2026') return;
      const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
      linhas.push({
        titulo: chaveTxt(lin[h.titulo]), data, codigo_produto: chaveTxt(cod), descricao: String(lin[h.desc] ?? '').trim(),
        embalagem_kg: n(lin[h.kg]) || null, unidades: n(lin[h.un]), peso_kg: Math.round(n(lin[h.total]) * 1000) / 1000, valor: Math.round(n(lin[h.valor]) * 100) / 100,
        motivo: motivoCD(lin[h.tipo]), status: lin[h.status] == null ? 'Pendente' : String(lin[h.status]).trim(),
      });
    }, { progresso: (p) => progresso && progresso((fi + p) / files.length) });
    if (!h) throw new Error(`Não encontrei a aba de lançamentos de avaria em ${files[fi].name}.`);
    const fab = fabricaDe(files[fi].name, titulo);
    if (!fab) throw new Error(`Não consegui saber se ${files[fi].name} é da fábrica de Dourado (SP) ou do Paraná (PR). Deixe "SP" ou "PR" no nome do arquivo.`);
    porFab.set(fab, (porFab.get(fab) || []).concat(linhas.map((l) => ({ fabrica: fab, ...l }))));
  }
  return porFab;
}

if (typeof module !== 'undefined') module.exports = { XL, lerConsolidado, lerItens, lerAvariasCD };
