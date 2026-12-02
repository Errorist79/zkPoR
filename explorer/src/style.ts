/**
 * The stylesheet, as text that this process serves.
 *
 * It names no font file, no image, and no other resource. It hides no
 * element, because a reader must see every statement of the markup. The page
 * policy blocks a remote font, so the families are the system stacks.
 *
 * The neutrals are one ink ramp. Teal is the one accent. Green, red, and amber
 * mark coverage, a shortfall, and a low observation, and nothing else. A
 * failed read is ink at weight 500, because its words carry the meaning.
 */

import { createHash } from "node:crypto";

export const STYLESHEET = `
:root {
  color-scheme: light dark;
  --page: #f5f7fa;
  --card: #ffffff;
  --raised: #eceff4;
  --ink: #111827;
  --ink-2: #4b5565;
  --ink-3: #6b7487;
  --line: rgba(17, 24, 39, 0.08);
  --accent: #14555f;
  --accent-strong: #0e3f47;
  --reach: #16794a;
  --short: #c42b2b;
  --low: #a15c07;
  --sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}
@media (prefers-color-scheme: dark) {
  :root {
    --page: #0b0d14;
    --card: #11141c;
    --raised: #1a1e28;
    --ink: #eef0f5;
    --ink-2: #a3a9b8;
    --ink-3: #7a8296;
    --line: rgba(238, 240, 245, 0.08);
    --accent: #7cc4cf;
    --accent-strong: #a3d8df;
    --reach: #4cc38a;
    --short: #e5484d;
    --low: #f0a742;
  }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--page);
  color: var(--ink);
  font: 400 15px/22px var(--sans);
}
code, .hash, .stamp, .ledger { font-family: var(--mono); font-size: 13px; overflow-wrap: anywhere; }
a { color: var(--accent); text-underline-offset: 2px; }
a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.top, main { max-width: 1200px; margin: 0 auto; padding: 0 32px; }
.top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  min-height: 56px;
  padding-top: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}
.mark { color: var(--ink); font-weight: 500; font-size: 16px; text-decoration: none; }
.network {
  font: 400 12px/16px var(--mono);
  color: var(--ink-2);
  background: var(--raised);
  border-radius: 4px;
  padding: 2px 8px;
}
.scope { margin-left: auto; color: var(--ink-3); font-size: 13px; }
main { padding-top: 32px; padding-bottom: 64px; }

h1 { font-size: 28px; line-height: 32px; font-weight: 500; margin: 0 0 8px; }
h2 { font-size: 17px; line-height: 24px; font-weight: 500; margin: 0; }
h3 { font-size: 15px; line-height: 22px; font-weight: 500; margin: 0 0 12px; }
p { margin: 0 0 12px; }
section > h2 { margin-bottom: 12px; }
.page-head { margin-bottom: 24px; }
.subject code { font-size: 15px; color: var(--ink); }
.muted, .note, .label { color: var(--ink-2); }
.note { font-size: 13px; line-height: 20px; }
.label { font-size: 13px; margin: 0 0 4px; }
.block { display: block; }
.status { font-weight: 500; }

section, .card {
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 24px;
}
section { margin: 0 0 16px; }
/* A card sits inside a section with a 12px radius and 24px of padding. The
   nested radius is the outer radius less the padding, with 4 as the floor. */
.card { padding: 16px; border-radius: 4px; background: var(--page); }
.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.stamp {
  font-size: 12px;
  line-height: 16px;
  color: var(--ink-3);
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 2px 6px;
  white-space: nowrap;
}
.stamp code { font-size: 12px; color: var(--ink-2); }
.lead { color: var(--ink-2); }
.lead .stamp { margin-left: 8px; }

dl { display: grid; grid-template-columns: 200px 1fr; gap: 8px 16px; margin: 0 0 12px; }
dt { color: var(--ink-2); font-size: 13px; }
dd { margin: 0; overflow-wrap: anywhere; }
.plain { list-style: none; margin: 0; padding: 0; }

.record-nav { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 24px; }
.record-nav a {
  color: var(--ink-2);
  text-decoration: none;
  font-size: 14px;
  line-height: 20px;
  padding: 6px 12px;
  border-radius: 8px;
}
.record-nav a:hover { color: var(--ink); background: var(--raised); }
.record-nav a[aria-current="page"] { color: var(--ink); background: var(--raised); font-weight: 500; }
.pager { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 16px; font-size: 14px; }
.table-scroll { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th {
  text-align: left;
  font-weight: 500;
  font-size: 13px;
  color: var(--ink-2);
  padding: 8px 12px 8px 0;
  border-bottom: 1px solid var(--line);
}
td {
  padding: 8px 12px 8px 0;
  border-bottom: 1px solid var(--line);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
tbody tr:last-child td { border-bottom: 0; }
th.number, td.number { text-align: right; }
td .figure { font-weight: 400; }

.grid-main { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 16px; align-items: start; }
.grid-two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; align-items: start; }
.pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; margin-bottom: 12px; }
.pair dl { grid-template-columns: 136px 1fr; }
.grid-main section, .grid-two section, .stack section { margin: 0; }
.stack { display: grid; gap: 16px; }
.grid-main, .grid-two { margin-bottom: 16px; }

.coverage { margin: 8px 0 20px; }
.figures { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 12px; }
.figure { font-variant-numeric: tabular-nums; font-weight: 500; }
.figure.large { display: block; font-size: 24px; line-height: 32px; }
.bars { display: block; width: 100%; height: 20px; margin-bottom: 12px; }
.bar-liabilities { fill: var(--ink-3); }
.bar-reach { fill: var(--reach); }
.bar-short { fill: var(--short); }
.reach { color: var(--reach); font-weight: 500; }
.short { color: var(--short); font-weight: 500; }
.low { color: var(--low); font-weight: 500; }
.failure, .absent { color: var(--ink); font-weight: 500; }

.ledger-line { list-style: none; margin: 16px 0 0; padding: 0 0 0 20px; border-left: 1px solid var(--line); }
.ledger-line li { position: relative; display: grid; gap: 2px; padding: 0 0 20px; }
.ledger-line li:last-child { padding-bottom: 0; }
.ledger-line li::before {
  content: "";
  position: absolute;
  left: -25px;
  top: 6px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--card);
  border: 1px solid var(--ink-3);
}
.ledger-line li.low::before { border-color: var(--low); background: var(--low); }
.ledger-line li.read::before { border-color: var(--accent); background: var(--accent); }
.ledger-line .ledger { color: var(--ink); }
.ledger-line .age { color: var(--ink-3); font-size: 13px; }
.ledger-line li.read .age { color: var(--accent); }

form { display: grid; gap: 16px; max-width: 640px; margin-bottom: 24px; }
label { display: grid; gap: 4px; font-size: 13px; color: var(--ink-2); }
input, select {
  font: 400 15px/22px var(--sans);
  color: var(--ink);
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 8px 12px;
}
input { font-family: var(--mono); font-size: 13px; }
button {
  justify-self: start;
  font: 500 15px/20px var(--sans);
  color: var(--card);
  background: var(--accent);
  border: 0;
  border-radius: 8px;
  padding: 10px 16px;
  cursor: pointer;
  transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
}
button:hover { background: var(--accent-strong); }
ol.registries { margin: 0; padding-left: 20px; }
ol.registries li { margin-bottom: 4px; }

@media (max-width: 900px) {
  .grid-main, .grid-two, .pair, .figures { grid-template-columns: 1fr; }
  .scope { margin-left: 0; width: 100%; }
}
@media (max-width: 600px) {
  .top, main { padding-left: 16px; padding-right: 16px; }
  dl, .pair dl { grid-template-columns: 1fr; gap: 4px; }
  dd { margin-bottom: 8px; }
  section { padding: 16px; }
  .figure.large { font-size: 20px; line-height: 28px; }
}
`;

/** The first characters of the hash of the stylesheet text. The page address of the stylesheet carries it. */
export const STYLESHEET_VERSION = createHash("sha256").update(STYLESHEET).digest("hex").slice(0, 16);
