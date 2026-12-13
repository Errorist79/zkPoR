/**
 * The stylesheet, as text that this process serves.
 *
 * It names no remote resource. The two font files come from this process.
 * It hides no statement of the markup. Some parts carry no statement and stay
 * out of view:
 * - the icon symbols;
 * - the form labels, which a screen reader reads beside the icon of a field;
 * - on a small screen, the table heads, because each cell shows its column
 *   name; the asset links and the group labels of the side navigation,
 *   because the tabs of the page carry the same links; and the read-only
 *   note of the status strip, because the side note states it in full.
 *
 * The neutrals are one graphite ramp. Mint is the accent, and it also marks
 * coverage, because a reserve that reaches the liabilities is the fact that
 * the explorer exists to show. Red marks a shortfall, amber marks a low
 * observation, and blue marks an observation at or above its baseline.
 */

import { ROUTES } from "./constants.js";
import { FONTS } from "./fonts.js";
import { contentPath } from "./paths.js";

export const STYLESHEET = `
@font-face {
  font-family: "Geist";
  src: url("${FONTS["geist.woff2"].path}") format("woff2");
  font-weight: 100 900;
  font-display: swap;
}
@font-face {
  font-family: "Geist Mono";
  src: url("${FONTS["geist-mono.woff2"].path}") format("woff2");
  font-weight: 100 900;
  font-display: swap;
}
:root {
  color-scheme: dark;
  --page: #111113;
  --side: #0d0d0f;
  --card: #18181b;
  --raised: #222226;
  --line: rgba(237, 237, 239, 0.07);
  --line-2: rgba(237, 237, 239, 0.12);
  --text: #ededef;
  --text-2: #a1a1a8;
  --text-3: #85858c;
  --accent: #4fd1a1;
  --accent-soft: rgba(79, 209, 161, 0.14);
  --accent-line: rgba(79, 209, 161, 0.35);
  --observation: #7aa2d8;
  --low: #e5a443;
  --low-soft: rgba(229, 164, 67, 0.14);
  --low-line: rgba(229, 164, 67, 0.35);
  --short: #e5484d;
  --short-soft: rgba(229, 72, 77, 0.14);
  --short-line: rgba(229, 72, 77, 0.4);
  --sans: "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --mono: "Geist Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --ease: cubic-bezier(0.22, 1, 0.36, 1);
}
* { box-sizing: border-box; }
html { scrollbar-color: var(--raised) var(--page); }
body {
  margin: 0;
  background: var(--page);
  color: var(--text);
  font: 400 14px/20px var(--sans);
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased;
}
::selection { background: var(--accent-soft); color: var(--text); }
a { color: var(--accent); text-decoration-color: var(--accent-line); text-underline-offset: 3px; }
a:hover { text-decoration-color: var(--accent); }
a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
code, .mono, .hash, .stamp, .pill { font-family: var(--mono); }
code, .hash { font-size: 13px; overflow-wrap: anywhere; }
h1, h2, h3, p { margin: 0; }
p { text-wrap: pretty; }
h1 { font-size: 24px; line-height: 32px; font-weight: 500; letter-spacing: -0.01em; }
h2, h3 { font-size: 15px; line-height: 22px; font-weight: 500; }
dl, dd { margin: 0; }

.sprite { position: absolute; width: 0; height: 0; overflow: hidden; }
.icon {
  width: 16px;
  height: 16px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* The frame: a side navigation and the content beside it. */
.shell { display: grid; grid-template-columns: 248px minmax(0, 1fr); min-height: 100vh; }
.side {
  background: var(--side);
  border-right: 1px solid var(--line);
  padding: 20px 12px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 10px 16px;
  color: var(--text);
  text-decoration: none;
  font-size: 18px;
  font-weight: 600;
}
.brand-sub { color: var(--text-3); font-weight: 400; }
.brand-mark { width: 22px; height: 22px; fill: var(--accent); }
.brand-mark .cut { fill: var(--side); }
.side-nav { display: grid; gap: 2px; }
.side-nav a, .side-item {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  color: var(--text-2);
  font-weight: 500;
  text-decoration: none;
  transition: background-color 150ms var(--ease), color 150ms var(--ease);
}
.side-nav a:hover { background: var(--raised); color: var(--text); }
.side-nav a[aria-current="page"] { background: var(--raised); color: var(--text); }
.side-nav a[aria-current="page"] .icon { color: var(--accent); }
.side-nav .count { margin-left: auto; font: 400 12px/16px var(--mono); color: var(--text-2); }
.side-nav a:focus-visible { outline-offset: -2px; }
.side-group { margin: 20px 10px 6px; color: var(--text-3); font-size: 12px; }
.side-note {
  margin: 24px 10px 0;
  padding-top: 16px;
  border-top: 1px solid var(--line);
  color: var(--text-3);
  font-size: 12px;
  line-height: 18px;
}
.content { min-width: 0; padding: 0 32px 48px; }
.strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 24px;
  min-height: 44px;
  border-bottom: 1px solid var(--line);
  color: var(--text-2);
  font-size: 13px;
}
.strip b { color: var(--text); font-weight: 500; }
.live-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-right: 8px;
  border-radius: 3px;
  background: var(--accent);
  vertical-align: 1px;
}
.strip-end { margin-left: auto; color: var(--text-3); }
main { display: grid; gap: 16px; max-width: 1360px; }
.strip + main { margin-top: 16px; }

/* The form that opens an asset. */
.open-form { display: flex; gap: 8px; margin: 16px 0 24px; max-width: 1360px; }
.open-form .select, .open-form .search {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 12px;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 10px;
  color: var(--text-3);
  transition: border-color 150ms var(--ease);
}
.open-form .search { flex: 1; min-width: 0; }
.open-form .select:focus-within, .open-form .search:focus-within { border-color: var(--line-2); }
.open-form select:focus-visible, .open-form input:focus-visible { outline: none; }
.open-form .select:has(:focus-visible), .open-form .search:has(:focus-visible) {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.open-form select, .open-form input {
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--text);
  font: 400 13px/20px var(--mono);
}
.open-form input { flex: 1; }
.open-form input::placeholder { color: var(--text-3); font-family: var(--sans); font-size: 14px; }
.open-form select option { background: var(--card); }
.open-form.large { margin: 20px 0 0; }
.open-form.large .select, .open-form.large .search, .open-form.large button { height: 44px; }
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 40px;
  padding: 0 16px;
  border: 0;
  border-radius: 10px;
  background: var(--text);
  color: var(--page);
  font: 500 14px/20px var(--sans);
  cursor: pointer;
  transition: background-color 150ms var(--ease), transform 120ms var(--ease);
}
button:hover { background: #ffffff; }
button:active { transform: scale(0.98); }

/* The head of a page and the tabs of an asset. */
.page-head { display: grid; gap: 6px; }
.crumbs { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--text-3); font-size: 13px; }
.crumbs a { text-decoration: none; }
.title-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
.subject { color: var(--text-3); text-decoration: none; }
.subject code { color: var(--text-2); }
.subject:hover code { color: var(--text); }
.tabs { display: flex; flex-wrap: wrap; gap: 0 24px; border-bottom: 1px solid var(--line); }
.tabs a {
  flex: none;
  padding: 8px 4px 12px;
  margin: 0 -4px;
  margin-bottom: -1px;
  border-bottom: 2px solid transparent;
  color: var(--text-3);
  font-weight: 500;
  text-decoration: none;
  transition: color 150ms var(--ease);
}
.tabs a:hover { color: var(--text); }
.tabs a[aria-current="page"] { color: var(--text); border-bottom-color: var(--text); }
.tabs a:focus-visible { outline-offset: -2px; }
.tab-count { margin-left: 6px; color: var(--text-3); font-weight: 400; }

/* Cards and the grid that holds them. */
.row { display: grid; gap: 16px; align-items: stretch; }
.row.lead { grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr); }
.row.split { grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); }
.row.halves { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.stack { display: grid; grid-template-rows: auto 1fr; gap: 16px; }
.card {
  display: grid;
  gap: 14px;
  align-content: start;
  padding: 18px 20px 20px;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 14px;
}
.card.narrow { max-width: 760px; }
.card-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; color: var(--text-2); }
.card-head h2, .card-head h3 { white-space: nowrap; }
.card-head h2, .card-head h3 { color: var(--text); }
.card-head .icon { color: var(--text-3); }
.card-head .source { margin-left: auto; color: var(--text-3); font-size: 12px; line-height: 16px; text-align: right; }
.stamp {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--text-3);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
}
.stamp code { font-size: 12px; color: var(--text-2); }
.card-head .source .stamp { border: 0; padding: 0; }
.pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--raised);
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  text-decoration: none;
}
a.pill { color: var(--accent); }
a.pill:hover { border-color: var(--accent-line); }
.pill .icon { width: 14px; height: 14px; color: var(--text-3); }
.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 8px;
  border: 1px solid var(--line-2);
  border-radius: 7px;
  background: var(--raised);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.chip .icon { width: 14px; height: 14px; }
.chip.reach, .chip.accent { color: var(--accent); border-color: var(--accent-line); background: var(--accent-soft); }
.chip.low { color: var(--low); border-color: var(--low-line); background: var(--low-soft); }
.chip.short { color: var(--short); border-color: var(--short-line); background: var(--short-soft); }
td .chip { margin-left: 8px; }

.lead { color: var(--text-2); }
.lead .stamp { margin-left: 8px; }
.note { color: var(--text-3); font-size: 12px; line-height: 18px; }
.muted, .label { color: var(--text-2); }
.label { font-size: 12px; line-height: 16px; }
.block { display: block; margin-top: 4px; }
.empty { color: var(--text-2); }
.reach { color: var(--accent); }
.short { color: var(--short); }
.low { color: var(--low); }
.figure.low { color: var(--low); }
.plain { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.failure {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--low-line);
  border-radius: 10px;
  background: var(--low-soft);
  color: var(--text);
}
.failure .icon { margin-top: 2px; color: var(--low); }
.failure-text { color: var(--text); font-weight: 500; }
.absent { color: var(--text); font-weight: 500; }

/* The fields of a record. */
.fields { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 10px 16px; font-size: 13px; }
.fields.compact { grid-template-columns: 136px minmax(0, 1fr); }
.fields dt { color: var(--text-3); }
.fields dd { overflow-wrap: anywhere; }
.fields .figure { font-family: var(--mono); }
.kv { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 16px; font-size: 13px; }
.kv dt { color: var(--text-2); display: flex; align-items: center; gap: 8px; }
.kv dd { text-align: right; }

/* The coverage of one attestation. */
.coverage { display: grid; gap: 14px; container-type: inline-size; }
.figures { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; }
.figure { font-variant-numeric: tabular-nums; }
.figure.large {
  display: block;
  margin-top: 6px;
  font-size: 24px;
  line-height: 32px;
  white-space: nowrap;
  font-weight: 500;
  letter-spacing: -0.01em;
}
.meter { position: relative; }
.meter-bar { position: absolute; inset: 0; width: 100%; height: 100%; }
.meter-track { fill: var(--raised); }
.bar-reach { fill: var(--accent-soft); }
.bar-short { fill: var(--short-soft); }
.meter-text {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-height: 36px;
  padding: 8px 12px;
  font-weight: 500;
}
.meter.reach .meter-text .icon { color: var(--accent); }
.meter.short .meter-text .icon { color: var(--short); }
.meter-statement { flex: 1 1 0; min-width: 0; }
.meter-difference { margin-left: auto; color: var(--text-2); font: 400 12px/16px var(--mono); white-space: nowrap; }

/* The claim, the observation count, and their bars. */
.state-line { display: flex; align-items: center; gap: 10px; }
.state-word { font-size: 22px; line-height: 28px; font-weight: 500; }
.window, .segments { display: block; width: 100%; height: 8px; }
.window .step { fill: var(--raised); }
.window .step.closed { fill: #5a5a62; }
.window .step.open { fill: var(--accent); }
.segments .track { fill: var(--raised); }
.segment-observation { fill: var(--observation); }
.segment-low { fill: var(--low); }
.swatch { display: inline-block; width: 8px; height: 8px; border-radius: 2px; }
.swatch.attestation { background: var(--accent); }
.swatch.observation { background: var(--observation); }
.swatch.low { background: var(--low); }
.legend { display: flex; flex-wrap: wrap; gap: 8px 20px; color: var(--text-2); font-size: 12px; }
.legend span { display: inline-flex; align-items: center; gap: 8px; }

/* The record chart. */
.chart { display: block; width: 100%; height: auto; }
.chart .grid { stroke: var(--line); }
.chart .baseline { stroke: var(--line-2); }
.chart .liabilities { stroke: var(--text-2); stroke-dasharray: 4 4; }
.bar-attestation { fill: var(--accent); }
.bar-observation { fill: var(--observation); }
.bar-low { fill: var(--low); }
.chart text { font-family: var(--mono); font-size: 12px; fill: var(--text-3); }
.chart .bar-label { fill: var(--text-2); }
.chart .axis-note { fill: var(--text-2); }

/* The ledger line. */
.ledger-line { list-style: none; margin: 0; padding: 0; }
.ledger-line li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
  border-top: 1px solid var(--line);
  font-size: 13px;
}
.ledger-line li:first-child { border-top: 0; }
.ledger-line .point { display: grid; gap: 2px; min-width: 0; }
.ledger-line .age { color: var(--text-3); font: 400 12px/16px var(--mono); }
.ledger-line li.low .point-label { color: var(--low); }

/* Two panels inside one card, apart by a hairline. */
.pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.pair > .inner { display: grid; gap: 12px; align-content: start; padding: 4px 0; }
.pair > .inner:first-child { padding-right: 20px; border-right: 1px solid var(--line); }
.pair > .inner:last-child { padding-left: 20px; }
.pair .fields { grid-template-columns: 136px minmax(0, 1fr); }
.inner h3 { color: var(--text-2); font-size: 13px; line-height: 20px; }

/* Tables. */
.table-scroll { overflow-x: auto; }
.table-scroll :focus-visible { outline-offset: -2px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th {
  padding: 6px 16px 6px 0;
  color: var(--text-3);
  font-weight: 400;
  text-align: left;
  white-space: nowrap;
}
td {
  padding: 8px 16px 8px 0;
  border-top: 1px solid var(--line);
  white-space: nowrap;
  vertical-align: middle;
}
th:last-child, td:last-child { padding-right: 0; }
th.number, td.number { text-align: right; }
tbody tr { transition: background-color 150ms var(--ease); }
tbody tr:hover { background: rgba(237, 237, 239, 0.02); }
.state { display: inline-flex; align-items: center; gap: 6px; }
.state .icon { width: 14px; height: 14px; }
.more, .button-link {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 36px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--raised);
  color: var(--text);
  font-weight: 500;
  text-decoration: none;
  transition: border-color 150ms var(--ease);
}
.more:hover, .button-link:hover { border-color: var(--line-2); }
.button-link { display: inline-flex; padding: 0 16px; margin-top: 8px; }
.pager { display: flex; flex-wrap: wrap; gap: 8px; }
.pager a, .pager-off {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  font-size: 13px;
  text-decoration: none;
}
.pager a { background: var(--raised); color: var(--text); }
.pager a:hover { border-color: var(--line-2); }
.pager-off { color: var(--text-3); }

/* The dispute lookup form. */
.lookup-form { display: grid; gap: 12px; }
.lookup-form label { display: grid; gap: 6px; color: var(--text-2); font-size: 12px; }
.lookup-form input {
  height: 38px;
  padding: 0 12px;
  border: 1px solid var(--line-2);
  border-radius: 10px;
  background: var(--raised);
  color: var(--text);
  font: 400 13px/20px var(--mono);
  transition: border-color 150ms var(--ease);
}
.lookup-form input:focus { border-color: var(--line-2); }
.lookup-form button { justify-self: start; }

/* The home page and the statement pages. */
.intro { gap: 10px; padding: 28px; }
.intro .muted { max-width: 52ch; }
.statement { grid-template-columns: auto minmax(0, 1fr); max-width: 760px; padding: 24px; }
.statement > .icon { width: 20px; height: 20px; margin-top: 6px; color: var(--low); }
.statement.absent > .icon { color: var(--text-3); }
.statement > div { display: grid; gap: 10px; justify-items: start; min-width: 0; }
.statement p { overflow-wrap: anywhere; }

/* Two figures stand side by side only when both fit on one line each. */
@container (max-width: 700px) {
  .figures { grid-template-columns: minmax(0, 1fr); gap: 12px; }
}
@media (max-width: 1180px) {
  .row.lead, .row.split, .row.halves { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 860px) {
  .shell { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; }
  .side-nav .asset-link, .side-nav .side-item { display: none; }
  .tabs { gap: 0 16px; }
  .figure.large { white-space: normal; overflow-wrap: anywhere; }
  .table-scroll { overflow: visible; }
  .table-scroll table, .table-scroll tbody, .table-scroll tr, .table-scroll td { display: block; }
  .table-scroll thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .table-scroll tr { padding: 8px 0; border-top: 1px solid var(--line); }
  .table-scroll td {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 4px 0;
    border-top: 0;
    text-align: right;
    white-space: normal;
  }
  .table-scroll td > code { min-width: 0; overflow-wrap: anywhere; }
  .table-scroll td data { white-space: nowrap; }
  .table-scroll td::before {
    content: attr(data-label);
    min-width: 0;
    color: var(--text-3);
    font-family: var(--sans);
    text-align: left;
    white-space: normal;
  }
  .side { border-right: 0; border-bottom: 1px solid var(--line); padding: 12px 16px; }
  .side-nav { display: flex; overflow-x: auto; gap: 4px; }
  .side-nav a, .side-item { white-space: nowrap; }
  .side-group { display: none; }
  .side-note { margin: 12px 0 0; padding-top: 12px; }
  .chart text { font-size: 24px; }
  .content { padding: 0 16px 32px; }
  .strip-end { display: none; }
  .meter-difference { flex-basis: 100%; margin-left: 0; padding-left: 24px; }
  .open-form { flex-wrap: wrap; }
  .open-form .search { flex-basis: 100%; order: -1; }
  .pair { grid-template-columns: minmax(0, 1fr); }
  .pair > .inner:first-child { padding: 0 0 16px; border-right: 0; border-bottom: 1px solid var(--line); }
  .pair > .inner:last-child { padding: 16px 0 0; }
  .fields, .fields.compact, .pair .fields { grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .fields dd { margin-bottom: 8px; }
  .figure.large { font-size: 20px; line-height: 28px; }
}
`;

/** The address of the stylesheet. It carries the hash of the text. */
export const STYLESHEET_PATH = contentPath(ROUTES.style, STYLESHEET);
