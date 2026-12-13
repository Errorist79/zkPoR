/**
 * The parts that show one stored record. The asset page and the entry pages
 * use the same parts, so a record reads the same way on every page.
 */

import type { ReactNode } from "react";
import { groupedDigits } from "@zkpor/sdk";
import type { StoredAttestation, StoredReserveObservation } from "@zkpor/sdk";
import type { RecordContext } from "../model.js";
import type { AssetKey } from "../paths.js";
import { assetPath, attestationPath, observationPath } from "../paths.js";
import { share } from "./charts.js";
import { Icon } from "./icons.js";
import type { AssetTab, EntryCounts } from "./layout.js";
import { assetTabs } from "./layout.js";
import { Field, Hash, IdPill, Identifier, LedgerPill, Quantity, ReadStamp } from "./parts.js";

/** The registry and asset of a record page, as the path builders take them. */
export function keyOf(context: RecordContext): AssetKey {
  return { registry: context.registry.generation.registry, asset: context.asset };
}

/** The difference between the reserves and the liabilities, in words. */
function differenceText(reserveSum: bigint, totalLiabilities: bigint): string {
  if (reserveSum === totalLiabilities) {
    return "Reserves equal the liabilities";
  }
  return reserveSum > totalLiabilities
    ? `${groupedDigits(reserveSum - totalLiabilities)} above the liabilities`
    : `${groupedDigits(totalLiabilities - reserveSum)} below the liabilities`;
}

/** The two figures of one attestation and a bar that sets the reserves against the liabilities. */
export function Coverage(input: { attestation: StoredAttestation; prefix: string }) {
  const { totalLiabilities, reserveSum } = input.attestation;
  const reaches = reserveSum >= totalLiabilities;
  // The track is the liabilities. The fill is the reserves, up to the full track.
  const fill = totalLiabilities === 0n ? 1 : share(reserveSum, totalLiabilities);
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
      <div className={reaches ? "meter reach" : "meter short"}>
        <svg className="meter-bar" viewBox="0 0 1000 36" preserveAspectRatio="none" aria-hidden="true">
          <rect className="meter-track" x={0} y={0} width={1000} height={36} rx={8} />
          <rect className={reaches ? "bar-reach" : "bar-short"} x={0} y={0} width={fill * 1000} height={36} rx={8} />
        </svg>
        <p className="meter-text">
          <Icon name={reaches ? "check" : "alert"} />
          <span className={reaches ? "meter-statement reach" : "meter-statement short"}>
            {reaches
              ? "The reserves reach the liabilities in this attestation"
              : "The reserves fall short of the liabilities in this attestation"}
          </span>
          <span className="meter-difference">{differenceText(reserveSum, totalLiabilities)}</span>
        </p>
      </div>
      <p className="note">
        The explorer makes this comparison from the two numbers of one record. The registry records both numbers and
        compares neither.
      </p>
    </div>
  );
}

/** The ledgers and hashes of one attestation, with a statement about its solvency claim when the page has one. */
export function AttestationFields(input: { attestation: StoredAttestation; prefix: string; claim?: ReactNode }) {
  const { attestation, prefix } = input;
  return (
    <>
      <dl className="fields">
        <dt>Snapshot ledger of the liabilities</dt>
        <dd className="mono">
          <Identifier name={`${prefix}.snapshot_ledger`} value={attestation.snapshotLedger} />
        </dd>
        <dt>Ledger of the reserve read</dt>
        <dd className="mono">
          <Identifier name={`${prefix}.attested_ledger`} value={attestation.attestedLedger} />
        </dd>
        {input.claim === undefined ? null : (
          <>
            <dt>Solvency claim</dt>
            <dd>{input.claim}</dd>
          </>
        )}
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
      <dl className="fields">
        <dt>Reserves observed</dt>
        <dd>
          <Quantity
            name={`${prefix}.observed_sum`}
            value={observation.observedSum}
            className={observation.belowAttested ? "figure low" : "figure"}
          />
        </dd>
        <dt>Observed at ledger</dt>
        <dd className="mono">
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

/** The tabs between the record pages of one asset. */
export function AssetNav(input: { assetKey: AssetKey; current: AssetTab; counts?: EntryCounts | undefined }) {
  return (
    <nav className="tabs" aria-label="Records of this asset">
      {assetTabs(input.assetKey, input.counts).map((entry) => (
        <a key={entry.tab} href={entry.href} aria-current={entry.tab === input.current ? "page" : undefined}>
          {entry.label}
          {entry.count === undefined ? null : <span className="tab-count">{entry.count.toString()}</span>}
        </a>
      ))}
    </nav>
  );
}

/** The head of a record page: the path to it, its title, and the asset and registry that it belongs to. */
export function RecordHead(input: { title: string; assetKey: AssetKey; network: string; readLedger?: number | undefined }) {
  const { assetKey } = input;
  return (
    <div className="page-head">
      <p className="crumbs">
        <span>Registry</span>
        <IdPill value={assetKey.registry} />
        <Icon name="next" />
        <span>Asset</span>
        <a href={assetPath(assetKey)}>
          <IdPill value={assetKey.asset} />
        </a>
      </p>
      <div className="title-row">
        <h1>{input.title}</h1>
        <a className="subject" href={assetPath(assetKey)}>
          <code>{assetKey.asset}</code>
        </a>
      </div>
      <p className="muted">
        At registry <code>{assetKey.registry}</code> on {input.network}.
        {input.readLedger === undefined ? null : ` Read at ledger ${input.readLedger}.`}
      </p>
    </div>
  );
}

/** The column names of each entry table. A narrow screen shows each name beside its cell. */
const ATTESTATION_COLUMNS = {
  id: "ID",
  snapshot: "Snapshot ledger",
  reserveRead: "Reserve read ledger",
  liabilities: "Total liabilities",
  reserveSum: "Reserve sum",
  comparison: "Comparison",
} as const;

const OBSERVATION_COLUMNS = {
  id: "ID",
  observed: "Observed ledger",
  reserves: "Reserves observed",
  baseline: "Baseline attestation",
  below: "Below baseline",
} as const;

/**
 * A table of attestation entries. The list page and the asset summary use it,
 * each with its own field prefix, so a program can tell the two apart.
 */
export function AttestationTable(input: { assetKey: AssetKey; prefix: string; entries: readonly StoredAttestation[] }) {
  const { assetKey, prefix } = input;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">{ATTESTATION_COLUMNS.id}</th>
            <th scope="col">{ATTESTATION_COLUMNS.snapshot}</th>
            <th scope="col">{ATTESTATION_COLUMNS.reserveRead}</th>
            <th scope="col" className="number">{ATTESTATION_COLUMNS.liabilities}</th>
            <th scope="col" className="number">{ATTESTATION_COLUMNS.reserveSum}</th>
            <th scope="col">{ATTESTATION_COLUMNS.comparison}</th>
          </tr>
        </thead>
        <tbody>
          {input.entries.map((entry) => (
            <tr key={entry.attestationId.toString()}>
              <td data-label={ATTESTATION_COLUMNS.id}>
                <a className="pill mono" href={attestationPath(assetKey, entry.attestationId)}>
                  <Identifier name={`${prefix}.attestation_id`} value={entry.attestationId} />
                </a>
              </td>
              <td data-label={ATTESTATION_COLUMNS.snapshot}>
                <LedgerPill>
                  <Identifier name={`${prefix}.snapshot_ledger`} value={entry.snapshotLedger} />
                </LedgerPill>
              </td>
              <td className="mono" data-label={ATTESTATION_COLUMNS.reserveRead}>
                <Identifier name={`${prefix}.attested_ledger`} value={entry.attestedLedger} />
              </td>
              <td className="number mono" data-label={ATTESTATION_COLUMNS.liabilities}>
                <Quantity name={`${prefix}.total_liabilities`} value={entry.totalLiabilities} />
              </td>
              <td className="number mono" data-label={ATTESTATION_COLUMNS.reserveSum}>
                <Quantity name={`${prefix}.reserve_sum`} value={entry.reserveSum} />
              </td>
              <td data-label={ATTESTATION_COLUMNS.comparison}>
                {entry.reserveSum >= entry.totalLiabilities ? (
                  <span className="state reach">
                    <Icon name="check" />
                    Reserves reach
                  </span>
                ) : (
                  <span className="state short">
                    <Icon name="alert" />
                    Reserves fall short
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A table of reserve observation entries, with the same use as the attestation table. */
export function ObservationTable(input: {
  assetKey: AssetKey;
  prefix: string;
  entries: readonly StoredReserveObservation[];
}) {
  const { assetKey, prefix } = input;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">{OBSERVATION_COLUMNS.id}</th>
            <th scope="col">{OBSERVATION_COLUMNS.observed}</th>
            <th scope="col" className="number">{OBSERVATION_COLUMNS.reserves}</th>
            <th scope="col">{OBSERVATION_COLUMNS.baseline}</th>
            <th scope="col">{OBSERVATION_COLUMNS.below}</th>
          </tr>
        </thead>
        <tbody>
          {input.entries.map((entry) => (
            <tr key={entry.observationId.toString()}>
              <td data-label={OBSERVATION_COLUMNS.id}>
                <a className="pill mono" href={observationPath(assetKey, entry.observationId)}>
                  <Identifier name={`${prefix}.observation_id`} value={entry.observationId} />
                </a>
              </td>
              <td data-label={OBSERVATION_COLUMNS.observed}>
                <LedgerPill>
                  <Identifier name={`${prefix}.observed_ledger`} value={entry.observedLedger} />
                </LedgerPill>
              </td>
              <td className="number mono" data-label={OBSERVATION_COLUMNS.reserves}>
                <Quantity
                  name={`${prefix}.observed_sum`}
                  value={entry.observedSum}
                  className={entry.belowAttested ? "figure low" : "figure"}
                />
              </td>
              <td data-label={OBSERVATION_COLUMNS.baseline}>
                {entry.attestationId === undefined ? (
                  <Field name={`${prefix}.attestation_id`} raw="none">
                    None
                  </Field>
                ) : (
                  <a href={attestationPath(assetKey, entry.attestationId)}>
                    <Identifier name={`${prefix}.attestation_id`} value={entry.attestationId} />
                  </a>
                )}
              </td>
              <td data-label={OBSERVATION_COLUMNS.below}>
                <Field
                  name={`${prefix}.below_attested`}
                  raw={String(entry.belowAttested)}
                  className={entry.belowAttested ? "state low" : "state"}
                >
                  {entry.belowAttested ? "Yes" : "No"}
                </Field>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
