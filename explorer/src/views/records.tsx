/**
 * The parts that show one stored record. The asset page and the entry pages
 * use the same parts, so a record reads the same way on every page.
 */

import type { ReactNode } from "react";
import type { StoredAttestation, StoredReserveObservation } from "@zkpor/sdk";
import type { RecordContext } from "../model.js";
import type { AssetKey } from "../paths.js";
import { assetPath, attestationPath, attestationsPath, disputesPath, observationPath, observationsPath } from "../paths.js";
import { Field, Hash, Identifier, Quantity, ReadStamp } from "./parts.js";

/** The registry and asset of a record page, as the path builders take them. */
export function keyOf(context: RecordContext): AssetKey {
  return { registry: context.registry.generation.registry, asset: context.asset };
}

/** The two figures of one attestation and a bar that sets them against each other. */
export function Coverage(input: { attestation: StoredAttestation; prefix: string }) {
  const { totalLiabilities, reserveSum } = input.attestation;
  const larger = totalLiabilities > reserveSum ? totalLiabilities : reserveSum;
  // The bar widths are per mille of the larger figure. The ratio stays in
  // integer arithmetic, because the figures exceed the safe range of a number.
  const width = (value: bigint) => (larger === 0n ? 0 : Number((value * 1000n) / larger) / 10);
  const reaches = reserveSum >= totalLiabilities;
  return (
    <div className="coverage">
      <div className="figures">
        <div>
          <p className="label">Total liabilities under the attested root</p>
          <Quantity name={`${input.prefix}.total_liabilities`} value={totalLiabilities} className="figure large" />
        </div>
        <div>
          <p className="label">Reserves that the registry read</p>
          <Quantity name={`${input.prefix}.reserve_sum`} value={reserveSum} className="figure large" />
        </div>
      </div>
      <svg className="bars" viewBox="0 0 100 20" preserveAspectRatio="none" role="img" aria-label="Liabilities and reserves at one scale">
        <rect className="bar-liabilities" x="0" y="0" height="8" width={width(totalLiabilities)} />
        <rect className={reaches ? "bar-reach" : "bar-short"} x="0" y="12" height="8" width={width(reserveSum)} />
      </svg>
      <p className={reaches ? "reach" : "short"}>
        {reaches
          ? "The reserves reach the liabilities in this attestation"
          : "The reserves fall short of the liabilities in this attestation"}
      </p>
      <p className="note">
        The explorer makes this comparison from the two numbers of one record. The registry records both numbers and
        compares neither.
      </p>
    </div>
  );
}

/** The ledgers and hashes of one attestation, with a statement about its solvency claim. */
export function AttestationFields(input: { attestation: StoredAttestation; prefix: string; claim: ReactNode }) {
  const { attestation, prefix } = input;
  return (
    <>
      <dl>
        <dt>Snapshot ledger of the liabilities</dt>
        <dd>
          <Identifier name={`${prefix}.snapshot_ledger`} value={attestation.snapshotLedger} />
        </dd>
        <dt>Ledger of the reserve read</dt>
        <dd>
          <Identifier name={`${prefix}.attested_ledger`} value={attestation.attestedLedger} />
        </dd>
        <dt>Solvency claim</dt>
        <dd>{input.claim}</dd>
        <dt>Liabilities root</dt>
        <dd>
          <Hash name={`${prefix}.final_root`} value={attestation.finalRoot} />
        </dd>
        <dt>Context hash</dt>
        <dd>
          <Hash name={`${prefix}.context_hash`} value={attestation.contextHash} />
        </dd>
      </dl>
      <p className="note">
        The registry verified the proof in the attestation transaction. The explorer does not verify it again.
      </p>
    </>
  );
}

/** The fields of one stored observation. */
export function ObservationFields(input: {
  assetKey: AssetKey;
  prefix: string;
  observation: StoredReserveObservation;
  ledger: number;
  /** The reserve set hash of the current entry, when the page read it. */
  currentReserveSetHash?: bigint | undefined;
  /** False on the page of the entry itself, where the section head names the entry. */
  lead?: boolean;
}) {
  const { observation, prefix, assetKey } = input;
  return (
    <>
      {input.lead === false ? null : (
        <p className="lead">
          <a href={observationPath(assetKey, observation.observationId)}>
            Observation <Identifier name={`${prefix}.observation_id`} value={observation.observationId} />
          </a>{" "}
          <ReadStamp ledger={input.ledger} call="get_observation" />
        </p>
      )}
      <dl>
        <dt>Reserves observed</dt>
        <dd>
          <Quantity name={`${prefix}.observed_sum`} value={observation.observedSum} />
        </dd>
        <dt>Observed at ledger</dt>
        <dd>
          <Identifier name={`${prefix}.observed_ledger`} value={observation.observedLedger} />
        </dd>
        <dt>Baseline attestation</dt>
        <dd>
          {observation.attestationId === undefined ? (
            <Field name={`${prefix}.attestation_id`} raw="none">
              None. The reserve set had no attestation, so no comparison occurred
            </Field>
          ) : (
            <a href={attestationPath(assetKey, observation.attestationId)}>
              <Identifier name={`${prefix}.attestation_id`} value={observation.attestationId} />
            </a>
          )}
        </dd>
        <dt>Below baseline</dt>
        <dd>
          <Field
            name={`${prefix}.below_attested`}
            raw={String(observation.belowAttested)}
            className={observation.belowAttested ? "low" : undefined}
          >
            {observation.belowAttested ? "Yes" : "No"}
          </Field>
        </dd>
        <dt>Reserve set hash</dt>
        <dd>
          <Hash name={`${prefix}.reserve_set_hash`} value={observation.reserveSetHash} />
          {input.currentReserveSetHash === undefined || observation.reserveSetHash === input.currentReserveSetHash ? null : (
            <span className="note block">An earlier reserve set. The current entry holds another one.</span>
          )}
        </dd>
      </dl>
    </>
  );
}

/** The navigation between the record pages of one asset. */
export function AssetNav(input: { assetKey: AssetKey; current: "asset" | "attestations" | "observations" | "disputes" }) {
  const entries = [
    { key: "asset", href: assetPath(input.assetKey), label: "Summary" },
    { key: "attestations", href: attestationsPath(input.assetKey), label: "Attestations" },
    { key: "observations", href: observationsPath(input.assetKey), label: "Observations" },
    { key: "disputes", href: disputesPath(input.assetKey), label: "Dispute lookup" },
  ] as const;
  return (
    <nav className="record-nav" aria-label="Records of this asset">
      {entries.map((entry) => (
        <a key={entry.key} href={entry.href} aria-current={entry.key === input.current ? "page" : undefined}>
          {entry.label}
        </a>
      ))}
    </nav>
  );
}

/** The head of a record page: its title and the asset and registry that it belongs to. */
export function RecordHead(input: { title: string; assetKey: AssetKey; network: string; readLedger: number }) {
  return (
    <div className="page-head">
      <h1>{input.title}</h1>
      <p className="subject">
        <a href={assetPath(input.assetKey)}>
          <code>{input.assetKey.asset}</code>
        </a>
      </p>
      <p className="muted">
        At registry <code>{input.assetKey.registry}</code> on {input.network}. Read at ledger {input.readLedger}.
      </p>
    </div>
  );
}
