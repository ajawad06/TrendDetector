/**
 * Box plot / violin plot of the selected variable, one per city, on a shared zero-based y-axis.
 * Course topic: univariate analysis (distribution, skew, outliers).
 */
import { registerChart } from '../registry.js';
import { boxStats, kde, linspace, silverman, WHO_PM25_ANNUAL } from '../data.js';

let mode = 'box';   // remembered while the page is open

registerChart({
  id: 'distribution',
  group: 'univariate',
  order: 10,
  wide: true,
  title: 'How is each city’s monthly value spread?',
  question: 'Box and violin plots by city: centre, spread, skew and outliers of 240 monthly values.',
  uses: ['var', 'city'],
  render(el, { d3, kit, rows, regions, state, varOf, opts, setNote, setTable }) {
    const v = varOf(state.var), sc = kit.scaleOf(v), unit = kit.unitOf(v);
    const byCity = regions.map((r) => {
      const vals = rows.filter((d) => d.city === r.id).map((d) => d[v.id] / sc);
      return { id: r.id, name: r.name, vals, s: boxStats(vals) };
    }).sort((a, b) => b.s.median - a.s.median);   // ranked by median so the order itself carries information

    opts.replaceChildren(kit.segmented('Plot type', [['box', 'Box plot'], ['violin', 'Violin plot']], mode, (m) => { mode = m; redraw(); }));

    let lastW = 0;
    const draw = (width) => {
      lastW = width;
      const c = kit.colors(), height = Math.max(300, Math.min(420, width * 0.5));
      const margin = { t: 16, r: 16, b: 44, l: 56 };
      const { g, iw, ih } = kit.frame(d3, el, { width, height, margin, label: `${mode === 'box' ? 'Box' : 'Violin'} plot of ${v.name} by city` });
      const x = d3.scaleBand().domain(byCity.map((d) => d.id)).range([0, iw]).paddingInner(0.35).paddingOuter(0.2);
      const yMax = d3.max(byCity, (d) => d.s.max);
      const y = d3.scaleLinear().domain([0, yMax * 1.05]).nice().range([ih, 0]);

      kit.axis(g.append('g'), d3.axisLeft(y).ticks(5).tickSize(0).tickPadding(8), { grid: { attr: 'x2', len: iw }, keepDomain: false });
      kit.axis(g.append('g').attr('transform', `translate(0,${ih})`), d3.axisBottom(x).tickSize(0).tickPadding(10).tickFormat((id) => byCity.find((d) => d.id === id).name));
      kit.axisTitle(g, unit, { x: -44, y: ih / 2, rotate: true });

      // WHO annual guideline as a labelled reference (PM2.5 only)
      if (v.id === 'pm25') {
        const yy = y(WHO_PM25_ANNUAL);
        g.append('line').attr('class', 'lab-ref').attr('x1', 0).attr('x2', iw).attr('y1', yy).attr('y2', yy).attr('stroke', c.ref);
        g.append('text').attr('class', 'lab-ref-label').attr('x', iw).attr('y', yy - 6).attr('text-anchor', 'end').text(`WHO annual guideline ${WHO_PM25_ANNUAL} µg/m³`);
      }

      const bw = x.bandwidth();
      const col = (d) => (d.id === state.city ? c.focus : c.muted);
      const groups = g.append('g').selectAll('g').data(byCity).join('g').attr('transform', (d) => `translate(${x(d.id)},0)`);

      if (mode === 'violin') {
        const grid = linspace(0, yMax, 80);
        groups.each(function (d) {
          const bwK = silverman(d.vals), dens = kde(d.vals, grid, bwK).filter(([yv]) => yv >= d.s.min - bwK && yv <= d.s.max + bwK);
          const dm = d3.max(dens, (p) => p[1]);
          const w = d3.scaleLinear().domain([0, dm]).range([0, bw / 2]);
          const area = d3.area().curve(d3.curveBasis).y((p) => y(p[0])).x0((p) => bw / 2 - w(p[1])).x1((p) => bw / 2 + w(p[1]));
          const sel = d3.select(this);
          sel.append('path').attr('d', area(dens)).attr('fill', col(d)).attr('fill-opacity', d.id === state.city ? 0.85 : 0.55);
          // inner box: IQR bar + median dot
          sel.append('line').attr('x1', bw / 2).attr('x2', bw / 2).attr('y1', y(d.s.q1)).attr('y2', y(d.s.q3)).attr('stroke', c.surface).attr('stroke-width', 4).attr('stroke-linecap', 'round');
          sel.append('circle').attr('cx', bw / 2).attr('cy', y(d.s.median)).attr('r', 3.5).attr('fill', c.text).attr('stroke', c.surface).attr('stroke-width', 2);
        });
      } else {
        groups.append('line').attr('x1', bw / 2).attr('x2', bw / 2).attr('y1', (d) => y(d.s.whiskerLo)).attr('y2', (d) => y(d.s.whiskerHi)).attr('stroke', col).attr('stroke-width', 1.5);
        groups.append('rect').attr('x', 0).attr('width', bw).attr('y', (d) => y(d.s.q3)).attr('height', (d) => Math.max(1, y(d.s.q1) - y(d.s.q3))).attr('rx', 4)
          .attr('fill', col).attr('fill-opacity', (d) => (d.id === state.city ? 0.85 : 0.55));
        groups.append('line').attr('x1', 0).attr('x2', bw).attr('y1', (d) => y(d.s.median)).attr('y2', (d) => y(d.s.median)).attr('stroke', c.surface).attr('stroke-width', 2.5);
        groups.selectAll('circle.out').data((d) => d.s.outliers.map((o) => ({ o, d }))).join('circle').attr('class', 'out')
          .attr('cx', bw / 2).attr('cy', (p) => y(p.o)).attr('r', 3).attr('fill', 'none').attr('stroke', (p) => col(p.d)).attr('stroke-width', 1.5);
      }

      // Direct label on the focus city: its median
      const f = byCity.find((d) => d.id === state.city);
      if (f) g.append('text').attr('class', 'lab-direct').attr('x', x(f.id) + bw / 2).attr('y', y(f.s.max) - 8).attr('text-anchor', 'middle').text(`median ${kit.fmt(f.s.median)}`);

      // Hover / focus: the whole city column is the hit target
      groups.append('rect').attr('class', 'lab-hit').attr('x', -x.step() * x.paddingInner() / 2).attr('width', x.step()).attr('y', 0).attr('height', ih)
        .attr('tabindex', 0).attr('role', 'img').attr('aria-label', (d) => `${d.name}: median ${kit.fmt(d.s.median)} ${unit}`)
        .on('pointerenter pointermove', (e, d) => tip(e, d)).on('pointerleave blur', kit.hideTip)
        .on('focus', function (e, d) { tip(kit.focusPoint(this), d); });
    };
    const tip = (pt, d) => kit.showTip(pt, { title: `${d.name} · ${v.name}`, rows: [
      { value: kit.fmt(d.s.median), label: `median (${unit})` },
      { value: `${kit.fmt(d.s.q1)} – ${kit.fmt(d.s.q3)}`, label: 'middle 50% (Q1–Q3)' },
      { value: `${kit.fmt(d.s.min)} – ${kit.fmt(d.s.max)}`, label: 'full range' },
      { value: String(d.s.outliers.length), label: 'outlier months (beyond 1.5×IQR)' },
    ] });
    const redraw = () => lastW && draw(lastW);

    const top = byCity[0], low = byCity.at(-1), outl = byCity.reduce((a, d) => a + d.s.outliers.length, 0);
    setNote(`<p><strong>${top.name}</strong> has the highest median ${v.name} (${kit.fmt(top.s.median)} ${unit}) and <strong>${low.name}</strong> the lowest (${kit.fmt(low.s.median)}). ${outl} of ${rows.length} city-months sit beyond the 1.5×IQR whiskers. Cities are ordered by median; the y-axis starts at zero. ${v.id === 'pm25' ? 'Every month in every city is above the WHO annual guideline.' : ''}</p>`);
    setTable({ caption: `${v.name} by city (${unit}), 2005–2024 monthly values`, columns: [
      { key: 'city', label: 'City' }, { key: 'median', label: 'Median', num: 1 }, { key: 'q1', label: 'Q1', num: 1 }, { key: 'q3', label: 'Q3', num: 1 },
      { key: 'iqr', label: 'IQR', num: 1 }, { key: 'min', label: 'Min', num: 1 }, { key: 'max', label: 'Max', num: 1 }, { key: 'out', label: 'Outliers', num: 1 }],
    rows: byCity.map((d) => ({ city: d.name, median: kit.fmt(d.s.median), q1: kit.fmt(d.s.q1), q3: kit.fmt(d.s.q3), iqr: kit.fmt(d.s.iqr), min: kit.fmt(d.s.min), max: kit.fmt(d.s.max), out: String(d.s.outliers.length) })) });

    return kit.responsive(el, draw);
  },
});
