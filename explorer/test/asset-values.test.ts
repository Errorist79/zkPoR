/**
 * The values of the asset page against the values of the registry getters.
 *
 * The fake endpoint answers each getter from the test registry state. Each case
 * reads the machine-readable fields of the page and compares them with that
 * state. Other cases check each unavailable state of the page.
 */

import { afterEach, describe, expect, it } from "vitest";
import { ATTESTATION_MAX_AGE_LEDGERS, groupedDigits } from "@zkpor/sdk";
import { SECTION_IDS, SUMMARY_ROWS } from "../src/constants.js";
import { assetPath } from "../src/paths.js";
import type { FakeAsset, FakeEndpoint } from "./fake-registry.js";
import { fieldsOf, single } from "../src/fields.js";
import {
  ASSET,
  LEGACY_REGISTRY,
  NETWORK_ID,
  REGISTRY,
  attestation,
  explorerAgainst,
  observation,
  registeredAsset,
  registries,
  sectionOf,
  textOf,
} from "./support.js";

const opened: FakeEndpoint[] = [];

afterEach(async () => {
  await Promise.all(opened.splice(0).map((endpoint) => endpoint.close()));
});

/** The markup of the asset page against one asset state, and the endpoint that answered. */
async function pageOf(asset: FakeAsset = registeredAsset(), prepare: (endpoint: FakeEndpoint) => void = () => {}) {
  const { endpoint, get } = await explorerAgainst(registries(asset));
  opened.push(endpoint);
  prepare(endpoint);
  const answer = await get(assetPath({ registry: REGISTRY, asset: ASSET }));
  return { answer, markup: answer.body, fields: fieldsOf(answer.body), endpoint };
}

describe("the values of the asset page", () => {
  it("equal the values that the getters return", async () => {
    const asset = registeredAsset();
    const { answer, fields } = await pageOf(asset);
    expect(answer.status).toBe(200);
    const latest = asset.attestations[1];
    const latestObservation = asset.observations[2];
    const firstLow = asset.observations[1];
    if (latest === undefined || latestObservation === undefined || firstLow === undefined) {
      throw new Error("the test state lacks a record");
    }
    expect(single(fields, "attestation_count")).toBe("2");
    expect(single(fields, "latest_attestation.attestation_id")).toBe(latest.attestationId.toString());
    expect(single(fields, "latest_attestation.total_liabilities")).toBe(latest.totalLiabilities.toString());
    expect(single(fields, "latest_attestation.reserve_sum")).toBe(latest.reserveSum.toString());
    expect(single(fields, "latest_attestation.snapshot_ledger")).toBe(String(latest.snapshotLedger));
    expect(single(fields, "latest_attestation.attested_ledger")).toBe(String(latest.attestedLedger));
    expect(single(fields, "latest_attestation.final_root")).toBe(latest.finalRoot.toString());
    expect(single(fields, "latest_attestation.context_hash")).toBe(latest.contextHash.toString());
    expect(single(fields, "observation_count")).toBe("3");
    for (const [prefix, stored] of [
      ["latest_observation", latestObservation],
      ["first_low_observation", firstLow],
    ] as const) {
      expect(single(fields, `${prefix}.observation_id`)).toBe(stored.observationId.toString());
      expect(single(fields, `${prefix}.observed_sum`)).toBe(stored.observedSum.toString());
      expect(single(fields, `${prefix}.observed_ledger`)).toBe(String(stored.observedLedger));
      expect(single(fields, `${prefix}.attestation_id`)).toBe(String(stored.attestationId));
      expect(single(fields, `${prefix}.below_attested`)).toBe(String(stored.belowAttested));
      expect(single(fields, `${prefix}.reserve_set_hash`)).toBe(stored.reserveSetHash.toString());
    }
    expect(single(fields, "entry.authority")).toBe(asset.record.authority);
    expect(single(fields, "entry.tier")).toBe(asset.record.tier);
    expect(fields.get("entry.reserve")).toEqual(asset.record.reserves);
    expect(single(fields, "entry.reserve_set_hash")).toBe(asset.record.reserveSetHash.toString());
    expect(single(fields, "network.network_id")).toBe(NETWORK_ID);
  });

  it("shows each quantity with grouped digits", async () => {
    const asset = registeredAsset();
    const { markup } = await pageOf(asset);
    const section = textOf(sectionOf(markup, SECTION_IDS.attestation));
    expect(section).toContain(groupedDigits(asset.attestations[1]?.totalLiabilities ?? 0n));
    expect(section).toContain(groupedDigits(asset.attestations[1]?.reserveSum ?? 0n));
  });

  it("labels each section with its getter and the ledger of that read", async () => {
    const ledgers = {
      entry: 6_000_001,
      attestation_count: 6_000_002,
      get_attestation: 6_000_003,
      observation_status: 6_000_004,
      get_observation: 6_000_005,
    };
    const { markup } = await pageOf(registeredAsset(), (endpoint) => {
      endpoint.chain.ledgerOf = ledgers;
    });
    const stamp = (call: keyof typeof ledgers) => `read L ${ledgers[call]} · ${call}`;
    const attestationText = textOf(sectionOf(markup, SECTION_IDS.attestation));
    expect(attestationText).toContain(stamp("attestation_count"));
    expect(attestationText).toContain(stamp("get_attestation"));
    const observationText = textOf(sectionOf(markup, SECTION_IDS.observations));
    expect(observationText).toContain(stamp("observation_status"));
    expect(observationText).toContain(stamp("get_observation"));
    expect(textOf(sectionOf(markup, SECTION_IDS.registration))).toContain(stamp("entry"));
    expect(textOf(markup)).toContain("Read at ledger 6000005.");
  });

  it("places every record ledger before the ledger of the read", async () => {
    const asset = registeredAsset();
    const { markup } = await pageOf(asset);
    const line = textOf(sectionOf(markup, SECTION_IDS.ledgerLine));
    const latest = asset.attestations[1];
    const observed = asset.observations[2];
    if (latest === undefined || observed === undefined) {
      throw new Error("the test state lacks a record");
    }
    const before = (ledger: number) => `${groupedDigits(BigInt(6_000_000 - ledger))} ledgers before the read`;
    expect(line).toContain(`L ${latest.snapshotLedger} Snapshot of the liabilities, attestation 2 ${before(latest.snapshotLedger)}`);
    expect(line).toContain(`L ${observed.observedLedger} Latest observation 3 ${before(observed.observedLedger)}`);
    expect(line).toMatch(/First low observation 2 .* Latest observation 3 .* L 6000000 This page read the registry now$/);
  });

  it("shows the newest entries of each kind, newest first, with the values of their getters", async () => {
    const attestations = Array.from({ length: SUMMARY_ROWS + 2 }, (_, index) => attestation(BigInt(index + 1)));
    const observations = Array.from({ length: SUMMARY_ROWS + 2 }, (_, index) => observation(BigInt(index + 1)));
    const newest = <T,>(entries: readonly T[]) => entries.slice(-SUMMARY_ROWS).reverse();
    const { fields } = await pageOf(
      registeredAsset({
        attestations,
        observations,
        status: { observationCount: BigInt(observations.length), firstLowObservation: undefined },
      }),
    );
    expect(fields.get("recent_attestation.attestation_id")).toEqual(newest(attestations).map((entry) => entry.attestationId.toString()));
    expect(fields.get("recent_attestation.reserve_sum")).toEqual(newest(attestations).map((entry) => entry.reserveSum.toString()));
    expect(fields.get("recent_attestation.total_liabilities")).toEqual(
      newest(attestations).map((entry) => entry.totalLiabilities.toString()),
    );
    expect(fields.get("recent_observation.observation_id")).toEqual(newest(observations).map((entry) => entry.observationId.toString()));
    expect(fields.get("recent_observation.observed_sum")).toEqual(newest(observations).map((entry) => entry.observedSum.toString()));
  });
});

describe("the statements that the page makes from the values", () => {
  it("states a shortfall when the reserves are below the liabilities", async () => {
    const short = attestation(2n, { reserveSum: 999_999n });
    const asset = registeredAsset({ attestations: [attestation(1n), short] });
    const { markup } = await pageOf(asset);
    expect(textOf(sectionOf(markup, SECTION_IDS.attestation))).toContain("The reserves fall short of the liabilities");
    expect(markup).toContain('class="bar-short"');
  });

  it("states that the claim is current through the last ledger of the age window, and lapsed after it", async () => {
    const lastLedger = attestation(2n).snapshotLedger + ATTESTATION_MAX_AGE_LEDGERS;
    const current = await pageOf(registeredAsset(), (endpoint) => {
      endpoint.chain.latestLedger = lastLedger;
    });
    expect(textOf(sectionOf(current.markup, SECTION_IDS.claim))).toContain(`Current through ledger ${lastLedger}`);
    const lapsed = await pageOf(registeredAsset(), (endpoint) => {
      endpoint.chain.latestLedger = lastLedger + 1;
    });
    expect(textOf(sectionOf(lapsed.markup, SECTION_IDS.claim))).toContain(
      `Lapsed. The age window ended at ledger ${lastLedger}.`,
    );
  });

  it("states that the claim is not current after a reserve change, also inside the age window", async () => {
    const asset = registeredAsset();
    const { markup } = await pageOf({ ...asset, record: { ...asset.record, attestation: undefined } }, (endpoint) => {
      endpoint.chain.latestLedger = attestation(2n).snapshotLedger + 1;
    });
    const section = textOf(sectionOf(markup, SECTION_IDS.claim));
    expect(section).toContain("Not current. The authority changed the reserve set after this attestation");
    expect(section).not.toContain("Current through");
  });

  it("states an observation without a baseline, and an observation of an earlier reserve set", async () => {
    const asset = registeredAsset({
      observations: [observation(1n), observation(2n, { belowAttested: true }), observation(3n, { attestationId: undefined, reserveSetHash: 0x55n })],
    });
    const { markup, fields } = await pageOf(asset);
    expect(single(fields, "latest_observation.attestation_id")).toBe("none");
    const section = textOf(sectionOf(markup, SECTION_IDS.observations));
    expect(section).toContain("no comparison occurred");
    expect(section).toContain("An earlier reserve set.");
  });
});

describe("the unavailable states of the asset page", () => {
  it("shows no attestation value when the count does not read", async () => {
    const { markup, fields } = await pageOf(registeredAsset(), (endpoint) => endpoint.chain.failing.add("attestation_count"));
    const section = textOf(sectionOf(markup, SECTION_IDS.attestation));
    expect(section).toContain("Unavailable:");
    expect(section).toContain("This is not a result.");
    expect([...fields.keys()].filter((name) => name.startsWith("latest_attestation"))).toEqual([]);
    expect(fields.has("observation_count")).toBe(true);
  });

  it("shows the count and no record when the counted record does not read", async () => {
    const asset = registeredAsset();
    const { markup, fields } = await pageOf({ ...asset, attestations: asset.attestations.slice(0, 1), attestationCount: 2n });
    expect(single(fields, "attestation_count")).toBe("2");
    expect(textOf(sectionOf(markup, SECTION_IDS.attestation))).toContain("Unavailable: the attestation count names the missing record 2");
    expect(fields.has("latest_attestation.total_liabilities")).toBe(false);
  });

  it("shows the observations as unavailable on a registry without stored observations", async () => {
    const { endpoint, get } = await explorerAgainst(registries());
    opened.push(endpoint);
    const markup = (await get(assetPath({ registry: LEGACY_REGISTRY, asset: ASSET }))).body;
    const section = textOf(sectionOf(markup, SECTION_IDS.observations));
    expect(section).toMatch(/Unavailable: .*MissingValue/);
    expect(section).not.toContain("holds no observation");
    expect([...fieldsOf(markup).keys()].filter((name) => name.includes("observation"))).toEqual([]);
  });

  it("shows a first low marker that names a record which is not low as unavailable", async () => {
    const { markup } = await pageOf(registeredAsset({ status: { observationCount: 3n, firstLowObservation: 1n } }));
    expect(textOf(sectionOf(markup, SECTION_IDS.observations))).toContain(
      "Unavailable: the first-low marker names an observation that is not low",
    );
  });

  it("states that the registry holds no record when the counts are zero", async () => {
    const { markup } = await pageOf(
      registeredAsset({ attestations: [], observations: [], status: { observationCount: 0n, firstLowObservation: undefined } }),
    );
    expect(textOf(sectionOf(markup, SECTION_IDS.attestation))).toContain("The registry holds no attestation for this asset");
    const observations = textOf(sectionOf(markup, SECTION_IDS.observations));
    expect(observations).toContain("The registry holds no observation for this asset");
    expect(observations).toContain("No observation fell below its baseline");
  });
});
