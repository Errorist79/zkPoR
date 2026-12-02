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
  return <p className="failure">Unavailable: {input.read.reason}. This is not a result.</p>;
}
