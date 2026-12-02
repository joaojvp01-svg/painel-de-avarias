/* Telas do painel: abas de mês (implantação / NF original), clientes, motivos e itens. */
const st = { dias: 30, tipo: '', mes: null, busca: '', sort: 'data_implantacao', dir: -1, view: 'painel', modo: 'implantacao' };
const V = () => st.modo;
const TXT = {
  implantacao: { titulo: 'Peso por mês da implantação', nota: 'Mês em que o pedido de reposição foi implantado (faturado) · kg líquido', col: 'Mês implantação', chip: 'Mês impl.', pico: 'mês de implantação', foot: 'mês considerado é o da implantação do pedido', rotulo: 'Por mês da implantação' },
  nf_original: { titulo: 'Peso por mês da NF original', nota: 'Mês em que a nota com avaria ou falta foi faturada · kg líquido', col: 'Mês NF original', chip: 'Mês NF', pico: 'mês de faturamento da nota original', foot: 'mês considerado é o do faturamento da nota que teve a ocorrência', rotulo: 'Por mês da NF original' },
};
const daVisao = (id) => { const d = dash.data(id); return d.status === 'ok' ? d.data.filter((r) => r.visao === V()) : []; };
const mesDe = (r) => V() === 'implantacao' ? (r.data_implantacao || '').slice(0, 7) : (r.mes_nf_original || 'sem-data');
const $ = (id) => document.getElementById(id);
function put(k, v) { document.querySelectorAll(`[data-k="${k}"]`).forEach((el) => { el.textContent = v; el.classList.remove('skel'); }); }
function td(tr, text, cls) { const c = tr.insertCell(); c.textContent = text ?? '—'; if (cls) c.className = cls; return c; }
function pillTipo(tipo) {
  const p = document.createElement('span');
  p.className = 'pr-pill' + (tipo === 'Avaria' ? ' avaria' : tipo === 'Falta' ? ' falta' : '');
  const s = document.createElement('i'); s.className = 'pr-sw ' + (tipo === 'Avaria' ? 'av-c' : tipo === 'Falta' ? 'fa-c' : 'ou-c');
  p.append(s, document.createTextNode(tipo));
  return p;
}
function marcaOrdem(tblId, attr, s) {
  document.querySelectorAll(`#${tblId} th`).forEach((th) => {
    const b = th.querySelector('button');
    if (b && b.dataset[attr] === s.sort) th.setAttribute('aria-sort', s.dir > 0 ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
  });
}
const ordena = (rows, k, dir, textos) => rows.slice().sort((a, b) => (textos.includes(k)
  ? String(a[k] ?? '').localeCompare(String(b[k] ?? ''), 'pt-BR', { numeric: true })
  : (Number(a[k]) || 0) - (Number(b[k]) || 0)) * dir);

/* ---------- topo ---------- */
function desenhaCabecalho() {
  const u = dash.data('ultimos_30');
  $('dados-ate').textContent = u.status === 'ok' && u.data[0] ? fmtData(u.data[0].fim) : '—';
  const pend = dash.pendentes();
  $('chip-local').hidden = !pend.length;
}

/* ---------- aba de mês ---------- */
const subMes = (r) => `${nf.format(r.avaria_qtd + r.falta_qtd + r.outros_qtd)} pedidos`;
function linhasDia(rows, dias) {
  if (!dias || !rows.length) return rows;
  const fim = new Date(rows[rows.length - 1].dia + 'T00:00:00Z');
  const ini = d3.utcFormat('%Y-%m-%d')(d3.utcDay.offset(fim, -(dias - 1)));
  return rows.filter((r) => r.dia >= ini);
}
function textoResumo(m) {
  const pico = m.reduce((a, b) => (b.total_kg > a.total_kg ? b : a));
  const nome = MESES_L[+pico.mes.slice(5, 7) - 1];
  return { pico, nome: nome.charAt(0).toUpperCase() + nome.slice(1) };
}

function desenhaTopo() {
  const t = daVisao('totais')[0], m = daVisao('por_mes'), u = dash.data('ultimos_30');
  if (t) {
    put('totais.avaria_kg', kg(t.avaria_kg)); put('totais.falta_kg', kg(t.falta_kg));
    put('totais.avaria_qtd', nf.format(t.avaria_qtd)); put('totais.falta_qtd', nf.format(t.falta_qtd));
    put('totais.nfs_afetadas', nf.format(t.nfs_afetadas)); put('totais.valor_total', brl.format(t.valor_total));
  }
  const r30 = u.status === 'ok' ? u.data[0] : null;
  if (r30) { put('u30.peso_kg', kg(r30.peso_kg)); put('u30.qtd', nf.format(r30.qtd)); put('u30.inicio', fmtDiaCurto(r30.inicio)); put('u30.fim', fmtDiaCurto(r30.fim)); }
  const resumo = $('resumo');
  if (t && m.length) {
    const { pico, nome } = textoResumo(m);
    const b = (txt) => { const e = document.createElement('b'); e.textContent = txt; return e; };
    const partes = [V() === 'implantacao' ? 'Em 2026, pelo mês da implantação, ' : 'Em 2026, pelo mês da NF original, ', b(kg(t.avaria_kg)), ' foram implantados por avaria e ',
      b(kg(t.falta_kg)), ' por falta de itens. ', nome, ` foi o ${TXT[V()].pico} com mais peso afetado: `, b(kg(pico.total_kg)), '.'];
    if (r30 && r30.var_pct != null) partes.push(' Nos últimos 30 dias o peso implantado variou ', b(pct.format(r30.var_pct) + '%'), ' em relação aos 30 dias anteriores.');
    resumo.replaceChildren(...partes);
  } else if (dash.data('ocorrencias').status === 'error') resumo.textContent = 'Não foi possível carregar os dados. Confira se a pasta data foi publicada com o site.';
}

function desenhaMes() {
  if (st.view !== 'painel') return;
  const box = $('grafico-mes');
  $('mes-titulo').textContent = TXT[V()].titulo;
  $('mes-nota').textContent = TXT[V()].nota;
  if (!prontoParaDesenhar(box, dash.data('por_mes'))) return;
  barras(box, daVisao('por_mes'), {
    key: 'mes', fmtX: fmtMes, subX: subMes, W: box.clientWidth || 400, H: 300, pal: PAL_PAGINA, interativo: true,
    sel: st.mes, tipHead: (r) => fmtMesLongo(r.mes),
    onClick: (r) => { st.mes = st.mes === r.mes ? null : r.mes; desenhaMes(); desenhaTabelaMes(); desenhaDetalhe(); },
  });
}

function desenhaDia() {
  if (st.view !== 'painel') return;
  const box = $('grafico-dia'), d = dash.data('por_dia');
  if (!prontoParaDesenhar(box, d)) return;
  barras(box, linhasDia(d.data, st.dias), { key: 'dia', fmtX: fmtDiaCurto, W: box.clientWidth || 400, H: 300, pal: PAL_PAGINA, interativo: true, tipHead: (r) => fmtData(r.dia) });
}

function desenhaTabelaMes() {
  const tb = document.querySelector('#tabela-mes tbody');
  tb.replaceChildren();
  $('th-mes').textContent = TXT[V()].col;
  for (const r of daVisao('por_mes')) {
    const tr = tb.insertRow();
    tr.dataset.mes = r.mes;
    tr.className = 'click' + (st.mes === r.mes ? ' sel' : '');
    td(tr, fmtMesLongo(r.mes));
    td(tr, nf.format(r.avaria_qtd), 'r num'); td(tr, nf1.format(r.avaria_kg), 'r num');
    td(tr, nf.format(r.falta_qtd), 'r num'); td(tr, nf1.format(r.falta_kg), 'r num');
    td(tr, nf1.format(r.total_kg), 'r num'); td(tr, brl.format(r.valor), 'r num pr-hide-sm');
  }
}

function desenhaTabelaAba() {
  const tb = document.querySelector('#tabela-aba tbody');
  tb.replaceChildren();
  const linhas = daVisao('por_aba');
  const max = d3.max(linhas, (r) => r.avaria_kg + r.falta_kg) || 1;
  for (const r of linhas) {
    const tr = tb.insertRow();
    const c = td(tr, r.aba);
    const track = document.createElement('div'); track.className = 'pr-track';
    const a = document.createElement('i'); a.className = 'a'; a.style.width = (r.avaria_kg / max) * 100 + '%';
    const f = document.createElement('i'); f.className = 'f'; f.style.width = (r.falta_kg / max) * 100 + '%';
    track.append(a, f); c.appendChild(track);
    td(tr, nf.format(r.qtd), 'r num'); td(tr, nf1.format(r.avaria_kg), 'r num'); td(tr, nf1.format(r.falta_kg), 'r num');
  }
}

function desenhaDetalhe() {
  const tb = document.querySelector('#tabela-detalhe tbody');
  const d = dash.data('ocorrencias');
  tb.replaceChildren();
  const chip = $('mes-sel');
  chip.hidden = !st.mes;
  chip.textContent = st.mes ? TXT[V()].chip + ': ' + fmtMes(st.mes) + ' ×' : '';
  document.querySelectorAll('[data-tipo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tipo === st.tipo)));
  marcaOrdem('tabela-detalhe', 'sort', st);
  if (d.status !== 'ok') { $('contagem').textContent = ''; return; }
  const q = st.busca.trim().toLowerCase();
  const filtradas = d.data.filter((r) => mesDe(r).slice(0, 4) === '2026' && (!st.tipo || r.tipo === st.tipo) && (!st.mes || mesDe(r) === st.mes) &&
    (!q || [r.nf_implantacao, r.pedido_implantado, r.cliente, r.nf_original, r.aba, r.observacao, r.tipo].join(' ').toLowerCase().includes(q)));
  const rows = ordena(filtradas, st.sort, st.dir, ['nf_implantacao', 'pedido_implantado', 'cliente', 'tipo', 'nf_original', 'data_nf_original', 'data_implantacao', 'aba']);
  $('contagem').textContent = `${nf.format(rows.length)} pedidos · ${nf1.format(d3.sum(rows, (r) => Number(r.peso_liquido_kg) || 0))} kg`;
  const frag = document.createDocumentFragment();
  for (const r of rows) {
    const tr = document.createElement('tr');
    td(tr, r.nf_implantacao); td(tr, r.pedido_implantado, 'pr-hide-sm'); td(tr, r.cliente || '—', 'pr-hide-sm');
    tr.insertCell().appendChild(pillTipo(r.tipo));
    td(tr, r.nf_original); td(tr, fmtData(r.data_nf_original)); td(tr, fmtData(r.data_implantacao));
    td(tr, r.peso_liquido_kg == null ? '—' : nf1.format(r.peso_liquido_kg), 'r num');
    td(tr, r.valor_implantacao == null ? '—' : brl2.format(r.valor_implantacao), 'r pr-hide-sm');
    td(tr, r.aba, 'pr-hide-sm'); td(tr, r.observacao, 'pr-obs pr-hide-sm');
    frag.appendChild(tr);
  }
  tb.appendChild(frag);
}

/* ---------- clientes ---------- */
const stC = { tipo: '', med: 'kg', busca: '', sort: 'total_kg', dir: -1, sel: null };
function desenhaClientes() {
  const R = dash.data('clientes_resumo');
  if (R.status === 'ok' && R.data[0]) {
    const r = R.data[0];
    put('cli.clientes', nf.format(r.clientes)); put('cli.pedidos', nf.format(r.pedidos));
    put('cli.recorrentes', nf.format(r.recorrentes)); put('cli.recorrentes_pedidos', nf.format(r.recorrentes_pedidos));
    put('cli.top10_pct', nf1.format(r.top10_pct) + '%'); put('cli.sem_cliente', nf.format(r.sem_cliente));
    const C = dash.data('por_cliente'), top = C.status === 'ok' ? C.data[0] : null;
    $('cli-resumo').textContent = `Em 2026, ${nf.format(r.clientes)} clientes tiveram pedido implantado por avaria ou falta. ${nf.format(r.recorrentes)} deles tiveram 3 ou mais ocorrências e somam ${nf.format(r.recorrentes_pedidos)} pedidos.` +
      (top ? ` O cliente com mais peso implantado é ${top.cliente}, com ${kg(top.total_kg)} em ${nf.format(top.pedidos)} pedidos.` : '') +
      (r.sem_cliente ? ` ${nf.format(r.sem_cliente)} pedidos ainda estão sem cliente: envie o Consolidado de novo na aba Atualizar dados.` : '');
  }
  desenhaTabelaClientes(); desenhaPedidosCliente();
  if (st.view !== 'clientes') return;
  const box = $('cli-grafico'), d = dash.data('por_cliente');
  if (!prontoParaDesenhar(box, d)) return;
  const v = (r) => { const kgm = stC.med === 'kg'; const a = kgm ? r.avaria_kg : r.avaria_qtd, f = kgm ? r.falta_kg : r.falta_qtd; return (stC.tipo === 'Falta' ? 0 : a) + (stC.tipo === 'Avaria' ? 0 : f); };
  const rows = d.data.filter((r) => v(r) > 0).sort((a, b) => v(b) - v(a)).slice(0, 20).map((r) => ({ ...r, avaria_un: r.avaria_qtd, falta_un: r.falta_qtd }));
  $('cli-nota').textContent = `Os 20 clientes com mais ${stC.med === 'kg' ? 'peso implantado · kg' : 'pedidos implantados'}${stC.tipo === 'Avaria' ? ' por avaria' : stC.tipo === 'Falta' ? ' por falta' : ''} · 2026`;
  if (!rows.length) { box.querySelector('svg')?.remove(); return; }
  hbarras(box, rows, { label: (r) => r.cliente, W: box.clientWidth || 400, pal: PAL_PAGINA, med: stC.med === 'kg' ? 'kg' : 'un', tipo: stC.tipo });
}
function desenhaTabelaClientes() {
  const tb = document.querySelector('#tabela-clientes tbody'), d = dash.data('por_cliente');
  tb.replaceChildren(); marcaOrdem('tabela-clientes', 'csort', stC);
  if (d.status !== 'ok') return;
  const q = stC.busca.trim().toLowerCase();
  const rows = ordena(d.data.filter((r) => !q || (r.cliente + ' ' + r.codigo_cliente).toLowerCase().includes(q)), stC.sort, stC.dir, ['cliente', 'codigo_cliente', 'canal', 'ultimo']);
  $('contagem-cli').textContent = `${nf.format(rows.length)} clientes · ${nf.format(d3.sum(rows, (r) => r.pedidos))} pedidos · ${nf1.format(d3.sum(rows, (r) => r.total_kg))} kg`;
  const frag = document.createDocumentFragment();
  for (const r of rows) {
    const tr = document.createElement('tr');
    tr.dataset.cliente = r.cliente;
    tr.className = 'click' + (stC.sel === r.cliente ? ' sel' : '');
    td(tr, r.cliente); td(tr, r.codigo_cliente, 'pr-hide-sm');
    td(tr, nf.format(r.pedidos), 'r num'); td(tr, nf.format(r.avaria_qtd), 'r num'); td(tr, nf.format(r.falta_qtd), 'r num');
    td(tr, nf1.format(r.avaria_kg), 'r num pr-hide-sm'); td(tr, nf1.format(r.falta_kg), 'r num pr-hide-sm'); td(tr, nf1.format(r.total_kg), 'r num');
    td(tr, brl.format(r.valor), 'r num pr-hide-sm'); td(tr, nf.format(r.meses_com_ocorrencia), 'r num pr-hide-sm');
    td(tr, fmtData(r.ultimo), 'pr-hide-sm'); td(tr, r.canal, 'pr-hide-sm');
    frag.appendChild(tr);
  }
  tb.appendChild(frag);
}
function desenhaPedidosCliente() {
  const card = $('card-cli-pedidos'), tb = document.querySelector('#tabela-cli-pedidos tbody'), O = dash.data('ocorrencias');
  tb.replaceChildren();
  card.hidden = !stC.sel;
  if (!stC.sel || O.status !== 'ok') return;
  $('cli-sel-nome').textContent = stC.sel;
  const rows = O.data.filter((r) => r.cliente === stC.sel && (r.data_implantacao || '').slice(0, 4) === '2026').sort((a, b) => (b.data_implantacao || '').localeCompare(a.data_implantacao || ''));
  for (const r of rows) {
    const tr = tb.insertRow();
    td(tr, r.nf_implantacao); tr.insertCell().appendChild(pillTipo(r.tipo)); td(tr, r.nf_original); td(tr, fmtData(r.data_implantacao));
    td(tr, r.peso_liquido_kg == null ? '—' : nf1.format(r.peso_liquido_kg), 'r num');
    td(tr, r.valor_implantacao == null ? '—' : brl2.format(r.valor_implantacao), 'r pr-hide-sm'); td(tr, r.observacao, 'pr-obs pr-hide-sm');
  }
}

/* ---------- motivos (avarias do CD) ---------- */
function desenhaCD() {
  const R = dash.data('cd_resumo');
  if (R.status === 'ok' && R.data[0]) {
    const r = R.data[0];
    put('cd.peso_kg', kg(r.peso_kg)); put('cd.valor', brl.format(r.valor)); put('cd.unidades', nf.format(r.unidades));
    put('cd.movimentacao_pct', nf1.format(r.movimentacao_pct) + '%'); put('cd.movimentacao_kg', kg(r.movimentacao_kg));
    put('cd.pendente_kg', kg(r.pendente_kg)); put('cd.fim', fmtData(r.fim));
    const M = dash.data('cd_motivo');
    const seg = M.status === 'ok' ? M.data.filter((x) => x.motivo !== 'Movimentação')[0] : null;
    $('cd-resumo').textContent = `Em 2026 o CD lançou ${kg(r.peso_kg)} de avarias para devolução às fábricas (${brl.format(r.valor)}). ${nf1.format(r.movimentacao_pct)}% do peso tem como motivo a movimentação interna` +
      (seg ? `; o segundo motivo é ${seg.motivo.toLowerCase()}, com ${kg(seg.peso_kg)}.` : '.');
  } else if (R.status === 'ok') $('cd-resumo').textContent = 'Envie as planilhas de avaria do CD (Dourado-SP e Paraná-PR) na aba Atualizar dados.';
  desenhaTabelaCD(); desenhaTabelaTipo();
  if (st.view !== 'motivos') return;
  const desenha = (id, src, f) => { const box = $(id), d = dash.data(src); if (prontoParaDesenhar(box, d)) f(box, d.data); };
  desenha('cd-grafico-mes', 'cd_mes', (box, rows) => barras(box, rows.map((r) => ({ ...r, avaria_kg: r.parana_kg, falta_kg: r.dourado_kg })), {
    key: 'mes', fmtX: fmtMes, subX: (r) => 'R$ ' + nf.format(Math.round(r.valor / 1000)) + ' mil', W: box.clientWidth || 400, H: 300, pal: PAL_PAGINA, interativo: true,
    tipHead: (r) => fmtMesLongo(r.mes),
    tipLinhas: (r) => [{ cor: PAL_PAGINA.brand, t: `Paraná: ${kg(r.parana_kg)}` }, { cor: PAL_PAGINA.bar2, t: `Dourado: ${kg(r.dourado_kg)}` }, { cor: 'transparent', t: `Movimentação: ${kg(r.movimentacao_kg)}` }],
  }));
  desenha('cd-grafico-motivo', 'cd_motivo', (box, rows) => hbarras(box, rows.map((r) => ({ ...r, avaria_kg: r.peso_kg, falta_kg: 0 })),
    { label: (r) => `${r.motivo} · ${nf1.format(r.share_pct)}%`, W: box.clientWidth || 400, pal: PAL_PAGINA, med: 'kg', tipo: '' }));
  desenha('cd-grafico-item', 'cd_item', (box, rows) => hbarras(box, rows.slice(0, 15).map((r) => ({ ...r, avaria_kg: r.movimentacao_kg, falta_kg: r1(r.peso_kg - r.movimentacao_kg) })),
    { label: (r) => r.descricao, W: box.clientWidth || 400, pal: PAL_PAGINA, med: 'kg', tipo: '' }));
  desenha('cd-grafico-faixa', 'cd_faixa', (box, rows) => hbarras(box, rows.map((r) => ({ ...r, avaria_kg: r.peso_kg, falta_kg: 0 })),
    { label: (r) => r.faixa, W: box.clientWidth || 400, pal: PAL_PAGINA, med: 'kg', tipo: '' }));
}
function desenhaTabelaCD() {
  const tbl = $('cd-tabela-motivo-mes'), d = dash.data('cd_motivo_mes'), M = dash.data('cd_motivo');
  const thead = tbl.querySelector('thead'), tbody = tbl.querySelector('tbody');
  thead.replaceChildren(); tbody.replaceChildren();
  if (d.status !== 'ok' || M.status !== 'ok') return;
  const meses = [...new Set(d.data.map((r) => r.mes))].sort();
  const val = new Map(d.data.map((r) => [r.motivo + '|' + r.mes, r.peso_kg]));
  const h = thead.insertRow();
  const th = (t, cls) => { const c = document.createElement('th'); c.textContent = t; if (cls) c.className = cls; h.appendChild(c); };
  th('Motivo'); meses.forEach((m) => th(fmtMes(m), 'r')); th('Total kg', 'r');
  for (const mo of M.data) {
    const tr = tbody.insertRow();
    td(tr, mo.motivo);
    meses.forEach((m) => { const v = val.get(mo.motivo + '|' + m); td(tr, v ? nf.format(v) : '—', 'r num'); });
    td(tr, nf.format(mo.peso_kg), 'r num');
  }
  const tot = tbody.insertRow(); tot.className = 'tot';
  td(tot, 'Total');
  meses.forEach((m) => td(tot, nf.format(d3.sum(d.data.filter((r) => r.mes === m), (r) => r.peso_kg)), 'r num'));
  td(tot, nf.format(d3.sum(M.data, (r) => r.peso_kg)), 'r num');
}
function desenhaTabelaTipo() {
  const tb = document.querySelector('#tabela-tipo tbody'), d = dash.data('por_tipo');
  tb.replaceChildren();
  if (d.status !== 'ok') return;
  for (const r of d.data) {
    const tr = tb.insertRow();
    tr.insertCell().appendChild(pillTipo(r.tipo));
    td(tr, r.detalhe); td(tr, nf.format(r.qtd), 'r num'); td(tr, nf1.format(r.peso_kg), 'r num'); td(tr, brl.format(r.valor), 'r num');
  }
}

/* ---------- itens ---------- */
const stI = { tipo: '', med: 'kg', busca: '', sort: 'total_kg', dir: -1 };
const ordenaRank = (rows) => rows.filter((r) => { const v = vals(r, stI.med, stI.tipo); return v.a + v.f > 0; })
  .sort((a, b) => { const va = vals(a, stI.med, stI.tipo), vb = vals(b, stI.med, stI.tipo); return (vb.a + vb.f) - (va.a + va.f); });
function desenhaItens() {
  const d = dash.data('itens_resumo'), el = $('itens-resumo');
  if (d.status === 'ok' && d.data[0]) {
    const r = d.data[0];
    put('it.peso_kg', kg(r.peso_kg)); put('it.avaria_kg', kg(r.avaria_kg)); put('it.falta_kg', kg(r.falta_kg));
    put('it.unidades', nf.format(r.unidades)); put('it.skus', nf.format(r.skus)); put('it.pedidos_com_itens', nf.format(r.pedidos_com_itens));
    put('it.pedidos_periodo', nf.format(r.pedidos_periodo)); put('it.inicio', fmtDiaCurto(r.inicio)); put('it.fim', fmtDiaCurto(r.fim));
    const s = dash.data('itens_sku'), f = dash.data('itens_faixa');
    let txt = `Itens identificados nos pedidos implantados de ${fmtData(r.inicio)} a ${fmtData(r.fim)}, período coberto pelos relatórios de itens recebidos.`;
    if (s.status === 'ok' && s.data.length && f.status === 'ok') {
      const topA = s.data.slice().sort((a, b) => b.avaria_kg - a.avaria_kg)[0];
      const avTot = d3.sum(f.data, (x) => x.avaria_kg) || 1, avPes = d3.sum(f.data.filter((x) => x.faixa === '15 kg' || x.faixa === '16 a 20 kg'), (x) => x.avaria_kg);
      txt += ` Embalagens de 15 a 20 kg concentram ${Math.round((avPes / avTot) * 100)}% do peso avariado. O item com mais avaria é ${topA.descricao} (${kg(topA.avaria_kg)}).`;
    }
    el.textContent = txt;
  } else if (d.status === 'ok') el.textContent = 'Ainda não há itens ligados aos pedidos implantados. Envie o relatório de itens da Lincros na aba Atualizar dados.';
  desenhaTabelaSku();
  if (st.view !== 'itens') return;
  $('sku-nota').textContent = `Os 15 itens com mais ${stI.med === 'kg' ? 'peso implantado' : 'unidades implantadas'}${stI.tipo === 'Avaria' ? ' por avaria' : stI.tipo === 'Falta' ? ' por falta' : ''} · ${stI.med === 'kg' ? 'kg' : 'unidades'}`;
  const cfg = [['grafico-sku', 'itens_sku', (rows) => ordenaRank(rows).slice(0, 15), (r) => r.descricao],
    ['grafico-faixa', 'itens_faixa', (rows) => rows, (r) => r.faixa],
    ['grafico-categoria', 'itens_categoria', (rows) => ordenaRank(rows), (r) => r.categoria]];
  for (const [id, src, pick, label] of cfg) {
    const box = $(id), dd = dash.data(src);
    if (!prontoParaDesenhar(box, dd)) continue;
    const rows = pick(dd.data);
    if (!rows.length) { box.querySelector('svg')?.remove(); continue; }
    hbarras(box, rows, { label, W: box.clientWidth || 400, pal: PAL_PAGINA, med: stI.med, tipo: stI.tipo });
  }
}
function desenhaTabelaSku() {
  const tb = document.querySelector('#tabela-sku tbody'), d = dash.data('itens_sku');
  tb.replaceChildren(); marcaOrdem('tabela-sku', 'ssort', stI);
  if (d.status !== 'ok') return;
  const q = stI.busca.trim().toLowerCase();
  const rows = ordena(d.data.filter((r) => !q || (r.descricao + ' ' + r.codigo_produto + ' ' + r.categoria).toLowerCase().includes(q)), stI.sort, stI.dir, ['descricao', 'categoria', 'codigo_produto']);
  $('contagem-sku').textContent = `${nf.format(rows.length)} itens · ${nf1.format(d3.sum(rows, (r) => r.total_kg))} kg`;
  const frag = document.createDocumentFragment();
  for (const r of rows) {
    const tr = document.createElement('tr');
    td(tr, r.codigo_produto); td(tr, r.descricao); td(tr, r.categoria, 'pr-hide-sm');
    td(tr, r.embalagem_kg == null ? '—' : nf1.format(r.embalagem_kg), 'r num pr-hide-sm');
    td(tr, nf.format(r.pedidos), 'r num'); td(tr, nf.format(r.unidades), 'r num');
    td(tr, nf1.format(r.avaria_kg), 'r num'); td(tr, nf1.format(r.falta_kg), 'r num'); td(tr, nf1.format(r.total_kg), 'r num');
    frag.appendChild(tr);
  }
  tb.appendChild(frag);
}

/* ---------- abas ---------- */
function mostra(view, link, modo) {
  st.view = view;
  if (modo && modo !== st.modo) { st.modo = modo; st.mes = null; desenhaTopo(); desenhaTabelaMes(); desenhaTabelaAba(); desenhaDetalhe(); }
  document.querySelectorAll('.pr-tabs [data-view]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === view && (!b.dataset.modo || b.dataset.modo === st.modo))));
  document.querySelectorAll('.pr-view').forEach((s) => { s.hidden = s.id !== view; });
  if (link) dash.setLink(view === 'painel' ? (st.modo === 'implantacao' ? 'mes-implantacao' : 'mes-nf-original') : view);
  if (view === 'painel') { desenhaMes(); desenhaDia(); }
  if (view === 'itens') desenhaItens();
  if (view === 'motivos') desenhaCD();
  if (view === 'clientes') desenhaClientes();
  if (view === 'atualizar' && window.desenhaAtualizar) window.desenhaAtualizar();
}
document.querySelectorAll('.pr-tabs [data-view]').forEach((b) => b.addEventListener('click', () => mostra(b.dataset.view, true, b.dataset.modo)));
$('chip-local').addEventListener('click', () => mostra('atualizar', true));

/* ---------- controles ---------- */
const grupo = (attr, f) => document.querySelectorAll(`[data-${attr}]`).forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll(`[data-${attr}]`).forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
  f(b.dataset[attr.replace(/-./g, (x) => x[1].toUpperCase())]);
}));
grupo('dias', (v) => { st.dias = +v; desenhaDia(); });
grupo('tipo', (v) => { st.tipo = v; desenhaDetalhe(); });
grupo('clitipo', (v) => { stC.tipo = v; desenhaClientes(); });
grupo('climed', (v) => { stC.med = v; desenhaClientes(); });
grupo('ittipo', (v) => { stI.tipo = v; desenhaItens(); });
grupo('itmed', (v) => { stI.med = v; desenhaItens(); });
$('busca').addEventListener('input', (e) => { st.busca = e.target.value; desenhaDetalhe(); });
$('busca-cli').addEventListener('input', (e) => { stC.busca = e.target.value; desenhaTabelaClientes(); });
$('busca-sku').addEventListener('input', (e) => { stI.busca = e.target.value; desenhaTabelaSku(); });
$('mes-sel').addEventListener('click', () => { st.mes = null; desenhaMes(); desenhaTabelaMes(); desenhaDetalhe(); });
document.querySelector('#tabela-mes tbody').addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-mes]'); if (!tr) return;
  st.mes = st.mes === tr.dataset.mes ? null : tr.dataset.mes;
  desenhaMes(); desenhaTabelaMes(); desenhaDetalhe();
  $('detalhamento').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
const ordenacao = (tbl, attr, s, textos, redesenha) => document.querySelectorAll(`#${tbl} th button`).forEach((b) => b.addEventListener('click', () => {
  const k = b.dataset[attr];
  if (s.sort === k) s.dir = -s.dir; else { s.sort = k; s.dir = textos.includes(k) ? 1 : -1; }
  redesenha();
}));
ordenacao('tabela-detalhe', 'sort', st, ['nf_implantacao', 'pedido_implantado', 'cliente', 'tipo', 'nf_original', 'aba'], desenhaDetalhe);
ordenacao('tabela-clientes', 'csort', stC, ['cliente', 'codigo_cliente', 'canal'], desenhaTabelaClientes);
ordenacao('tabela-sku', 'ssort', stI, ['descricao', 'categoria', 'codigo_produto'], desenhaTabelaSku);
document.querySelector('#tabela-clientes tbody').addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-cliente]'); if (!tr) return;
  stC.sel = stC.sel === tr.dataset.cliente ? null : tr.dataset.cliente;
  desenhaTabelaClientes(); desenhaPedidosCliente();
  if (stC.sel) $('card-cli-pedidos').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('cli-fechar').addEventListener('click', () => { stC.sel = null; desenhaTabelaClientes(); desenhaPedidosCliente(); });

const inicial = location.hash.slice(1);
if (['clientes', 'motivos', 'itens', 'atualizar'].includes(inicial)) mostra(inicial, false);
else if (inicial === 'mes-nf-original') mostra('painel', false, 'nf_original');

dash.onData(() => {
  desenhaCabecalho(); desenhaTopo(); desenhaMes(); desenhaDia(); desenhaTabelaMes(); desenhaTabelaAba(); desenhaDetalhe();
  desenhaClientes(); desenhaCD(); desenhaItens();
});
