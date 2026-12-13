/**
 * The charts of the explorer, drawn on the server as SVG.
 *
 * A chart sets every size through SVG attributes, because the page policy
 * refuses a `style` attribute. A reserve figure exceeds the safe range of a
 * number, so each ratio stays in integer arithmetic until it becomes a size.
 */

import { groupedDigits } from "@zkpor/sdk";

/** The resolution of a ratio: one part in this many. */
const RATIO_STEPS = 10_000n;

/** The share of the whole that a part takes, from 0 to 1, at a fixed resolution. */
export function share(part: bigint, whole: bigint): number {
  if (whole <= 0n || part <= 0n) {
    return 0;
  }
  const steps = (part * RATIO_STEPS) / whole;
  return Number(steps > RATIO_STEPS ? RATIO_STEPS : steps) / Number(RATIO_STEPS);
}

/** One bar of the record chart. */
export interface RecordBar {
  readonly kind: "attestation" | "observation";
  readonly id: bigint;
  /** The ledger of the reserve read of the record. */
  readonly ledger: number;
  /** The reserves that the record states. */
  readonly value: bigint;
  /** True for an observation below its baseline. */
  readonly low: boolean;
}

// The left gutter and the bottom band fit the scale labels and the ledger
// notes at the larger text size of a narrow screen, where the chart shrinks.
const CHART = { width: 720, height: 244, left: 80, right: 704, top: 24, base: 176, maxBar: 28 } as const;

/** The marks of the scale, as shares of the liabilities of the latest attestation. */
const SCALE_MARKS = [
  { share: 1n, of: 2n, label: "50 %" },
  { share: 1n, of: 1n, label: "100 %" },
] as const;

/**
 * The reserves of each record, in ledger order, at one scale from zero.
 *
 * The scale marks show shares of the liabilities of the latest attestation,
 * so a bar that reaches the 100 % mark has reserves that reach those
 * liabilities. The bars sit in order of their ledgers at equal spacing,
 * because records of one asset can lie a few ledgers or many months apart.
 */
export function RecordChart(input: {
  bars: readonly RecordBar[];
  liabilities: { readonly id: bigint; readonly value: bigint } | undefined;
}) {
  const { bars, liabilities } = input;
  const largest = bars.reduce((top, bar) => (bar.value > top ? bar.value : top), liabilities?.value ?? 0n);
  // The scale leaves a margin above the largest value, so the top bar does not touch the frame.
  const scale = largest + largest / 12n;
  const plotHeight = CHART.base - CHART.top;
  const yOf = (value: bigint) => CHART.base - share(value, scale) * plotHeight;
  const slot = (CHART.right - CHART.left) / Math.max(bars.length, 1);
  const barWidth = Math.min(CHART.maxBar, slot * 0.5);
  const first = bars[0];
  const last = bars[bars.length - 1];
  return (
    <svg className="chart" viewBox={`0 0 ${CHART.width} ${CHART.height}`} role="img" aria-label="Reserves of the newest records at one scale">
      {liabilities === undefined || liabilities.value === 0n
        ? null
        : SCALE_MARKS.map((mark) => {
            const y = yOf((liabilities.value * mark.share) / mark.of);
            return (
              <g key={mark.label}>
                <line className={mark.share === mark.of ? "liabilities" : "grid"} x1={CHART.left} x2={CHART.right} y1={y} y2={y} />
                <text x={CHART.left - 8} y={y + 4} textAnchor="end">
                  {mark.label}
                </text>
              </g>
            );
          })}
      <text x={CHART.left - 8} y={CHART.base + 4} textAnchor="end">
        0
      </text>
      {bars.map((bar, index) => {
        const y = yOf(bar.value);
        const center = CHART.left + slot * (index + 0.5);
        const name = `${bar.kind === "attestation" ? "Attestation" : "Observation"} ${bar.id}`;
        return (
          <g key={`${bar.kind}-${bar.id}`}>
            <rect
              className={bar.kind === "attestation" ? "bar-attestation" : bar.low ? "bar-low" : "bar-observation"}
              x={center - barWidth / 2}
              y={y}
              width={barWidth}
              height={CHART.base - y}
              rx={3}
            >
              <title>{`${name}: reserves ${groupedDigits(bar.value)} at ledger ${bar.ledger}`}</title>
            </rect>
            <text className="bar-label" x={center} y={CHART.base + 20} textAnchor="middle">
              {`${bar.kind === "attestation" ? "A" : "O"}${bar.id}`}
            </text>
          </g>
        );
      })}
      {liabilities === undefined ? null : (
        <text className="axis-note" x={CHART.left + 4} y={yOf(liabilities.value) - 8}>
          {`Liabilities of attestation ${liabilities.id}`}
        </text>
      )}
      <line className="baseline" x1={CHART.left} x2={CHART.right} y1={CHART.base} y2={CHART.base} />
      {first === undefined || last === undefined ? null : (
        <>
          <text x={CHART.left} y={CHART.height - 4}>
            {`L ${first.ledger}`}
          </text>
          <text x={CHART.right} y={CHART.height - 4} textAnchor="end">
            {`L ${last.ledger}`}
          </text>
        </>
      )}
    </svg>
  );
}

/** The width of the thin bars in their own units. The bar stretches to the width of its box. */
const BAR_UNITS = 800;

/** One part of a segmented bar. */
interface Segment {
  readonly count: number;
  readonly className: string;
}

/** A bar split into parts in proportion to their counts. */
export function SegmentBar(input: { segments: readonly Segment[]; label: string }) {
  const gap = 4;
  const visible = input.segments.filter((segment) => segment.count > 0);
  const total = visible.reduce((sum, segment) => sum + segment.count, 0);
  const room = BAR_UNITS - gap * Math.max(visible.length - 1, 0);
  const widths = visible.map((segment) => (segment.count / Math.max(total, 1)) * room);
  const starts = widths.map((_, index) => widths.slice(0, index).reduce((sum, width) => sum + width + gap, 0));
  return (
    <svg className="segments" viewBox={`0 0 ${BAR_UNITS} 8`} preserveAspectRatio="none" role="img" aria-label={input.label}>
      {total === 0 ? (
        <rect className="track" x={0} y={0} width={BAR_UNITS} height={8} rx={4} />
      ) : (
        visible.map((segment, index) => (
          <rect
            key={segment.className}
            className={segment.className}
            x={starts[index]}
            y={0}
            width={widths[index]}
            height={8}
            rx={4}
          />
        ))
      )}
    </svg>
  );
}

/** The number of steps of the age window bar. */
const WINDOW_STEPS = 12;

/** The age window as a row of steps: the used share filled, the rest open. */
export function WindowBar(input: { used: number; tone: "open" | "closed" }) {
  const filled = Math.min(WINDOW_STEPS, Math.ceil(input.used * WINDOW_STEPS));
  const step = BAR_UNITS / WINDOW_STEPS;
  return (
    <svg className="window" viewBox={`0 0 ${BAR_UNITS} 8`} preserveAspectRatio="none" role="img" aria-label="The used share of the age window">
      {Array.from({ length: WINDOW_STEPS }, (_, index) => (
        <rect
          key={index}
          className={index < filled ? `step ${input.tone}` : "step"}
          x={index * step}
          y={0}
          width={step - 6}
          height={8}
          rx={2}
        />
      ))}
    </svg>
  );
}
