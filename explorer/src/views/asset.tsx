/**
 * The page of one asset at one registry.
 *
 * Every chain value carries its getter and the ledger of the read. A record
 * also carries its own ledgers, so a reader sees how old each record is at the
 * ledger of the read.
 */

import { ATTESTATION_MAX_AGE_LEDGERS, groupedDigits, solvencyLapsed } from "@zkpor/sdk";
import type { StoredAttestation, StoredReserveObservation } from "@zkpor/sdk";
import type { ReactNode } from "react";
import { SECTION_IDS } from "../constants.js";
import type { AssetView, Chrome, NamedRead, NetworkIdentity, RegistryIdentity } from "../model.js";
import type { AssetKey } from "../paths.js";
import { attestationPath, attestationsPath, observationsPath } from "../paths.js";
import type { RecordBar } from "./charts.js";
import { RecordChart, SegmentBar, WindowBar } from "./charts.js";
import { DisputeLookupForm, NoListNote } from "./dispute.js";
import { Icon } from "./icons.js";
import { Layout } from "./layout.js";
import { CardHead, Chip, Field, Hash, Identifier, LedgerPill, NoValue, ReadStamp } from "./parts.js";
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

/** The latest ledger of every read of the page. */
function pageLedger(view: AssetView): number {
  const reads: (NamedRead<unknown> | undefined)[] = [
    view.attestations.count,
    view.attestations.latest,
    view.observations.status,
    view.observations.latest,
    view.observations.firstLow,
    view.recent.attestations,
    view.recent.observations,
  ];
  return reads.reduce(
    (latest, read) => (read !== undefined && read.kind !== "unavailable" ? Math.max(latest, read.ledger) : latest),
    view.entry.ledger,
  );
}

/** A link styled as a full-width button at the foot of a card. */
function MoreLink(input: { href: string; label: string }) {
  return (
    <a className="more" href={input.href}>
      <Icon name="list" />
      {input.label}
    </a>
  );
}

function AttestationSection(input: { view: AssetView }) {
  const { count, latest } = input.view.attestations;
  return (
    <section id={SECTION_IDS.attestation} className="card">
      <CardHead
        icon="coverage"
        title="Latest accepted attestation"
        source={count.kind === "available" ? <ReadStamp ledger={count.ledger} call="attestation_count" /> : undefined}
      />
      {count.kind !== "available" ? (
        <NoValue read={count} />
      ) : count.value === 0n ? (
        <p className="empty">
          The registry holds no attestation for this asset. Stored attestations:{" "}
          <Identifier name="attestation_count" value={count.value} />
        </p>
      ) : latest === undefined || latest.kind !== "available" ? (
        <>
          <p>
            Stored attestations: <Identifier name="attestation_count" value={count.value} />
          </p>
          {latest === undefined ? null : <NoValue read={latest} />}
        </>
      ) : (
        <>
          <p className="lead">
            <a href={attestationPath(keyOf(input.view), latest.value.attestationId)}>
              Attestation <Identifier name="latest_attestation.attestation_id" value={latest.value.attestationId} />
            </a>{" "}
            of <Identifier name="attestation_count" value={count.value} />{" "}
            <ReadStamp ledger={latest.ledger} call="get_attestation" />
          </p>
          <Coverage attestation={latest.value} prefix="latest_attestation" />
          <AttestationFields attestation={latest.value} prefix="latest_attestation" />
        </>
      )}
    </section>
  );
}

/** What the claim of the latest attestation is at the ledger of the read. */
interface Claim {
  readonly state: "Current" | "Lapsed" | "Not current";
  /** The reason of the state, in a few words. */
  readonly chip: string;
  readonly statement: string;
  /** The used share of the age window, from 0 to 1. */
  readonly used: number;
}

/**
 * Whether the solvency claim of the latest attestation stands at the ledger of the read.
 *
 * A reserve change empties the attestation slot of the entry, because the
 * stored attestation says nothing about the new reserve set. The claim then
 * stops, whatever its age.
 */
function claimOf(attestation: StoredAttestation, readLedger: number, slotEmpty: boolean): Claim {
  const lastLedger = attestation.snapshotLedger + ATTESTATION_MAX_AGE_LEDGERS;
  const used = Math.min(1, Math.max(0, (readLedger - attestation.snapshotLedger) / ATTESTATION_MAX_AGE_LEDGERS));
  if (slotEmpty) {
    return {
      state: "Not current",
      chip: "reserve set changed",
      statement:
        "Not current. The authority changed the reserve set after this attestation, so the entry of the asset holds no attestation.",
      used,
    };
  }
  if (solvencyLapsed(attestation.snapshotLedger, readLedger)) {
    return {
      state: "Lapsed",
      chip: "after the age window",
      statement: `Lapsed. The age window ended at ledger ${lastLedger}. The record still states the reserves and liabilities at its own ledgers.`,
      used,
    };
  }
  return { state: "Current", chip: "inside the age window", statement: `Current through ledger ${lastLedger}.`, used };
}

function ClaimSection(input: { view: AssetView; readLedger: number }) {
  const { latest } = input.view.attestations;
  const attestation = latest?.kind === "available" ? latest.value : undefined;
  if (attestation === undefined) {
    return (
      <section id={SECTION_IDS.claim} className="card">
        <CardHead icon="clock" title="Solvency claim" />
        <p className="muted">The page read no attestation, so it states no claim.</p>
      </section>
    );
  }
  const claim = claimOf(attestation, input.readLedger, input.view.entry.value.attestation === undefined);
  const lastLedger = attestation.snapshotLedger + ATTESTATION_MAX_AGE_LEDGERS;
  const distance = Math.abs(lastLedger - input.readLedger);
  return (
    <section id={SECTION_IDS.claim} className="card">
      <CardHead icon="clock" title="Solvency claim" source={`age window of attestation ${attestation.attestationId}`} />
      <p className="state-line">
        <span className="state-word">{claim.state}</span>
        <Chip tone={claim.state === "Current" ? "reach" : "neutral"}>{claim.chip}</Chip>
      </p>
      <WindowBar used={claim.used} tone={claim.state === "Current" ? "open" : "closed"} />
      <dl className="kv">
        <dt>Window</dt>
        <dd className="mono">
          L {attestation.snapshotLedger} to {lastLedger}
        </dd>
        {claim.state === "Not current" ? null : (
          <>
            <dt>{claim.state === "Lapsed" ? "Ledgers since the end" : "Ledgers left"}</dt>
            <dd className="mono">{groupedDigits(BigInt(distance))}</dd>
          </>
        )}
      </dl>
      <p className="note">{claim.statement}</p>
    </section>
  );
}

function ObservationCard(input: {
  assetKey: AssetKey;
  title: string;
  prefix: string;
  read: NamedRead<StoredReserveObservation> | undefined;
  none: string;
  currentReserveSetHash: bigint;
}) {
  const { read } = input;
  return (
    <article className="inner">
      <h3>{input.title}</h3>
      {read === undefined ? (
        <p className="muted">{input.none}</p>
      ) : read.kind === "available" ? (
        <ObservationFields
          assetKey={input.assetKey}
          prefix={input.prefix}
          observation={read.value}
          ledger={read.ledger}
          currentReserveSetHash={input.currentReserveSetHash}
        />
      ) : (
        <NoValue read={read} />
      )}
    </article>
  );
}

function ObservationsSection(input: { view: AssetView }) {
  const { status, latest, firstLow } = input.view.observations;
  const reserveSetHash = input.view.entry.value.reserveSetHash;
  return (
    <section id={SECTION_IDS.observations} className="card">
      <CardHead
        icon="observation"
        title="Reserve observations"
        source={status.kind === "available" ? <ReadStamp ledger={status.ledger} call="observation_status" /> : undefined}
      />
      <p className="note">
        Any account can record an observation. The registry reads the reserve balances in that transaction. An
        observation below the attested reserves does not establish insolvency.
      </p>
      {status.kind !== "available" ? (
        <NoValue read={status} />
      ) : (
        <>
          <div className="pair">
            <ObservationCard
              assetKey={keyOf(input.view)}
              title="Latest observation"
              prefix="latest_observation"
              read={latest}
              none="The registry holds no observation for this asset."
              currentReserveSetHash={reserveSetHash}
            />
            <ObservationCard
              assetKey={keyOf(input.view)}
              title="First low observation"
              prefix="first_low_observation"
              read={firstLow}
              none="No observation fell below its baseline."
              currentReserveSetHash={reserveSetHash}
            />
          </div>
          <p className="note">
            The first low marker stays set after every later observation, attestation, and reserve change.
          </p>
        </>
      )}
    </section>
  );
}

/** The bars of the chart: the newest attestations and observations, in ledger order. */
function barsOf(view: AssetView): RecordBar[] {
  const attestations = view.recent.attestations?.kind === "available" ? view.recent.attestations.value : [];
  const observations = view.recent.observations?.kind === "available" ? view.recent.observations.value : [];
  const bars: RecordBar[] = [
    ...attestations.map((entry) => ({
      kind: "attestation" as const,
      id: entry.attestationId,
      ledger: entry.attestedLedger,
      value: entry.reserveSum,
      low: false,
    })),
    ...observations.map((entry) => ({
      kind: "observation" as const,
      id: entry.observationId,
      ledger: entry.observedLedger,
      value: entry.observedSum,
      low: entry.belowAttested,
    })),
  ];
  return bars.sort((left, right) => left.ledger - right.ledger);
}

function ChartSection(input: { view: AssetView }) {
  const bars = barsOf(input.view);
  const latest = input.view.attestations.latest;
  const liabilities =
    latest?.kind === "available" ? { id: latest.value.attestationId, value: latest.value.totalLiabilities } : undefined;
  return (
    <section id={SECTION_IDS.chart} className="card">
      <CardHead icon="chart" title="Reserves of the newest records" source="ledger order, scale from zero" />
      {bars.length === 0 ? (
        <p className="muted">The registry holds no attestation and no observation for this asset.</p>
      ) : (
        <>
          <RecordChart bars={bars} liabilities={liabilities} />
          <p className="legend">
            <span>
              <i className="swatch attestation" />A: reserve sum of an attestation
            </span>
            <span>
              <i className="swatch observation" />O: reserve observation
            </span>
            <span>
              <i className="swatch low" />
              Observation below its baseline
            </span>
          </p>
        </>
      )}
    </section>
  );
}

/** The distance of a record ledger from the ledger of the read, in words. */
function ledgersBefore(distance: number): string {
  if (distance === 0) {
    return "at the ledger of the read";
  }
  return `${groupedDigits(BigInt(distance))} ${distance === 1 ? "ledger" : "ledgers"} before the read`;
}

/** One point of the ledger line. */
interface LedgerPoint {
  readonly ledger: number;
  readonly label: string;
  readonly kind: "record" | "low" | "read";
}

/**
 * The record ledgers in order, up to the ledger of the read.
 *
 * Each point states how many ledgers before the read it lies. An earlier
 * observation therefore cannot appear current.
 */
function LedgerLine(input: { view: AssetView; readLedger: number }) {
  const { attestations, observations } = input.view;
  const points: LedgerPoint[] = [];
  if (attestations.latest?.kind === "available") {
    const { attestationId, snapshotLedger, attestedLedger } = attestations.latest.value;
    points.push({ ledger: snapshotLedger, label: `Snapshot of the liabilities, attestation ${attestationId}`, kind: "record" });
    points.push({ ledger: attestedLedger, label: `Reserve read of attestation ${attestationId}`, kind: "record" });
  }
  if (observations.firstLow?.kind === "available" && observations.firstLow !== observations.latest) {
    const { observationId, observedLedger } = observations.firstLow.value;
    points.push({ ledger: observedLedger, label: `First low observation ${observationId}`, kind: "low" });
  }
  if (observations.latest?.kind === "available") {
    const { observationId, observedLedger, belowAttested } = observations.latest.value;
    points.push({
      ledger: observedLedger,
      label: `Latest observation ${observationId}`,
      kind: belowAttested ? "low" : "record",
    });
  }
  points.sort((left, right) => left.ledger - right.ledger);
  points.push({ ledger: input.readLedger, label: "This page read the registry", kind: "read" });
  return (
    <section id={SECTION_IDS.ledgerLine} className="card">
      <CardHead icon="ledger" title="Ledger line" source="oldest first" />
      <ol className="ledger-line">
        {points.map((point) => (
          <li key={`${point.kind}-${point.label}`} className={point.kind}>
            <LedgerPill>L {point.ledger}</LedgerPill>
            <span className="point">
              <span className="point-label">{point.label}</span>
              {point.kind === "read" ? null : <span className="age">{ledgersBefore(input.readLedger - point.ledger)}</span>}
            </span>
            {point.kind === "read" ? <Chip tone="accent">now</Chip> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The newest entries of one kind as a table, or the statement that they did not read. */
function RecentSection<T>(input: {
  id: string;
  title: string;
  icon: "attestation" | "observation";
  call: string;
  read: NamedRead<readonly T[]> | undefined;
  table: (entries: readonly T[]) => ReactNode;
  more: { href: string; label: string };
}) {
  const { read } = input;
  if (read === undefined) {
    return null;
  }
  return (
    <section id={input.id} className="card">
      <CardHead
        icon={input.icon}
        title={input.title}
        source={read.kind === "available" ? <ReadStamp ledger={read.ledger} call={input.call} /> : undefined}
      />
      {read.kind === "available" ? input.table([...read.value].reverse()) : <NoValue read={read} />}
      <MoreLink href={input.more.href} label={input.more.label} />
    </section>
  );
}

function RegistrationSection(input: { view: AssetView }) {
  const { value: record, ledger } = input.view.entry;
  return (
    <section id={SECTION_IDS.registration} className="card">
      <CardHead icon="registration" title="Registration" source={<ReadStamp ledger={ledger} call="entry" />} />
      <dl className="fields">
        <dt>Authority</dt>
        <dd>
          <Field name="entry.authority" raw={record.authority}>
            <code>{record.authority}</code>
          </Field>
        </dd>
        <dt>Tier</dt>
        <dd>
          <Field name="entry.tier" raw={record.tier}>
            {record.tier === "ClassicIssuer"
              ? "Classic issuer. The registry checked that the authority issues this classic asset."
              : "Contract administrator. The token names the authority as its administrator. This does not prove the origin of the token."}
          </Field>
        </dd>
        <dt>Reserve addresses</dt>
        <dd>
          <ul className="plain">
            {record.reserves.map((reserve) => (
              <li key={reserve}>
                <Field name="entry.reserve" raw={reserve}>
                  <code>{reserve}</code>
                </Field>
              </li>
            ))}
          </ul>
        </dd>
        <dt>Reserve set hash</dt>
        <dd>
          <Hash name="entry.reserve_set_hash" value={record.reserveSetHash} />
        </dd>
      </dl>
    </section>
  );
}

export function NetworkSection(input: { network: NetworkIdentity }) {
  const { network } = input;
  return (
    <section id={SECTION_IDS.network} className="card">
      <CardHead
        icon="network"
        title="Network"
        source={
          <span className="stamp">
            RPC <code>getNetwork</code>
          </span>
        }
      />
      <dl className="fields compact">
        <dt>Name</dt>
        <dd>{network.name}</dd>
        <dt>Passphrase</dt>
        <dd>
          <code>{network.passphrase}</code>
        </dd>
        <dt>Network ID</dt>
        <dd>
          <Field name="network.network_id" raw={network.networkId} className="hash">
            {network.networkId}
          </Field>
          <span className="note block">The SHA-256 hash of the passphrase</span>
        </dd>
        <dt>Protocol version</dt>
        <dd className="mono">{network.protocolVersion}</dd>
      </dl>
      <p className="note">The explorer stops when the endpoint serves a network other than its configured network.</p>
    </section>
  );
}

export function RegistrySection(input: { registry: RegistryIdentity }) {
  const { generation, position, generations } = input.registry;
  return (
    <section id={SECTION_IDS.registry} className="card">
      <CardHead icon="registry" title="Registry contract" source={<span className="stamp">deployments file</span>} />
      <dl className="fields compact">
        <dt>Contract ID</dt>
        <dd>
          <code>{generation.registry}</code>
        </dd>
        <dt>Generation</dt>
        <dd>
          {position} of {generations} on {generation.network}
          {position === generations ? ", the newest" : ""}
        </dd>
        <dt>WASM SHA-256</dt>
        <dd>
          <code className="hash">{generation.registryWasmSha256}</code>
        </dd>
        <dt>Proof verifier</dt>
        <dd>
          <code>{generation.verifier}</code>
        </dd>
      </dl>
    </section>
  );
}

function DisputeCard(input: { assetKey: AssetKey }) {
  return (
    <section className="card">
      <CardHead icon="dispute" title="Dispute lookup" source="exact key only" />
      <DisputeLookupForm assetKey={input.assetKey} />
      <NoListNote />
    </section>
  );
}

export function AssetPage(input: { view: AssetView; chrome: Chrome }) {
  const { view } = input;
  const key = keyOf(view);
  const readLedger = pageLedger(view);
  const { count } = view.attestations;
  const { status } = view.observations;
  const counts = {
    attestations: count.kind === "available" ? count.value : undefined,
    observations: status.kind === "available" ? status.value.observationCount : undefined,
  };
  return (
    <Layout
      title={`Asset ${view.asset}`}
      chrome={input.chrome}
      scope={{ key, current: "asset", counts }}
      status={{ network: view.network, registry: view.registry, ledger: readLedger }}
    >
      <RecordHead title="Asset record" assetKey={key} network={view.network.name} readLedger={readLedger} />
      <AssetNav assetKey={key} current="asset" counts={counts} />
      <div className="row lead">
        <AttestationSection view={view} />
        <div className="stack">
          <ClaimSection view={view} readLedger={readLedger} />
          <ObservationMix view={view} />
        </div>
      </div>
      <div className="row split">
        <ChartSection view={view} />
        <LedgerLine view={view} readLedger={readLedger} />
      </div>
      <ObservationsSection view={view} />
      <RecentSection
        id={SECTION_IDS.recentAttestations}
        title="Newest attestations"
        icon="attestation"
        call="get_attestation"
        read={view.recent.attestations}
        table={(entries) => <AttestationTable assetKey={key} prefix="recent_attestation" entries={entries} />}
        more={{ href: attestationsPath(key), label: "All attestation entries" }}
      />
      <RecentSection
        id={SECTION_IDS.recentObservations}
        title="Newest reserve observations"
        icon="observation"
        call="get_observation"
        read={view.recent.observations}
        table={(entries) => <ObservationTable assetKey={key} prefix="recent_observation" entries={entries} />}
        more={{ href: observationsPath(key), label: "All observation entries" }}
      />
      <div className="row halves">
        <RegistrationSection view={view} />
        <DisputeCard assetKey={key} />
      </div>
      <div className="row halves">
        <NetworkSection network={view.network} />
        <RegistrySection registry={view.registry} />
      </div>
    </Layout>
  );
}

/**
 * The observation count and the share of the newest observations below their
 * baseline. The bar covers only the newest entries, and its legend says so.
 */
function ObservationMix(input: { view: AssetView }) {
  const { status } = input.view.observations;
  const recent = input.view.recent.observations;
  const shown = recent?.kind === "available" ? recent.value : [];
  const low = shown.filter((observation) => observation.belowAttested).length;
  return (
    <section className="card">
      <CardHead
        icon="observation"
        title="Observation count"
        source={status.kind === "available" ? <ReadStamp ledger={status.ledger} call="observation_status" /> : undefined}
      />
      {status.kind !== "available" ? (
        <NoValue read={status} />
      ) : (
        <>
          <p className="state-line">
            <span className="state-word">
              <Identifier name="observation_count" value={status.value.observationCount} />
            </span>
            <span className="muted">stored observations</span>
          </p>
          {shown.length === 0 ? null : (
            <>
              <SegmentBar
                label={`${low} of the ${shown.length} newest observations are below their baseline`}
                segments={[
                  { count: shown.length - low, className: "segment-observation" },
                  { count: low, className: "segment-low" },
                ]}
              />
              <dl className="kv">
                <dt>
                  <i className="swatch observation" />
                  At or above the baseline
                </dt>
                <dd className="mono">{shown.length - low}</dd>
                <dt>
                  <i className="swatch low" />
                  Below the baseline
                </dt>
                <dd className="mono">{low}</dd>
              </dl>
              <p className="note">Counted over the {shown.length} newest observations.</p>
            </>
          )}
        </>
      )}
    </section>
  );
}
