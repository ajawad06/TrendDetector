/**
 * Histogram (density scale) with a Gaussian KDE curve, for the focus city or all cities pooled.
 * Bars and curve share one y-axis because both are densities (area = 1).
 * Course topic: univariate analysis.
 */
import { registerChart } from '../registry.js';
import { kde, linspace, mean, quantileSorted, finite } from '../data.js';

let scope = 'city';

registerChart({
  id: 'histogram',
  group: 'univariate',
  order: 20,
  title: 'What does a typical month look like?',
  question: 'Histogram with a smoothed density curve: where most months fall and how long the tail is.',
  uses: ['var', 'city'],
  render(el, { d3, kit, rows, state, varOf, regionOf, opts, setNote, setTable }) {
    const v = varOf(state.var), sc = kit.scaleOf(v), unit = kit.unitOf(v), r = regionOf(state.city);
    opts.replaceChildren(kit.segmented('Which months', [['city', r.name], ['all', 'All 8 cities']], scope, (s) => { scope = s; build(); }));

    let data, bins, dens, stats, lastW = 0;
    const build = () => {
      data = finite(rows.filter((d) => scope === 'all' || d.city === state.city).map((d) => d[v.id] / sc)).sort((a, b) => a - b);
      const lo = Math.min(0, data[0]), hi = data.at(-1);
      const th = d3.thresholdFreedmanDiaconis(data, lo, hi);
      bins = d3.bin().domain([lo, hi]).thresholds(Math.max(8, Math.min(40, th)))(data);
      const n = data.length;
      bins.forEach((b) => { b.density = b.length / (n * (b.x1 - b.x0 || 1)); });
      dens = kde(data, linspace(lo, hi, 120)).map(([x, y]) => [x, y]);
      stats = { n, mean: mean(data), median: quantileSorted(data, 0.5) };
      const label = scope === 'all' ? 'all 8 cities' : r.name;
      const skew = stats.mean > stats.median * 1.05 ? 'right-skewed: a few high months pull the mean above the median' : stats.mean < stats.median * 0.95 ? 'left-skewed' : 'roughly symmetric';
      setNote(`<p>In ${label}, the median month is ${kit.fmt(stats.median)} ${unit} and the mean ${kit.fmt(stats.mean)} ${unit}. The distribution is ${skew}.${v.id === 'rain_mm' ? ' Zero-rain months are real observations and are kept.' : ''}</p>`);
      setTable({ caption: `${v.name} histogram, ${label} (${unit})`, columns: [{ key: 'bin', label: 'Range' }, { key: 'n', label: 'Months', num: 1 }, { key: 'share', label: 'Share', num: 1 }],
        rows: bins.map((b) => ({ bin: `${kit.fmt(b.x0)} – ${kit.fmt(b.x1)}`, n: String(b.length), share: kit.pct(b.length / n) })) });
      if (lastW) draw(lastW);
    };

    const draw = (width) => {
      lastW = width;
      const c = kit.colors(), height = Math.max(260, Math.min(340, width * 0.62));
      const margin = { t: 20, r: 16, b: 44, l: 52 };
      const { g, iw, ih } = kit.frame(d3, el, { width, height, margin, label: `Histogram of ${v.name}` });
      const x = d3.scaleLinear().domain([bins[0].x0, bins.at(-1).x1]).range([0, iw]);
      const y = d3.scaleLinear().domain([0, Math.max(d3.max(bins, (b) => b.density), d3.max(dens, (p) => p[1])) * 1.1]).nice().range([ih, 0]);
      kit.axis(g.append('g'), d3.axisLeft(y).ticks(4).tickSize(0).tickPadding(8).tickFormat(d3.format('~g')), { grid: { attr: 'x2', len: iw }, keepDomain: false });
      kit.axis(g.append('g').attr('transform', `translate(0,${ih})`), d3.axisBottom(x).ticks(Math.max(3, Math.floor(iw / 80))).tickSizeOuter(0));
      kit.axisTitle(g, `${v.name} (${unit})`, { x: iw / 2, y: ih + 38 });
      kit.axisTitle(g, 'Density', { x: -40, y: ih / 2, rotate: true });

      // bars: 2px surface gap between neighbours, rounded data-end
      g.append('g').selectAll('path').data(bins).join('path').attr('fill', c.series).attr('fill-opacity', 0.75)
        .attr('d', (b) => { const x0 = x(b.x0) + 1, w = Math.max(0, x(b.x1) - x(b.x0) - 2), y0 = y(b.density), h = ih - y0, rr = Math.min(3, w / 2, h);
          return `M${x0},${ih}V${y0 + rr}Q${x0},${y0} ${x0 + rr},${y0}H${x0 + w - rr}Q${x0 + w},${y0} ${x0 + w},${y0 + rr}V${ih}Z`; });
      // KDE curve
      g.append('path').attr('d', d3.line().curve(d3.curveBasis).x((p) => x(p[0])).y((p) => y(p[1]))(dens)).attr('fill', 'none').attr('stroke', c.text).attr('stroke-width', 2);
      // median marker, labelled
      const mx = x(stats.median);
      g.append('line').attr('class', 'lab-ref').attr('x1', mx).attr('x2', mx).attr('y1', 0).attr('y2', ih).attr('stroke', c.ref);
      g.append('text').attr('class', 'lab-ref-label').attr('x', mx + 6).attr('y', 10).text(`median ${kit.fmt(stats.median)}`);

      // hover per bin (full-height hit areas)
      g.append('g').selectAll('rect').data(bins).join('rect').attr('class', 'lab-hit')
        .attr('x', (b) => x(b.x0)).attr('width', (b) => Math.max(1, x(b.x1) - x(b.x0))).attr('y', 0).attr('height', ih)
        .on('pointerenter pointermove', (e, b) => kit.showTip(e, { title: `${kit.fmt(b.x0)} – ${kit.fmt(b.x1)} ${unit}`,
          rows: [{ value: String(b.length), label: 'months' }, { value: kit.pct(b.length / stats.n), label: 'of all months' }] }))
        .on('pointerleave', kit.hideTip);
    };

    build();
    return kit.responsive(el, draw);
  },
});
