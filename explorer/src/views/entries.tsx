/**
 * The pages that list stored entries, and the pages of one entry.
 *
 * A list shows one page of identifiers in ascending order. Its address names
 * the first identifier, so the address of a full page shows the same entries
 * for as long as the registry keeps them.
 */

import type { ReactNode } from "react";
import { ATTESTATION_MAX_AGE_LEDGERS, solvencyLapsed } from "@zkpor/sdk";
import type { StoredAttestation, StoredReserveObservation } from "@zkpor/sdk";
import { ENTRY_PAGE_SIZE, SECTION_IDS } from "../constants.js";
import type { EntriesView, EntryView } from "../model.js";
import type { AssetKey } from "../paths.js";
import { attestationPath, attestationsPath, observationPath, observationsPath } from "../paths.js";
import { Layout } from "./layout.js";
import { Field, Identifier, Quantity, ReadStamp } from "./parts.js";
import { AssetNav, AttestationFields, Coverage, ObservationFields, RecordHead, keyOf } from "./records.js";

/** The links to the earlier, the later, and the newest page. */
function Pager(input: { view: EntriesView<unknown>; pathOf: (from?: bigint) => string }) {
  const { from, count, entries } = input.view;
  const size = BigInt(ENTRY_PAGE_SIZE);
  const last = from + BigInt(entries.length) - 1n;
  const earlier = from > 1n ? (from > size ? from - size : 1n) : undefined;
  const later = last < count ? last + 1n : undefined;
  return (
    <nav className="pager" aria-label="Pages of entries">
      {earlier === undefined ? <span className="muted">No earlier entries</span> : <a href={input.pathOf(earlier)}>Earlier entries</a>}
      {later === undefined ? <span className="muted">No later entries</span> : <a href={input.pathOf(later)}>Later entries</a>}
      <a href={input.pathOf()}>Newest entries</a>
    </nav>
  );
}

/** The frame of a list page: the head, the range statement, the table, and the pager. */
function EntriesFrame(input: {
  title: string;
  kind: "attestations" | "observations";
  call: string;
  countCall: string;
  view: EntriesView<unknown>;
  pathOf: (from?: bigint) => string;
  children: ReactNode;
}) {
  const { view } = input;
  const assetKey = keyOf(view);
  const last = view.from + BigInt(view.entries.length) - 1n;
  return (
    <Layout title={`${input.title} of ${view.asset}`} network={view.network.name}>
      <RecordHead title={input.title} assetKey={assetKey} network={view.network.name} readLedger={view.ledger} />
      <AssetNav assetKey={assetKey} current={input.kind} />
      <section id={SECTION_IDS.entries}>
        {view.entries.length === 0 ? (
          <>
            <header className="section-head">
              <h2>
                Stored entries: <Identifier name="page.count" value={view.count} />
              </h2>
              <ReadStamp ledger={view.ledger} call={input.countCall} />
            </header>
            <p>The registry holds no entry of this kind for this asset</p>
          </>
        ) : (
          <>
            <header className="section-head">
              <h2>
                IDs <Identifier name="page.from" value={view.from} /> to <Identifier name="page.to" value={last} /> of{" "}
                <Identifier name="page.count" value={view.count} />
              </h2>
              <ReadStamp ledger={view.ledger} call={input.call} />
            </header>
            <div className="table-scroll">{input.children}</div>
            <Pager view={view} pathOf={input.pathOf} />
          </>
        )}
      </section>
    </Layout>
  );
}

export function AttestationsPage(input: { view: EntriesView<StoredAttestation> }) {
  const { view } = input;
  const assetKey = keyOf(view);
  return (
    <EntriesFrame
      title="Attestation entries"
      kind="attestations"
      call="get_attestation"
      countCall="attestation_count"
      view={view}
      pathOf={(from) => attestationsPath(assetKey, from)}
    >
      <table>
        <thead>
          <tr>
            <th scope="col">ID</th>
            <th scope="col">Snapshot ledger</th>
            <th scope="col">Reserve read ledger</th>
            <th scope="col" className="number">Total liabilities</th>
            <th scope="col" className="number">Reserve sum</th>
            <th scope="col">Comparison</th>
          </tr>
        </thead>
        <tbody>
          {view.entries.map((entry) => (
            <tr key={entry.attestationId.toString()}>
              <td>
                <a href={attestationPath(assetKey, entry.attestationId)}>
                  <Identifier name="attestation.attestation_id" value={entry.attestationId} />
                </a>
              </td>
              <td>
                <Identifier name="attestation.snapshot_ledger" value={entry.snapshotLedger} />
              </td>
              <td>
                <Identifier name="attestation.attested_ledger" value={entry.attestedLedger} />
              </td>
              <td className="number">
                <Quantity name="attestation.total_liabilities" value={entry.totalLiabilities} />
              </td>
              <td className="number">
                <Quantity name="attestation.reserve_sum" value={entry.reserveSum} />
              </td>
              <td>
                {entry.reserveSum >= entry.totalLiabilities ? (
                  <span className="reach">Reserves reach</span>
                ) : (
                  <span className="short">Reserves fall short</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </EntriesFrame>
  );
}

export function ObservationsPage(input: { view: EntriesView<StoredReserveObservation> }) {
  const { view } = input;
  const assetKey = keyOf(view);
  return (
    <EntriesFrame
      title="Reserve observation entries"
      kind="observations"
      call="get_observation"
      countCall="observation_status"
      view={view}
      pathOf={(from) => observationsPath(assetKey, from)}
    >
      <table>
        <thead>
          <tr>
            <th scope="col">ID</th>
            <th scope="col">Observed ledger</th>
            <th scope="col" className="number">Reserves observed</th>
            <th scope="col">Baseline attestation</th>
            <th scope="col">Below baseline</th>
          </tr>
        </thead>
        <tbody>
          {view.entries.map((entry) => (
            <tr key={entry.observationId.toString()}>
              <td>
                <a href={observationPath(assetKey, entry.observationId)}>
                  <Identifier name="observation.observation_id" value={entry.observationId} />
                </a>
              </td>
              <td>
                <Identifier name="observation.observed_ledger" value={entry.observedLedger} />
              </td>
              <td className="number">
                <Quantity name="observation.observed_sum" value={entry.observedSum} />
              </td>
              <td>
                {entry.attestationId === undefined ? (
                  <Field name="observation.attestation_id" raw="none">
                    None
                  </Field>
                ) : (
                  <a href={attestationPath(assetKey, entry.attestationId)}>
                    <Identifier name="observation.attestation_id" value={entry.attestationId} />
                  </a>
                )}
              </td>
              <td>
                <Field
                  name="observation.below_attested"
                  raw={String(entry.belowAttested)}
                  className={entry.belowAttested ? "low" : undefined}
                >
                  {entry.belowAttested ? "Yes" : "No"}
                </Field>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </EntriesFrame>
  );
}

/**
 * The age window of one attestation at the ledger of the read.
 *
 * An entry page reads no asset entry, so it does not state whether the entry
 * still holds this attestation. It states the window and the position of the
 * read ledger, and it names a later attestation when one exists.
 */
function EntryWindow(input: { view: EntryView<StoredAttestation>; assetKey: AssetKey }) {
  const { value, count, ledger } = input.view;
  const lastLedger = value.snapshotLedger + ATTESTATION_MAX_AGE_LEDGERS;
  return (
    <span>
      The age window runs through ledger {lastLedger}.{" "}
      {solvencyLapsed(value.snapshotLedger, ledger)
        ? `The read at ledger ${ledger} is after the window.`
        : `The read at ledger ${ledger} is inside the window.`}{" "}
      {value.attestationId < count ? (
        <>
          A later attestation exists:{" "}
          <a href={attestationPath(input.assetKey, count)}>attestation {count.toString()}</a>.
        </>
      ) : (
        "The asset page states whether the current entry still holds this attestation."
      )}
    </span>
  );
}

export function AttestationEntryPage(input: { view: EntryView<StoredAttestation> }) {
  const { view } = input;
  const assetKey = keyOf(view);
  const id = view.value.attestationId;
  return (
    <Layout title={`Attestation ${id} of ${view.asset}`} network={view.network.name}>
      <RecordHead title={`Attestation ${id}`} assetKey={assetKey} network={view.network.name} readLedger={view.ledger} />
      <AssetNav assetKey={assetKey} current="attestations" />
      <section id={SECTION_IDS.entry} className="moment">
        <header className="section-head">
          <h2>
            Attestation <Identifier name="attestation.attestation_id" value={id} /> of{" "}
            <Identifier name="attestation_count" value={view.count} />
          </h2>
          <ReadStamp ledger={view.ledger} call="get_attestation" />
        </header>
        <Coverage attestation={view.value} prefix="attestation" />
        <AttestationFields
          attestation={view.value}
          prefix="attestation"
          claim={<EntryWindow view={view} assetKey={assetKey} />}
        />
      </section>
    </Layout>
  );
}

export function ObservationEntryPage(input: { view: EntryView<StoredReserveObservation> }) {
  const { view } = input;
  const assetKey = keyOf(view);
  const id = view.value.observationId;
  return (
    <Layout title={`Observation ${id} of ${view.asset}`} network={view.network.name}>
      <RecordHead title={`Observation ${id}`} assetKey={assetKey} network={view.network.name} readLedger={view.ledger} />
      <AssetNav assetKey={assetKey} current="observations" />
      <section id={SECTION_IDS.entry}>
        <header className="section-head">
          <h2>
            Observation <Identifier name="observation.observation_id" value={id} /> of{" "}
            <Identifier name="observation_count" value={view.count} />
          </h2>
          <ReadStamp ledger={view.ledger} call="get_observation" />
        </header>
        <ObservationFields
          assetKey={assetKey}
          prefix="observation"
          observation={view.value}
          ledger={view.ledger}
          lead={false}
        />
        <p className="note">
          An observation below its baseline does not establish insolvency. The registry read the reserve balances in the
          transaction of the observation.
        </p>
      </section>
    </Layout>
  );
}
