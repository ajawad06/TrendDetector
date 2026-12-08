// Data Visualization Lab statistics, checked against NumPy/SciPy reference values
// computed on the real Lahore series (numpy.quantile, scipy.stats.pearsonr/spearmanr/linregress).
// Run: node tests/test_lab_stats.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tidyRows, boxStats, quantileSorted, kde, linspace, ecdf, shareAbove, pearson, spearman, linreg, corrMatrix, seasonalAnomalies, seasonOf, SEASONS } from '../frontend/src/js/lab/data.js';
import { GROUPS, registerChart, chartsIn } from '../frontend/src/js/lab/registry.js';

const close = (a, b, tol = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} expected ${b}, got ${a}`);
const series = JSON.parse(readFileSync(new URL('../frontend/data/series.json', import.meta.url)));
const regions = Object.keys(series).map((id) => ({ id, name: series[id].name }));
const VARS = ['pm25', 'aod', 'rain_mm', 'no2'];
const rows = tidyRows(series, regions, VARS);

// tidy shape: 8 cities × 240 months, no gaps
assert.equal(rows.length, 1920);
assert.ok(rows.every((r) => VARS.every((v) => Number.isFinite(r[v]))), 'every row has all four variables');
assert.equal(new Set(rows.map((r) => `${r.city}|${r.date}`)).size, 1920, 'no duplicate city-months');

// seasons cover all 12 months exactly once
assert.deepEqual([...Array(12)].map((_, i) => seasonOf(i + 1)), ['winter', 'winter', 'premonsoon', 'premonsoon', 'premonsoon', 'monsoon', 'monsoon', 'monsoon', 'monsoon', 'postmonsoon', 'postmonsoon', 'winter']);
assert.equal(SEASONS.flatMap((s) => s.months).length, 12);

const lahore = rows.filter((r) => r.city === 'lahore');
const pm = lahore.map((r) => r.pm25), rain = lahore.map((r) => r.rain_mm), aod = lahore.map((r) => r.aod);

// quantiles (numpy default, linear)
const b = boxStats(pm);
close(b.q1, 45.22704525, 1e-6, 'Q1'); close(b.median, 58.1173055, 1e-6, 'median'); close(b.q3, 73.59534125, 1e-6, 'Q3');
assert.ok(b.whiskerLo >= b.q1 - 1.5 * b.iqr && b.whiskerHi <= b.q3 + 1.5 * b.iqr, 'whiskers inside fences');
assert.equal(quantileSorted([1, 2, 3, 4], 0.5), 2.5);

// correlation and regression (SciPy)
close(pearson(pm, rain).r, -0.060314449567336836, 1e-9, 'pearson');
close(spearman(pm, rain).r, -0.19028281741002442, 1e-9, 'spearman');
const fit = linreg(aod, pm);
close(fit.slope, 109.11713752518799, 1e-6, 'slope'); close(fit.intercept, 5.476773840681972, 1e-6, 'intercept'); close(fit.r2, 0.5237721893722976, 1e-9, 'R²');

// ECDF and exceedance
const e = ecdf(pm);
assert.equal(e.at(-1)[1], 1); assert.ok(e.every((p, i) => !i || (p[0] > e[i - 1][0] && p[1] > e[i - 1][1])), 'ECDF strictly increasing');
close(shareAbove(pm, 40), 0.8458333333333333, 1e-12, 'share above 40');
assert.equal(shareAbove(rows.map((r) => r.pm25), 5), 1, 'every city-month is above the WHO annual guideline');

// KDE integrates to ~1
const g = linspace(-50, 250, 3001), d = kde(pm, g), area = d.reduce((s, [, y], i) => s + (i ? (y + d[i - 1][1]) / 2 * (g[i] - g[i - 1]) : 0), 0);
close(area, 1, 1e-3, 'KDE area');

// correlation matrix is symmetric with unit diagonal
const m = corrMatrix(lahore, VARS);
assert.equal(m.length, 16);
for (const c of m) { const t = m.find((x) => x.a === c.b && x.b === c.a); close(c.r, t.r, 1e-12, 'symmetry'); if (c.a === c.b) assert.equal(c.r, 1); }

// seasonal anomalies: each city × calendar month averages to zero
const an = seasonalAnomalies(rows, VARS);
for (const city of ['lahore', 'quetta']) for (const mo of [1, 7]) {
  const xs = an.filter((r) => r.city === city && r.month === mo).map((r) => r.pm25);
  close(xs.reduce((s, x) => s + x, 0) / xs.length, 0, 1e-9, 'anomaly mean');
}

// registry: rejects unknown groups and sorts by order
assert.throws(() => registerChart({ id: 'x', group: 'nope', render() {} }));
assert.ok(GROUPS.length >= 2);
registerChart({ id: 't2', group: 'univariate', order: 2, render() {} });
registerChart({ id: 't1', group: 'univariate', order: 1, render() {} });
assert.deepEqual(chartsIn('univariate').map((c) => c.id), ['t1', 't2']);

console.log('test_lab_stats: all checks passed');
