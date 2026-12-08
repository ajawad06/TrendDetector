/**
 * Scatter plot of any two variables, coloured AND shaped by season, with an OLS line per season
 * and one for all months. Legend entries isolate a season.
 * Course topic: bivariate analysis.
 */
import { registerChart } from '../registry.js';
import { SEASONS, linreg, pearson } from '../data.js';

const opt = { x: 'rain_mm', y: 'pm25', scope: 'city', hidden: new Set() };
const PRESETS = [['rain_mm', 'pm25', 'Rain vs PM2.5'], ['aod', 'pm25', 'AOD vs PM2.5'], ['no2', 'pm25', 'NO₂ vs PM2.5']];

registerChart({
  id: 'scatter',
  group: 'bivariate',
  order: 10,
  wide: true,
  title: 'Does more rain mean cleaner air?',
  question: 'Scatter plot of two variables, one dot per month, coloured by season, with a least-squares line for each season.',
  uses: ['city'],
  render(el, ctx) {
    const { d3, kit, rows, vars, state, varOf, regionOf, opts, setNote, setTable } = ctx;
    const r = regionOf(state.city);
    const varOpts = vars.map((v) => [v.id, v.name]);
    const controls = document.createElement('div'); controls.className = 'lab-opts-row';
    const presets = document.createElement('div'); presets.className = 'lab-seg'; presets.setAttribute('role', 'group'); presets.setAttribute('aria-label', 'Quick pairs');
    PRESETS.forEach(([xv, yv, label]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = label;
      b.setAttribute('aria-pressed', String(opt.x === xv && opt.y === yv)); b.addEventListener('click', () => { opt.x = xv; opt.y = yv; render(); }); presets.appendChild(b); });
    controls.append(
      kit.select('X axis', varOpts, opt.x, (val) => { opt.x = val; render(); }),
      kit.select('Y axis', varOpts, opt.y, (val) => { opt.y = val; render(); }),
      kit.segmented('Which months', [['city', r.name], ['all', 'All 8 cities']], opt.scope, (s) => { opt.scope = s; build(); if (lastW) draw(lastW); }),
      presets,
    );
    opts.replaceChildren(controls);
    // Re-render this chart only (keeps the controls in sync with the chosen pair).
    const render = () => { stop(); el._cleanup = this.render(el, ctx); };

    const vx = varOf(opt.x), vy = varOf(opt.y), sx = kit.scaleOf(vx), sy = kit.scaleOf(vy), ux = kit.unitOf(vx), uy = kit.unitOf(vy);
    let pts, fits, overall, lastW = 0;
    const build = () => {
      pts = rows.filter((d) => (opt.scope === 'all' || d.city === state.city) && Number.isFinite(d[vx.id]) && Number.isFinite(d[vy.id]))
        .map((d) => ({ x: d[vx.id] / sx, y: d[vy.id] / sy, season: d.season, si: SEASONS.findIndex((s) => s.id === d.season), date: d.date, city: d.cityName }));
      fits = SEASONS.map((s, i) => { const p = pts.filter((d) => d.si === i); return { s, i, n: p.length, fit: p.length > 2 ? linreg(p.map((d) => d.x), p.map((d) => d.y)) : null, r: pearson(p.map((d) => d.x), p.map((d) => d.y)).r, xs: d3.extent(p, (d) => d.x) }; });
      overall = { fit: linreg(pts.map((d) => d.x), pts.map((d) => d.y)), r: pearson(pts.map((d) => d.x), pts.map((d) => d.y)).r };
      const label = opt.scope === 'all' ? 'all 8 cities' : r.name;
      const strongest = [...fits].filter((f) => Number.isFinite(f.r)).sort((a, b) => Math.abs(b.r) - Math.abs(a.r))[0];
      setNote(`<p>Across all months in ${label}, r = ${kit.fmtR(overall.r)} between ${vx.name} and ${vy.name}. Within a season the link is strongest in ${strongest.s.name} (r = ${kit.fmtR(strongest.r)}). Season shapes the pattern: compare the per-season lines with the overall line before reading a single number. Correlation does not show that one causes the other.${vx.id === 'rain_mm' || vy.id === 'rain_mm' ? ' Rain stacks up near zero in dry months, so most dots sit at the left edge.' : ''}</p>`);
      setTable({ caption: `${vy.name} against ${vx.name}, ${label}: least-squares fit by season`, columns: [
        { key: 'season', label: 'Season' }, { key: 'n', label: 'Months', num: 1 }, { key: 'r', label: 'Pearson r', num: 1 }, { key: 'slope', label: `Slope (${uy} per ${ux})`, num: 1 }, { key: 'r2', label: 'R²', num: 1 }],
      rows: [...fits.map((f) => ({ season: `${f.s.name} (${f.s.span})`, n: String(f.n), r: kit.fmtR(f.r), slope: kit.fmt(f.fit?.slope, 3), r2: kit.fmt(f.fit?.r2, 2) })),
        { season: 'All months', n: String(pts.length), r: kit.fmtR(overall.r), slope: kit.fmt(overall.fit.slope, 3), r2: kit.fmt(overall.fit.r2, 2) }] });
    };

    const draw = (width) => {
      lastW = width;
      const c = kit.colors(), sym = kit.seasonSymbols(d3), height = Math.max(320, Math.min(460, width * 0.55));
      const margin = { t: 16, r: 20, b: 48, l: 60 };
      const { g, iw, ih } = kit.frame(d3, el, { width, height, margin, label: `Scatter plot of ${vy.name} against ${vx.name}, coloured by season` });
      const x = d3.scaleLinear().domain([Math.min(0, d3.min(pts, (d) => d.x)), d3.max(pts, (d) => d.x)]).nice().range([0, iw]);
      const y = d3.scaleLinear().domain([Math.min(0, d3.min(pts, (d) => d.y)), d3.max(pts, (d) => d.y)]).nice().range([ih, 0]);
      kit.axis(g.append('g'), d3.axisLeft(y).ticks(5).tickSize(0).tickPadding(8), { grid: { attr: 'x2', len: iw }, keepDomain: false });
      kit.axis(g.append('g').attr('transform', `translate(0,${ih})`), d3.axisBottom(x).ticks(Math.max(3, Math.floor(iw / 90))).tickSizeOuter(0));
      kit.axisTitle(g, `${vx.name} (${ux})`, { x: iw / 2, y: ih + 40 });
      kit.axisTitle(g, `${vy.name} (${uy})`, { x: -46, y: ih / 2, rotate: true });

      const visible = (i) => !opt.hidden.has(SEASONS[i].id);
      const size = opt.scope === 'all' ? 34 : 56;
      g.append('g').selectAll('path').data(pts.filter((d) => visible(d.si))).join('path')
        .attr('transform', (d) => `translate(${x(d.x)},${y(d.y)})`).attr('d', (d) => d3.symbol(sym[d.si], size)())
        .attr('fill', (d) => c.season[d.si]).attr('fill-opacity', opt.scope === 'all' ? 0.55 : 0.8).attr('stroke', c.surface).attr('stroke-width', 1);

      // regression lines: per season (season colour) + all months (text ink)
      const seg = (fit, x0, x1) => [[x0, fit.predict(x0)], [x1, fit.predict(x1)]];
      const line = d3.line().x((p) => x(p[0])).y((p) => y(p[1]));
      g.append('clipPath').attr('id', 'lab-scatter-clip').append('rect').attr('width', iw).attr('height', ih);
      const lines = g.append('g').attr('clip-path', 'url(#lab-scatter-clip)');
      fits.forEach((f) => { if (f.fit && visible(f.i)) lines.append('path').attr('d', line(seg(f.fit, f.xs[0], f.xs[1]))).attr('stroke', c.surface).attr('stroke-width', 5).attr('fill', 'none'); });
      fits.forEach((f) => { if (f.fit && visible(f.i)) lines.append('path').attr('d', line(seg(f.fit, f.xs[0], f.xs[1]))).attr('stroke', c.season[f.i]).attr('stroke-width', 2.5).attr('fill', 'none'); });
      lines.append('path').attr('d', line(seg(overall.fit, x.domain()[0], x.domain()[1]))).attr('stroke', c.text).attr('stroke-width', 1.5).attr('stroke-dasharray', '6 4').attr('fill', 'none');

      // nearest-point hover (Delaunay), so the pointer only has to be closest
      const shown = pts.filter((d) => visible(d.si));
      const del = d3.Delaunay.from(shown, (d) => x(d.x), (d) => y(d.y));
      const ring = g.append('circle').attr('r', 7).attr('fill', 'none').attr('stroke', c.text).attr('stroke-width', 2).style('display', 'none');
      g.append('rect').attr('class', 'lab-hit').attr('width', iw).attr('height', ih)
        .on('pointermove', (e) => { const [px, py] = d3.pointer(e), i = del.find(px, py), d = shown[i]; if (!d) return;
          if (Math.hypot(x(d.x) - px, y(d.y) - py) > 40) { ring.style('display', 'none'); return kit.hideTip(); }
          ring.attr('cx', x(d.x)).attr('cy', y(d.y)).style('display', null);
          const [yy, mm] = d.date.split('-');
          kit.showTip(e, { title: `${d.city} · ${new Date(+yy, +mm - 1).toLocaleString('en-US', { month: 'short' })} ${yy}`, rows: [
            { value: kit.fmt(d.y), label: `${vy.name} (${uy})` }, { value: kit.fmt(d.x), label: `${vx.name} (${ux})` },
            { value: SEASONS[d.si].name, label: 'season', color: c.season[d.si] }] }); })
        .on('pointerleave', () => { ring.style('display', 'none'); kit.hideTip(); });

      el.appendChild(kit.legend([
        ...SEASONS.map((s, i) => ({ id: s.id, label: `${s.name} (${s.span})`, color: c.season[i], mark: kit.SEASON_SHAPE_NAMES[i], active: visible(i) })),
      ], { label: 'Seasons (click to hide or show)', onToggle: (id) => { if (opt.hidden.has(id)) opt.hidden.delete(id); else if (opt.hidden.size < SEASONS.length - 1) opt.hidden.add(id); draw(lastW); } }));
      const key = document.createElement('p'); key.className = 'lab-legend-note'; key.innerHTML = '<i class="lab-key lab-key-dash" aria-hidden="true"></i> Dashed line: least-squares fit to all months shown';
      el.appendChild(key);
    };

    build();
    let stop = () => {};
    stop = kit.responsive(el, draw);
    return () => stop();
  },
});
