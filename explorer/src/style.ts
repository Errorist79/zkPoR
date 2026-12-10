/**
 * The stylesheet, as text that this process serves.
 *
 * It names no font file, no image, and no other resource. It hides no
 * element, because a reader must see every statement of the markup.
 */

import { createHash } from "node:crypto";

export const STYLESHEET = `
:root {
  color-scheme: light dark;
  --page: #fcfcfb;
  --panel: #ffffff;
  --ink: #16181c;
  --ink-soft: #55595f;
  --edge: #d7d5d0;
  --accent: #14555f;
  --warn: #9b2226;
  --absent: #6b5a1e;
}
@media (prefers-color-scheme: dark) {
  :root {
    --page: #121417;
    --panel: #1a1d21;
    --ink: #e8e6e1;
    --ink-soft: #a9a6a0;
    --edge: #34383e;
    --accent: #7cc4cf;
    --warn: #f08a8d;
    --absent: #e0c66b;
  }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--page);
  color: var(--ink);
  font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
}
header, main { max-width: 64rem; margin: 0 auto; padding: 1rem 1.25rem; }
header { border-bottom: 1px solid var(--edge); }
header p { margin: 0.25rem 0; }
.mark { font-weight: 700; font-size: 1.15rem; }
.scope, .read-ledger, .ledger { color: var(--ink-soft); }
a { color: var(--accent); }
a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
h1 { font-size: 1.6rem; margin: 1rem 0; }
h2 { font-size: 1.25rem; margin: 0 0 0.5rem; }
h3 { font-size: 1.05rem; margin: 1rem 0 0.5rem; }
section {
  background: var(--panel);
  border: 1px solid var(--edge);
  border-radius: 6px;
  padding: 1rem;
  margin: 1rem 0;
}
section section { border-style: dashed; }
dl { display: grid; grid-template-columns: minmax(10rem, 18rem) 1fr; gap: 0.35rem 1rem; margin: 0; }
dt { color: var(--ink-soft); }
dd { margin: 0; overflow-wrap: anywhere; }
code { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 0.9em; overflow-wrap: anywhere; }
.failure { color: var(--warn); font-weight: 600; }
.absent { color: var(--absent); font-weight: 600; }
form { display: grid; gap: 0.75rem; max-width: 40rem; }
label { display: grid; gap: 0.25rem; }
input, select, button { font: inherit; padding: 0.4rem 0.5rem; }
button { background: var(--accent); color: var(--page); border: 0; border-radius: 4px; cursor: pointer; }
@media (max-width: 40rem) {
  dl { grid-template-columns: 1fr; }
  dt { margin-top: 0.5rem; }
}
`;

/** The first characters of the hash of the stylesheet text. The page address of the stylesheet carries it. */
export const STYLESHEET_VERSION = createHash("sha256").update(STYLESHEET).digest("hex").slice(0, 16);
