/**
 * ECDF per city with WHO PM2.5 reference lines and a movable threshold.
 * Read: at any x, the line height is the share of months at or below x; 1 − height is the share above.
 * Course topic: univariate analysis. Pre-attentive: focus city highlighted, the rest muted.
 */
import { registerChart } from '../registry.js';
import { ecdf, shareAbove, quantileSorted, finite, WHO_PM25_ANNUAL, WHO_PM25_24H } from '../data.js';

const thresholds = {};   // per variable, remembered while the page is open

registerChart({
  id: 'ecdf',
  group: 'univariate',
  order: 30,
  title: 'In what share of months was a limit exceeded?',
  question: 'Empirical cumulative distribution (ECDF) per city, with the WHO PM2.5 guidelines as reference lines.',
  uses: ['var', 'city'],
  render(el, { d3, kit, rows, regions, state, varOf, regionOf, opts, setNote, setTable }) {
    const v = varOf(state.var), sc = kit.scaleOf(v), unit = kit.unitOf(v), focus = regionOf(state.city);
    const series = regions.map((r) => {
      const vals = finite(rows.filter((d) => d.city === r.id).map((d) => d[v.id] / sc)).sort((a, b) => a - b);
      return { id: r.id, name: r.name, vals, pts: ecdf(vals) };
    });
    const all = series.flatMap((s) => s.vals).sort((a, b) => a - b);
    const lo = Math.min(0, all[0]), hi = all.at(-1);
    const refs = v.id === 'pm25' ? [{ x: WHO_PM25_ANNUAL, label: 'WHO annual' }, { x: WHO_PM25_24H, label: 'WHO 24-hour' }] : [];
    let t = thresholds[v.id] ?? (v.id === 'pm25' ? WHO_PM25_ANNUAL : +quantileSorted(all, 0.5).toPrecision(3));

    // threshold control (number input + range, kept in sync)
    const wrap = document.createElement('div'); wrap.className = 'lab-threshold';
    const lab = document.createElement('label'); lab.className = 'field lab-field';
    const ls = document.createElement('span'); ls.textContent = `Threshold (${unit})`;
    const range = document.createElement('input'); range.type = 'range'; range.min = String(lo); range.max = String(hi); range.step = String((hi - lo) / 200); range.value = String(t);
    const out = document.createElement('output'); out.className = 'num';
    lab.append(ls, range); wrap.append(lab, out);
    if (refs.length) refs.forEach((r) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = `${r.label} (${r.x})`; b.addEventListener('click', () => setT(r.x)); wrap.appendChild(b); });
    opts.replaceChildren(wrap);

    let lastW = 0, thrSel;
    const setT = (x) => { t = Math.min(hi, Math.max(lo, +x)); thresholds[v.id] = t; range.value = String(t); update(); };
    range.addEventListener('input', () => setT(range.value));

    const update = () => {
      out.textContent = kit.fmt(t);
      const ranked = series.map((s) => ({ ...s, above: shareAbove(s.vals, t) })).sort((a, b) => b.above - a.above);
      const f = ranked.find((s) => s.id === focus.id);
      setNote(`<p>${focus.name}: <strong>${kit.pct(f.above)}</strong> of months were above ${kit.fmt(t)} ${unit}. ${ranked[0].above === ranked.at(-1).above ? `All ${ranked.length} cities: ${kit.pct(ranked[0].above)}.` : `Highest share: ${ranked[0].name} (${kit.pct(ranked[0].above)}); lowest: ${ranked.at(-1).name} (${kit.pct(ranked.at(-1).above)}).`}${v.id === 'pm25' ? ` Every one of the ${all.length} city-months is above the WHO annual guideline of ${WHO_PM25_ANNUAL} µg/m³. Monthly means are compared with the guidelines for context only; the WHO 24-hour value applies to daily means.` : ''}</p>`);
      const cols = [{ key: 'city', label: 'City' }, { key: 'thr', label: `Above ${kit.fmt(t)}`, num: 1 }];
      if (refs.length) refs.forEach((r, i) => cols.push({ key: `r${i}`, label: `Above ${r.label} (${r.x})`, num: 1 }));
      setTable({ caption: `Share of months above each threshold, ${v.name}`, columns: cols,
        rows: ranked.map((s) => ({ city: s.name, thr: kit.pct(s.above), ...Object.fromEntries(refs.map((r, i) => [`r${i}`, kit.pct(shareAbove(s.vals, r.x))])) })) });
      if (thrSel) thrSel(t);
    };

    const draw = (width) => {
      lastW = width;
      const c = kit.colors(), height = Math.max(260, Math.min(340, width * 0.62));
      const margin = { t: 20, r: 20, b: 44, l: 48 };
      const { g, iw, ih } = kit.frame(d3, el, { width, height, margin, label: `ECDF of ${v.name} for each city` });
      const x = d3.scaleLinear().domain([lo, hi]).nice().range([0, iw]);
      const y = d3.scaleLinear().domain([0, 1]).range([ih, 0]);
      kit.axis(g.append('g'), d3.axisLeft(y).ticks(4).tickSize(0).tickPadding(8).tickFormat(d3.format('.0%')), { grid: { attr: 'x2', len: iw }, keepDomain: false });
      kit.axis(g.append('g').attr('transform', `translate(0,${ih})`), d3.axisBottom(x).ticks(Math.max(3, Math.floor(iw / 80))).tickSizeOuter(0));
      kit.axisTitle(g, `${v.name} (${unit})`, { x: iw / 2, y: ih + 38 });
      kit.axisTitle(g, 'Share of months at or below', { x: -36, y: ih / 2, rotate: true });

      refs.forEach((r, i) => {
        const xx = x(r.x);
        g.append('line').attr('class', 'lab-ref').attr('x1', xx).attr('x2', xx).attr('y1', 0).attr('y2', ih).attr('stroke', c.ref);
        g.append('text').attr('class', 'lab-ref-label').attr('x', xx + 4).attr('y', ih - 6 - i * 16).text(r.label);   // staggered so close lines keep readable labels
      });

      const step = (s) => { const p = [[lo, 0], ...s.pts.flatMap(([xv, F], i) => [[xv, i ? s.pts[i - 1][1] : 0], [xv, F]]), [hi, 1]]; return d3.line().x((d) => x(d[0])).y((d) => y(d[1]))(p); };
      const ordered = [...series.filter((s) => s.id !== focus.id), series.find((s) => s.id === focus.id)];
      g.append('g').selectAll('path').data(ordered).join('path').attr('d', step).attr('fill', 'none')
        .attr('stroke', (s) => (s.id === focus.id ? c.focus : c.muted)).attr('stroke-width', (s) => (s.id === focus.id ? 2.5 : 1.25))
        .attr('stroke-opacity', (s) => (s.id === focus.id ? 1 : 0.7));
      // direct label for the focus city at its median
      const fs = series.find((s) => s.id === focus.id), fm = quantileSorted(fs.vals, 0.5);
      g.append('text').attr('class', 'lab-direct').attr('x', x(fm) + 8).attr('y', y(0.5) + 4).text(focus.name);

      // threshold line (moves with the control)
      const tg = g.append('g').attr('class', 'lab-thr');
      tg.append('line').attr('y1', 0).attr('y2', ih).attr('stroke', c.text).attr('stroke-width', 1.5);
      const tl = tg.append('text').attr('class', 'lab-ref-label').attr('y', 12);
      thrSel = (tv) => { const xx = x(tv); tg.attr('transform', `translate(${xx},0)`); tl.attr('x', xx > iw - 110 ? -6 : 6).attr('text-anchor', xx > iw - 110 ? 'end' : 'start').text(`${kit.pct(shareAbove(fs.vals, tv))} of ${focus.name} months above`); };
      thrSel(t);

      // crosshair: finds the x; tooltip lists every city
      const cross = g.append('line').attr('class', 'lab-cross').attr('y1', 0).attr('y2', ih).attr('stroke', c.text3).style('display', 'none');
      const at = (s, xv) => { const i = d3.bisectRight(s.vals, xv); return i / s.vals.length; };
      g.append('rect').attr('class', 'lab-hit').attr('width', iw).attr('height', ih)
        .on('pointermove', (e) => { const [px] = d3.pointer(e), xv = x.invert(px); cross.attr('x1', px).attr('x2', px).style('display', null);
          const rowsT = series.map((s) => ({ s, F: at(s, xv) })).sort((a, b) => a.F - b.F);
          kit.showTip(e, { title: `At ${kit.fmt(xv)} ${unit}`, rows: rowsT.map(({ s, F }) => ({ value: kit.pct(1 - F), label: `${s.name} above`, color: s.id === focus.id ? c.focus : c.muted, dim: s.id !== focus.id })) }); })
        .on('pointerleave', () => { cross.style('display', 'none'); kit.hideTip(); })
        .on('click', (e) => setT(x.invert(d3.pointer(e)[0])));
      el.appendChild(kit.legend([{ label: focus.name, color: c.focus, mark: 'line' }, { label: 'Other 7 cities', color: c.muted, mark: 'line' }, { label: 'Threshold (click the chart to move it)', color: c.text, mark: 'line' }]));
    };

    update();
    const stop = kit.responsive(el, draw);
    return () => { stop(); thrSel = null; };
  },
});
