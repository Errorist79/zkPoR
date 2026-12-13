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
import type { Chrome, EntriesView, EntryView } from "../model.js";
import type { AssetKey } from "../paths.js";
import { attestationPath, attestationsPath, observationsPath } from "../paths.js";
import type { IconName } from "./icons.js";
import { Icon } from "./icons.js";
import type { AssetTab } from "./layout.js";
import { Layout } from "./layout.js";
import { CardHead, Identifier, ReadStamp } from "./parts.js";
import {
  AssetNav,
  AttestationFields,
  AttestationTable,
  Coverage,
  ObservationFields,
  ObservationTable,
  RecordHead,
  keyOf,
} from "./records.js";

/** The links to the earlier, the later, and the newest page. */
function Pager(input: { view: EntriesView<unknown>; pathOf: (from?: bigint) => string }) {
  const { from, count, entries } = input.view;
  const size = BigInt(ENTRY_PAGE_SIZE);
  const last = from + BigInt(entries.length) - 1n;
  const earlier = from > 1n ? (from > size ? from - size : 1n) : undefined;
  const later = last < count ? last + 1n : undefined;
  return (
    <nav className="pager" aria-label="Pages of entries">
      {earlier === undefined ? (
        <span className="pager-off">No earlier entries</span>
      ) : (
        <a href={input.pathOf(earlier)}>
          <Icon name="previous" />
          Earlier entries
        </a>
      )}
      {later === undefined ? (
        <span className="pager-off">No later entries</span>
      ) : (
        <a href={input.pathOf(later)}>
          Later entries
          <Icon name="next" />
        </a>
      )}
      <a href={input.pathOf()}>Newest entries</a>
    </nav>
  );
}

/** The frame of one record page of an asset: the layout, the head, and the tabs. */
function RecordFrame(input: {
  title: string;
  heading: string;
  chrome: Chrome;
  view: EntriesView<unknown> | EntryView<unknown>;
  tab: AssetTab;
  children: ReactNode;
}) {
  const { view } = input;
  const assetKey = keyOf(view);
  // A list page and an entry page read the count of their own kind only.
  const counts =
    input.tab === "attestations"
      ? { attestations: view.count }
      : input.tab === "observations"
        ? { observations: view.count }
        : {};
  return (
    <Layout
      title={input.title}
      chrome={input.chrome}
      scope={{ key: assetKey, current: input.tab, counts }}
      status={{ network: view.network, registry: view.registry, ledger: view.ledger }}
    >
      <RecordHead title={input.heading} assetKey={assetKey} network={view.network.name} readLedger={view.ledger} />
      <AssetNav assetKey={assetKey} current={input.tab} counts={counts} />
      {input.children}
    </Layout>
  );
}

/** A list page: the range statement, the table, and the pager. */
function EntriesFrame(input: {
  title: string;
  kind: "attestations" | "observations";
  icon: IconName;
  call: string;
  countCall: string;
  chrome: Chrome;
  view: EntriesView<unknown>;
  pathOf: (from?: bigint) => string;
  children: ReactNode;
}) {
  const { view } = input;
  const last = view.from + BigInt(view.entries.length) - 1n;
  return (
    <RecordFrame title={`${input.title} of ${view.asset}`} heading={input.title} chrome={input.chrome} view={view} tab={input.kind}>
      <section id={SECTION_IDS.entries} className="card">
        {view.entries.length === 0 ? (
          <>
            <CardHead
              icon={input.icon}
              title={
                <>
                  Stored entries: <Identifier name="page.count" value={view.count} />
                </>
              }
              source={<ReadStamp ledger={view.ledger} call={input.countCall} />}
            />
            <p className="empty">The registry holds no entry of this kind for this asset.</p>
          </>
        ) : (
          <>
            <CardHead
              icon={input.icon}
              title={
                <>
                  IDs <Identifier name="page.from" value={view.from} /> to <Identifier name="page.to" value={last} /> of{" "}
                  <Identifier name="page.count" value={view.count} />
                </>
              }
              source={<ReadStamp ledger={view.ledger} call={input.call} />}
            />
            {input.children}
            <Pager view={view} pathOf={input.pathOf} />
          </>
        )}
      </section>
    </RecordFrame>
  );
}

export function AttestationsPage(input: { view: EntriesView<StoredAttestation>; chrome: Chrome }) {
  const { view } = input;
  const assetKey = keyOf(view);
  return (
    <EntriesFrame
      title="Attestation entries"
      kind="attestations"
      icon="attestation"
      call="get_attestation"
      countCall="attestation_count"
      chrome={input.chrome}
      view={view}
      pathOf={(from) => attestationsPath(assetKey, from)}
    >
      <AttestationTable assetKey={assetKey} prefix="attestation" entries={view.entries} />
    </EntriesFrame>
  );
}

export function ObservationsPage(input: { view: EntriesView<StoredReserveObservation>; chrome: Chrome }) {
  const { view } = input;
  const assetKey = keyOf(view);
  return (
    <EntriesFrame
      title="Reserve observation entries"
      kind="observations"
      icon="observation"
      call="get_observation"
      countCall="observation_status"
      chrome={input.chrome}
      view={view}
      pathOf={(from) => observationsPath(assetKey, from)}
    >
      <ObservationTable assetKey={assetKey} prefix="observation" entries={view.entries} />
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

export function AttestationEntryPage(input: { view: EntryView<StoredAttestation>; chrome: Chrome }) {
  const { view } = input;
  const assetKey = keyOf(view);
  const id = view.value.attestationId;
  return (
    <RecordFrame title={`Attestation ${id} of ${view.asset}`} heading={`Attestation ${id}`} chrome={input.chrome} view={view} tab="attestations">
      <section id={SECTION_IDS.entry} className="card">
        <CardHead
          icon="coverage"
          title={
            <>
              Attestation <Identifier name="attestation.attestation_id" value={id} /> of{" "}
              <Identifier name="attestation_count" value={view.count} />
            </>
          }
          source={<ReadStamp ledger={view.ledger} call="get_attestation" />}
        />
        <Coverage attestation={view.value} prefix="attestation" />
        <AttestationFields
          attestation={view.value}
          prefix="attestation"
          claim={<EntryWindow view={view} assetKey={assetKey} />}
        />
      </section>
    </RecordFrame>
  );
}

export function ObservationEntryPage(input: { view: EntryView<StoredReserveObservation>; chrome: Chrome }) {
  const { view } = input;
  const assetKey = keyOf(view);
  const id = view.value.observationId;
  return (
    <RecordFrame title={`Observation ${id} of ${view.asset}`} heading={`Observation ${id}`} chrome={input.chrome} view={view} tab="observations">
      <section id={SECTION_IDS.entry} className="card narrow">
        <CardHead
          icon="observation"
          title={
            <>
              Observation <Identifier name="observation.observation_id" value={id} /> of{" "}
              <Identifier name="observation_count" value={view.count} />
            </>
          }
          source={<ReadStamp ledger={view.ledger} call="get_observation" />}
        />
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
    </RecordFrame>
  );
}
