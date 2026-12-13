/**
 * The small parts that every record page uses.
 *
 * A chain value appears inside a `data` element. The element carries the raw
 * value and the name of the record field, so a program can compare the page
 * with the registry getters without a parse of the display text.
 */

import type { ReactNode } from "react";
import { groupedDigits, toHex } from "@zkpor/sdk";
import type { Unavailable } from "../model.js";
import { Icon } from "./icons.js";
import type { IconName } from "./icons.js";

/** The characters that a short identifier keeps at each end. */
const SHORT_ID_ENDS = 4;

/** The ledger stamp: the getter and the ledger of the simulation that produced a value. */
export function ReadStamp(input: { ledger: number; call: string }) {
  return (
    <span className="stamp">
      read L {input.ledger} · <code>{input.call}</code>
    </span>
  );
}

/** One chain value with the field name and the raw value that a program reads. */
export function Field(input: { name: string; raw: string; children: ReactNode; className?: string | undefined }) {
  return (
    <data value={input.raw} data-field={input.name} className={input.className}>
      {input.children}
    </data>
  );
}

/** A quantity: the raw decimal value, shown with grouped digits. */
export function Quantity(input: { name: string; value: bigint; className?: string | undefined }) {
  return (
    <Field name={input.name} raw={input.value.toString()} className={input.className ?? "figure"}>
      {groupedDigits(input.value)}
    </Field>
  );
}

/** A ledger sequence or an identifier: the raw decimal value, shown as it is. */
export function Identifier(input: { name: string; value: bigint | number }) {
  return (
    <Field name={input.name} raw={input.value.toString()}>
      {input.value.toString()}
    </Field>
  );
}

/** A field element: the raw decimal value, shown in hexadecimal. */
export function Hash(input: { name: string; value: bigint }) {
  return (
    <Field name={input.name} raw={input.value.toString()} className="hash">
      {toHex(input.value)}
    </Field>
  );
}

/** The statement that a read gave no answer. It never reads as an empty record. */
export function NoValue(input: { read: Unavailable }) {
  return (
    <p className="failure">
      <Icon name="alert" />
      <span>Unavailable: {input.read.reason}. This is not a result.</span>
    </p>
  );
}

/** The two ends of a long identifier. The full value stays in the title and in the link. */
export function shortId(text: string): string {
  return text.length <= SHORT_ID_ENDS * 2 + 3 ? text : `${text.slice(0, SHORT_ID_ENDS)} ••• ${text.slice(-SHORT_ID_ENDS)}`;
}

/** A long identifier as a pill with its two ends. */
export function IdPill(input: { value: string }) {
  return (
    <span className="pill mono" title={input.value}>
      {shortId(input.value)}
    </span>
  );
}

/** A ledger sequence as a pill. */
export function LedgerPill(input: { children: ReactNode }) {
  return (
    <span className="pill mono">
      <Icon name="ledger" />
      {input.children}
    </span>
  );
}

/** The tone of a chip: each tone carries one meaning on every page. */
export type Tone = "reach" | "short" | "low" | "neutral" | "accent";

/** A short state, such as a dispute status or a claim state. */
export function Chip(input: { tone: Tone; icon?: IconName | undefined; children: ReactNode }) {
  return (
    <span className={`chip ${input.tone}`}>
      {input.icon === undefined ? null : <Icon name={input.icon} />}
      {input.children}
    </span>
  );
}

/** The head of a card: an icon, a title, and the source of its values on the right. */
export function CardHead(input: { icon: IconName; title: ReactNode; source?: ReactNode }) {
  return (
    <header className="card-head">
      <Icon name={input.icon} />
      <h2>{input.title}</h2>
      {input.source === undefined ? null : <span className="source">{input.source}</span>}
    </header>
  );
}
