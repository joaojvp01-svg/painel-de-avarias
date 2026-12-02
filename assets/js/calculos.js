/* Indicadores calculados a partir dos dados. Cada cálculo recebe as linhas das fontes listadas em inputs. */
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const de2026 = (s) => (s || '').slice(0, 4) === '2026';
const VISOES = {
  implantacao: { ok: (r) => de2026(r.data_implantacao), mes: (r) => (r.data_implantacao || '').slice(0, 7) },
  nf_original: { ok: (r) => de2026(r.mes_nf_original), mes: (r) => r.mes_nf_original || '' },
};

/* ---------- pedidos implantados (Consolidado) ---------- */
dash.calc('totais', {
  inputs: ['ocorrencias'],
  fn: (ocorrencias) => Object.entries(VISOES).map(([visao, v]) => {
    const t = { visao, avaria_kg: 0, falta_kg: 0, avaria_qtd: 0, falta_qtd: 0, outros_qtd: 0, valor_total: 0 };
    const nfs = new Set();
    for (const r of ocorrencias) {
      if (!v.ok(r)) continue;
      const p = Number(r.peso_liquido_kg) || 0;
      if (r.tipo === 'Avaria') { t.avaria_kg += p; t.avaria_qtd += 1; }
      else if (r.tipo === 'Falta') { t.falta_kg += p; t.falta_qtd += 1; }
      else t.outros_qtd += 1;
      t.valor_total += Number(r.valor_implantacao) || 0;
      String(r.nf_original).split(',').map((s) => s.trim()).filter((s) => s && s !== '—').forEach((s) => nfs.add(s));
    }
    return { ...t, avaria_kg: r1(t.avaria_kg), falta_kg: r1(t.falta_kg), valor_total: r2(t.valor_total), nfs_afetadas: nfs.size };
  }),
});

dash.calc('por_mes', {
  inputs: ['ocorrencias'],
  fn: (ocorrencias) => {
    const out = [];
    for (const [visao, v] of Object.entries(VISOES)) {
      const m = new Map();
      for (const r of ocorrencias) {
        const k = v.mes(r);
        if (!de2026(k)) continue;
        if (!m.has(k)) m.set(k, { visao, mes: k, avaria_qtd: 0, avaria_kg: 0, falta_qtd: 0, falta_kg: 0, outros_qtd: 0, total_kg: 0, valor: 0 });
        const o = m.get(k), p = Number(r.peso_liquido_kg) || 0;
        if (r.tipo === 'Avaria') { o.avaria_kg += p; o.avaria_qtd += 1; }
        else if (r.tipo === 'Falta') { o.falta_kg += p; o.falta_qtd += 1; }
        else o.outros_qtd += 1;
        o.total_kg += p; o.valor += Number(r.valor_implantacao) || 0;
      }
      out.push(...[...m.values()].sort((a, b) => a.mes.localeCompare(b.mes))
        .map((o) => ({ ...o, avaria_kg: r1(o.avaria_kg), falta_kg: r1(o.falta_kg), total_kg: r1(o.total_kg), valor: r2(o.valor) })));
    }
    return out;
  },
});

dash.calc('por_dia', {
  inputs: ['ocorrencias'],
  fn: (ocorrencias) => {
    const m = new Map();
    for (const r of ocorrencias) {
      if (!r.data_implantacao) continue;
      const k = r.data_implantacao;
      if (!m.has(k)) m.set(k, { dia: k, avaria_kg: 0, falta_kg: 0, avaria_qtd: 0, falta_qtd: 0, outros_qtd: 0 });
      const o = m.get(k), p = Number(r.peso_liquido_kg) || 0;
      if (r.tipo === 'Avaria') { o.avaria_kg += p; o.avaria_qtd += 1; }
      else if (r.tipo === 'Falta') { o.falta_kg += p; o.falta_qtd += 1; }
      else o.outros_qtd += 1;
    }
    return [...m.values()].sort((a, b) => a.dia.localeCompare(b.dia)).map((o) => ({ ...o, avaria_kg: r1(o.avaria_kg), falta_kg: r1(o.falta_kg) }));
  },
});

dash.calc('ultimos_30', {
  inputs: ['por_dia'],
  fn: (por_dia) => {
    const last = por_dia[por_dia.length - 1];
    if (!last) return [];
    const iso = (d) => d.toISOString().slice(0, 10);
    const fim = new Date(last.dia + 'T00:00:00Z');
    const ini = new Date(fim); ini.setUTCDate(ini.getUTCDate() - 29);
    const iniAnt = new Date(fim); iniAnt.setUTCDate(iniAnt.getUTCDate() - 59);
    const o = { inicio: iso(ini), fim: last.dia, peso_kg: 0, avaria_kg: 0, falta_kg: 0, qtd: 0, peso_ant_kg: 0 };
    for (const d of por_dia) {
      if (d.dia >= o.inicio) { o.avaria_kg += d.avaria_kg; o.falta_kg += d.falta_kg; o.peso_kg += d.avaria_kg + d.falta_kg; o.qtd += d.avaria_qtd + d.falta_qtd + d.outros_qtd; }
      else if (d.dia >= iso(iniAnt)) o.peso_ant_kg += d.avaria_kg + d.falta_kg;
    }
    o.var_pct = o.peso_ant_kg ? Math.round(((o.peso_kg - o.peso_ant_kg) / o.peso_ant_kg) * 1000) / 10 : null;
    return [{ ...o, peso_kg: r1(o.peso_kg), avaria_kg: r1(o.avaria_kg), falta_kg: r1(o.falta_kg), peso_ant_kg: r1(o.peso_ant_kg) }];
  },
});

dash.calc('por_aba', {
  inputs: ['ocorrencias'],
  fn: (ocorrencias) => {
    const out = [];
    for (const [visao, v] of Object.entries(VISOES)) {
      const m = new Map();
      for (const r of ocorrencias) {
        if (!v.ok(r)) continue;
        if (!m.has(r.aba)) m.set(r.aba, { visao, aba: r.aba, qtd: 0, avaria_kg: 0, falta_kg: 0 });
        const o = m.get(r.aba), p = Number(r.peso_liquido_kg) || 0;
        o.qtd += 1;
        if (r.tipo === 'Avaria') o.avaria_kg += p; else if (r.tipo === 'Falta') o.falta_kg += p;
      }
      out.push(...[...m.values()].sort((a, b) => b.qtd - a.qtd).map((o) => ({ ...o, avaria_kg: r1(o.avaria_kg), falta_kg: r1(o.falta_kg) })));
    }
    return out;
  },
});

dash.calc('por_tipo', {
  inputs: ['ocorrencias'],
  fn: (ocorrencias) => {
    const m = new Map();
    for (const r of ocorrencias) {
      if (!de2026(r.data_implantacao)) continue;
      const det = r.detalhe || (r.tipo === 'Avaria' ? 'Mercadoria avariada' : 'Mercadoria faltante');
      const k = r.tipo + '|' + det;
      if (!m.has(k)) m.set(k, { tipo: r.tipo, detalhe: det, qtd: 0, peso_kg: 0, valor: 0 });
      const o = m.get(k);
      o.qtd += 1; o.peso_kg += Number(r.peso_liquido_kg) || 0; o.valor += Number(r.valor_implantacao) || 0;
    }
    return [...m.values()].sort((a, b) => b.qtd - a.qtd).map((o) => ({ ...o, peso_kg: r1(o.peso_kg), valor: r2(o.valor) }));
  },
});

/* ---------- clientes ---------- */
dash.calc('por_cliente', {
  inputs: ['ocorrencias'],
  fn: (ocorrencias) => {
    const m = new Map();
    for (const r of ocorrencias) {
      if (!de2026(r.data_implantacao) || !r.cliente || r.cliente === '—') continue;
      if (!m.has(r.cliente)) m.set(r.cliente, { cliente: r.cliente, codigo_cliente: r.codigo_cliente, pedidos: 0, avaria_qtd: 0, falta_qtd: 0, avaria_kg: 0, falta_kg: 0, total_kg: 0, valor: 0, meses: new Set(), ultimo: '', canais: new Map() });
      const o = m.get(r.cliente), p = Number(r.peso_liquido_kg) || 0;
      o.pedidos += 1; o.total_kg += p; o.valor += Number(r.valor_implantacao) || 0;
      if (r.tipo === 'Avaria') { o.avaria_qtd += 1; o.avaria_kg += p; } else { o.falta_qtd += 1; o.falta_kg += p; }
      o.meses.add(r.data_implantacao.slice(0, 7));
      if (r.data_implantacao > o.ultimo) o.ultimo = r.data_implantacao;
      o.canais.set(r.aba, (o.canais.get(r.aba) || 0) + 1);
    }
    return [...m.values()].map(({ meses, canais, ...o }) => ({
      ...o, avaria_kg: r1(o.avaria_kg), falta_kg: r1(o.falta_kg), total_kg: r1(o.total_kg), valor: r2(o.valor),
      meses_com_ocorrencia: meses.size, canal: [...canais.entries()].sort((a, b) => b[1] - a[1])[0][0],
    })).sort((a, b) => b.total_kg - a.total_kg);
  },
});

dash.calc('clientes_resumo', {
  inputs: ['por_cliente', 'ocorrencias'],
  fn: (por_cliente, ocorrencias) => {
    const tot = por_cliente.reduce((s, c) => s + c.total_kg, 0);
    const top10 = por_cliente.slice(0, 10).reduce((s, c) => s + c.total_kg, 0);
    const rec = por_cliente.filter((c) => c.pedidos >= 3);
    const sem = ocorrencias.filter((r) => de2026(r.data_implantacao) && (!r.cliente || r.cliente === '—')).length;
    return [{ clientes: por_cliente.length, recorrentes: rec.length, recorrentes_pedidos: rec.reduce((s, c) => s + c.pedidos, 0),
      pedidos: por_cliente.reduce((s, c) => s + c.pedidos, 0), top10_pct: tot ? Math.round((top10 / tot) * 1000) / 10 : 0, sem_cliente: sem }];
  },
});

/* ---------- avarias do CD (Dourado-SP e Paraná-PR) ---------- */
const FAIXAS = ['Até 1 kg', '1,5 a 3 kg', '7,5 a 10,1 kg', '12 kg', '15 kg', '16 a 20 kg', 'Não identificada'];
const faixaKg = (k) => !k ? 'Não identificada' : k <= 1 ? 'Até 1 kg' : k <= 3 ? '1,5 a 3 kg' : k <= 10.1 ? '7,5 a 10,1 kg' : k <= 12 ? '12 kg' : k <= 15 ? '15 kg' : '16 a 20 kg';

dash.calc('cd_resumo', {
  inputs: ['avarias_cd'],
  fn: (avarias_cd) => {
    if (!avarias_cd.length) return [];
    let kg = 0, valor = 0, un = 0, mov = 0, pend = 0, fim = '';
    for (const r of avarias_cd) {
      const p = Number(r.peso_kg) || 0;
      kg += p; valor += Number(r.valor) || 0; un += Number(r.unidades) || 0;
      if (r.motivo === 'Movimentação') mov += p;
      if (r.status === 'Pendente') pend += p;
      if (r.data > fim) fim = r.data;
    }
    return [{ peso_kg: r1(kg), valor: r2(valor), unidades: un, movimentacao_kg: r1(mov), movimentacao_pct: kg ? Math.round((mov / kg) * 1000) / 10 : 0, pendente_kg: r1(pend), fim }];
  },
});

dash.calc('cd_mes', {
  inputs: ['avarias_cd'],
  fn: (avarias_cd) => {
    const m = new Map();
    for (const r of avarias_cd) {
      const k = (r.data || '').slice(0, 7);
      if (!m.has(k)) m.set(k, { mes: k, parana_kg: 0, dourado_kg: 0, total_kg: 0, valor: 0, unidades: 0, movimentacao_kg: 0 });
      const o = m.get(k), p = Number(r.peso_kg) || 0;
      if (r.fabrica === 'Paraná') o.parana_kg += p; else o.dourado_kg += p;
      o.total_kg += p; o.valor += Number(r.valor) || 0; o.unidades += Number(r.unidades) || 0;
      if (r.motivo === 'Movimentação') o.movimentacao_kg += p;
    }
    return [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes))
      .map((o) => ({ ...o, parana_kg: r1(o.parana_kg), dourado_kg: r1(o.dourado_kg), total_kg: r1(o.total_kg), movimentacao_kg: r1(o.movimentacao_kg), valor: r2(o.valor) }));
  },
});

dash.calc('cd_motivo', {
  inputs: ['avarias_cd'],
  fn: (avarias_cd) => {
    const m = new Map(); let tot = 0;
    for (const r of avarias_cd) {
      if (!m.has(r.motivo)) m.set(r.motivo, { motivo: r.motivo, peso_kg: 0, unidades: 0, valor: 0 });
      const o = m.get(r.motivo), p = Number(r.peso_kg) || 0;
      o.peso_kg += p; tot += p; o.unidades += Number(r.unidades) || 0; o.valor += Number(r.valor) || 0;
    }
    return [...m.values()].sort((a, b) => b.peso_kg - a.peso_kg)
      .map((o) => ({ ...o, peso_kg: r1(o.peso_kg), valor: r2(o.valor), share_pct: tot ? Math.round((o.peso_kg / tot) * 1000) / 10 : 0 }));
  },
});

dash.calc('cd_motivo_mes', {
  inputs: ['avarias_cd'],
  fn: (avarias_cd) => {
    const m = new Map();
    for (const r of avarias_cd) {
      const mes = (r.data || '').slice(0, 7), k = r.motivo + '|' + mes;
      if (!m.has(k)) m.set(k, { motivo: r.motivo, mes, peso_kg: 0 });
      m.get(k).peso_kg += Number(r.peso_kg) || 0;
    }
    return [...m.values()].map((o) => ({ ...o, peso_kg: r1(o.peso_kg) }));
  },
});

dash.calc('cd_item', {
  inputs: ['avarias_cd'],
  fn: (avarias_cd) => {
    const m = new Map();
    for (const r of avarias_cd) {
      if (!m.has(r.codigo_produto)) m.set(r.codigo_produto, { codigo_produto: r.codigo_produto, descricao: r.descricao, embalagem_kg: r.embalagem_kg, peso_kg: 0, unidades: 0, valor: 0, movimentacao_kg: 0 });
      const o = m.get(r.codigo_produto), p = Number(r.peso_kg) || 0;
      o.peso_kg += p; o.unidades += Number(r.unidades) || 0; o.valor += Number(r.valor) || 0;
      if (r.motivo === 'Movimentação') o.movimentacao_kg += p;
    }
    return [...m.values()].sort((a, b) => b.peso_kg - a.peso_kg).map((o) => ({ ...o, peso_kg: r1(o.peso_kg), movimentacao_kg: r1(o.movimentacao_kg), valor: r2(o.valor) }));
  },
});

dash.calc('cd_faixa', {
  inputs: ['avarias_cd'],
  fn: (avarias_cd) => {
    const m = new Map();
    for (const r of avarias_cd) {
      const f = faixaKg(Number(r.embalagem_kg));
      if (!m.has(f)) m.set(f, { faixa: f, peso_kg: 0, unidades: 0 });
      const o = m.get(f); o.peso_kg += Number(r.peso_kg) || 0; o.unidades += Number(r.unidades) || 0;
    }
    return [...m.values()].sort((a, b) => FAIXAS.indexOf(a.faixa) - FAIXAS.indexOf(b.faixa)).map((o) => ({ ...o, peso_kg: r1(o.peso_kg) }));
  },
});

/* ---------- itens dos pedidos implantados (Lincros) ---------- */
dash.calc('itens_sku', {
  inputs: ['itens'],
  fn: (itens) => {
    const m = new Map();
    for (const r of itens) {
      if (!m.has(r.codigo_produto)) m.set(r.codigo_produto, { codigo_produto: r.codigo_produto, descricao: r.descricao, categoria: r.categoria, faixa: r.faixa, embalagem_kg: r.embalagem_kg, nfs: new Set(), unidades: 0, avaria_kg: 0, falta_kg: 0, avaria_un: 0, falta_un: 0, total_kg: 0 });
      const o = m.get(r.codigo_produto), p = Number(r.peso_kg) || 0, q = Number(r.quantidade) || 0;
      o.nfs.add(r.nf_implantacao); o.unidades += q; o.total_kg += p;
      if (r.tipo === 'Avaria') { o.avaria_kg += p; o.avaria_un += q; } else if (r.tipo === 'Falta') { o.falta_kg += p; o.falta_un += q; }
    }
    return [...m.values()].map(({ nfs, ...o }) => ({ ...o, pedidos: nfs.size, avaria_kg: r1(o.avaria_kg), falta_kg: r1(o.falta_kg), total_kg: r1(o.total_kg) }))
      .sort((a, b) => b.total_kg - a.total_kg);
  },
});

const agrupaItens = (itens, campo) => {
  const m = new Map();
  for (const r of itens) {
    const k = r[campo];
    if (!m.has(k)) m.set(k, { [campo]: k, avaria_kg: 0, falta_kg: 0, avaria_un: 0, falta_un: 0 });
    const o = m.get(k), p = Number(r.peso_kg) || 0, q = Number(r.quantidade) || 0;
    if (r.tipo === 'Avaria') { o.avaria_kg += p; o.avaria_un += q; } else if (r.tipo === 'Falta') { o.falta_kg += p; o.falta_un += q; }
  }
  return [...m.values()].map((o) => ({ ...o, avaria_kg: r1(o.avaria_kg), falta_kg: r1(o.falta_kg) }));
};
dash.calc('itens_faixa', { inputs: ['itens'], fn: (itens) => agrupaItens(itens, 'faixa').sort((a, b) => FAIXAS.indexOf(a.faixa) - FAIXAS.indexOf(b.faixa)) });
dash.calc('itens_categoria', { inputs: ['itens'], fn: (itens) => agrupaItens(itens, 'categoria').sort((a, b) => (b.avaria_kg + b.falta_kg) - (a.avaria_kg + a.falta_kg)) });

dash.calc('itens_resumo', {
  inputs: ['itens', 'ocorrencias'],
  fn: (itens, ocorrencias) => {
    if (!itens.length) return [];
    const datas = itens.map((r) => r.data_implantacao).filter(Boolean).sort();
    const inicio = datas[0], fim = datas[datas.length - 1];
    let peso = 0, un = 0, av = 0, fa = 0;
    for (const r of itens) {
      const p = Number(r.peso_kg) || 0;
      peso += p; un += Number(r.quantidade) || 0;
      if (r.tipo === 'Avaria') av += p; else if (r.tipo === 'Falta') fa += p;
    }
    return [{ peso_kg: r1(peso), avaria_kg: r1(av), falta_kg: r1(fa), unidades: un, skus: new Set(itens.map((r) => r.codigo_produto)).size,
      pedidos_com_itens: new Set(itens.map((r) => r.nf_implantacao)).size,
      pedidos_periodo: ocorrencias.filter((o) => o.data_implantacao >= inicio && o.data_implantacao <= fim).length, inicio, fim }];
  },
});
