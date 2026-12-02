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
import { Layout } from "./layout.js";
import { Field, Hash, Identifier, NoValue, Quantity, ReadStamp } from "./parts.js";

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

/** The two figures and a bar that sets them against each other. */
function Coverage(input: { attestation: StoredAttestation }) {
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
          <Quantity name="latest_attestation.total_liabilities" value={totalLiabilities} className="figure large" />
        </div>
        <div>
          <p className="label">Reserves that the registry read</p>
          <Quantity name="latest_attestation.reserve_sum" value={reserveSum} className="figure large" />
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
            Attestation <Identifier name="latest_attestation.attestation_id" value={latest.value.attestationId} /> of{" "}
            <Identifier name="attestation_count" value={count.value} />{" "}
            <ReadStamp ledger={latest.ledger} call="get_attestation" />
          </p>
          <Coverage attestation={latest.value} />
          <dl>
            <dt>Snapshot ledger of the liabilities</dt>
            <dd>
              <Identifier name="latest_attestation.snapshot_ledger" value={latest.value.snapshotLedger} />
            </dd>
            <dt>Ledger of the reserve read</dt>
            <dd>
              <Identifier name="latest_attestation.attested_ledger" value={latest.value.attestedLedger} />
            </dd>
            <dt>Solvency claim</dt>
            <dd>
              <ClaimStatus attestation={latest.value} readLedger={input.readLedger} slotEmpty={slotEmpty} />
            </dd>
            <dt>Liabilities root</dt>
            <dd>
              <Hash name="latest_attestation.final_root" value={latest.value.finalRoot} />
            </dd>
            <dt>Context hash</dt>
            <dd>
              <Hash name="latest_attestation.context_hash" value={latest.value.contextHash} />
            </dd>
          </dl>
          <p className="note">
            The registry verified the proof in the attestation transaction. The explorer does not verify it again.
          </p>
        </>
      )}
    </section>
  );
}

/** The fields of one stored observation. */
function Observation(input: {
  prefix: string;
  observation: StoredReserveObservation;
  ledger: number;
  currentReserveSetHash: bigint;
}) {
  const { observation, prefix } = input;
  return (
    <>
      <p className="lead">
        Observation <Identifier name={`${prefix}.observation_id`} value={observation.observationId} />{" "}
        <ReadStamp ledger={input.ledger} call="get_observation" />
      </p>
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
            <Identifier name={`${prefix}.attestation_id`} value={observation.attestationId} />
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
          {observation.reserveSetHash === input.currentReserveSetHash ? null : (
            <span className="note block">An earlier reserve set. The current entry holds another one.</span>
          )}
        </dd>
      </dl>
    </>
  );
}

function ObservationCard(input: {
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
        <Observation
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
              title="Latest observation"
              prefix="latest_observation"
              read={latest}
              none="The registry holds no observation for this asset"
              currentReserveSetHash={reserveSetHash}
            />
            <ObservationCard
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
      <div className="page-head">
        <h1>Asset record</h1>
        <p className="subject">
          <code>{view.asset}</code>
        </p>
        <p className="muted">
          At registry <code>{view.registry.generation.registry}</code> on {view.network.name}. Read at ledger{" "}
          {readLedger}.
        </p>
      </div>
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
