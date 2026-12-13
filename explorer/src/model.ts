/**
 * The values that a page shows.
 *
 * Every chain value arrives as a read with a ledger. The ledger is the ledger
 * of the simulation that produced the value. A page states it beside the ledger
 * that the record itself carries.
 */

import type {
  AssetRecord,
  DisputeRecord,
  Generation,
  ObservationStatus,
  StoredAttestation,
  StoredReserveObservation,
} from "@zkpor/sdk";

/**
 * The result of one read.
 *
 * `absent` means that the registry answered that the record does not exist.
 * `unavailable` means that the explorer has no answer, so a page must never
 * show it as an empty record or as a clean status.
 */
export type Read<T> =
  | { readonly kind: "available"; readonly value: T; readonly ledger: number }
  | { readonly kind: "absent"; readonly ledger: number }
  | Unavailable;

/** A read that gave no answer. */
export interface Unavailable {
  readonly kind: "unavailable";
  readonly reason: string;
}

/**
 * The read of a record that an earlier read named.
 *
 * An absent answer contradicts the earlier read, so the adapter turns it into
 * an unavailable read, and this type has no absent case.
 */
export type NamedRead<T> = Exclude<Read<T>, { kind: "absent" }>;

/** The network that the endpoint serves, checked against the configured one. */
export interface NetworkIdentity {
  /** The network name that the deployments file records. */
  readonly name: string;
  readonly passphrase: string;
  /** The SHA-256 hash of the passphrase, in hexadecimal. Stellar calls this the network ID. */
  readonly networkId: string;
  /** The protocol version that the endpoint reports. */
  readonly protocolVersion: string;
}

/** One registry that the deployments file records, and its place among the generations. */
export interface RegistryIdentity {
  readonly generation: Generation;
  /** The position of this generation in the file for its network, from one. */
  readonly position: number;
  /** The number of generations that the file records for the network. */
  readonly generations: number;
}

/** The attestation record of one asset: the count and the latest entry. */
export interface AttestationSummary {
  readonly count: NamedRead<bigint>;
  /** Nothing when the count is zero or did not read. */
  readonly latest: NamedRead<StoredAttestation> | undefined;
}

/** The observation record of one asset: the status, the latest entry, and the first low entry. */
export interface ObservationSummary {
  readonly status: NamedRead<ObservationStatus>;
  /** Nothing when the count is zero or the status did not read. */
  readonly latest: NamedRead<StoredReserveObservation> | undefined;
  /** Nothing when no observation fell low or the status did not read. */
  readonly firstLow: NamedRead<StoredReserveObservation> | undefined;
}

/** What every record page names: the checked network, the registry, and the asset. */
export interface RecordContext {
  readonly network: NetworkIdentity;
  readonly registry: RegistryIdentity;
  readonly asset: string;
}

/**
 * What the frame of every page shows: the configured network and the
 * registries of the deployments file, newest first. The frame needs no read.
 */
export interface Chrome {
  readonly network: string;
  readonly newestFirst: readonly Generation[];
}

/**
 * The newest entries of each kind, in ascending order of their identifiers.
 * Nothing when the count is zero or did not read.
 */
export interface RecentEntries {
  readonly attestations: NamedRead<readonly StoredAttestation[]> | undefined;
  readonly observations: NamedRead<readonly StoredReserveObservation[]> | undefined;
}

/** Everything that the page of one registered asset shows. */
export interface AssetView extends RecordContext {
  readonly entry: { readonly value: AssetRecord; readonly ledger: number };
  readonly attestations: AttestationSummary;
  readonly observations: ObservationSummary;
  readonly recent: RecentEntries;
}

/** One page of stored entries, from the first identifier of the page. */
export interface EntriesView<T> extends RecordContext {
  /** The count that the range read fixed before it read the records. */
  readonly count: bigint;
  readonly from: bigint;
  readonly entries: readonly T[];
  /** The ledger of the last simulation of the range read. */
  readonly ledger: number;
}

/** One stored entry, with the count of its kind. */
export interface EntryView<T> extends RecordContext {
  readonly count: bigint;
  readonly value: T;
  readonly ledger: number;
}

/** One dispute that the registry holds under its exact key. */
export interface DisputeView extends RecordContext {
  readonly dispute: DisputeRecord;
  readonly ledger: number;
}
