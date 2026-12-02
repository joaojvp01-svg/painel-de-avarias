/* Relatório para baixar: um arquivo HTML único (abre no navegador e salva em PDF pelo Imprimir, já em A4). */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const paraDataURL = async (url) => {
  try {
    const b = await (await fetch(url)).blob();
    return await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(''); fr.readAsDataURL(b); });
  } catch (e) { return ''; }
};

function svgRelatorio(desenhar) {
  const tmp = document.createElement('div');
  tmp.style.cssText = 'position:absolute;left:-10000px;top:0;width:920px';
  document.body.appendChild(tmp);
  const svg = desenhar(tmp);
  svg.setAttribute('width', '100%');
  const out = svg.outerHTML;
  tmp.remove();
  return out;
}

function blocoItens() {
  const R = dash.data('itens_resumo'), S = dash.data('itens_sku'), F = dash.data('itens_faixa');
  if (R.status !== 'ok' || S.status !== 'ok' || F.status !== 'ok' || !R.data[0]) return '';
  const r = R.data[0];
  const top = S.data.slice().sort((a, b) => b.total_kg - a.total_kg).slice(0, 12);
  const g1 = svgRelatorio((el) => hbarras(el, top, { label: (x) => x.descricao, W: 920, pal: PAL_RELATORIO, med: 'kg', tipo: '' }));
  const g2 = svgRelatorio((el) => hbarras(el, F.data, { label: (x) => x.faixa, W: 920, pal: PAL_RELATORIO, med: 'kg', tipo: '' }));
  const lg = '<div class="lg"><span><i class="sw sa"></i>Avaria</span><span><i class="sw sf"></i>Falta</span></div>';
  return `<section class="card"><div class="ch"><div><h2>Itens com mais avaria e falta</h2><p>Pedidos implantados de ${fmtDiaCurto(r.inicio)} a ${fmtDiaCurto(r.fim)} com itens identificados: ${nf.format(r.pedidos_com_itens)} de ${nf.format(r.pedidos_periodo)} · ${kg(r.peso_kg)} · kg</p></div>${lg}</div><div class="cb">${g1}</div></section>
<section class="card"><div class="ch"><div><h2>Itens por tamanho de embalagem</h2><p>kg implantado</p></div>${lg}</div><div class="cb">${g2}</div></section>`;
}

function blocoCD() {
  const R = dash.data('cd_resumo'), M = dash.data('cd_motivo'), MES = dash.data('cd_mes');
  if (R.status !== 'ok' || M.status !== 'ok' || MES.status !== 'ok' || !R.data[0]) return '';
  const r = R.data[0];
  const g = svgRelatorio((el) => barras(el, MES.data.map((x) => ({ ...x, avaria_kg: x.parana_kg, falta_kg: x.dourado_kg })), { key: 'mes', fmtX: fmtMes, W: 920, H: 300, pal: PAL_RELATORIO, interativo: false }));
  const linhas = M.data.map((x) => `<tr><td>${esc(x.motivo)}</td><td class="r">${nf.format(x.peso_kg)}</td><td class="r">${nf1.format(x.share_pct)}%</td><td class="r">${brl.format(x.valor)}</td></tr>`).join('');
  return `<section class="card"><div class="ch"><div><h2>Avarias do CD · kg por mês</h2><p>${kg(r.peso_kg)} em 2026 · ${brl.format(r.valor)} · movimentação ${nf1.format(r.movimentacao_pct)}%</p></div><div class="lg"><span><i class="sw sa"></i>Paraná</span><span><i class="sw sf"></i>Dourado</span></div></div><div class="cb">${g}</div></section>
<section class="card"><div class="ch"><div><h2>Avarias do CD por motivo</h2></div></div><div class="cb"><table><thead><tr><th>Motivo</th><th class="r">Kg</th><th class="r">Part.</th><th class="r">Valor</th></tr></thead><tbody>${linhas}</tbody></table></div></section>`;
}

async function montaRelatorio() {
  const fontes = ['totais', 'por_mes', 'por_dia', 'ultimos_30', 'por_aba', 'por_tipo', 'ocorrencias'].map((id) => dash.data(id));
  if (fontes.some((x) => x.status !== 'ok')) throw new Error('dados');
  const t = daVisao('totais')[0], u = dash.data('ultimos_30').data[0], m = daVisao('por_mes'), A = daVisao('por_aba');
  const TP = dash.data('por_tipo'), O = dash.data('ocorrencias'), D = dash.data('por_dia');
  const { pico, nome } = textoResumo(m);
  const [logo, pet, sora7, sora8, rob4, rob7] = await Promise.all(['assets/img/logo-premierpet-branco.png', 'assets/img/pet-cao-e-gato.png',
    'assets/fonts/sora-700.woff2', 'assets/fonts/sora-800.woff2', 'assets/fonts/roboto-400.woff2', 'assets/fonts/roboto-700.woff2'].map(paraDataURL));
  const face = (fam, w, src) => src ? `@font-face{font-family:"${fam}";font-weight:${w};src:url(${src}) format("woff2")}` : '';
  const agora = new Date();
  const gerado = agora.toLocaleDateString('pt-BR') + ' ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const g1 = svgRelatorio((el) => barras(el, m, { key: 'mes', fmtX: fmtMes, subX: subMes, W: 920, H: 320, pal: PAL_RELATORIO, interativo: false }));
  const g2 = svgRelatorio((el) => barras(el, linhasDia(D.data, 30), { key: 'dia', fmtX: fmtDiaCurto, W: 920, H: 320, pal: PAL_RELATORIO, interativo: false }));
  const varTxt = u.var_pct == null ? '' : `<span class="${u.var_pct > 0 ? 'up' : 'down'}">${esc(pct.format(u.var_pct))}% vs 30 dias anteriores</span>`;
  const top = O.data.filter((r) => r.data_implantacao >= u.inicio).sort((a, b) => (b.peso_liquido_kg || 0) - (a.peso_liquido_kg || 0)).slice(0, 15);
  const linhasMes = m.map((r) => `<tr><td>${esc(fmtMesLongo(r.mes))}</td><td class="r">${nf.format(r.avaria_qtd)}</td><td class="r">${nf1.format(r.avaria_kg)}</td><td class="r">${nf.format(r.falta_qtd)}</td><td class="r">${nf1.format(r.falta_kg)}</td><td class="r b">${nf1.format(r.total_kg)}</td><td class="r">${brl.format(r.valor)}</td></tr>`).join('');
  const totMes = `<tr class="tot"><td>Total 2026</td><td class="r">${nf.format(t.avaria_qtd)}</td><td class="r">${nf1.format(t.avaria_kg)}</td><td class="r">${nf.format(t.falta_qtd)}</td><td class="r">${nf1.format(t.falta_kg)}</td><td class="r">${nf1.format(t.avaria_kg + t.falta_kg)}</td><td class="r">${brl.format(t.valor_total)}</td></tr>`;
  const maxAba = d3.max(A, (r) => r.avaria_kg + r.falta_kg) || 1;
  const linhasAba = A.map((r) => `<tr><td>${esc(r.aba)}<div class="trk"><i class="a" style="width:${(r.avaria_kg / maxAba) * 100}%"></i><i class="f" style="width:${(r.falta_kg / maxAba) * 100}%"></i></div></td><td class="r">${nf.format(r.qtd)}</td><td class="r">${nf1.format(r.avaria_kg)}</td><td class="r">${nf1.format(r.falta_kg)}</td></tr>`).join('');
  const linhasTipo = TP.data.map((r) => `<tr><td><span class="pill ${r.tipo === 'Avaria' ? 'pa' : 'pf'}">${esc(r.tipo)}</span> ${esc(r.detalhe)}</td><td class="r">${nf.format(r.qtd)}</td><td class="r">${nf1.format(r.peso_kg)}</td><td class="r">${brl.format(r.valor)}</td></tr>`).join('');
  const linhasTop = top.map((r) => `<tr><td>${esc(r.nf_implantacao)}</td><td>${esc(r.cliente)}</td><td><span class="pill ${r.tipo === 'Avaria' ? 'pa' : 'pf'}">${esc(r.tipo)}</span></td><td>${esc(r.nf_original)}</td><td>${fmtData(r.data_implantacao)}</td><td class="r b">${nf1.format(r.peso_liquido_kg || 0)}</td><td class="r">${brl2.format(r.valor_implantacao || 0)}</td><td>${esc(r.aba)}</td></tr>`).join('');
  const lg = '<div class="lg"><span><i class="sw sa"></i>Avaria</span><span><i class="sw sf"></i>Falta</span></div>';

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Relatório de avarias · CD Barueri · ${fmtData(u.fim)}</title>
<style>
${face('Sora', 700, sora7)}${face('Sora', 800, sora8)}${face('Roboto', 400, rob4)}${face('Roboto', 700, rob7)}
:root{--bg:#EBEBE3;--s:#fff;--s2:#F5F4EF;--l:#DEDBD2;--fg:#1B1714;--mu:#6B625B;--br:#EC6F01;--brs:#FCE9D9;--bri:#B5480D;--b2:#003563;--ok:#2E7D4F;--bad:#C2372F}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 Roboto,"Segoe UI",Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.top{background:linear-gradient(120deg,#B5480D 0%,#51240D 55%,#010101 100%);color:#fff;border-bottom:4px solid var(--br);padding:16px 28px 0;display:flex;align-items:flex-end;gap:12px 24px;overflow:hidden}
.top .tx{padding-bottom:16px;display:grid;gap:6px;flex:1}
.top img.logo{height:30px;width:auto}
.top .eb{font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#D3B788}
.top h1{margin:0;font:800 24px Sora,Arial,sans-serif}.top h1 b{color:#FC6A00}
.top .meta{font-size:12px;color:#ffffffcc}
.top img.pet{height:120px;width:auto;align-self:flex-end}
main{max-width:1000px;margin:0 auto;padding:22px 28px 36px;display:grid;gap:18px}
.lede{margin:0;font-size:15px}.lede b{font-weight:700}
.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:1px;background:var(--l);border:1px solid var(--l);border-radius:14px;overflow:hidden}
.kpi{background:var(--s);padding:12px 14px;display:flex;flex-direction:column;gap:2px}
.kpi .l{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:var(--mu)}
.kpi .v{font:700 26px Sora,Arial,sans-serif;line-height:1.05}
.kpi.hl{background:#010101}.kpi.hl .l{color:#D3B788}.kpi.hl .v{color:#FC6A00}.kpi.hl .s{color:#ffffffb3}
.kpi .s{font-size:12px;color:var(--mu)}.up{color:var(--bad);font-weight:700}.down{color:var(--ok);font-weight:700}
.card{background:var(--s);border:1px solid var(--l);border-radius:14px;break-inside:avoid;page-break-inside:avoid}
.card h2{margin:0;font:700 17px Sora,Arial,sans-serif}
.ch{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid var(--l)}
.ch p{margin:2px 0 0;font-size:12px;color:var(--mu)}
.cb{padding:12px 16px}
.lg{display:flex;gap:16px;font-size:14px;font-weight:700}.lg span{display:inline-flex;align-items:center;gap:6px}
.sw{width:14px;height:14px;border-radius:3px;display:inline-block}.sa{background:var(--br)}.sf{background:var(--b2)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}
table{width:100%;border-collapse:collapse;font-size:13px}
th{text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--mu);padding:6px 8px;border-bottom:2px solid var(--br);white-space:nowrap}
td{padding:6px 8px;border-top:1px solid var(--l)}tr:first-child td{border-top:0}
td.r,th.r{text-align:right}td.b{font-weight:700}
tr.tot td{font-weight:700;border-top:2px solid var(--fg);background:var(--s2)}
.pill{font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;white-space:nowrap}.pa{background:var(--brs);color:var(--bri)}.pf{background:#E3EAF2;color:#003563}
.trk{height:7px;background:var(--s2);border-radius:4px;overflow:hidden;display:flex;margin-top:3px}.trk i{display:block;height:100%}.trk .a{background:var(--br)}.trk .f{background:var(--b2)}
.foot{font-size:12px;color:var(--mu)}
@page{size:A4;margin:10mm}
@media print{body{background:#fff}main{padding:12px 0}}
@media (max-width:700px){.kpis{grid-template-columns:1fr 1fr}.two{grid-template-columns:1fr}.top img.pet{display:none}}
</style></head><body>
<header class="top"><div class="tx">${logo ? `<img class="logo" src="${logo}" alt="PremieRpet">` : ''}<span class="eb">Projeto de Redução de Avarias</span><h1>Relatório de avarias · <b>CD Barueri</b></h1>
<span class="meta">${esc(TXT[V()].rotulo)} · 2026 · dados até ${fmtData(u.fim)} · gerado em ${esc(gerado)}</span></div>${pet ? `<img class="pet" src="${pet}" alt="">` : ''}</header>
<main>
<p class="lede">Em 2026, <b>${kg(t.avaria_kg)}</b> foram implantados por avaria e <b>${kg(t.falta_kg)}</b> por falta de itens, em <b>${nf.format(t.avaria_qtd + t.falta_qtd)}</b> pedidos e <b>${nf.format(t.nfs_afetadas)}</b> notas de faturamento. ${esc(nome)} foi o ${esc(TXT[V()].pico)} com mais peso afetado: <b>${kg(pico.total_kg)}</b>.${u.var_pct == null ? '' : ` Nos últimos 30 dias (${fmtDiaCurto(u.inicio)} a ${fmtDiaCurto(u.fim)}) foram <b>${kg(u.peso_kg)}</b>, variação de <b>${esc(pct.format(u.var_pct))}%</b> sobre os 30 dias anteriores.`}</p>
<section class="kpis">
<div class="kpi hl"><span class="l">Peso avariado</span><span class="v">${kg(t.avaria_kg)}</span><span class="s">${nf.format(t.avaria_qtd)} pedidos implantados</span></div>
<div class="kpi"><span class="l">Peso em falta</span><span class="v">${kg(t.falta_kg)}</span><span class="s">${nf.format(t.falta_qtd)} pedidos implantados</span></div>
<div class="kpi"><span class="l">NFs originais afetadas</span><span class="v">${nf.format(t.nfs_afetadas)}</span><span class="s">notas com ocorrência</span></div>
<div class="kpi"><span class="l">Valor implantado</span><span class="v">${brl.format(t.valor_total)}</span><span class="s">soma dos pedidos implantados</span></div>
<div class="kpi"><span class="l">Últimos 30 dias</span><span class="v">${kg(u.peso_kg)}</span><span class="s">${nf.format(u.qtd)} pedidos · ${fmtDiaCurto(u.inicio)} a ${fmtDiaCurto(u.fim)}</span>${varTxt ? `<span class="s">${varTxt}</span>` : ''}</div>
</section>
<section class="card"><div class="ch"><div><h2>${esc(TXT[V()].titulo)}</h2><p>${esc(TXT[V()].nota)}</p></div>${lg}</div><div class="cb">${g1}</div></section>
<section class="card"><div class="ch"><div><h2>Relação mensal</h2></div></div><div class="cb"><table><thead><tr><th>${esc(TXT[V()].col)}</th><th class="r">Avarias</th><th class="r">Avaria kg</th><th class="r">Faltas</th><th class="r">Falta kg</th><th class="r">Total kg</th><th class="r">Valor</th></tr></thead><tbody>${linhasMes}${totMes}</tbody></table></div></section>
<section class="card"><div class="ch"><div><h2>Implantações por dia · últimos 30 dias</h2><p>${fmtDiaCurto(u.inicio)} a ${fmtDiaCurto(u.fim)} · kg líquido</p></div>${lg}</div><div class="cb">${g2}</div></section>
<div class="two">
<section class="card"><div class="ch"><div><h2>Por tipo e motivo descrito</h2></div></div><div class="cb"><table><thead><tr><th>Tipo</th><th class="r">Pedidos</th><th class="r">Peso kg</th><th class="r">Valor</th></tr></thead><tbody>${linhasTipo}</tbody></table></div></section>
<section class="card"><div class="ch"><div><h2>Por canal e transportadora</h2></div></div><div class="cb"><table><thead><tr><th>Canal</th><th class="r">Pedidos</th><th class="r">Avaria kg</th><th class="r">Falta kg</th></tr></thead><tbody>${linhasAba}</tbody></table></div></section>
</div>
${blocoItens()}
${blocoCD()}
<section class="card"><div class="ch"><div><h2>Maiores ocorrências · últimos 30 dias</h2><p>Os ${top.length} pedidos implantados de maior peso</p></div></div><div class="cb" style="overflow-x:auto"><table><thead><tr><th>NF impl.</th><th>Cliente</th><th>Tipo</th><th>NF original</th><th>Implantação</th><th class="r">Peso kg</th><th class="r">Valor</th><th>Canal</th></tr></thead><tbody>${linhasTop}</tbody></table></div></section>
<p class="foot">Critérios: ano de 2026; avaria e falta conforme a observação do pedido implantado; peso líquido do pedido implantado; ${esc(TXT[V()].foot)}. Projeto de Redução de Avarias · CD Barueri · PremieRpet.</p>
</main></body></html>`;
}

function baixaArquivo(nome, conteudo, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

document.getElementById('baixar').addEventListener('click', async () => {
  const btn = document.getElementById('baixar'), msg = document.getElementById('baixar-msg');
  msg.textContent = '';
  btn.disabled = true;
  try {
    const html = await montaRelatorio();
    const u = dash.data('ultimos_30').data[0];
    baixaArquivo(`Relatorio_Avarias_CD_Barueri_${u ? u.fim : 'atual'}.html`, html, 'text/html;charset=utf-8');
    msg.textContent = 'Relatório baixado. Abra o arquivo e use Imprimir › Salvar como PDF.';
  } catch (e) {
    msg.textContent = e && e.message === 'dados' ? 'Aguarde os dados carregarem e tente de novo.' : 'Não foi possível gerar o relatório.';
    console.error(e);
  } finally { btn.disabled = false; }
});
