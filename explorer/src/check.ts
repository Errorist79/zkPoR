/**
 * The live check: the pages of a running explorer against the registry getters.
 *
 * The check fetches each page of one asset from the explorer and reads the same
 * records through the SDK getters, at the endpoint that the caller configures.
 * It compares every field that the page states. The expected values come from
 * this file and not from the page code, so a page that shows a wrong value
 * fails here.
 */

import { createHash } from "node:crypto";
import {
  readAssetRecord,
  readAttestationCount,
  readObservationStatus,
  readStoredAttestation,
  readStoredDispute,
  readStoredObservation,
  toHex,
} from "@zkpor/sdk";
import type {
  DisputeRecord,
  NetworkConfig,
  ReadOptions,
  RpcServer,
  StoredAttestation,
  StoredReserveObservation,
} from "@zkpor/sdk";
import { ENTRY_PAGE_SIZE, SUMMARY_ROWS } from "./constants.js";
import { fieldsOf } from "./fields.js";
import type { AssetKey } from "./paths.js";
import {
  assetPath,
  attestationPath,
  attestationsPath,
  disputePath,
  observationPath,
  observationsPath,
} from "./paths.js";

/** The expected value of each field, by name. A list holds the values of a repeated field in page order. */
type Expected = Map<string, string | readonly string[]>;

/** The field suffixes that an entry page shows and a list row does not. */
const LIST_OMITS = [".final_root", ".context_hash", ".reserve_set_hash"] as const;

/** One dispute that the check opens by its exact key. */
export interface DisputeKey {
  readonly targetId: bigint;
  readonly identifier: bigint;
}

export interface CheckInput {
  /** The origin of the explorer, for example `https://explorer.example.org`. */
  readonly explorer: string;
  readonly key: AssetKey;
  readonly disputes: readonly DisputeKey[];
  readonly server: RpcServer;
  readonly config: NetworkConfig;
  readonly readOptions: ReadOptions;
}

/** The result of one page. */
export interface PageResult {
  readonly path: string;
  readonly fields: number;
  readonly problems: readonly string[];
}

function attestationFields(prefix: string, value: StoredAttestation): [string, string][] {
  return [
    [`${prefix}.attestation_id`, value.attestationId.toString()],
    [`${prefix}.total_liabilities`, value.totalLiabilities.toString()],
    [`${prefix}.reserve_sum`, value.reserveSum.toString()],
    [`${prefix}.snapshot_ledger`, String(value.snapshotLedger)],
    [`${prefix}.attested_ledger`, String(value.attestedLedger)],
    [`${prefix}.final_root`, value.finalRoot.toString()],
    [`${prefix}.context_hash`, value.contextHash.toString()],
  ];
}

function observationFields(prefix: string, value: StoredReserveObservation): [string, string][] {
  return [
    [`${prefix}.observation_id`, value.observationId.toString()],
    [`${prefix}.observed_sum`, value.observedSum.toString()],
    [`${prefix}.observed_ledger`, String(value.observedLedger)],
    [`${prefix}.attestation_id`, value.attestationId === undefined ? "none" : value.attestationId.toString()],
    [`${prefix}.below_attested`, String(value.belowAttested)],
    [`${prefix}.reserve_set_hash`, value.reserveSetHash.toString()],
  ];
}

function disputeFields(value: DisputeRecord): [string, string][] {
  return [
    ["dispute.status", value.status],
    ["dispute.target_id", value.targetId.toString()],
    ["dispute.identifier", value.identifier.toString()],
    [
      "dispute.origin",
      value.origin.kind === "inclusion" ? `inclusion:${value.origin.attestationId}` : `email:${value.origin.keyId}`,
    ],
    ["dispute.disputer", value.disputer],
    ["dispute.opened_ledger", String(value.openedLedger)],
    ["dispute.deadline", String(value.deadline)],
    ["dispute.closed_ledger", String(value.closedLedger)],
    ["dispute.burned_bond", value.burnedBond.toString()],
  ];
}

/**
 * The fields of a list page: each field holds the values of every row in order.
 *
 * A row shows the figures and the ledgers of an entry and leaves the hashes to
 * the entry page, so the hash fields are not expected here.
 */
function rows<T>(records: readonly T[], fieldsOf: (record: T) => [string, string][]): Expected {
  const expected: Expected = new Map();
  for (const record of records) {
    for (const [name, value] of fieldsOf(record).filter(([field]) => !LIST_OMITS.some((suffix) => field.endsWith(suffix)))) {
      const earlier = expected.get(name);
      expected.set(name, [...(typeof earlier === "string" ? [earlier] : (earlier ?? [])), value]);
    }
  }
  return expected;
}

/** A record that a getter must return, or a failure that names it. */
function present<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`the registry getter returned no ${what}`);
  }
  return value;
}

/** Compares the fields of one page with the expected values. */
function compare(markup: string, expected: Expected): { fields: number; problems: string[] } {
  const found = fieldsOf(markup);
  const problems: string[] = [];
  let fields = 0;
  for (const [name, value] of expected) {
    const wanted = typeof value === "string" ? [value] : value;
    const shown = found.get(name) ?? [];
    fields += wanted.length;
    if (shown.join("\n") !== wanted.join("\n")) {
      problems.push(`${name}: the page shows [${shown.join(", ")}] and the getter returns [${wanted.join(", ")}]`);
    }
  }
  return { fields, problems };
}

/**
 * Checks one page.
 *
 * Any account can record an observation at any time, so a count can change
 * between the page read and the getter read. A page that differs is read a
 * second time, together with the getters, before the check reports it.
 */
async function checkPage(
  input: CheckInput,
  path: string,
  status: number,
  expected: () => Promise<Expected>,
): Promise<PageResult> {
  let problems: string[] = [];
  let fields = 0;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const answer = await fetch(new URL(path, input.explorer), { redirect: "manual" });
    const markup = await answer.text();
    if (answer.status !== status) {
      problems = [`the explorer answered ${answer.status}, and the check expects ${status}`];
      continue;
    }
    ({ fields, problems } = compare(markup, await expected()));
    if (problems.length === 0) {
      break;
    }
  }
  return { path, fields, problems };
}

/** The IDs that the list page that starts at `from` shows when the registry holds `count` entries. */
function pageIds(from: bigint, count: bigint): bigint[] {
  const ids: bigint[] = [];
  for (let id = from; id <= count && id < from + BigInt(ENTRY_PAGE_SIZE); id += 1n) {
    ids.push(id);
  }
  return ids;
}

/** The IDs of the summary rows of the asset page: the newest entries, newest first. */
function summaryIds(count: bigint): bigint[] {
  const ids: bigint[] = [];
  for (let id = count; id >= 1n && id > count - BigInt(SUMMARY_ROWS); id -= 1n) {
    ids.push(id);
  }
  return ids;
}

/** Checks every page of one asset. */
export async function checkExplorer(input: CheckInput): Promise<PageResult[]> {
  const { key, config, server } = input;
  const options = { ...input.readOptions, server };
  const attestation = async (id: bigint) =>
    present(await readStoredAttestation(config, key.registry, key.asset, id, options), `attestation ${id}`);
  const observation = async (id: bigint) =>
    present(await readStoredObservation(config, key.registry, key.asset, id, options), `observation ${id}`);
  const attestationCount = async () =>
    present(await readAttestationCount(config, key.registry, key.asset, options), "attestation count");
  const observationStatus = async () =>
    present(await readObservationStatus(config, key.registry, key.asset, options), "observation status");
  const results: PageResult[] = [];

  results.push(
    await checkPage(input, assetPath(key), 200, async () => {
      const record = present(await readAssetRecord(server, config, input.readOptions, key.registry, key.asset), "entry");
      const count = await attestationCount();
      const status = await observationStatus();
      const expected: Expected = new Map<string, string | readonly string[]>([
        ["network.network_id", createHash("sha256").update(config.networkPassphrase).digest("hex")],
        ["entry.authority", record.authority],
        ["entry.tier", record.tier],
        ["entry.reserve", record.reserves],
        ["entry.reserve_set_hash", record.reserveSetHash.toString()],
        ["attestation_count", count.toString()],
        ["observation_count", status.observationCount.toString()],
      ]);
      if (count > 0n) {
        for (const [name, value] of attestationFields("latest_attestation", await attestation(count))) {
          expected.set(name, value);
        }
      }
      if (status.observationCount > 0n) {
        for (const [name, value] of observationFields("latest_observation", await observation(status.observationCount))) {
          expected.set(name, value);
        }
      }
      if (status.firstLowObservation !== undefined) {
        for (const [name, value] of observationFields(
          "first_low_observation",
          await observation(status.firstLowObservation),
        )) {
          expected.set(name, value);
        }
      }
      for (const [name, value] of [
        ...rows(await Promise.all(summaryIds(count).map(attestation)), (value) => attestationFields("recent_attestation", value)),
        ...rows(await Promise.all(summaryIds(status.observationCount).map(observation)), (value) =>
          observationFields("recent_observation", value),
        ),
      ]) {
        expected.set(name, value);
      }
      return expected;
    }),
  );

  // Each list closure reads the count again, because a second attempt must
  // expect the rows of a record that arrived after the first count read.
  const size = BigInt(ENTRY_PAGE_SIZE);
  const count = await attestationCount();
  for (let from = 1n; from <= count; from += size) {
    results.push(
      await checkPage(input, attestationsPath(key, from), 200, async () =>
        rows(await Promise.all(pageIds(from, await attestationCount()).map(attestation)), (record) =>
          attestationFields("attestation", record),
        ),
      ),
    );
  }
  for (let id = 1n; id <= count; id += 1n) {
    results.push(
      await checkPage(input, attestationPath(key, id), 200, async () =>
        new Map(attestationFields("attestation", await attestation(id))),
      ),
    );
  }
  results.push(await checkPage(input, attestationPath(key, count + 1n), 404, async () => new Map()));

  const observations = (await observationStatus()).observationCount;
  for (let from = 1n; from <= observations; from += size) {
    results.push(
      await checkPage(input, observationsPath(key, from), 200, async () =>
        rows(
          await Promise.all(pageIds(from, (await observationStatus()).observationCount).map(observation)),
          (record) => observationFields("observation", record),
        ),
      ),
    );
  }
  for (let id = 1n; id <= observations; id += 1n) {
    results.push(
      await checkPage(input, observationPath(key, id), 200, async () =>
        new Map(observationFields("observation", await observation(id))),
      ),
    );
  }

  for (const dispute of input.disputes) {
    results.push(
      await checkPage(input, disputePath(key, dispute.targetId, dispute.identifier), 200, async () =>
        new Map(
          disputeFields(
            present(
              await readStoredDispute(config, key.registry, key.asset, dispute.targetId, dispute.identifier, options),
              `dispute ${toHex(dispute.identifier)}`,
            ),
          ),
        ),
      ),
    );
  }
  return results;
}
