/**
 * The list pages, the entry pages, and the exact dispute lookup.
 *
 * Each case compares the fields of a page with the test registry state that
 * the fake endpoint answers from. Other cases check the limits of each view:
 * the first and last page, an identifier out of range, malformed input, and a
 * failed read.
 */

import { afterEach, describe, expect, it } from "vitest";
import { FR_MODULUS, MAX_U64, toHex } from "@zkpor/sdk";
import type { DisputeRecord } from "@zkpor/sdk";
import { ENTRY_PAGE_SIZE, SECTION_IDS } from "../src/constants.js";
import {
  attestationPath,
  attestationsPath,
  disputePath,
  disputesPath,
  observationPath,
  observationsPath,
} from "../src/paths.js";
import type { FakeAsset, FakeEndpoint } from "./fake-registry.js";
import { fieldsOf, single } from "../src/fields.js";
import {
  ASSET,
  AUTHORITY,
  LEGACY_REGISTRY,
  OTHER_ASSET,
  REGISTRY,
  UNRECORDED,
  attestation,
  explorerAgainst,
  observation,
  registeredAsset,
  registries,
  sectionOf,
  textOf,
} from "./support.js";

const KEY = { registry: REGISTRY, asset: ASSET };
const opened: FakeEndpoint[] = [];

afterEach(async () => {
  await Promise.all(opened.splice(0).map((endpoint) => endpoint.close()));
});

async function explorer(asset: FakeAsset = registeredAsset()) {
  const made = await explorerAgainst(registries(asset));
  opened.push(made.endpoint);
  return made;
}

/** An asset with this many attestations and observations. */
function assetWith(count: number): FakeAsset {
  const ids = Array.from({ length: count }, (_, index) => BigInt(index + 1));
  const attestations = ids.map((id) => attestation(id));
  const latest = attestations.at(-1);
  const base = registeredAsset();
  return {
    ...base,
    record: { ...base.record, attestation: latest },
    attestations,
    observations: ids.map((id) => observation(id, { attestationId: id })),
    status: { observationCount: BigInt(count), firstLowObservation: undefined },
  };
}

const DISPUTE: DisputeRecord = {
  disputer: AUTHORITY,
  origin: { kind: "inclusion", attestationId: 1n },
  targetId: 2n,
  identifier: 0x2c068b7cd72d90ef8d8016392fb933090829acda2674a4fd9b0314b277ff587an,
  openedLedger: 5_990_000,
  deadline: 6_041_840,
  status: "Open",
  closedLedger: 0,
  burnedBond: 0n,
};

describe("the attestation and observation lists", () => {
  it("shows the newest page by default, and each row equals its getter", async () => {
    const asset = assetWith(25);
    const { get } = await explorer(asset);
    const answer = await get(attestationsPath(KEY));
    expect(answer.status).toBe(200);
    const fields = fieldsOf(answer.body);
    expect(fields.get("attestation.attestation_id")).toEqual(Array.from({ length: 10 }, (_, index) => String(16 + index)));
    expect(fields.get("attestation.total_liabilities")).toEqual(
      asset.attestations.slice(15).map((entry) => entry.totalLiabilities.toString()),
    );
    expect(fields.get("attestation.attested_ledger")).toEqual(
      asset.attestations.slice(15).map((entry) => String(entry.attestedLedger)),
    );
    expect(single(fields, "page.count")).toBe("25");
    expect(answer.body).toContain(`href="${attestationPath(KEY, 16n)}"`);
    expect(answer.body).toContain(`href="${attestationsPath(KEY, 6n)}"`);
    expect(textOf(answer.body)).toContain("No later entries");
  });

  it("pages forward and back by first ID, and the last page holds the rest", async () => {
    const { get } = await explorer(assetWith(25));
    const first = await get(attestationsPath(KEY, 1n));
    expect(fieldsOf(first.body).get("attestation.attestation_id")?.length).toBe(ENTRY_PAGE_SIZE);
    expect(textOf(first.body)).toContain("No earlier entries");
    expect(first.body).toContain(`href="${attestationsPath(KEY, 11n)}"`);
    const last = await get(attestationsPath(KEY, 21n));
    expect(fieldsOf(last.body).get("attestation.attestation_id")).toEqual(["21", "22", "23", "24", "25"]);
    expect(last.body).toContain(`href="${attestationsPath(KEY, 11n)}"`);
  });

  it("answers 404 with the count for a page that starts after the last entry", async () => {
    const { get } = await explorer(assetWith(25));
    const answer = await get(attestationsPath(KEY, 26n));
    expect(answer.status).toBe(404);
    expect(textOf(answer.body)).toContain("The registry holds 25 attestation entries for this asset, so no page starts at ID 26");
    expect(textOf(answer.body)).toContain("The registry answered this.");
  });

  it.each(["0", "01", "abc", "-1", (MAX_U64 + 1n).toString(), ""])("refuses the first ID %j and reads nothing", async (from) => {
    const { get, endpoint } = await explorer();
    const answer = await get(`${attestationsPath(KEY)}?from=${from}`);
    expect(answer.status).toBe(400);
    expect(endpoint.calls).toEqual([]);
  });

  it("states that the registry holds no entry when the count is zero", async () => {
    const { get } = await explorer(assetWith(0));
    const answer = await get(observationsPath(KEY));
    expect(answer.status).toBe(200);
    expect(textOf(answer.body)).toContain("The registry holds no entry of this kind for this asset");
    expect(single(fieldsOf(answer.body), "page.count")).toBe("0");
  });

  it("lists observations with their baseline links, and each row equals its getter", async () => {
    const asset = assetWith(3);
    const { get } = await explorer(asset);
    const answer = await get(observationsPath(KEY));
    const fields = fieldsOf(answer.body);
    expect(fields.get("observation.observation_id")).toEqual(["1", "2", "3"]);
    expect(fields.get("observation.observed_sum")).toEqual(asset.observations.map((entry) => entry.observedSum.toString()));
    expect(fields.get("observation.below_attested")).toEqual(["false", "false", "false"]);
    expect(answer.body).toContain(`href="${attestationPath(KEY, 3n)}"`);
    expect(answer.body).toContain(`href="${observationPath(KEY, 2n)}"`);
  });

  it("answers 503 for a list when a counted record does not read", async () => {
    const asset = assetWith(3);
    const { get } = await explorer({ ...asset, attestations: asset.attestations.slice(0, 2) , attestationCount: 3n });
    const answer = await get(attestationsPath(KEY));
    expect(answer.status).toBe(503);
    expect(textOf(answer.body)).toContain("missing record 3");
    expect(fieldsOf(answer.body).size).toBe(0);
  });

  it("answers 503 for the observation list of a registry without stored observations", async () => {
    const { endpoint, get } = await explorerAgainst(registries());
    opened.push(endpoint);
    const answer = await get(observationsPath({ registry: LEGACY_REGISTRY, asset: ASSET }));
    expect(answer.status).toBe(503);
    expect(textOf(answer.body)).toContain("MissingValue");
  });

  it("answers 404 for an asset without an entry and for a registry that is not recorded", async () => {
    const { get, endpoint } = await explorer();
    expect((await get(attestationsPath({ registry: REGISTRY, asset: OTHER_ASSET }))).status).toBe(404);
    endpoint.calls.splice(0);
    const unrecorded = await get(observationsPath({ registry: UNRECORDED, asset: ASSET }));
    expect(unrecorded.status).toBe(404);
    expect(endpoint.calls).toEqual([]);
  });
});

describe("the entry pages", () => {
  it("shows one attestation with every value of its getter, at a stable address", async () => {
    const asset = registeredAsset();
    const stored = asset.attestations[0];
    if (stored === undefined) {
      throw new Error("the test state lacks attestation 1");
    }
    const { get } = await explorer(asset);
    const answer = await get(attestationPath(KEY, 1n));
    expect(answer.status).toBe(200);
    const fields = fieldsOf(answer.body);
    expect(single(fields, "attestation.attestation_id")).toBe("1");
    expect(single(fields, "attestation.total_liabilities")).toBe(stored.totalLiabilities.toString());
    expect(single(fields, "attestation.reserve_sum")).toBe(stored.reserveSum.toString());
    expect(single(fields, "attestation.snapshot_ledger")).toBe(String(stored.snapshotLedger));
    expect(single(fields, "attestation.attested_ledger")).toBe(String(stored.attestedLedger));
    expect(single(fields, "attestation.final_root")).toBe(stored.finalRoot.toString());
    expect(single(fields, "attestation.context_hash")).toBe(stored.contextHash.toString());
    expect(single(fields, "attestation_count")).toBe("2");
    const entry = textOf(sectionOf(answer.body, SECTION_IDS.entry));
    expect(entry).toContain("read L 6000000 · get_attestation");
    expect(entry).toContain("A later attestation exists: attestation 2");
  });

  it("answers 404 with the count for an attestation ID after the last entry", async () => {
    const { get } = await explorer();
    const answer = await get(attestationPath(KEY, 3n));
    expect(answer.status).toBe(404);
    expect(textOf(answer.body)).toContain("The registry holds 2 attestation entries for this asset and no attestation 3");
  });

  it("answers 503 when a record inside the count does not read", async () => {
    const asset = registeredAsset();
    const { get } = await explorer({ ...asset, attestations: asset.attestations.slice(0, 1), attestationCount: 2n });
    const answer = await get(attestationPath(KEY, 2n));
    expect(answer.status).toBe(503);
    expect(textOf(answer.body)).toContain("the attestation count names the missing record 2");
  });

  it.each(["0", "01", "x", (MAX_U64 + 1n).toString()])("refuses the entry ID %j and reads nothing", async (id) => {
    const { get, endpoint } = await explorer();
    const answer = await get(`${attestationsPath(KEY)}/${id}`);
    expect(answer.status).toBe(400);
    expect(endpoint.calls).toEqual([]);
  });

  it("shows one observation with every value of its getter", async () => {
    const asset = registeredAsset();
    const stored = asset.observations[1];
    if (stored === undefined) {
      throw new Error("the test state lacks observation 2");
    }
    const { get } = await explorer(asset);
    const answer = await get(observationPath(KEY, 2n));
    expect(answer.status).toBe(200);
    const fields = fieldsOf(answer.body);
    expect(single(fields, "observation.observation_id")).toBe("2");
    expect(single(fields, "observation.observed_sum")).toBe(stored.observedSum.toString());
    expect(single(fields, "observation.observed_ledger")).toBe(String(stored.observedLedger));
    expect(single(fields, "observation.attestation_id")).toBe(String(stored.attestationId));
    expect(single(fields, "observation.below_attested")).toBe("true");
    expect(single(fields, "observation_count")).toBe("3");
    expect(answer.body).toContain(`href="${attestationPath(KEY, 2n)}"`);
  });

  it("answers 404 for an observation ID after the last entry", async () => {
    const { get } = await explorer();
    const answer = await get(observationPath(KEY, 4n));
    expect(answer.status).toBe(404);
    expect(textOf(answer.body)).toContain("The registry holds 3 observation entries for this asset and no observation 4");
  });
});

describe("the exact dispute lookup", () => {
  it("shows the form and states that the explorer lists no disputes", async () => {
    const { get, endpoint } = await explorer();
    const answer = await get(disputesPath(KEY));
    expect(answer.status).toBe(200);
    expect(endpoint.calls).toEqual([]);
    expect(answer.body).toContain("<form");
    expect(textOf(answer.body)).toContain("The registry keeps no list of disputes.");
  });

  it("redirects a valid lookup to the stable address of the dispute, before any read", async () => {
    const { get, endpoint } = await explorer();
    const answer = await get(`${disputesPath(KEY)}?target=2&identifier=0x2C068B7CD72D90EF8D8016392FB933090829ACDA2674A4FD9B0314B277FF587A`);
    expect(answer.status).toBe(303);
    expect(answer.location).toBe(disputePath(KEY, 2n, DISPUTE.identifier));
    expect(endpoint.calls).toEqual([]);
    const short = await get(`${disputesPath(KEY)}?target=2&identifier=0x7`);
    expect(short.location).toBe(`${attestationPath(KEY, 2n)}/disputes/${toHex(7n)}`);
  });

  it.each([
    ["target=0&identifier=0x7", "the target attestation ID must be a whole number"],
    ["target=two&identifier=0x7", "the target attestation ID must be a whole number"],
    ["target=2&identifier=7", "the dispute identifier must be 0x and 1 to 64 hexadecimal digits"],
    ["target=2&identifier=0x0", "the dispute identifier must be a nonzero field element"],
    [`target=2&identifier=0x${FR_MODULUS.toString(16)}`, "the dispute identifier must be a nonzero field element"],
    [`target=2&identifier=0x${"1".repeat(65)}`, "the dispute identifier must be 0x and 1 to 64 hexadecimal digits"],
    ["target=2", "the dispute identifier must be 0x and 1 to 64 hexadecimal digits"],
  ])("refuses the lookup %s on the form page, and reads nothing", async (query, reason) => {
    const { get, endpoint } = await explorer();
    endpoint.chain.down = true;
    const answer = await get(`${disputesPath(KEY)}?${query}`);
    expect(answer.status).toBe(400);
    expect(textOf(answer.body)).toContain(reason);
    expect(answer.body).toContain("<form");
    expect(endpoint.calls).toEqual([]);
  });

  it("shows a dispute with every value of its getter", async () => {
    const { get } = await explorer(registeredAsset({ disputes: [DISPUTE] }));
    const answer = await get(disputePath(KEY, 2n, DISPUTE.identifier));
    expect(answer.status).toBe(200);
    const fields = fieldsOf(answer.body);
    expect(single(fields, "dispute.status")).toBe("Open");
    expect(single(fields, "dispute.target_id")).toBe("2");
    expect(single(fields, "dispute.identifier")).toBe(DISPUTE.identifier.toString());
    expect(single(fields, "dispute.origin")).toBe("inclusion:1");
    expect(single(fields, "dispute.disputer")).toBe(DISPUTE.disputer);
    expect(single(fields, "dispute.opened_ledger")).toBe(String(DISPUTE.openedLedger));
    expect(single(fields, "dispute.deadline")).toBe(String(DISPUTE.deadline));
    expect(single(fields, "dispute.closed_ledger")).toBe("0");
    expect(single(fields, "dispute.burned_bond")).toBe("0");
    const section = textOf(sectionOf(answer.body, SECTION_IDS.dispute));
    expect(section).toContain("read L 6000000 · get_dispute");
    expect(section).toContain(`Open. The authority can answer through ledger ${DISPUTE.deadline}.`);
  });

  it.each([
    [{ status: "Open" }, 6_041_840, "Open. The authority can answer through ledger 6041840."],
    [{ status: "Open" }, 6_041_841, "Open after its deadline at ledger 6041840."],
    [{ status: "Answered", closedLedger: 5_990_100 }, 6_000_000, "Answered at ledger 5990100."],
    [
      { status: "OmissionProven", closedLedger: 6_041_900, burnedBond: 1_000_000_000n },
      6_050_000,
      "It is not a cryptographic proof of omission.",
    ],
  ] as const)("states the meaning of the status %o", async (changes, ledger, statement) => {
    const { get, endpoint } = await explorer(registeredAsset({ disputes: [{ ...DISPUTE, ...changes }] }));
    endpoint.chain.latestLedger = ledger;
    const answer = await get(disputePath(KEY, 2n, DISPUTE.identifier));
    expect(textOf(sectionOf(answer.body, SECTION_IDS.dispute))).toContain(statement);
  });

  it("names the key of an email dispute", async () => {
    const email: DisputeRecord = { ...DISPUTE, origin: { kind: "email", keyId: 4n } };
    const { get } = await explorer(registeredAsset({ disputes: [email] }));
    const answer = await get(disputePath(KEY, 2n, DISPUTE.identifier));
    expect(single(fieldsOf(answer.body), "dispute.origin")).toBe("email:4");
    expect(textOf(answer.body)).toContain("A signed email under DKIM key 4");
  });

  it("answers 404 for a key that holds no dispute, and says that the registry answered", async () => {
    const { get } = await explorer(registeredAsset({ disputes: [DISPUTE] }));
    const answer = await get(disputePath(KEY, 1n, DISPUTE.identifier));
    expect(answer.status).toBe(404);
    const text = textOf(answer.body);
    expect(text).toContain(`The registry holds no dispute for target attestation 1 and identifier ${toHex(DISPUTE.identifier)}`);
    expect(text).toContain("The registry answered this.");
  });

  it("answers 404 for a dispute of an asset without an entry", async () => {
    const { get } = await explorer();
    const answer = await get(disputePath({ registry: REGISTRY, asset: OTHER_ASSET }, 2n, DISPUTE.identifier));
    expect(answer.status).toBe(404);
    expect(textOf(answer.body)).toContain("held no entry for the asset");
  });

  it.each([toHex(DISPUTE.identifier).toUpperCase().replace("0X", "0x"), "0x7"])(
    "refuses the identifier %s in a path, because only the canonical form names a page",
    async (identifier) => {
      const { get, endpoint } = await explorer();
      const answer = await get(`${attestationPath(KEY, 2n)}/disputes/${identifier}`);
      expect(answer.status).toBe(400);
      expect(textOf(answer.body)).toContain("the dispute identifier in a path must be in the form");
      expect(endpoint.calls).toEqual([]);
    },
  );

  it("answers 503 and shows no dispute when the endpoint fails", async () => {
    const { get, endpoint } = await explorer(registeredAsset({ disputes: [DISPUTE] }));
    endpoint.chain.failing.add("get_dispute");
    const answer = await get(disputePath(KEY, 2n, DISPUTE.identifier));
    expect(answer.status).toBe(503);
    expect(fieldsOf(answer.body).size).toBe(0);
  });
});
