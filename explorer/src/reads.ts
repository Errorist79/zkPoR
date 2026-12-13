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
  readStoredAttestationHistory,
  readStoredDispute,
  readStoredObservation,
  readStoredObservationHistory,
  toHex,
} from "@zkpor/sdk";
import type {
  NetworkConfig,
  ReadOptions,
  RpcServer,
  StoredAttestation,
  StoredReadOptions,
  StoredReserveObservation,
} from "@zkpor/sdk";
import { ENTRY_PAGE_SIZE, SUMMARY_ROWS } from "./constants.js";
import type { Log } from "./log.js";
import type {
  AssetView,
  AttestationSummary,
  DisputeView,
  EntriesView,
  EntryView,
  NamedRead,
  NetworkIdentity,
  ObservationSummary,
  Read,
  RecordContext,
  RegistryIdentity,
  Unavailable,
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

/**
 * The answer about one record page.
 *
 * `missing` means that the registry answered that the requested record does
 * not exist, and the reason says what does exist.
 */
export type Outcome<T> =
  | { readonly kind: "found"; readonly value: T }
  | { readonly kind: "not-registered"; readonly ledger: number }
  | { readonly kind: "missing"; readonly ledger: number; readonly reason: string }
  | Unavailable;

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

/** The network check that every record page runs first, as a read result. */
async function checkedNetwork(reader: Reader, registry: string): Promise<NetworkIdentity | Unavailable> {
  try {
    return await readNetworkIdentity(reader);
  } catch (cause) {
    if (!(cause instanceof InfrastructureError)) {
      throw cause;
    }
    reader.log({ event: "chain.failed", call: "getNetwork", registry, error: cause.message });
    return { kind: "unavailable", reason: cause.message };
  }
}

/** The context of a record page: the checked network, the registry, and the asset. */
async function contextOf(
  reader: Reader,
  registry: RegistryIdentity,
  asset: string,
): Promise<RecordContext | Unavailable> {
  const network = await checkedNetwork(reader, registry.generation.registry);
  return "kind" in network ? network : { network, registry, asset };
}

/** Reads everything that the page of one asset shows. */
export async function readAssetView(
  reader: Reader,
  registry: RegistryIdentity,
  asset: string,
): Promise<Outcome<AssetView>> {
  const context = await contextOf(reader, registry, asset);
  if ("kind" in context) {
    return context;
  }
  const address = registry.generation.registry;
  const entry = await ledgered(reader, "entry", address, (options) =>
    readAssetRecord(reader.server, reader.config, options, address, asset),
  );
  if (entry.kind === "unavailable") {
    return entry;
  }
  if (entry.kind === "absent") {
    return { kind: "not-registered", ledger: entry.ledger };
  }
  const [attestations, observations] = await Promise.all([
    readAttestations(reader, address, asset),
    readObservations(reader, address, asset),
  ]);
  const [recentAttestations, recentObservations] = await Promise.all([
    readRecent(
      reader,
      address,
      attestationKind(reader, address, asset),
      attestations.count.kind === "available" ? attestations.count.value : undefined,
      attestations.latest,
    ),
    readRecent(
      reader,
      address,
      observationKind(reader, address, asset),
      observations.status.kind === "available" ? observations.status.value.observationCount : undefined,
      observations.latest,
    ),
  ]);
  return {
    kind: "found",
    value: {
      ...context,
      entry: { value: entry.value, ledger: entry.ledger },
      attestations,
      observations,
      recent: { attestations: recentAttestations, observations: recentObservations },
    },
  };
}

/**
 * The newest entries of one kind, up to the summary size, in ascending order.
 *
 * The identifiers come from the count of the same page, so a record that
 * arrives after that read stays out of the summary. The latest entry is the
 * read that the page already made, so only the earlier entries cost a read.
 */
async function readRecent<T>(
  reader: Reader,
  registry: string,
  kind: EntryKind<T>,
  count: bigint | undefined,
  latest: NamedRead<T> | undefined,
): Promise<NamedRead<readonly T[]> | undefined> {
  if (count === undefined || latest === undefined) {
    return undefined;
  }
  if (latest.kind === "unavailable") {
    return latest;
  }
  const ids: bigint[] = [];
  for (let id = newestStart(count, SUMMARY_ROWS); id < count; id += 1n) {
    ids.push(id);
  }
  const earlier = await Promise.all(
    ids.map(async (id) =>
      required(
        await ledgered(reader, kind.recordCall, registry, (options) => kind.record(id, options)),
        `the ${kind.name} count names the missing record ${id}`,
      ),
    ),
  );
  const values: T[] = [];
  let ledger = latest.ledger;
  for (const read of earlier) {
    if (read.kind === "unavailable") {
      return read;
    }
    values.push(read.value);
    ledger = Math.max(ledger, read.ledger);
  }
  return { kind: "available", value: [...values, latest.value], ledger };
}

/** The first identifier of the newest run of entries of this size. */
function newestStart(count: bigint, size: number): bigint {
  return count > BigInt(size) ? count - BigInt(size) + 1n : 1n;
}

/** How one kind of stored entry reads: its count, one record, and one bounded range. */
interface EntryKind<T> {
  readonly name: string;
  readonly countCall: string;
  readonly recordCall: string;
  readonly count: (options: StoredReadOptions) => Promise<bigint | undefined>;
  readonly record: (id: bigint, options: StoredReadOptions) => Promise<T | undefined>;
  readonly range: (startId: bigint, options: StoredReadOptions) => Promise<{ items: readonly T[]; totalCount: bigint }>;
}

function attestationKind(reader: Reader, registry: string, asset: string): EntryKind<StoredAttestation> {
  return {
    name: "attestation",
    countCall: "attestation_count",
    recordCall: "get_attestation",
    count: (options) => readAttestationCount(reader.config, registry, asset, options),
    record: (id, options) => readStoredAttestation(reader.config, registry, asset, id, options),
    range: async (startId, options) => {
      const page = await readStoredAttestationHistory(reader.config, registry, asset, {
        ...options,
        startId,
        count: ENTRY_PAGE_SIZE,
      });
      return { items: page.attestations, totalCount: page.totalCount };
    },
  };
}

function observationKind(reader: Reader, registry: string, asset: string): EntryKind<StoredReserveObservation> {
  return {
    name: "observation",
    countCall: "observation_status",
    recordCall: "get_observation",
    count: async (options) =>
      (await readObservationStatus(reader.config, registry, asset, options))?.observationCount,
    record: (id, options) => readStoredObservation(reader.config, registry, asset, id, options),
    range: async (startId, options) => {
      const page = await readStoredObservationHistory(reader.config, registry, asset, {
        ...options,
        startId,
        count: ENTRY_PAGE_SIZE,
      });
      return { items: page.observations, totalCount: page.totalCount };
    },
  };
}

/** The count of one kind of entry, read before a page or an entry, as an outcome on failure. */
async function countOf<T>(reader: Reader, registry: string, kind: EntryKind<T>): Promise<Read<bigint>> {
  return ledgered(reader, kind.countCall, registry, kind.count);
}

/**
 * Reads one page of entries.
 *
 * A page without a first identifier is the newest page. The count is read
 * first, so the page can say how many entries exist when it shows none.
 */
async function readEntries<T>(
  reader: Reader,
  registry: RegistryIdentity,
  asset: string,
  from: bigint | undefined,
  kindOf: (reader: Reader, registry: string, asset: string) => EntryKind<T>,
): Promise<Outcome<EntriesView<T>>> {
  const context = await contextOf(reader, registry, asset);
  if ("kind" in context) {
    return context;
  }
  const address = registry.generation.registry;
  const kind = kindOf(reader, address, asset);
  const count = await countOf(reader, address, kind);
  if (count.kind === "unavailable") {
    return count;
  }
  if (count.kind === "absent") {
    return { kind: "not-registered", ledger: count.ledger };
  }
  if (from === undefined && count.value === 0n) {
    return { kind: "found", value: { ...context, count: 0n, from: 1n, entries: [], ledger: count.ledger } };
  }
  const start = from ?? newestStart(count.value, ENTRY_PAGE_SIZE);
  if (start > count.value) {
    return {
      kind: "missing",
      ledger: count.ledger,
      reason: `The registry holds ${count.value} ${kind.name} entries for this asset, so no page starts at ID ${start}`,
    };
  }
  const range = await ledgered(reader, kind.recordCall, address, (options) => kind.range(start, options));
  if (range.kind === "unavailable") {
    return range;
  }
  if (range.kind === "absent") {
    return { kind: "unavailable", reason: `the registry answered that the ${kind.name} range is absent` };
  }
  return {
    kind: "found",
    value: { ...context, count: range.value.totalCount, from: start, entries: range.value.items, ledger: range.ledger },
  };
}

/** Reads one page of attestation entries. */
export function readAttestationEntries(
  reader: Reader,
  registry: RegistryIdentity,
  asset: string,
  from?: bigint,
): Promise<Outcome<EntriesView<StoredAttestation>>> {
  return readEntries(reader, registry, asset, from, attestationKind);
}

/** Reads one page of observation entries. */
export function readObservationEntries(
  reader: Reader,
  registry: RegistryIdentity,
  asset: string,
  from?: bigint,
): Promise<Outcome<EntriesView<StoredReserveObservation>>> {
  return readEntries(reader, registry, asset, from, observationKind);
}

/** Reads one stored entry by its identifier, with the count beside it. */
async function readEntry<T>(
  reader: Reader,
  registry: RegistryIdentity,
  asset: string,
  id: bigint,
  kindOf: (reader: Reader, registry: string, asset: string) => EntryKind<T>,
): Promise<Outcome<EntryView<T>>> {
  const context = await contextOf(reader, registry, asset);
  if ("kind" in context) {
    return context;
  }
  const address = registry.generation.registry;
  const kind = kindOf(reader, address, asset);
  const [count, record] = await Promise.all([
    countOf(reader, address, kind),
    ledgered(reader, kind.recordCall, address, (options) => kind.record(id, options)),
  ]);
  if (count.kind === "unavailable") {
    return count;
  }
  if (count.kind === "absent") {
    return { kind: "not-registered", ledger: count.ledger };
  }
  if (record.kind === "unavailable") {
    return record;
  }
  if (record.kind === "absent") {
    return id <= count.value
      ? { kind: "unavailable", reason: `the ${kind.name} count names the missing record ${id}` }
      : {
          kind: "missing",
          ledger: record.ledger,
          reason: `The registry holds ${count.value} ${kind.name} entries for this asset and no ${kind.name} ${id}`,
        };
  }
  return { kind: "found", value: { ...context, count: count.value, value: record.value, ledger: record.ledger } };
}

/** Reads one stored attestation entry. */
export function readAttestationEntry(
  reader: Reader,
  registry: RegistryIdentity,
  asset: string,
  id: bigint,
): Promise<Outcome<EntryView<StoredAttestation>>> {
  return readEntry(reader, registry, asset, id, attestationKind);
}

/** Reads one stored observation entry. */
export function readObservationEntry(
  reader: Reader,
  registry: RegistryIdentity,
  asset: string,
  id: bigint,
): Promise<Outcome<EntryView<StoredReserveObservation>>> {
  return readEntry(reader, registry, asset, id, observationKind);
}

/**
 * Reads one dispute by its exact key.
 *
 * The registry stores a dispute under the asset, the target attestation, and
 * the identifier, and it has no getter that lists them. The explorer also reads
 * the attestation count, and it checks that count before the dispute answer.
 * The dispute getter answers "not found" for an asset that has no entry as
 * well, so only the count separates the two cases.
 */
export async function readDispute(
  reader: Reader,
  registry: RegistryIdentity,
  asset: string,
  target: bigint,
  identifier: bigint,
): Promise<Outcome<DisputeView>> {
  const context = await contextOf(reader, registry, asset);
  if ("kind" in context) {
    return context;
  }
  const address = registry.generation.registry;
  const [count, dispute] = await Promise.all([
    countOf(reader, address, attestationKind(reader, address, asset)),
    ledgered(reader, "get_dispute", address, (options) =>
      readStoredDispute(reader.config, address, asset, target, identifier, options),
    ),
  ]);
  if (count.kind === "unavailable") {
    return count;
  }
  if (count.kind === "absent") {
    return { kind: "not-registered", ledger: count.ledger };
  }
  if (dispute.kind === "unavailable") {
    return dispute;
  }
  if (dispute.kind === "absent") {
    return {
      kind: "missing",
      ledger: dispute.ledger,
      reason: `The registry holds no dispute for target attestation ${target} and identifier ${toHex(identifier)}`,
    };
  }
  return { kind: "found", value: { ...context, dispute: dispute.value, ledger: dispute.ledger } };
}
