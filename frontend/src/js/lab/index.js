/**
 * Data Visualization Lab page (#/lab).
 * Layout: page head > one shared filter row (variable, focus city) > tabs (one per chart group) > chart cards.
 * Charts come from the registry (registry.js); this file knows nothing about any specific chart.
 *
 * URL: #/lab?tab=univariate&var=pm25&city=lahore[&chart=<id>]
 */
import { GROUPS, chartsIn } from './registry.js';
import { tidyRows } from './data.js';
import * as kit from './kit.js';
import './charts/index.js';
import { buildHash, saveSelection, loadSelection } from '../router.js';
import { esc, safeId } from '../util.js';
import { callout } from '../ui.js';

let cache = null;              // tidy rows are built once per session
let cleanups = [];

function teardown() { cleanups.forEach((f) => { try { f?.(); } catch { /* ignore */ } }); cleanups = []; kit.hideTip(); }

export async function renderLab(main, params, { series, vars, regions }) {
  teardown();
  const remembered = loadSelection();
  const state = {
    tab: GROUPS.some((g) => g.id === params.tab) ? params.tab : GROUPS[0].id,
    var: vars.some((v) => v.id === params.var) ? params.var : (vars.some((v) => v.id === remembered.var) ? remembered.var : vars[0].id),
    city: regions.some((r) => r.id === params.city) ? params.city : (regions.some((r) => r.id === remembered.city) ? remembered.city : regions[0].id),
  };
  const varOf = (id) => vars.find((v) => v.id === id) || vars[0];
  const regionOf = (id) => regions.find((r) => r.id === id) || regions[0];

  main.innerHTML = `<div class="container page lab">
    <header class="page-head"><span class="eyebrow">CS-366 · Data Visualization Lab</span><h1>Data Visualization Lab</h1>
      <p>Look at the full 20-year record, not just the trend line: how each variable is spread, how often PM2.5 breaks the WHO guideline, and which variables move together. ${regions.length} cities × 240 months, real values only.</p></header>
    <div class="lab-filters" role="group" aria-label="Lab filters">
      <label class="field">Variable<select id="lab-var">${vars.map((v) => `<option value="${esc(v.id)}"${v.id === state.var ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
      <label class="field">Focus city<select id="lab-city">${regions.map((r) => `<option value="${esc(r.id)}"${r.id === state.city ? ' selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
    </div>
    <div class="scroll-fade"><div class="tabs" data-scroller role="tablist" aria-label="Lab views">${GROUPS.map((g) => `<button type="button" role="tab" id="lab-tab-${g.id}" aria-controls="lab-body" data-tab="${g.id}" aria-selected="${g.id === state.tab}">${esc(g.label)}</button>`).join('')}</div></div>
    <div id="lab-body" class="tab-body" role="tabpanel" aria-labelledby="lab-tab-${state.tab}" aria-busy="true"><div class="loading-row"><span class="orbit" aria-hidden="true"></span><span role="status">Loading charts…</span></div></div>
  </div>`;

  let d3;
  try { d3 = await kit.loadD3(); } catch (e) {
    console.error(e);
    main.querySelector('#lab-body').innerHTML = callout('<p>The chart library could not be loaded. Reload the page to try again.</p>', 'error');
    return;
  }
  cache ||= tidyRows(series, regions, vars.map((v) => v.id));

  const body = main.querySelector('#lab-body');
  const syncUrl = () => {
    history.replaceState(null, '', buildHash('lab', { tab: state.tab, var: state.var, city: state.city }));
    saveSelection({ var: state.var, city: state.city });
  };

  const drawTab = (changed) => {
    const group = GROUPS.find((g) => g.id === state.tab);
    const list = chartsIn(state.tab);
    if (!changed) {
      teardown();
      body.innerHTML = `<p class="lab-blurb">${esc(group.blurb)}</p><div class="lab-grid">${list.map((c) => `
        <article class="card lab-card${c.wide ? ' is-wide' : ''}" id="lab-${esc(c.id)}" aria-labelledby="lab-${esc(c.id)}-t">
          <header class="lab-card-head"><div><h2 class="lab-card-title" id="lab-${esc(c.id)}-t">${esc(c.title)}</h2><p class="lab-q">${esc(c.question)}</p></div></header>
          <div class="lab-opts"></div>
          <div class="lab-chart"></div>
          <div class="lab-note"></div>
          <details class="lab-table"><summary>Show the numbers</summary><div class="table-wrap"><div class="scroll-x" data-scroller></div></div></details>
        </article>`).join('')}</div>`;
      body.removeAttribute('aria-busy');
    }
    list.forEach((c) => {
      // On a filter change, only charts that use that filter are redrawn.
      if (changed && !c.uses.includes(changed)) return;
      const card = body.querySelector(`#lab-${c.id}`);
      const el = card.querySelector('.lab-chart'), opts = card.querySelector('.lab-opts');
      el._cleanup?.();
      const ctx = {
        d3, kit, rows: cache, vars, regions, state: { ...state }, varOf, regionOf, opts,
        setNote: (html) => { card.querySelector('.lab-note').innerHTML = html || ''; },
        setTable: (t) => renderTable(card.querySelector('.lab-table .scroll-x'), t),
      };
      try { el._cleanup = c.render(el, ctx); } catch (e) {
        console.error(`Lab chart ${c.id} failed`, e);
        el.innerHTML = callout('<p>This chart could not be drawn.</p>', 'error');
      }
      cleanups.push(() => el._cleanup?.());
    });
    if (!changed && params.chart) {
      const target = body.querySelector(`#lab-${safeId(params.chart)}`);
      if (target) setTimeout(() => target.scrollIntoView({ block: 'start' }), 60);
    }
  };

  main.querySelector('#lab-var').addEventListener('change', (e) => { state.var = e.target.value; syncUrl(); drawTab('var'); });
  main.querySelector('#lab-city').addEventListener('change', (e) => { state.city = e.target.value; syncUrl(); drawTab('city'); });
  main.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    location.hash = buildHash('lab', { tab: b.dataset.tab, var: state.var, city: state.city });
  }));
  syncUrl();
  drawTab();
}

/** Table view twin of every chart. t = { caption, columns: [{ key, label, num }], rows: [{...}] }. Built with textContent. */
function renderTable(host, t) {
  host.replaceChildren();
  if (!t?.rows?.length) return;
  const table = document.createElement('table');
  if (t.caption) { const c = document.createElement('caption'); c.textContent = t.caption; table.appendChild(c); }
  const thead = table.createTHead().insertRow();
  t.columns.forEach((c) => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = c.label; if (c.num) th.className = 'num'; thead.appendChild(th); });
  const tb = table.createTBody();
  t.rows.forEach((r) => {
    const tr = tb.insertRow();
    t.columns.forEach((c, i) => {
      const cell = document.createElement(i === 0 ? 'th' : 'td'); if (i === 0) cell.scope = 'row';
      cell.textContent = r[c.key] ?? '—'; if (c.num) cell.className = 'num'; tr.appendChild(cell);
    });
  });
  host.appendChild(table);
}
