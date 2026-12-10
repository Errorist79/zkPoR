/**
 * The read-only data adapter.
 *
 * Every chain value comes from a read function of the SDK. The command line and
 * the dashboard use the same functions. This module adds three things: the
 * check of the network, the ledger of each read, and the separation of an
 * absent record from a read that failed.
 */

import { createHash } from "node:crypto";
import {
  InfrastructureError,
  RegistryRefusedError,
  generationsNewestFirst,
  readAssetRecord,
  readAttestationCount,
  readObservationStatus,
  readStoredAttestation,
  readStoredObservation,
} from "@zkpor/sdk";
import type { NetworkConfig, ReadOptions, RpcServer, StoredReadOptions } from "@zkpor/sdk";
import type { Log } from "./log.js";
import type {
  AssetView,
  AttestationSummary,
  NamedRead,
  NetworkIdentity,
  ObservationSummary,
  Read,
  RegistryIdentity,
} from "./model.js";

/** Everything that the explorer needs to read the chain. */
export interface Reader {
  readonly server: RpcServer;
  readonly config: NetworkConfig;
  readonly readOptions: ReadOptions;
  /** The text of the deployments file. It is the list of the registries that the explorer reads. */
  readonly deploymentsText: string;
  readonly log: Log;
}

/** The answer about one asset page. */
export type AssetOutcome =
  | { readonly kind: "registered"; readonly view: AssetView }
  | { readonly kind: "not-registered"; readonly ledger: number }
  | { readonly kind: "unavailable"; readonly reason: string };

/**
 * The registry record of the deployments file, or nothing.
 *
 * The explorer reads only a registry that its deployments file records for its
 * network. A contract that another party deployed can answer the same function
 * names with any values, and a page must not show them under this name.
 */
export function recordedRegistry(reader: Reader, registry: string): RegistryIdentity | undefined {
  const newestFirst = generationsNewestFirst(reader.deploymentsText, reader.config.network);
  const index = newestFirst.findIndex((each) => each.registry === registry);
  const generation = newestFirst[index];
  if (generation === undefined) {
    return undefined;
  }
  return { generation, position: newestFirst.length - index, generations: newestFirst.length };
}

/**
 * The network of the endpoint.
 *
 * The explorer stops when the endpoint serves another network than the
 * configured one, because every value after that check would describe the
 * wrong chain.
 */
export async function readNetworkIdentity(reader: Reader): Promise<NetworkIdentity> {
  let passphrase: string;
  let protocolVersion: unknown;
  try {
    ({ passphrase, protocolVersion } = await reader.server.getNetwork());
  } catch (cause) {
    throw new InfrastructureError("the explorer cannot read the network of the endpoint", { cause });
  }
  if (passphrase !== reader.config.networkPassphrase) {
    throw new InfrastructureError(
      `the endpoint serves the network "${passphrase}", and this explorer reads "${reader.config.networkPassphrase}"`,
    );
  }
  // The library types the version as text, and the endpoint answers a JSON
  // number, so the page takes the text form of either one.
  if (typeof protocolVersion !== "string" && typeof protocolVersion !== "number") {
    throw new InfrastructureError("the endpoint reported no protocol version");
  }
  return {
    name: reader.config.network,
    passphrase,
    networkId: createHash("sha256").update(passphrase).digest("hex"),
    protocolVersion: String(protocolVersion),
  };
}

/**
 * One read, with the ledger of its simulation.
 *
 * The SDK answers `undefined` only when the registry refused with its
 * not-found error, so that answer becomes an absent record. A refusal of
 * another kind and a failure of the endpoint become an unavailable read.
 */
async function ledgered<T>(
  reader: Reader,
  call: string,
  registry: string,
  read: (options: StoredReadOptions) => Promise<T | undefined>,
): Promise<Read<T>> {
  let ledger: number | undefined;
  const options: StoredReadOptions = {
    ...reader.readOptions,
    server: reader.server,
    onReadLedger: (answered) => {
      ledger = answered;
    },
  };
  try {
    const value = await read(options);
    if (ledger === undefined) {
      return { kind: "unavailable", reason: `the endpoint answered the call ${call} with no ledger` };
    }
    return value === undefined ? { kind: "absent", ledger } : { kind: "available", value, ledger };
  } catch (cause) {
    if (!(cause instanceof RegistryRefusedError) && !(cause instanceof InfrastructureError)) {
      throw cause;
    }
    reader.log({ event: "chain.failed", call, registry, error: cause.message });
    return { kind: "unavailable", reason: cause.message };
  }
}

/**
 * A read whose record must exist, because an earlier read named it.
 *
 * An absent answer here contradicts the earlier read, so it is a failure and
 * not an empty record.
 */
function required<T>(read: Read<T>, contradiction: string): NamedRead<T> {
  return read.kind === "absent" ? { kind: "unavailable", reason: contradiction } : read;
}

async function readAttestations(reader: Reader, registry: string, asset: string): Promise<AttestationSummary> {
  const count = required(
    await ledgered(reader, "attestation_count", registry, (options) =>
      readAttestationCount(reader.config, registry, asset, options),
    ),
    "the registry answered that the asset has no entry, after it returned the entry",
  );
  if (count.kind !== "available" || count.value === 0n) {
    return { count, latest: undefined };
  }
  const latest = required(
    await ledgered(reader, "get_attestation", registry, (options) =>
      readStoredAttestation(reader.config, registry, asset, count.value, options),
    ),
    `the attestation count names the missing record ${count.value}`,
  );
  return { count, latest };
}

async function readObservations(reader: Reader, registry: string, asset: string): Promise<ObservationSummary> {
  const status = required(
    await ledgered(reader, "observation_status", registry, (options) =>
      readObservationStatus(reader.config, registry, asset, options),
    ),
    "the registry answered that the asset has no entry, after it returned the entry",
  );
  if (status.kind !== "available") {
    return { status, latest: undefined, firstLow: undefined };
  }
  const record = async (id: bigint) =>
    required(
      await ledgered(reader, "get_observation", registry, (options) =>
        readStoredObservation(reader.config, registry, asset, id, options),
      ),
      `the observation status names the missing record ${id}`,
    );
  const { observationCount, firstLowObservation } = status.value;
  const latest = observationCount === 0n ? undefined : await record(observationCount);
  let firstLow =
    firstLowObservation === undefined
      ? undefined
      : latest?.kind === "available" && latest.value.observationId === firstLowObservation
        ? latest
        : await record(firstLowObservation);
  if (firstLow?.kind === "available" && !firstLow.value.belowAttested) {
    firstLow = { kind: "unavailable", reason: "the first-low marker names an observation that is not low" };
  }
  return { status, latest, firstLow };
}

/** Reads everything that the page of one asset shows. */
export async function readAssetView(
  reader: Reader,
  registry: RegistryIdentity,
  asset: string,
): Promise<AssetOutcome> {
  let network: NetworkIdentity;
  try {
    network = await readNetworkIdentity(reader);
  } catch (cause) {
    if (!(cause instanceof InfrastructureError)) {
      throw cause;
    }
    reader.log({ event: "chain.failed", call: "getNetwork", registry: registry.generation.registry, error: cause.message });
    return { kind: "unavailable", reason: cause.message };
  }
  const address = registry.generation.registry;
  const entry = await ledgered(reader, "entry", address, (options) =>
    readAssetRecord(reader.server, reader.config, options, address, asset),
  );
  if (entry.kind === "unavailable") {
    return { kind: "unavailable", reason: entry.reason };
  }
  if (entry.kind === "absent") {
    return { kind: "not-registered", ledger: entry.ledger };
  }
  const [attestations, observations] = await Promise.all([
    readAttestations(reader, address, asset),
    readObservations(reader, address, asset),
  ]);
  return {
    kind: "registered",
    view: {
      network,
      registry,
      asset,
      entry: { value: entry.value, ledger: entry.ledger },
      attestations,
      observations,
    },
  };
}
