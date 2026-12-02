/* Formatação e gráficos (barras empilhadas verticais e horizontais com os valores escritos). */
const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const pct = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0, signDisplay: 'exceptZero' });
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const brl2 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const kg = (v) => nf.format(v) + ' kg';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const fmtMes = (m) => (m && m !== 'sem-data') ? MESES[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4) : 'Sem data';
const fmtMesLongo = (m) => (m && m !== 'sem-data') ? MESES_L[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4) : 'Sem data';
const fmtData = (d) => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '—';
const fmtDiaCurto = (d) => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—';

const PAL_PAGINA = { brand: 'var(--brand)', bar2: 'var(--bar2)', onBrand: '#ffffff', onBar2: 'var(--on-bar2)', grid: 'var(--line)', muted: 'var(--muted)', fg: 'var(--fg)', font: 'var(--f-body)', fontNum: 'var(--f-num)' };
const PAL_RELATORIO = { brand: '#EC6F01', bar2: '#003563', onBrand: '#ffffff', onBar2: '#ffffff', grid: '#DEDBD2', muted: '#6B625B', fg: '#1B1714', font: 'Roboto, "Segoe UI", Arial, sans-serif', fontNum: 'Sora, "Segoe UI", Arial, sans-serif' };

function tip(box) {
  let el = box.querySelector('.pr-tip');
  if (!el) { el = document.createElement('div'); el.className = 'pr-tip'; el.hidden = true; box.appendChild(el); }
  return {
    show(x, y, head, lines) {
      el.replaceChildren();
      const h = document.createElement('div'); h.className = 'pr-tip-h'; h.textContent = head; el.appendChild(h);
      for (const l of lines) {
        const r = document.createElement('div'); r.className = 'pr-tip-r';
        const s = document.createElement('span'); s.className = 'pr-sw'; s.style.background = l.cor; r.appendChild(s);
        const t = document.createElement('span'); t.textContent = l.t; r.appendChild(t);
        el.appendChild(r);
      }
      el.hidden = false;
      const bw = box.clientWidth, tw = el.offsetWidth;
      el.style.left = Math.max(0, Math.min(bw - tw, x - tw / 2)) + 'px';
      el.style.top = Math.max(0, y - el.offsetHeight - 10) + 'px';
    },
    hide() { el.hidden = true; },
  };
}

/* Mostra o estado de um gráfico sem dados. Devolve true quando há dados para desenhar. */
function prontoParaDesenhar(box, d) {
  box.querySelector('.pr-fail')?.remove();
  if (d.status === 'ok') return true;
  box.querySelector('svg')?.remove();
  if (d.status === 'error') { const f = document.createElement('div'); f.className = 'pr-fail'; f.textContent = 'Não foi possível carregar os dados'; box.appendChild(f); }
  return false;
}

/* Barras empilhadas: avaria_kg (laranja) embaixo, falta_kg (marinho) em cima.
   o: {key, fmtX, subX, W, H, pal, interativo, onClick, sel, tipHead, tipLinhas} */
function barras(box, rows, o) {
  const { pal } = o;
  box.querySelector('svg')?.remove();
  const W = o.W, H = o.H;
  const svg = d3.select(box).insert('svg', ':first-child').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`)
    .attr('font-family', pal.font).attr('xmlns', 'http://www.w3.org/2000/svg');
  const bottom = o.subX ? 42 : 26;
  const total = (r) => r.avaria_kg + r.falta_kg;
  const max = d3.max(rows, total) || 1;
  const tmp = svg.append('text').style('font-size', '12px').text(nf.format(max));
  const ml = Math.ceil(tmp.node().getComputedTextLength()) + 12; tmp.remove();
  const x = d3.scaleBand(rows.map((r) => r[o.key]), [ml, W - 6]).padding(rows.length > 45 ? 0.15 : 0.28);
  const bw = x.bandwidth();
  const horiz = bw >= 34;
  const top = horiz ? 26 : (bw >= 9 ? 46 : 12);
  const y = d3.scaleLinear([0, max], [H - bottom, top]).nice();

  const gy = svg.append('g').attr('transform', `translate(${ml},0)`)
    .call(d3.axisLeft(y).ticks(4).tickSize(-(W - ml - 6)).tickFormat((v) => nf.format(v)));
  gy.attr('font-size', null).attr('font-family', null);
  gy.select('.domain').remove();
  gy.selectAll('.tick line').attr('stroke', pal.grid).style('stroke', pal.grid);
  gy.selectAll('.tick text').attr('fill', pal.muted).style('fill', pal.muted).style('font-size', '12px');
  svg.append('text').attr('x', 0).attr('y', 10).style('font-size', '11px').style('fill', pal.muted).attr('fill', pal.muted).text('kg');

  const every = Math.ceil(rows.length / Math.max(1, Math.floor((W - ml) / (o.subX ? 56 : 44))));
  const lx = svg.append('g').selectAll('g').data(rows.filter((_, i) => i % every === 0)).join('g')
    .attr('transform', (r) => `translate(${x(r[o.key]) + bw / 2},0)`);
  lx.append('text').attr('y', H - bottom + 17).attr('text-anchor', 'middle').style('font-size', '13px').style('font-weight', '700')
    .style('fill', pal.fg).attr('fill', pal.fg).text((r) => o.fmtX(r[o.key]));
  if (o.subX) lx.append('text').attr('y', H - bottom + 33).attr('text-anchor', 'middle').style('font-size', '11px')
    .style('fill', pal.muted).attr('fill', pal.muted).text((r) => o.subX(r));

  const g = svg.append('g').selectAll('g').data(rows).join('g');
  const rx = Math.min(4, bw / 2);
  g.append('rect').attr('x', (r) => x(r[o.key])).attr('width', bw)
    .attr('y', (r) => y(r.avaria_kg)).attr('height', (r) => Math.max(0, y(0) - y(r.avaria_kg)))
    .attr('fill', pal.brand).style('fill', pal.brand);
  g.append('rect').attr('x', (r) => x(r[o.key])).attr('width', bw)
    .attr('y', (r) => y(total(r))).attr('height', (r) => Math.max(0, y(r.avaria_kg) - y(total(r))))
    .attr('rx', rx).attr('fill', pal.bar2).style('fill', pal.bar2);

  if (bw >= 34) {
    const seg = (r, v, base, cor) => ({ r, v, yc: (y(base) + y(base + v)) / 2, h: y(base) - y(base + v), cor });
    const segs = rows.flatMap((r) => [seg(r, r.avaria_kg, 0, pal.onBrand), seg(r, r.falta_kg, r.avaria_kg, pal.onBar2)]).filter((s) => s.h >= 17 && s.v > 0 && nf.format(s.v).length * 7.2 <= bw - 4);
    svg.append('g').selectAll('text').data(segs).join('text')
      .attr('x', (s) => x(s.r[o.key]) + bw / 2).attr('y', (s) => s.yc + 4).attr('text-anchor', 'middle')
      .style('font-size', '12px').style('font-weight', '600').style('fill', (s) => s.cor).attr('fill', (s) => s.cor)
      .style('font-family', pal.fontNum).text((s) => nf.format(s.v));
  }
  if (bw >= 9) {
    const tt = svg.append('g').selectAll('text').data(rows.filter((r) => total(r) > 0)).join('text')
      .style('font-family', pal.fontNum).style('font-weight', '700').style('fill', pal.fg).attr('fill', pal.fg)
      .text((r) => nf.format(total(r)));
    if (horiz) tt.attr('x', (r) => x(r[o.key]) + bw / 2).attr('y', (r) => y(total(r)) - 6).attr('text-anchor', 'middle').style('font-size', '14px');
    else tt.attr('transform', (r) => `translate(${x(r[o.key]) + bw / 2 + 4},${y(total(r)) - 4}) rotate(-90)`).attr('text-anchor', 'start').style('font-size', bw >= 14 ? '12px' : '10px');
  }
  if (o.sel != null) g.attr('opacity', (r) => (r[o.key] === o.sel ? 1 : 0.4));

  if (o.interativo) {
    const t = tip(box);
    g.append('rect').attr('x', (r) => x(r[o.key]) - (x.step() - bw) / 2).attr('width', x.step()).attr('y', 0).attr('height', H - bottom)
      .attr('fill', 'transparent').style('fill', 'transparent').style('cursor', o.onClick ? 'pointer' : 'default')
      .on('mousemove', (ev, r) => {
        g.attr('opacity', (q) => (q === r ? 1 : 0.45));
        t.show(x(r[o.key]) + bw / 2, y(total(r)), o.tipHead(r), o.tipLinhas ? o.tipLinhas(r) : [
          { cor: pal.brand, t: `Avaria: ${kg(r.avaria_kg)} · ${r.avaria_qtd} pedidos` },
          { cor: pal.bar2, t: `Falta: ${kg(r.falta_kg)} · ${r.falta_qtd} pedidos` },
        ]);
      })
      .on('mouseleave', () => { g.attr('opacity', (r) => (o.sel != null && r[o.key] !== o.sel ? 0.4 : 1)); t.hide(); })
      .on('click', (ev, r) => o.onClick && o.onClick(r));
  }
  return svg.node();
}

/* Barras horizontais. o: {label, W, pal, med ('kg'|'un'), tipo ('', 'Avaria', 'Falta')} */
function vals(r, med, tipo) {
  const a = med === 'kg' ? r.avaria_kg : r.avaria_un;
  const f = med === 'kg' ? r.falta_kg : r.falta_un;
  return { a: tipo === 'Falta' ? 0 : (a || 0), f: tipo === 'Avaria' ? 0 : (f || 0) };
}
function hbarras(box, rows, o) {
  const { pal } = o;
  box.querySelector('svg')?.remove();
  const W = o.W, rowH = 30, H = Math.max(rowH, rows.length * rowH) + 6;
  const svg = d3.select(box).insert('svg', ':first-child').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`)
    .attr('font-family', pal.font).attr('xmlns', 'http://www.w3.org/2000/svg');
  const tot = (r) => { const v = vals(r, o.med, o.tipo); return v.a + v.f; };
  const max = d3.max(rows, tot) || 1;
  const maxLab = Math.min(W * 0.42, 340);
  const meas = svg.append('text').style('font-size', '13px');
  const corta = (s) => {
    meas.text(s); if (meas.node().getComputedTextLength() <= maxLab) return s;
    let t = s; while (t.length > 4) { t = t.slice(0, -1); meas.text(t + '…'); if (meas.node().getComputedTextLength() <= maxLab) return t + '…'; }
    return t;
  };
  let lw = 0;
  const labels = rows.map((r) => { const s = corta(o.label(r)); meas.text(s); lw = Math.max(lw, meas.node().getComputedTextLength()); return s; });
  meas.style('font-size', '14px').style('font-weight', '700').style('font-family', pal.fontNum).text(nf.format(max)); const vw = meas.node().getComputedTextLength() + 14;
  meas.remove();
  const x0 = Math.ceil(lw) + 10;
  const x = d3.scaleLinear([0, max], [x0, W - vw - 4]);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r, i) => `translate(0,${i * rowH + 3})`);
  g.append('text').attr('x', x0 - 8).attr('y', rowH / 2 + 2).attr('text-anchor', 'end').style('font-size', '13px')
    .style('fill', pal.fg).attr('fill', pal.fg).text((r, i) => labels[i]).append('title').text((r) => o.label(r));
  const bh = rowH - 10;
  g.append('rect').attr('x', x0).attr('y', 5).attr('height', bh).attr('width', (r) => Math.max(0, x(vals(r, o.med, o.tipo).a) - x0))
    .attr('fill', pal.brand).style('fill', pal.brand);
  g.append('rect').attr('x', (r) => x(vals(r, o.med, o.tipo).a)).attr('y', 5).attr('height', bh)
    .attr('width', (r) => { const v = vals(r, o.med, o.tipo); return Math.max(0, x(v.a + v.f) - x(v.a)); })
    .attr('fill', pal.bar2).style('fill', pal.bar2);
  g.each(function (r) {
    const v = vals(r, o.med, o.tipo), sel = d3.select(this);
    const put = (val, xa, xb, cor) => {
      if (val <= 0 || xb - xa < 38) return;
      sel.append('text').attr('x', (xa + xb) / 2).attr('y', rowH / 2 + 2).attr('text-anchor', 'middle')
        .style('font-size', '12px').style('font-weight', '600').style('font-family', pal.fontNum).style('fill', cor).attr('fill', cor).text(nf.format(val));
    };
    if (v.a > 0 && v.f > 0) { put(v.a, x0, x(v.a), pal.onBrand); put(v.f, x(v.a), x(v.a + v.f), pal.onBar2); }
  });
  g.append('text').attr('x', (r) => x(tot(r)) + 6).attr('y', rowH / 2 + 2).style('font-size', '14px').style('font-weight', '700')
    .style('font-family', pal.fontNum).style('fill', pal.fg).attr('fill', pal.fg).text((r) => nf.format(tot(r)));
  return svg.node();
}
