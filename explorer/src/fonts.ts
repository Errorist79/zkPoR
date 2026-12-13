/**
 * The font files that the explorer serves.
 *
 * The files come from pinned packages under the SIL Open Font License. The
 * process reads them once at start, so a request reads no file. The address of
 * each file carries the hash of its bytes, so a browser can keep a file
 * without limit and fetches it again after a change.
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { FONT_FILES, ROUTES } from "./constants.js";
import type { FontName } from "./constants.js";
import { contentPath } from "./paths.js";

/** One font file: its bytes and the address that names its content. */
export interface Font {
  readonly bytes: Uint8Array;
  readonly path: string;
}

const resolve = createRequire(import.meta.url).resolve;

function load(name: FontName): Font {
  const bytes = readFileSync(resolve(FONT_FILES[name]));
  return { bytes, path: contentPath(`${ROUTES.fonts}${name}`, bytes) };
}

export const FONTS: Readonly<Record<FontName, Font>> = {
  "geist.woff2": load("geist.woff2"),
  "geist-mono.woff2": load("geist-mono.woff2"),
};
