/**
 * The chart math with reserve figures above the safe range of a number.
 *
 * A reserve figure can reach 2^64, and a rounding to a number before the
 * division would make two different figures draw at one height.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecordChart, share } from "../src/views/charts.js";

const TOP = 2n ** 64n;

/** The height attribute of each bar of the chart, in drawing order. */
function barHeights(markup: string): number[] {
  return [...markup.matchAll(/<rect class="bar-[a-z]+"[^>]* height="([^"]+)"/g)].map((found) => Number(found[1]));
}

describe("the chart math", () => {
  it("keeps the share of a part exact for figures above 2^53, and bounds it", () => {
    expect(share(TOP - 1n, TOP)).toBeCloseTo(0.9999, 4);
    expect(share(TOP / 2n + 1n, TOP)).toBe(0.5);
    expect(share(TOP, TOP)).toBe(1);
    expect(share(TOP + 1n, TOP)).toBe(1);
    expect(share(0n, TOP)).toBe(0);
    expect(share(TOP, 0n)).toBe(0);
  });

  it("draws a low observation shorter than the attestation beside it", () => {
    const markup = renderToStaticMarkup(
      <RecordChart
        bars={[
          { kind: "attestation", id: 3n, ledger: 10, value: TOP - 1_000n, low: false },
          { kind: "observation", id: 2n, ledger: 12, value: (TOP * 9n) / 10n, low: true },
        ]}
        liabilities={{ id: 3n, value: TOP - 2_000n }}
      />,
    );
    const [attested, observed] = barHeights(markup);
    expect(attested).toBeGreaterThan(0);
    expect(observed).toBeCloseTo((attested ?? 0) * 0.9, 0);
  });

  it("draws zero values as empty bars and never writes a number that is not finite", () => {
    const markup = renderToStaticMarkup(
      <RecordChart bars={[{ kind: "observation", id: 1n, ledger: 5, value: 0n, low: false }]} liabilities={{ id: 1n, value: 0n }} />,
    );
    expect(markup).not.toMatch(/NaN|Infinity/);
    expect(barHeights(markup)).toEqual([0]);
  });
});
