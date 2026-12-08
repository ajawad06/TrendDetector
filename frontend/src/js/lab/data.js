/**
 * Data Visualization Lab: data shaping and small statistics helpers.
 * Pure functions only (no DOM, no D3), so they run in Node tests too.
 * Everything here works on the real series.json; nothing is simulated.
 */

/** Pakistan's four climatological seasons (PMD convention). Order is fixed: it is the legend order. */
export const SEASONS = [
  { id: 'winter', name: 'Winter', months: [12, 1, 2], span: 'Dec–Feb' },
  { id: 'premonsoon', name: 'Pre-monsoon', months: [3, 4, 5], span: 'Mar–May' },
  { id: 'monsoon', name: 'Monsoon', months: [6, 7, 8, 9], span: 'Jun–Sep' },
  { id: 'postmonsoon', name: 'Post-monsoon', months: [10, 11], span: 'Oct–Nov' },
];
const SEASON_OF = new Map(SEASONS.flatMap((s) => s.months.map((m) => [m, s.id])));
export const seasonOf = (month) => SEASON_OF.get(month);

export const WHO_PM25_ANNUAL = 5;    // WHO 2021 annual PM2.5 guideline, µg/m³
export const WHO_PM25_24H = 15;      // WHO 2021 24-hour guideline (shown for context only)

/**
 * Wide series.json -> tidy rows, one per city-month:
 * { city, cityName, date, year, month, season, pm25, aod, rain_mm, no2 } (raw units).
 */
export function tidyRows(series, regions, varIds) {
  const rows = [];
  for (const r of regions) {
    const vars = series[r.id]?.variables;
    if (!vars) continue;
    const base = vars[varIds[0]] || [];
    base.forEach((p, i) => {
      const month = +p.date.slice(5, 7);
      const row = { city: r.id, cityName: r.name, date: p.date, year: +p.date.slice(0, 4), month, season: seasonOf(month) };
      for (const v of varIds) row[v] = vars[v]?.[i]?.date === p.date ? vars[v][i].value : NaN;
      rows.push(row);
    });
  }
  return rows;
}

/* ---------- descriptive statistics ---------- */
export const finite = (xs) => xs.filter((x) => Number.isFinite(x));
export const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
export function sd(xs) { const m = mean(xs); return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)); }

/** Quantile of an ascending-sorted array, linear interpolation (NumPy/pandas default, "type 7"). */
export function quantileSorted(s, p) {
  if (!s.length) return NaN;
  const h = (s.length - 1) * p, lo = Math.floor(h), hi = Math.ceil(h);
  return s[lo] + (h - lo) * (s[hi] - s[lo]);
}

/** Tukey box-plot summary with 1.5×IQR whiskers; outliers are the points beyond them. */
export function boxStats(values) {
  const s = finite(values).sort((a, b) => a - b);
  const q1 = quantileSorted(s, 0.25), median = quantileSorted(s, 0.5), q3 = quantileSorted(s, 0.75), iqr = q3 - q1;
  const loFence = q1 - 1.5 * iqr, hiFence = q3 + 1.5 * iqr;
  const inside = s.filter((x) => x >= loFence && x <= hiFence);
  return { n: s.length, min: s[0], max: s.at(-1), q1, median, q3, iqr, mean: mean(s),
    whiskerLo: inside[0], whiskerHi: inside.at(-1), outliers: s.filter((x) => x < loFence || x > hiFence) };
}

/** Silverman's rule-of-thumb bandwidth (same as SciPy's gaussian_kde 'silverman' up to a constant factor). */
export function silverman(values) {
  const s = finite(values).sort((a, b) => a - b), n = s.length;
  const iqr = quantileSorted(s, 0.75) - quantileSorted(s, 0.25);
  const spread = Math.min(sd(s), iqr / 1.34) || sd(s) || 1;
  return 0.9 * spread * n ** -0.2;
}

/** Gaussian kernel density estimate evaluated at each x in grid. Integrates to ~1 over a wide grid. */
export function kde(values, grid, bw = silverman(values)) {
  const xs = finite(values), n = xs.length, k = 1 / (n * bw * Math.sqrt(2 * Math.PI));
  return grid.map((x) => { let s = 0; for (const v of xs) { const u = (x - v) / bw; s += Math.exp(-0.5 * u * u); } return [x, s * k]; });
}

/** Evenly spaced grid from lo to hi. */
export const linspace = (lo, hi, n) => Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1));

/** Empirical CDF as step points [[x, F(x)], ...] for sorted unique x. */
export function ecdf(values) {
  const s = finite(values).sort((a, b) => a - b), n = s.length, out = [];
  s.forEach((x, i) => { if (i + 1 < n && s[i + 1] === x) return; out.push([x, (i + 1) / n]); });
  return out;
}
/** Share of values strictly above a threshold. */
export const shareAbove = (values, t) => { const xs = finite(values); return xs.filter((x) => x > t).length / xs.length; };

/* ---------- bivariate ---------- */
/** Pearson correlation over pairs where both values are finite. */
export function pearson(xs, ys) {
  const px = [], py = [];
  xs.forEach((x, i) => { if (Number.isFinite(x) && Number.isFinite(ys[i])) { px.push(x); py.push(ys[i]); } });
  const n = px.length; if (n < 3) return { r: NaN, n };
  const mx = mean(px), my = mean(py);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const a = px[i] - mx, b = py[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
  return { r: sxy / Math.sqrt(sxx * syy), n };
}

/** Rank transform with average ranks for ties (for Spearman). */
export function ranks(xs) {
  const idx = xs.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), out = new Array(xs.length);
  for (let i = 0; i < idx.length;) {
    let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1; for (let k = i; k <= j; k++) out[idx[k][1]] = avg; i = j + 1;
  }
  return out;
}
export function spearman(xs, ys) {
  const px = [], py = [];
  xs.forEach((x, i) => { if (Number.isFinite(x) && Number.isFinite(ys[i])) { px.push(x); py.push(ys[i]); } });
  return pearson(ranks(px), ranks(py));
}

/** Ordinary least squares y = a + b·x with R². */
export function linreg(xs, ys) {
  const px = [], py = [];
  xs.forEach((x, i) => { if (Number.isFinite(x) && Number.isFinite(ys[i])) { px.push(x); py.push(ys[i]); } });
  const n = px.length, mx = mean(px), my = mean(py);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const a = px[i] - mx, b = py[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
  const slope = sxy / sxx, intercept = my - slope * mx;
  return { slope, intercept, r2: (sxy * sxy) / (sxx * syy), n, predict: (x) => intercept + slope * x };
}

/** Correlation matrix: [{a, b, r, n}] for every ordered pair of variable ids. */
export function corrMatrix(rows, varIds, method = 'pearson') {
  const f = method === 'spearman' ? spearman : pearson, cols = Object.fromEntries(varIds.map((v) => [v, rows.map((r) => r[v])]));
  return varIds.flatMap((a) => varIds.map((b) => ({ a, b, ...(a === b ? { r: 1, n: rows.length } : f(cols[a], cols[b])) })));
}

/**
 * Seasonal anomalies: each value minus that city's mean for the same calendar month.
 * Returns new rows (same shape). Removes the shared seasonal cycle so correlations
 * reflect month-to-month departures rather than "both are high in winter".
 */
export function seasonalAnomalies(rows, varIds) {
  const sums = new Map();
  for (const r of rows) for (const v of varIds) {
    if (!Number.isFinite(r[v])) continue;
    const k = `${r.city}|${r.month}|${v}`, s = sums.get(k) || [0, 0]; s[0] += r[v]; s[1]++; sums.set(k, s);
  }
  return rows.map((r) => {
    const o = { ...r };
    for (const v of varIds) { const s = sums.get(`${r.city}|${r.month}|${v}`); o[v] = s && Number.isFinite(r[v]) ? r[v] - s[0] / s[1] : NaN; }
    return o;
  });
}
