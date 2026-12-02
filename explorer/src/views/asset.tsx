/**
 * The page of one asset at one registry.
 *
 * Every chain value carries its getter and the ledger of the read. A record
 * also carries its own ledgers, so a reader sees how old each record is at the
 * ledger of the read.
 */

import { ATTESTATION_MAX_AGE_LEDGERS, groupedDigits, solvencyLapsed } from "@zkpor/sdk";
import type { StoredAttestation, StoredReserveObservation } from "@zkpor/sdk";
import { SECTION_IDS } from "../constants.js";
import type { AssetView, NamedRead, NetworkIdentity, RegistryIdentity } from "../model.js";
import type { AssetKey } from "../paths.js";
import { attestationPath, attestationsPath, observationsPath } from "../paths.js";
import { Layout } from "./layout.js";
import { Field, Hash, Identifier, NoValue, ReadStamp } from "./parts.js";
import { AssetNav, AttestationFields, Coverage, ObservationFields, RecordHead, keyOf } from "./records.js";

/** The latest ledger of every read of the page. */
function pageLedger(view: AssetView): number {
  const reads: (NamedRead<unknown> | undefined)[] = [
    view.attestations.count,
    view.attestations.latest,
    view.observations.status,
    view.observations.latest,
    view.observations.firstLow,
  ];
  return reads.reduce(
    (latest, read) => (read !== undefined && read.kind !== "unavailable" ? Math.max(latest, read.ledger) : latest),
    view.entry.ledger,
  );
}

/**
 * Whether the solvency claim of the latest attestation stands at the ledger of the read.
 *
 * A reserve change empties the attestation slot of the entry, because the
 * stored attestation says nothing about the new reserve set. The claim then
 * stops, whatever its age.
 */
function ClaimStatus(input: { attestation: StoredAttestation; readLedger: number; slotEmpty: boolean }) {
  const lastLedger = input.attestation.snapshotLedger + ATTESTATION_MAX_AGE_LEDGERS;
  if (input.slotEmpty) {
    return (
      <span>
        <span className="status">Not current.</span> The authority changed the reserve set after this attestation, so
        the entry of the asset holds no attestation.
      </span>
    );
  }
  if (solvencyLapsed(input.attestation.snapshotLedger, input.readLedger)) {
    return (
      <span>
        <span className="status">Lapsed.</span> The age window ended at ledger {lastLedger}. The record still states the
        reserves and liabilities at its own ledgers.
      </span>
    );
  }
  return (
    <span>
      <span className="status">Current</span> through ledger {lastLedger}
    </span>
  );
}

function AttestationSection(input: { view: AssetView; readLedger: number }) {
  const { count, latest } = input.view.attestations;
  const slotEmpty = input.view.entry.value.attestation === undefined;
  return (
    <section id={SECTION_IDS.attestation} className="moment">
      <header className="section-head">
        <h2>Latest accepted attestation</h2>
        {count.kind === "available" ? <ReadStamp ledger={count.ledger} call="attestation_count" /> : null}
      </header>
      {count.kind !== "available" ? (
        <NoValue read={count} />
      ) : count.value === 0n ? (
        <p>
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
          <AttestationFields
            attestation={latest.value}
            prefix="latest_attestation"
            claim={<ClaimStatus attestation={latest.value} readLedger={input.readLedger} slotEmpty={slotEmpty} />}
          />
          <p>
            <a href={attestationsPath(keyOf(input.view))}>All attestation entries</a>
          </p>
        </>
      )}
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
    <article className="card">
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
    <section id={SECTION_IDS.observations}>
      <header className="section-head">
        <h2>Reserve observations</h2>
        {status.kind === "available" ? <ReadStamp ledger={status.ledger} call="observation_status" /> : null}
      </header>
      <p className="note">
        Any account can record an observation. The registry reads the reserve balances in that transaction. An
        observation below the attested reserves does not establish insolvency.
      </p>
      {status.kind !== "available" ? (
        <NoValue read={status} />
      ) : (
        <>
          <p>
            Stored observations: <Identifier name="observation_count" value={status.value.observationCount} />
          </p>
          <div className="pair">
            <ObservationCard
              assetKey={keyOf(input.view)}
              title="Latest observation"
              prefix="latest_observation"
              read={latest}
              none="The registry holds no observation for this asset"
              currentReserveSetHash={reserveSetHash}
            />
            <ObservationCard
              assetKey={keyOf(input.view)}
              title="First low observation"
              prefix="first_low_observation"
              read={firstLow}
              none="No observation fell below its baseline"
              currentReserveSetHash={reserveSetHash}
            />
          </div>
          <p className="note">
            The first low marker stays set after every later observation, attestation, and reserve change
          </p>
          <p>
            <a href={observationsPath(keyOf(input.view))}>All observation entries</a>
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
    <section id={SECTION_IDS.ledgerLine}>
      <h2>Ledger line</h2>
      <ol className="ledger-line">
        {points.map((point) => (
          <li key={`${point.kind}-${point.label}`} className={point.kind}>
            <span className="ledger">L {point.ledger}</span>
            <span>{point.label}</span>
            <span className="age">
              {point.kind === "read" ? "now" : ledgersBefore(input.readLedger - point.ledger)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function RegistrationSection(input: { view: AssetView }) {
  const { value: record, ledger } = input.view.entry;
  return (
    <section id={SECTION_IDS.registration}>
      <header className="section-head">
        <h2>Registration</h2>
        <ReadStamp ledger={ledger} call="entry" />
      </header>
      <dl>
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
    <section id={SECTION_IDS.network}>
      <header className="section-head">
        <h2>Network</h2>
        <span className="stamp">
          RPC <code>getNetwork</code>
        </span>
      </header>
      <dl>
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
        <dd>{network.protocolVersion}</dd>
      </dl>
      <p className="note">The explorer stops when the endpoint serves a network other than its configured network</p>
    </section>
  );
}

export function RegistrySection(input: { registry: RegistryIdentity }) {
  const { generation, position, generations } = input.registry;
  return (
    <section id={SECTION_IDS.registry}>
      <header className="section-head">
        <h2>Registry contract</h2>
        <span className="stamp">deployments file</span>
      </header>
      <dl>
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

export function AssetPage(input: { view: AssetView }) {
  const { view } = input;
  const readLedger = pageLedger(view);
  return (
    <Layout title={`Asset ${view.asset}`} network={view.network.name}>
      <RecordHead title="Asset record" assetKey={keyOf(view)} network={view.network.name} readLedger={readLedger} />
      <AssetNav assetKey={keyOf(view)} current="asset" />
      <div className="grid-main">
        <AttestationSection view={view} readLedger={readLedger} />
        <LedgerLine view={view} readLedger={readLedger} />
      </div>
      <ObservationsSection view={view} />
      <div className="grid-two">
        <RegistrationSection view={view} />
        <div className="stack">
          <NetworkSection network={view.network} />
          <RegistrySection registry={view.registry} />
        </div>
      </div>
    </Layout>
  );
}
