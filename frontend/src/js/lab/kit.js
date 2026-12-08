/**
 * Data Visualization Lab: shared chart kit (D3 loader, frames, axes, tooltip, legends, formatting).
 * Every colour comes from CSS tokens (src/css/lab.css), so charts never hardcode hex.
 */
import { tok } from '../theme.js';

/* ---------- D3 (vendored, so the dashboard works offline for the live demo) ---------- */
let d3P;
export function loadD3() {
  if (window.d3) return Promise.resolve(window.d3);
  d3P ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = './src/vendor/d3.v7.9.0.min.js';
    s.onload = () => (window.d3 ? ok(window.d3) : no(new Error('D3 did not load')));
    s.onerror = () => { d3P = null; no(new Error('D3 could not be loaded')); };
    document.head.appendChild(s);
  });
  return d3P;
}

/* ---------- colour roles (read at draw time) ---------- */
export const colors = () => ({
  text: tok('--text'), text2: tok('--text-2'), text3: tok('--text-3'), grid: tok('--grid'), axis: tok('--border-strong'), surface: tok('--bg-2'),
  series: tok('--lab-series'), focus: tok('--lab-focus'), muted: tok('--lab-muted'), ref: tok('--lab-ref'),
  season: [1, 2, 3, 4].map((i) => tok(`--lab-season-${i}`)),
  divNeg: tok('--lab-div-neg'), divMid: tok('--lab-div-mid'), divPos: tok('--lab-div-pos'),
});

/** Season marker shapes: the secondary encoding that keeps seasons readable without colour. */
export const seasonSymbols = (d3) => [d3.symbolCircle, d3.symbolSquare, d3.symbolTriangle, d3.symbolDiamond];
export const SEASON_SHAPE_NAMES = ['circle', 'square', 'triangle', 'diamond'];

/* ---------- number formatting in display units ---------- */
export const scaleOf = (v) => v?.display_scale || 1;
export const unitOf = (v) => (v?.display_unit || v?.unit || '');
export function fmt(x, digits) {
  if (!Number.isFinite(x)) return '—';
  const a = Math.abs(x);
  const d = digits ?? (a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3);
  return x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
export const fmtV = (x, v, digits) => fmt(x / scaleOf(v), digits);
export const pct = (p) => (Number.isFinite(p) ? `${(p * 100).toFixed(p > 0 && p < 0.01 ? 1 : 0)}%` : '—');
export const fmtR = (r) => (Number.isFinite(r) ? (r < 0 ? '−' : '') + Math.abs(r).toFixed(2) : '—');

/* ---------- responsive SVG frame ---------- */
/**
 * responsive(el, draw): calls draw(width) now and whenever the element's width changes.
 * Returns a cleanup function.
 */
export function responsive(el, draw) {
  let w = 0, raf = 0;
  const run = () => { const nw = Math.floor(el.clientWidth); if (nw && nw !== w) { w = nw; draw(w); } };
  const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(run); });
  ro.observe(el); run();
  return () => { ro.disconnect(); cancelAnimationFrame(raf); };
}

/** Empty el and add an SVG of the given size with an inner <g> translated by the margin. */
export function frame(d3, el, { width, height, margin, label }) {
  el.replaceChildren();
  const svg = d3.select(el).append('svg')
    .attr('class', 'lab-svg').attr('width', width).attr('height', height).attr('viewBox', `0 0 ${width} ${height}`)
    .attr('role', 'img').attr('aria-label', label || '');
  const g = svg.append('g').attr('transform', `translate(${margin.l},${margin.t})`);
  return { svg, g, iw: width - margin.l - margin.r, ih: height - margin.t - margin.b };
}

/** Recessive axis: hairline domain, no tick marks on the value axis, mono tabular numbers. */
export function axis(sel, gen, { grid = 0, keepDomain = true } = {}) {
  sel.attr('class', 'lab-axis').call(gen);
  if (!keepDomain) sel.select('.domain').remove();
  if (grid) sel.selectAll('.tick line').clone().attr('class', 'lab-grid').attr(grid.attr, grid.len);
  return sel;
}

/** Axis title (text ink, never series colour). */
export function axisTitle(g, text, { x, y, anchor = 'middle', rotate = false }) {
  const t = g.append('text').attr('class', 'lab-axis-title').attr('text-anchor', anchor).text(text);
  if (rotate) t.attr('transform', `translate(${x},${y}) rotate(-90)`); else t.attr('x', x).attr('y', y);
  return t;
}

/* ---------- tooltip (one shared element; values lead, labels follow) ---------- */
let tipEl;
function tipNode() {
  if (tipEl?.isConnected) return tipEl;
  tipEl = document.createElement('div');
  tipEl.className = 'lab-tip'; tipEl.setAttribute('role', 'tooltip'); tipEl.hidden = true;
  document.body.appendChild(tipEl);
  return tipEl;
}
/**
 * showTip(event | {clientX, clientY}, { title, rows: [{ value, label, color, shape }] , foot })
 * Labels are inserted with textContent (series names are data).
 */
export function showTip(pt, { title, rows = [], foot }) {
  const el = tipNode();
  el.replaceChildren();
  if (title) { const h = document.createElement('div'); h.className = 'lab-tip-title'; h.textContent = title; el.appendChild(h); }
  for (const r of rows) {
    const row = document.createElement('div'); row.className = 'lab-tip-row' + (r.dim ? ' is-dim' : '');
    if (r.color) { const k = document.createElement('i'); k.className = 'lab-tip-key'; k.style.setProperty('--c', r.color); row.appendChild(k); }
    const b = document.createElement('b'); b.textContent = r.value; row.appendChild(b);
    const s = document.createElement('span'); s.textContent = r.label; row.appendChild(s);
    el.appendChild(row);
  }
  if (foot) { const f = document.createElement('div'); f.className = 'lab-tip-foot'; f.textContent = foot; el.appendChild(f); }
  el.hidden = false;
  const pad = 14, { innerWidth: W, innerHeight: H } = window, r = el.getBoundingClientRect();
  let x = pt.clientX + pad, y = pt.clientY + pad;
  if (x + r.width > W - 8) x = pt.clientX - r.width - pad;
  if (y + r.height > H - 8) y = pt.clientY - r.height - pad;
  el.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
}
export const hideTip = () => { if (tipEl) tipEl.hidden = true; };

/** Keyboard parity: show the tooltip for a focused element at its centre. */
export function focusPoint(node) { const b = node.getBoundingClientRect(); return { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }; }

/* ---------- legend (HTML, text in text ink; the key mirrors the mark) ---------- */
/**
 * legend(items, { onToggle }) items: [{ id, label, color, mark: 'line' | 'rect' | 'circle' | 'square' | 'triangle' | 'diamond', active }]
 * With onToggle, entries are buttons (aria-pressed) that isolate/restore a series.
 */
export function legend(items, { onToggle, label = 'Legend' } = {}) {
  const box = document.createElement('div'); box.className = 'lab-legend'; box.setAttribute('role', onToggle ? 'group' : 'list'); box.setAttribute('aria-label', label);
  for (const it of items) {
    const e = document.createElement(onToggle ? 'button' : 'span');
    e.className = 'lab-legend-item'; if (!onToggle) e.setAttribute('role', 'listitem');
    if (onToggle) { e.type = 'button'; e.setAttribute('aria-pressed', String(it.active !== false)); e.addEventListener('click', () => onToggle(it.id)); }
    const k = document.createElement('i'); k.className = `lab-key lab-key-${it.mark || 'rect'}`; k.style.setProperty('--c', it.color); k.setAttribute('aria-hidden', 'true');
    const t = document.createElement('span'); t.textContent = it.label;
    e.append(k, t); box.appendChild(e);
  }
  return box;
}

/* ---------- small form controls for chart options ---------- */
/** Segmented toggle (chips with aria-pressed). onChange(value). */
export function segmented(label, options, value, onChange) {
  const g = document.createElement('div'); g.className = 'lab-seg'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', label);
  for (const [v, text] of options) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = text; b.dataset.v = v;
    b.setAttribute('aria-pressed', String(v === value));
    b.addEventListener('click', () => { g.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); onChange(v); });
    g.appendChild(b);
  }
  return g;
}
/** Labelled <select>. options: [[value, text]]. */
export function select(label, options, value, onChange) {
  const l = document.createElement('label'); l.className = 'field lab-field';
  const t = document.createElement('span'); t.textContent = label;
  const s = document.createElement('select');
  for (const [v, text] of options) { const o = document.createElement('option'); o.value = v; o.textContent = text; o.selected = v === value; s.appendChild(o); }
  s.addEventListener('change', () => onChange(s.value));
  l.append(t, s); return l;
}
