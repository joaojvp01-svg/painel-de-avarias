/* Aba "Atualizar dados": lê as planilhas e grava o resultado na nuvem (Upstash), para todos verem.
   Sem a nuvem configurada, atualiza só este navegador e gera o pacote da pasta data para publicar no GitHub. */
const NOMES_FONTE = { ocorrencias: 'Consolidado', itens: 'Itens (Lincros)', avarias_cd: 'Avarias do CD' };
const fmtHora = (iso) => { if (!iso) return '—'; const d = new Date(iso); return d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };

/* ---------- zip simples (sem compressão) ---------- */
const crcTab = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcTab[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(arquivos) {
  const enc = new TextEncoder(), partes = [], central = [];
  const agora = new Date();
  const dosT = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
  const dosD = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();
  let off = 0;
  for (const { nome, texto } of arquivos) {
    const n = enc.encode(nome), d = enc.encode(texto), c = crc32(d);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, dosT, true); h.setUint16(12, dosD, true); h.setUint32(14, c, true);
    h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    partes.push(new Uint8Array(h.buffer), n, d);
    const ce = new DataView(new ArrayBuffer(46));
    ce.setUint32(0, 0x02014b50, true); ce.setUint16(4, 20, true); ce.setUint16(6, 20, true); ce.setUint16(8, 0x0800, true);
    ce.setUint16(12, dosT, true); ce.setUint16(14, dosD, true); ce.setUint32(16, c, true); ce.setUint32(20, d.length, true); ce.setUint32(24, d.length, true); ce.setUint16(28, n.length, true); ce.setUint32(42, off, true);
    central.push(new Uint8Array(ce.buffer), n);
    off += 30 + n.length + d.length;
  }
  const tamC = central.reduce((s, p) => s + p.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamC, true); fim.setUint32(16, off, true);
  return new Blob([...partes, ...central, new Uint8Array(fim.buffer)], { type: 'application/zip' });
}

/* ---------- estado da aba ---------- */
const ORIGEM_TXT = { nuvem: 'Atualizado para todos', site: 'Publicado', local: 'Atualizado só neste computador' };
window.desenhaAtualizar = function () {
  for (const id of dash.DATASETS) {
    const m = dash.meta(id), el = document.getElementById('up-status-' + id);
    if (!el) continue;
    if (!m || !m.atualizado_em) { el.textContent = 'Ainda sem dados'; continue; }
    el.textContent = `${ORIGEM_TXT[m.origem] || 'Publicado'} em ${fmtHora(m.atualizado_em)}` + (m.ate ? ` · dados até ${fmtData(m.ate)}` : '');
  }
  const nv = dash.nuvem();
  document.getElementById('up-passos-nuvem').hidden = !nv.configurado;
  document.getElementById('up-passos-local').hidden = nv.configurado;
  const box = document.getElementById('up-nuvem');
  box.hidden = false;
  const pt = document.getElementById('up-nuvem-pt'), tit = document.getElementById('up-nuvem-tit'), txt = document.getElementById('up-nuvem-txt');
  const form = document.getElementById('up-senha'), sair = document.getElementById('up-sair');
  if (!nv.configurado) {
    pt.className = 'pt off';
    tit.textContent = 'Banco de dados não conectado';
    txt.textContent = 'Os envios ficam só neste computador. Para gravar para todos, conecte o Upstash ao projeto na Vercel (passo a passo no README).';
    form.hidden = true; sair.hidden = true;
  } else if (!nv.senhaDefinida) {
    pt.className = 'pt off';
    tit.textContent = 'Falta definir a senha de atualização';
    txt.textContent = 'O banco de dados está conectado. Crie a variável SENHA_ATUALIZACAO na Vercel para liberar o envio de planilhas.';
    form.hidden = true; sair.hidden = true;
  } else {
    pt.className = 'pt';
    tit.textContent = 'Dados compartilhados';
    txt.textContent = nv.temSenha
      ? 'Envio liberado neste computador. Cada planilha enviada atualiza o painel de todos.'
      : 'Os números do painel são os mesmos para todos. Informe a senha para enviar planilhas.';
    form.hidden = nv.temSenha; sair.hidden = !nv.temSenha;
  }
  const pend = dash.pendentes();
  document.getElementById('up-pend').hidden = !pend.length;
  if (pend.length) document.getElementById('up-pend-txt').textContent =
    `${pend.map((id) => NOMES_FONTE[id]).join(', ')} ${pend.length > 1 ? 'foram atualizados' : 'foi atualizado'} só neste navegador. ` +
    (nv.configurado ? (nv.senhaDefinida && nv.temSenha ? 'Clique em Gravar para todos para publicar agora.' : 'Informe a senha de atualização acima e clique em Gravar para todos.')
                    : 'Baixe o pacote de dados e substitua a pasta data no GitHub para que todos vejam os mesmos números.');
};
(() => {
  const bt = document.getElementById('up-publicar');
  const sinc = () => { const nv = dash.nuvem(); bt.hidden = !(nv.configurado && nv.senhaDefinida); bt.disabled = !nv.temSenha; };
  dash.onData(sinc);
  document.getElementById('up-senha').addEventListener('submit', () => setTimeout(sinc, 600));
  document.getElementById('up-sair').addEventListener('click', () => setTimeout(sinc));
  bt.addEventListener('click', async () => {
    bt.disabled = true; const txt = bt.textContent; bt.textContent = 'Gravando…';
    try { for (const id of dash.pendentes()) await dash.publicaLocal(id); }
    catch (e) {
      if (e && e.status === 401) dash.esqueceSenha();
      document.getElementById('up-pend-txt').textContent = (e && e.message) || 'Não foi possível gravar.';
    }
    bt.textContent = txt; sinc(); window.desenhaAtualizar();
  });
})();
document.getElementById('up-senha').addEventListener('submit', async (e) => {
  e.preventDefault();
  const inp = document.getElementById('up-senha-in'), bt = e.target.querySelector('button');
  bt.disabled = true;
  try { await dash.confereSenha(inp.value); inp.value = ''; }
  catch (err) { document.getElementById('up-nuvem-txt').textContent = err.message || 'Não foi possível conferir a senha.'; inp.select(); bt.disabled = false; return; }
  bt.disabled = false;
  window.desenhaAtualizar();
});
document.getElementById('up-sair').addEventListener('click', () => { dash.esqueceSenha(); window.desenhaAtualizar(); });
dash.onData(() => window.desenhaAtualizar());

function zona(id, aoArquivos) {
  const z = document.getElementById(id), inp = z.querySelector('input[type=file]');
  z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('on'); });
  z.addEventListener('dragleave', () => z.classList.remove('on'));
  z.addEventListener('drop', (e) => { e.preventDefault(); z.classList.remove('on'); if (e.dataTransfer.files.length) aoArquivos([...e.dataTransfer.files]); });
  inp.addEventListener('change', () => { if (inp.files.length) aoArquivos([...inp.files]); inp.value = ''; });
}
function estado(id, tipo, texto, fracao) {
  const box = document.getElementById(id);
  box.hidden = false;
  box.className = 'pr-up-msg ' + tipo;
  box.querySelector('.t').textContent = texto;
  box.querySelector('.pr-up-bar').hidden = fracao == null;
  if (fracao != null) box.querySelector('.pr-up-bar i').style.width = Math.round(fracao * 100) + '%';
}
const soXlsx = (files) => files.filter((x) => /\.xlsx$/i.test(x.name));
const ondeFoi = (o) => (o === 'nuvem' ? 'Todos já veem os novos números.' : 'Atualizado só neste computador.');
const nomesDe = (fs, plural) => fs.length === 1 ? fs[0].name : `${fs.length} ${plural}`;
const ocupado = {};
async function tarefa(chave, msgId, f) {
  if (ocupado[chave]) return;
  const nv = dash.nuvem();
  if (nv.configurado && nv.senhaDefinida && !nv.temSenha) {
    estado(msgId, 'erro', 'Informe a senha de atualização no quadro acima antes de enviar.');
    document.getElementById('up-senha-in').focus();
    return;
  }
  ocupado[chave] = true;
  try { await f(); } catch (e) {
    console.error(e);
    if (e && e.status === 401) { dash.esqueceSenha(); window.desenhaAtualizar(); }
    estado(msgId, 'erro', (e && e.message) || 'Não foi possível ler o arquivo.');
  }
  ocupado[chave] = false;
}

zona('up-zona-c', (files) => tarefa('c', 'up-msg-c', async () => {
  const fs = soXlsx(files);
  if (!fs.length) throw new Error('Envie a planilha em formato .xlsx.');
  const atual = dash.data('ocorrencias');
  const nomes = nomesDe(fs, 'planilhas');
  estado('up-msg-c', 'run', `Lendo ${nomes}…`, 0);
  const r = await lerConsolidado(fs, (p) => estado('up-msg-c', 'run', `Lendo ${nomes}…`, p * 0.95));
  if (!r.linhas.length) throw new Error('Não encontrei avarias nem faltas nesta planilha. Confira se é a planilha Consolidado.');
  const base = new Map((atual.status === 'ok' ? atual.data : []).map((x) => [x.nf_implantacao, x]));
  let novos = 0;
  for (const x of r.linhas) { if (!base.has(x.nf_implantacao)) novos++; base.set(x.nf_implantacao, x); }
  const todas = [...base.values()].sort((a, b) => ((a.data_implantacao || '') + '|' + a.nf_implantacao).localeCompare((b.data_implantacao || '') + '|' + b.nf_implantacao));
  estado('up-msg-c', 'run', 'Gravando…', 0.97);
  const onde = await dash.salva('ocorrencias', todas, nomes);
  const datas = r.linhas.map((x) => x.data_implantacao).filter(Boolean).sort();
  estado('up-msg-c', 'ok', `Painel atualizado: ${nf.format(r.linhas.length)} pedidos implantados lidos de ${r.abas} abas (${fmtData(datas[0])} a ${fmtData(datas[datas.length - 1])}), ${nf.format(novos)} novos. A base tem ${nf.format(todas.length)} pedidos. ${ondeFoi(onde)}`);
}));

zona('up-zona-i', (files) => tarefa('i', 'up-msg-i', async () => {
  const fs = soXlsx(files);
  if (!fs.length) throw new Error('Envie o relatório em formato .xlsx.');
  const oc = dash.data('ocorrencias'), it = dash.data('itens');
  if (oc.status !== 'ok') throw new Error('Aguarde os pedidos implantados carregarem e tente de novo.');
  const nomes = nomesDe(fs, 'relatórios');
  estado('up-msg-i', 'run', `Lendo ${nomes}…`, 0);
  const r = await lerItens(fs, oc.data, it.status === 'ok' ? it.data : [], (p) => estado('up-msg-i', 'run', `Lendo ${nomes}…`, p * 0.95));
  estado('up-msg-i', 'run', 'Gravando…', 0.97);
  const onde = await dash.salva('itens', r.linhas, nomes);
  const nfs = new Set(r.linhas.map((x) => x.nf_implantacao)).size;
  estado('up-msg-i', 'ok', `Painel atualizado: ${nf.format(r.nfsNovas)} pedidos implantados com itens neste envio. A base tem itens de ${nf.format(nfs)} pedidos (${nf.format(r.linhas.length)} linhas). ${ondeFoi(onde)}`);
}));

zona('up-zona-m', (files) => tarefa('m', 'up-msg-m', async () => {
  const fs = soXlsx(files);
  if (!fs.length) throw new Error('Envie as planilhas em formato .xlsx.');
  const atual = dash.data('avarias_cd');
  const nomes = nomesDe(fs, 'planilhas');
  estado('up-msg-m', 'run', `Lendo ${nomes}…`, 0);
  const porFab = await lerAvariasCD(fs, (p) => estado('up-msg-m', 'run', `Lendo ${nomes}…`, p * 0.95));
  const manter = (atual.status === 'ok' ? atual.data : []).filter((r) => !porFab.has(r.fabrica));
  const todas = manter.concat([...porFab.values()].flat()).sort((a, b) => (a.data + a.fabrica + a.titulo).localeCompare(b.data + b.fabrica + b.titulo));
  estado('up-msg-m', 'run', 'Gravando…', 0.97);
  const onde = await dash.salva('avarias_cd', todas, nomes);
  const resumo = [...porFab.entries()].map(([f, l]) => `${f}: ${nf.format(l.length)} lançamentos, ${kg(d3.sum(l, (x) => x.peso_kg))}`).join(' · ');
  estado('up-msg-m', 'ok', `Painel atualizado (2026). ${resumo}. ${ondeFoi(onde)}`);
}));

document.getElementById('up-exportar').addEventListener('click', () => {
  const arquivos = dash.DATASETS.filter((id) => dash.data(id).status === 'ok').map((id) => ({ nome: `data/${id}.json`, texto: JSON.stringify(dash.data(id).data) }));
  arquivos.push({ nome: 'data/meta.json', texto: JSON.stringify(dash.metaArquivo(), null, 2) });
  baixaArquivo(`dados-painel-avarias-${new Date().toISOString().slice(0, 10)}.zip`, zip(arquivos), 'application/zip');
});
document.getElementById('up-descartar').addEventListener('click', async () => {
  for (const id of dash.pendentes()) await dash.descartaLocal(id);
});
