/**
 * Data Visualization Lab: chart registry.
 *
 * Adding a chart in a later phase is two steps:
 *   1. Create src/js/lab/charts/<name>.js that calls registerChart({...}).
 *   2. Import it in src/js/lab/charts/index.js.
 * The Lab page builds its tabs, cards, filter row and table views from this registry.
 *
 * Chart definition:
 *   id        unique kebab-case id (used for the card's DOM id and #/lab?chart= deep links)
 *   group     one of GROUPS[].id
 *   order     sort key inside the group (lower first)
 *   title     card title; state the question, not the chart type
 *   question  the analytical question from the proposal (shown under the title)
 *   uses      which shared filters affect this chart: subset of ['var', 'city']
 *   render(el, ctx) -> optional cleanup function
 *       el   the chart's body element (empty <div>), already in the DOM
 *       ctx  { d3, rows, vars, regions, state, varOf, regionOf, kit, setTable, setNote, setOptions }
 */
export const GROUPS = [
  { id: 'univariate', label: 'Distributions', blurb: 'One variable at a time: spread, skew, outliers and how often a limit is crossed.' },
  { id: 'bivariate', label: 'Relationships', blurb: 'Two variables at a time: does one move with the other?' },
  // Phase 3 adds { id: 'multivariate', ... } and { id: 'comparison', ... }; Phase 4 adds { id: 'similarity', ... }.
];

const charts = new Map();

export function registerChart(def) {
  if (!def?.id || typeof def.render !== 'function') throw new Error('registerChart: id and render() are required');
  if (!GROUPS.some((g) => g.id === def.group)) throw new Error(`registerChart: unknown group "${def.group}" for ${def.id}`);
  charts.set(def.id, { order: 100, uses: ['var', 'city'], ...def });
}

/** Add a tab for a later phase (no-op if it already exists). */
export function registerGroup(group, afterId) {
  if (GROUPS.some((g) => g.id === group.id)) return;
  const i = afterId ? GROUPS.findIndex((g) => g.id === afterId) : -1;
  GROUPS.splice(i >= 0 ? i + 1 : GROUPS.length, 0, group);
}

export const chartsIn = (group) => [...charts.values()].filter((c) => c.group === group).sort((a, b) => a.order - b.order);
export const chartById = (id) => charts.get(id);
