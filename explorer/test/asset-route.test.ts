/**
 * The asset route and the data adapter.
 *
 * The cases cover a registered asset, invalid input, an unrecorded registry, a
 * missing entry, and a failed read.
 */

import { afterEach, describe, expect, it } from "vitest";
import { CACHE_CONTROL, CONTENT_SECURITY_POLICY, SECTION_IDS } from "../src/constants.js";
import { FONTS } from "../src/fonts.js";
import { assetPath } from "../src/paths.js";
import { readAssetView, recordedRegistry } from "../src/reads.js";
import { responseHeaders, route } from "../src/routes.js";
import { startFakeRegistry } from "./fake-registry.js";
import type { FakeEndpoint } from "./fake-registry.js";
import {
  ASSET,
  AUTHORITY,
  LEGACY_REGISTRY,
  OTHER_ASSET,
  REGISTRY,
  UNRECORDED,
  explorerAgainst,
  readerOf,
  registeredAsset,
  registries,
  sectionOf,
  textOf,
} from "./support.js";

const opened: FakeEndpoint[] = [];

async function explorer(state = registries()) {
  const made = await explorerAgainst(state);
  opened.push(made.endpoint);
  return made;
}

afterEach(async () => {
  await Promise.all(opened.splice(0).map((endpoint) => endpoint.close()));
});

describe("the page of a registered asset", () => {
  it("identifies the network, the registry, and the asset", async () => {
    const { get } = await explorer();
    const answer = await get(assetPath({ registry: REGISTRY, asset: ASSET }));
    expect(answer.status).toBe(200);
    const network = textOf(sectionOf(answer.body, SECTION_IDS.network));
    expect(network).toContain("Test SDF Network ; September 2015");
    expect(network).toContain("cee0302d59844d32bdca915c8203dd44b33fbb7edc19051ea37abedf28ecd472");
    expect(network).toContain("30");
    const registry = textOf(sectionOf(answer.body, SECTION_IDS.registry));
    expect(registry).toContain(REGISTRY);
    expect(registry).toContain("2 of 2");
    expect(registry).toContain("the newest");
    expect(textOf(answer.body)).toContain(`Asset record ${ASSET}`);
    const registration = textOf(sectionOf(answer.body, SECTION_IDS.registration));
    expect(registration).toContain(AUTHORITY);
    expect(registration).toContain("read L 6000000 · entry");
  });

  it("carries the policy and no script", async () => {
    const { get } = await explorer();
    const answer = await get(assetPath({ registry: REGISTRY, asset: ASSET }));
    expect(responseHeaders(answer)["content-security-policy"]).toBe(CONTENT_SECURITY_POLICY);
    expect(answer.body).not.toContain("<script");
    expect(answer.body).not.toMatch(/\sstyle=/);
  });

  it("serves each font file with its type and a cache that keeps it, and reads nothing", async () => {
    const { endpoint } = await explorer();
    for (const font of Object.values(FONTS)) {
      const answer = await route({ method: "GET", target: font.path }, readerOf(endpoint));
      expect(answer.status).toBe(200);
      expect(responseHeaders(answer)["content-type"]).toBe("font/woff2");
      expect(responseHeaders(answer)["cache-control"]).toBe(CACHE_CONTROL.asset);
      expect(answer.body).toEqual(font.bytes);
    }
    for (const target of ["/fonts/other.woff2", "/fonts/geist.woff2/", "/fonts/geist.woff2/style.css", "/fonts/"]) {
      expect((await route({ method: "GET", target }, readerOf(endpoint))).status).toBe(404);
    }
    expect(endpoint.calls).toEqual([]);
  });
});

describe("input that the explorer refuses before a read", () => {
  it("answers 400 for an address that is not a contract, and reads nothing", async () => {
    const { get, endpoint } = await explorer();
    const answer = await get(`/registries/${REGISTRY}/assets/${AUTHORITY}`);
    expect(answer.status).toBe(400);
    expect(textOf(answer.body)).toContain("the asset must be a contract address");
    expect(endpoint.calls).toEqual([]);
  });

  it("answers 404 for a registry that the deployments file does not record, and reads nothing", async () => {
    const { get, endpoint } = await explorer();
    const answer = await get(assetPath({ registry: UNRECORDED, asset: ASSET }));
    expect(answer.status).toBe(404);
    expect(textOf(answer.body)).toContain(`records no registry ${UNRECORDED}`);
    expect(endpoint.calls).toEqual([]);
  });

  it("answers 404 for a path that names no page", async () => {
    const { get } = await explorer();
    expect((await get("/registries")).status).toBe(404);
  });

  it.each([`http://evil.example${assetPath({ registry: REGISTRY, asset: ASSET })}`, `//evil.example${assetPath({ registry: REGISTRY, asset: ASSET })}`, "*"])(
    "names no page for the request target %s, and reads nothing",
    async (target) => {
      const { get, endpoint } = await explorer();
      expect((await get(target)).status).toBe(404);
      expect(endpoint.calls).toEqual([]);
    },
  );

  it("answers 405 for a method that changes state", async () => {
    const { endpoint } = await explorer();
    const answer = await route({ method: "POST", target: assetPath({ registry: REGISTRY, asset: ASSET }) }, readerOf(endpoint));
    expect(answer.status).toBe(405);
    expect(responseHeaders(answer)["allow"]).toBe("GET, HEAD");
  });
});

describe("the form that opens an asset page", () => {
  it("redirects to the stable address of the page", async () => {
    const { get } = await explorer();
    const answer = await get(`/open?registry=${REGISTRY}&asset=${ASSET}`);
    expect(answer.status).toBe(303);
    expect(answer.location).toBe(assetPath({ registry: REGISTRY, asset: ASSET }));
  });

  it.each([
    [`registry=${UNRECORDED}&asset=${ASSET}`, `records no registry ${UNRECORDED}`],
    [`registry=${REGISTRY}&asset=nothing`, "the asset must be a contract address"],
    [`asset=${ASSET}`, "the registry must be a contract address"],
  ])("refuses %s on the form page", async (query, reason) => {
    const { get } = await explorer();
    const answer = await get(`/open?${query}`);
    expect(answer.status).toBe(400);
    expect(textOf(answer.body)).toContain(reason);
    expect(answer.body).toContain("<form");
  });
});

describe("a missing entry and a failed read", () => {
  it("answers 404 with the ledger when the registry holds no entry for the asset", async () => {
    const { get } = await explorer();
    const answer = await get(assetPath({ registry: REGISTRY, asset: OTHER_ASSET }));
    expect(answer.status).toBe(404);
    expect(textOf(answer.body)).toContain(`held no entry for the asset ${OTHER_ASSET} at ledger 6000000`);
    expect(textOf(answer.body)).toContain("The registry answered this.");
  });

  it("answers 503 and shows no record when the endpoint fails", async () => {
    const { get, endpoint } = await explorer();
    endpoint.chain.down = true;
    const answer = await get(assetPath({ registry: REGISTRY, asset: ASSET }));
    expect(answer.status).toBe(503);
    expect(textOf(answer.body)).toContain("This is not a result.");
    expect(answer.body).not.toContain(AUTHORITY);
  });

  it("answers 503 when the endpoint serves another network, before any registry read", async () => {
    const { get, endpoint } = await explorer();
    endpoint.chain.passphrase = "Public Global Stellar Network ; September 2015";
    const answer = await get(assetPath({ registry: REGISTRY, asset: ASSET }));
    expect(answer.status).toBe(503);
    expect(textOf(answer.body)).toContain("the endpoint serves the network");
    expect(endpoint.calls).toEqual(["getNetwork"]);
  });

  it("answers 503 when the entry read fails without a contract code", async () => {
    const { get, endpoint } = await explorer();
    endpoint.chain.failing.add("entry");
    const answer = await get(assetPath({ registry: REGISTRY, asset: ASSET }));
    expect(answer.status).toBe(503);
    expect(textOf(answer.body)).toContain("MissingValue");
  });

  it("shows the page and marks the observations unavailable on a registry without stored observations", async () => {
    const { get } = await explorer();
    const answer = await get(assetPath({ registry: LEGACY_REGISTRY, asset: ASSET }));
    expect(answer.status).toBe(200);
    expect(textOf(sectionOf(answer.body, SECTION_IDS.attestation))).toContain("Attestation 2 of 2 read L");
    expect(textOf(sectionOf(answer.body, SECTION_IDS.observations))).toMatch(/Unavailable: .*MissingValue/);
  });
});

describe("the data adapter", () => {
  async function viewOf(asset = registeredAsset()) {
    const endpoint = await startFakeRegistry(registries(asset));
    opened.push(endpoint);
    const reader = readerOf(endpoint);
    const identity = recordedRegistry(reader, REGISTRY);
    if (identity === undefined) {
      throw new Error("the test registry is not recorded");
    }
    const outcome = await readAssetView(reader, identity, ASSET);
    if (outcome.kind !== "found") {
      throw new Error(`the test asset read as ${outcome.kind}`);
    }
    return outcome.value;
  }

  it("reads the latest attestation, the latest observation, and the first low observation", async () => {
    const view = await viewOf();
    expect(view.attestations.latest).toMatchObject({ kind: "available", value: { attestationId: 2n } });
    expect(view.observations.latest).toMatchObject({ kind: "available", value: { observationId: 3n } });
    expect(view.observations.firstLow).toMatchObject({ kind: "available", value: { observationId: 2n } });
  });

  it("reads no latest entry when the counts are zero", async () => {
    const view = await viewOf(
      registeredAsset({ attestations: [], observations: [], status: { observationCount: 0n, firstLowObservation: undefined } }),
    );
    expect(view.attestations.count).toMatchObject({ kind: "available", value: 0n });
    expect(view.attestations.latest).toBeUndefined();
    expect(view.observations.latest).toBeUndefined();
    expect(view.observations.firstLow).toBeUndefined();
  });

  it("reports a missing counted record as unavailable, never as an empty record", async () => {
    const asset = registeredAsset();
    const view = await viewOf({
      ...asset,
      attestations: asset.attestations.slice(0, 1),
      attestationCount: 2n,
      observations: asset.observations.slice(0, 2),
    });
    expect(view.attestations.latest).toEqual({ kind: "unavailable", reason: "the attestation count names the missing record 2" });
    expect(view.observations.latest).toEqual({ kind: "unavailable", reason: "the observation status names the missing record 3" });
  });

  it("refuses a first-low marker that names an observation that is not low", async () => {
    const view = await viewOf(registeredAsset({ status: { observationCount: 3n, firstLowObservation: 1n } }));
    expect(view.observations.firstLow).toEqual({
      kind: "unavailable",
      reason: "the first-low marker names an observation that is not low",
    });
  });
});
