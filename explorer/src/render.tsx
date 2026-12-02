import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/** The bytes of one page. The markup renderer does not write the document type. */
export function renderPage(page: ReactElement): string {
  return `<!doctype html>\n${renderToStaticMarkup(page)}\n`;
}
