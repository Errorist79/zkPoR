/**
 * The test registry state and the reader that the tests build pages from.
 *
 * Every value here is test data. The registry and asset addresses are real
 * testnet contract IDs, so they pass the address checks. The fake endpoint
 * answers for them, and the tests never ask the network. No two displayed
 * values in the test data share their digits.
 */

import { openServer } from "@zkpor/sdk";
import type { AssetRecord, StoredAttestation, StoredReserveObservation } from "@zkpor/sdk";
import { SILENT_LOG } from "../src/log.js";
import type { Log } from "../src/log.js";
import type { Reader } from "../src/reads.js";
import type { ExplorerResponse } from "../src/routes.js";
import { route } from "../src/routes.js";
import type { FakeAsset, FakeEndpoint, FakeRegistryContract } from "./fake-registry.js";
import { TEST_PASSPHRASE, startFakeRegistry } from "./fake-registry.js";

/** The newest recorded registry. */
export const REGISTRY = "CAZP766ZNSUOW3G735AWI7ROBURGE6PENXQROVD2NZCDTSALQCZF4MPH";
/** An older recorded registry that has no stored observations. */
export const LEGACY_REGISTRY = "CAKCWWWKJYPWSFZHECKKL5PMPPQFOGX5UR5XNB3OYYB746ALBP6YNPUF";
/** A contract that the deployments file does not record. */
export const UNRECORDED = "CDXEME3QB4MF6CNIZBSINW6SEON2H233ABYACFF7PF2YPKA34MPGVLAO";
export const ASSET = "CBSQOEUZDBCKO4NYNRJJSPOLEIXVWZZ66CZXWRSVUNZTNZK7IKHNNRY3";
/** An asset that no test registry holds. */
export const OTHER_ASSET = "CBE4XUS2UNGCKSOTD4GLSFL22HOMT7YO6XB3KAL5DVKYQKHMC7QEOH4B";
export const AUTHORITY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
export const RESERVE = "GAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQDZ7H";
export const NETWORK = "testnet";
/** The SHA-256 hash of the test network passphrase. */
export const NETWORK_ID = "cee0302d59844d32bdca915c8203dd44b33fbb7edc19051ea37abedf28ecd472";

export const DEPLOYMENTS = JSON.stringify(
  [LEGACY_REGISTRY, REGISTRY].map((registry, index) => ({
    network: NETWORK,
    registry,
    verifier: UNRECORDED,
    aggregator_key_sha256: "a".repeat(64),
    tree_depth: 12,
    registry_wasm_sha256: String(index).repeat(64),
    verifier_wasm_sha256: "c".repeat(64),
  })),
);

export function attestation(id: bigint, changes: Partial<StoredAttestation> = {}): StoredAttestation {
  return {
    attestationId: id,
    contextHash: 7_000n + id,
    finalRoot: 9_000n + id,
    totalLiabilities: 1_000_000n + id,
    snapshotLedger: 5_000_000 + Number(id) * 100,
    reserveSum: 2_000_000n + id,
    attestedLedger: 5_000_010 + Number(id) * 100,
    ...changes,
  };
}

export function observation(id: bigint, changes: Partial<StoredReserveObservation> = {}): StoredReserveObservation {
  return {
    observationId: id,
    observedSum: 3_000_000n + id,
    observedLedger: 5_500_000 + Number(id) * 10,
    reserveSetHash: 0x99n,
    attestationId: 2n,
    belowAttested: false,
    ...changes,
  };
}

/** Two attestations, three observations, the second of which fell low. */
export function registeredAsset(changes: Partial<FakeAsset> = {}): FakeAsset {
  const latest = attestation(2n);
  const record: AssetRecord = {
    authority: AUTHORITY,
    tier: "ContractAdministrator",
    reserves: [RESERVE],
    reserveSetHash: 0x99n,
    attestation: latest,
  };
  return {
    record,
    attestations: [attestation(1n), latest],
    observations: [
      observation(1n),
      observation(2n, { observedSum: 1_500_000n, belowAttested: true }),
      observation(3n),
    ],
    status: { observationCount: 3n, firstLowObservation: 2n },
    disputes: [],
    ...changes,
  };
}

export function registries(asset: FakeAsset = registeredAsset()): Record<string, FakeRegistryContract> {
  return {
    [REGISTRY]: { assets: { [ASSET]: asset } },
    [LEGACY_REGISTRY]: { assets: { [ASSET]: asset }, legacy: true },
  };
}

/** One reader of the explorer against a fake endpoint. */
export function readerOf(endpoint: FakeEndpoint, log: Log = SILENT_LOG): Reader {
  const config = { network: NETWORK, rpcUrl: endpoint.url, networkPassphrase: TEST_PASSPHRASE, allowHttp: true };
  return { server: openServer(config), config, readOptions: {}, deploymentsText: DEPLOYMENTS, log };
}

/** An answer whose body is text: a page, a stylesheet, or a redirect. */
export type TextAnswer = ExplorerResponse & { readonly body: string };

/** The answer with its body as text. A font answer carries bytes, and no test of a page expects one. */
export function asText(answer: ExplorerResponse): TextAnswer {
  const { body } = answer;
  if (typeof body !== "string") {
    throw new Error("the explorer answered bytes where the test expects text");
  }
  return { ...answer, body };
}

/** A fake endpoint and a function that answers one GET request through the routes. */
export async function explorerAgainst(state: Record<string, FakeRegistryContract> = registries()): Promise<{
  endpoint: FakeEndpoint;
  get: (target: string) => Promise<TextAnswer>;
}> {
  const endpoint = await startFakeRegistry(state);
  const reader = readerOf(endpoint);
  return { endpoint, get: async (target) => asText(await route({ method: "GET", target }, reader)) };
}

/** The text of some markup, with the tags removed and the spaces joined. */
export function textOf(markup: string): string {
  return markup.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

/** The markup of the section with this identifier, up to its own closing tag. */
export function sectionOf(markup: string, id: string): string {
  const opening = markup.indexOf(`<section id="${id}"`);
  if (opening < 0) {
    throw new Error(`the markup carries no section ${id}`);
  }
  let depth = 0;
  let at = opening;
  for (;;) {
    const nextOpen = markup.indexOf("<section", at + 1);
    const nextClose = markup.indexOf("</section>", at + 1);
    if (nextClose < 0) {
      throw new Error(`the section ${id} never closes`);
    }
    if (nextOpen >= 0 && nextOpen < nextClose) {
      depth += 1;
      at = nextOpen;
      continue;
    }
    if (depth === 0) {
      return markup.slice(opening, nextClose + "</section>".length);
    }
    depth -= 1;
    at = nextClose;
  }
}
