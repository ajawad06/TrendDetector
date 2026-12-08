/**
 * Correlation heatmap of the four variables: all cities pooled, the focus city, or every city as small multiples.
 * Diverging colour centred on r = 0 (blue negative, grey zero, red positive); the value is printed in each cell.
 * "Remove the seasonal cycle" correlates seasonal anomalies, so shared winter/summer swings do not dominate.
 * Course topic: bivariate analysis, colour schemes.
 */
import { registerChart } from '../registry.js';
import { corrMatrix, seasonalAnomalies } from '../data.js';

const opt = { scope: 'all', method: 'pearson', anomalies: false };
const SHORT = { pm25: 'PM2.5', aod: 'AOD', rain_mm: 'Rain', no2: 'NO₂' };
let anomCache = null;

registerChart({
  id: 'correlation',
  group: 'bivariate',
  order: 20,
  wide: true,
  title: 'Which variables move together?',
  question: 'Correlation heatmap, overall and per city. Colour is centred on r = 0: blue moves opposite, red moves together.',
  uses: ['city'],
  render(el, { d3, kit, rows, vars, regions, state, regionOf, opts, setNote, setTable }) {
    const ids = vars.map((v) => v.id), r = regionOf(state.city);
    const short = (id) => SHORT[id] || vars.find((v) => v.id === id)?.name || id;
    const row = document.createElement('div'); row.className = 'lab-opts-row';
    const anomBox = document.createElement('label'); anomBox.className = 'lab-check';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = opt.anomalies;
    const cbt = document.createElement('span'); cbt.textContent = 'Remove the seasonal cycle';
    anomBox.append(cb, cbt);
    cb.addEventListener('change', () => { opt.anomalies = cb.checked; update(); });
    row.append(
      kit.segmented('Scope', [['all', 'All cities pooled'], ['city', r.name], ['each', 'Every city']], opt.scope, (s) => { opt.scope = s; update(); }),
      kit.segmented('Method', [['pearson', 'Pearson'], ['spearman', 'Spearman']], opt.method, (m) => { opt.method = m; update(); }),
      anomBox,
    );
    opts.replaceChildren(row);

    let panels, lastW = 0;
    const update = () => {
      const src = opt.anomalies ? (anomCache ||= seasonalAnomalies(rows, ids)) : rows;
      const scopes = opt.scope === 'all' ? [{ id: 'all', name: 'All cities pooled' }] : opt.scope === 'city' ? [r] : regions;
      panels = scopes.map((s) => ({ ...s, m: corrMatrix(s.id === 'all' ? src : src.filter((d) => d.city === s.id), ids, opt.method) }));
      const what = `${opt.method === 'spearman' ? 'Spearman rank' : 'Pearson'} correlation${opt.anomalies ? ' of seasonal anomalies' : ''}`;
      const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b]));
      const main = panels.find((p) => p.id === (opt.scope === 'each' ? r.id : panels[0].id)) || panels[0];
      const top = pairs.map(([a, b]) => ({ a, b, r: main.m.find((c) => c.a === a && c.b === b).r })).sort((x, y) => Math.abs(y.r) - Math.abs(x.r));
      setNote(`<p>${what}, ${main.name}: the strongest pair is ${short(top[0].a)}–${short(top[0].b)} (r = ${kit.fmtR(top[0].r)}), the weakest ${short(top.at(-1).a)}–${short(top.at(-1).b)} (r = ${kit.fmtR(top.at(-1).r)}). ${opt.anomalies ? 'With the seasonal cycle removed, what remains is how unusual months line up.' : 'Raw monthly values share a strong seasonal cycle; tick “Remove the seasonal cycle” to see if the link survives without it.'} Nearby cities share satellite grid cells, so their matrices are not independent.</p>`);
      setTable({ caption: `${what} (n = 240 months per city)`, columns: [{ key: 'scope', label: 'Scope' }, ...pairs.map(([a, b]) => ({ key: `${a}-${b}`, label: `${short(a)} · ${short(b)}`, num: 1 }))],
        rows: panels.map((p) => ({ scope: p.name, ...Object.fromEntries(pairs.map(([a, b]) => [`${a}-${b}`, kit.fmtR(p.m.find((c) => c.a === a && c.b === b).r)])) })) });
      if (lastW) draw(lastW);
    };

    const draw = (width) => {
      lastW = width;
      const c = kit.colors();
      const color = d3.scaleLinear().domain([-1, 0, 1]).range([c.divNeg, c.divMid, c.divPos]).interpolate(d3.interpolateLab).clamp(true);
      const multi = panels.length > 1;
      const cols = multi ? Math.max(1, Math.min(4, Math.floor(width / 190))) : 1;
      const lab = multi ? 40 : 64, gap = multi ? 20 : 0;
      const pw = multi ? (width - gap * (cols - 1)) / cols : Math.min(width, 460);
      const cell = (pw - lab) / ids.length, titleH = multi ? 22 : 0, ph = titleH + 20 + cell * ids.length;
      const rowsN = Math.ceil(panels.length / cols), height = rowsN * ph + (rowsN - 1) * gap + 8;
      const { svg } = kit.frame(d3, el, { width, height, margin: { t: 0, r: 0, b: 0, l: 0 }, label: `Correlation heatmap${multi ? 's' : ''}` });

      panels.forEach((p, k) => {
        const ox = multi ? (k % cols) * (pw + gap) : (width - pw) / 2, oy = Math.floor(k / cols) * (ph + gap);
        const g = svg.append('g').attr('transform', `translate(${ox},${oy + titleH})`);
        if (multi) svg.append('text').attr('class', 'lab-panel-title' + (p.id === r.id ? ' is-focus' : '')).attr('x', ox + lab).attr('y', oy + 14).text(p.name);
        const x = (id) => lab + ids.indexOf(id) * cell, y = (id) => ids.indexOf(id) * cell;
        const top = 20;   // column labels sit above the grid
        ids.forEach((id) => g.append('text').attr('class', 'lab-cell-label').attr('x', lab - 6).attr('y', top + y(id) + cell / 2 + 4).attr('text-anchor', 'end').text(short(id)));
        ids.forEach((id) => g.append('text').attr('class', 'lab-cell-label').attr('x', x(id) + cell / 2).attr('y', 13).attr('text-anchor', 'middle').text(short(id)));
        const gg = g.append('g').attr('transform', `translate(0,${top})`);
        const cells = gg.selectAll('g').data(p.m).join('g').attr('transform', (d) => `translate(${x(d.b)},${y(d.a)})`);
        cells.append('rect').attr('x', 1).attr('y', 1).attr('width', cell - 2).attr('height', cell - 2).attr('rx', 3)
          .attr('fill', (d) => (d.a === d.b ? c.surface : color(d.r))).attr('stroke', (d) => (d.a === d.b ? c.axis : 'none'));
        if (cell >= 34) cells.append('text').attr('class', 'lab-cell-value').attr('x', cell / 2).attr('y', cell / 2 + 4).attr('text-anchor', 'middle')
          .attr('fill', (d) => (d.a === d.b ? c.text3 : c.text)).text((d) => (d.a === d.b ? '1' : kit.fmtR(d.r)));
        cells.filter((d) => d.a !== d.b).append('rect').attr('class', 'lab-hit').attr('width', cell).attr('height', cell).attr('tabindex', multi ? -1 : 0)
          .attr('role', 'img').attr('aria-label', (d) => `${p.name}: ${short(d.a)} and ${short(d.b)}, r = ${kit.fmtR(d.r)}`)
          .on('pointerenter pointermove', (e, d) => tip(e, p, d)).on('pointerleave blur', kit.hideTip)
          .on('focus', function (e, d) { tip(kit.focusPoint(this), p, d); });
      });

      // diverging scale legend
      const lg = document.createElement('div'); lg.className = 'lab-div-legend';
      lg.innerHTML = '<span class="num">−1</span><i aria-hidden="true"></i><span class="num">0</span><i aria-hidden="true"></i><span class="num">+1</span><small>opposite · unrelated · together</small>';
      lg.querySelectorAll('i')[0].style.background = `linear-gradient(90deg, ${color(-1)}, ${color(0)})`;
      lg.querySelectorAll('i')[1].style.background = `linear-gradient(90deg, ${color(0)}, ${color(1)})`;
      el.appendChild(lg);
    };
    const tip = (pt, p, d) => kit.showTip(pt, { title: p.name, rows: [{ value: `r = ${kit.fmtR(d.r)}`, label: `${short(d.a)} and ${short(d.b)}` }, { value: String(d.n), label: 'months' }],
      foot: Math.abs(d.r) < 0.1 ? 'Essentially no linear relationship' : `${Math.abs(d.r) >= 0.7 ? 'Strong' : Math.abs(d.r) >= 0.4 ? 'Moderate' : 'Weak'} ${d.r > 0 ? 'positive' : 'negative'} relationship` });

    update();
    return kit.responsive(el, draw);
  },
});
