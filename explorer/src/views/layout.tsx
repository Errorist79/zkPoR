/**
 * The frame of every page.
 *
 * The page loads one stylesheet from this process and nothing else. Every
 * address in the markup is a path of this process.
 */

import type { ReactNode } from "react";
import { ROUTES } from "../constants.js";
import { STYLESHEET_VERSION } from "../style.js";

export function Layout(input: { title: string; network: string; children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{`${input.title} | zkPoR explorer`}</title>
        <link rel="stylesheet" href={`${ROUTES.style}?v=${STYLESHEET_VERSION}`} />
      </head>
      <body>
        <header>
          <p className="mark">
            <a href={ROUTES.home}>zkPoR explorer</a>
          </p>
          <p className="deployment">
            Network <strong>{input.network}</strong>
          </p>
          <p className="scope">
            This explorer is read-only. It needs no wallet and sends no transaction. It reads
            registry records through simulated calls.
          </p>
        </header>
        <main>{input.children}</main>
      </body>
    </html>
  );
}

/**
 * A page that has no record to show.
 *
 * The statement says whether the registry answered, so a reader can separate
 * an absent record from a read that failed.
 */
export function Statement(input: {
  title: string;
  network: string;
  reason: string;
  kind: "absent" | "unavailable" | "refused";
}) {
  const explanation = {
    absent: "The registry answered this. It is not a failure of the explorer or of the network.",
    unavailable:
      "The explorer has no answer from the registry. This is not a result. Try the same address later.",
    refused: "The explorer refused this address and read nothing from the network.",
  }[input.kind];
  return (
    <Layout title={input.title} network={input.network}>
      <h1>{input.title}</h1>
      <p className={input.kind === "absent" ? "absent" : "failure"}>{input.reason}</p>
      <p>{explanation}</p>
      <p>
        <a href={ROUTES.home}>Open another asset</a>
      </p>
    </Layout>
  );
}
