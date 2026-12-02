/**
 * The page of one asset at one registry.
 *
 * Each section names the contract that answered and the ledger of the read, so
 * a reader can repeat the read and compare the result.
 */

import { toHex } from "@zkpor/sdk";
import { SECTION_IDS } from "../constants.js";
import type { AssetView, NetworkIdentity, Read, RegistryIdentity } from "../model.js";
import { Layout } from "./layout.js";

/** The ledger of the simulation that produced the values of a section. */
export function ReadLedger(input: { ledger: number; call: string }) {
  return (
    <p className="read-ledger">
      Read with <code>{input.call}</code> at ledger <strong>{input.ledger}</strong>.
    </p>
  );
}

export function NetworkSection(input: { network: NetworkIdentity }) {
  const { network } = input;
  return (
    <section id={SECTION_IDS.network}>
      <h2>Network</h2>
      <p className="read-ledger">
        Read with the RPC method <code>getNetwork</code>. The explorer stops when the passphrase differs
        from its configured network.
      </p>
      <dl>
        <dt>Name</dt>
        <dd>{network.name}</dd>
        <dt>Network passphrase</dt>
        <dd>
          <code>{network.passphrase}</code>
        </dd>
        <dt>Network ID (SHA-256 of the passphrase)</dt>
        <dd>
          <code>{network.networkId}</code>
        </dd>
        <dt>Protocol version that the endpoint reports</dt>
        <dd>{network.protocolVersion}</dd>
      </dl>
    </section>
  );
}

export function RegistrySection(input: { registry: RegistryIdentity }) {
  const { generation, position, generations } = input.registry;
  return (
    <section id={SECTION_IDS.registry}>
      <h2>Registry contract</h2>
      <p className="read-ledger">From the deployments file of this explorer.</p>
      <dl>
        <dt>Contract ID</dt>
        <dd>
          <code>{generation.registry}</code>
        </dd>
        <dt>Generation</dt>
        <dd>
          {`${position} of ${generations} that the deployments file records for ${generation.network}`}
          {position === generations ? " (newest)" : ""}
        </dd>
        <dt>Recorded WASM SHA-256</dt>
        <dd>
          <code>{generation.registryWasmSha256}</code>
        </dd>
        <dt>Proof verifier contract</dt>
        <dd>
          <code>{generation.verifier}</code>
        </dd>
      </dl>
    </section>
  );
}

/** One read value with its getter and the ledger of the read, or the reason that it did not read. */
function Value<T>(input: { read: Read<T> | undefined; call: string; show: (value: T) => string; none?: string }) {
  const { read } = input;
  if (read === undefined) {
    return <>{input.none ?? ""}</>;
  }
  if (read.kind === "available") {
    return (
      <>
        {input.show(read.value)}{" "}
        <span className="ledger">
          (<code>{input.call}</code>, ledger {read.ledger})
        </span>
      </>
    );
  }
  if (read.kind === "absent") {
    return <span className="absent">Absent: the registry answered that the record does not exist</span>;
  }
  return <span className="failure">Unavailable: {read.reason}</span>;
}

const decimal = (value: bigint) => value.toString();

export function AssetSection(input: { view: AssetView }) {
  const { view } = input;
  const record = view.entry.value;
  // A latest entry that did not read because its count did not read is
  // unavailable, and never "none".
  const attestationCount = view.attestations.count;
  const observationStatus = view.observations.status;
  const observationCount: Read<bigint> =
    view.observations.status.kind === "available"
      ? {
          kind: "available",
          value: view.observations.status.value.observationCount,
          ledger: view.observations.status.ledger,
        }
      : view.observations.status;
  return (
    <section id={SECTION_IDS.asset}>
      <h2>Asset</h2>
      <dl>
        <dt>Asset contract ID</dt>
        <dd>
          <code>{view.asset}</code>
        </dd>
        <dt>Stored attestation entries</dt>
        <dd>
          <Value read={view.attestations.count} call="attestation_count" show={decimal} />
        </dd>
        <dt>Latest attestation entry</dt>
        <dd>
          <Value
            read={attestationCount.kind === "unavailable" ? attestationCount : view.attestations.latest}
            call="get_attestation"
            show={(entry) => `ID ${entry.attestationId}`}
            none="none"
          />
        </dd>
        <dt>Stored reserve observation entries</dt>
        <dd>
          <Value read={observationCount} call="observation_status" show={decimal} />
        </dd>
        <dt>Latest reserve observation entry</dt>
        <dd>
          <Value
            read={observationStatus.kind === "unavailable" ? observationStatus : view.observations.latest}
            call="get_observation"
            show={(entry) => `ID ${entry.observationId}`}
            none="none"
          />
        </dd>
        <dt>First low reserve observation entry</dt>
        <dd>
          <Value
            read={observationStatus.kind === "unavailable" ? observationStatus : view.observations.firstLow}
            call="get_observation"
            show={(entry) => `ID ${entry.observationId}`}
            none="none"
          />
        </dd>
      </dl>
      <section id={SECTION_IDS.registration}>
        <h3>Registration</h3>
        <ReadLedger ledger={view.entry.ledger} call="entry" />
        <dl>
          <dt>Authority</dt>
          <dd>
            <code>{record.authority}</code>
          </dd>
          <dt>Tier</dt>
          <dd>
            {record.tier === "ClassicIssuer"
              ? "Classic issuer: the registry checked that the authority issues this classic asset."
              : "Contract administrator: the token contract names the authority as its administrator. This does not prove the origin of the token."}
          </dd>
          <dt>Reserve addresses</dt>
          <dd>
            <ul>
              {record.reserves.map((reserve) => (
                <li key={reserve}>
                  <code>{reserve}</code>
                </li>
              ))}
            </ul>
          </dd>
          <dt>Reserve set hash</dt>
          <dd>
            <code>{toHex(record.reserveSetHash)}</code>
          </dd>
        </dl>
      </section>
    </section>
  );
}

export function AssetPage(input: { view: AssetView }) {
  const { view } = input;
  return (
    <Layout title={`Asset ${view.asset}`} network={view.network.name}>
      <h1>Asset record</h1>
      <NetworkSection network={view.network} />
      <RegistrySection registry={view.registry} />
      <AssetSection view={view} />
    </Layout>
  );
}
