/**
 * The live check against a running explorer.
 *
 * The explorer and the check read two fake endpoints. When the two hold the
 * same state, every page passes. When the check reads other values, the check
 * names the field that differs.
 */

import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { openServer } from "@zkpor/sdk";
import { checkExplorer } from "../src/check.js";
import { openExplorer } from "../src/server.js";
import type { FakeAsset, FakeEndpoint } from "./fake-registry.js";
import { TEST_PASSPHRASE, startFakeRegistry } from "./fake-registry.js";
import { ASSET, AUTHORITY, NETWORK, REGISTRY, attestation, readerOf, registeredAsset, registries } from "./support.js";

const IDENTIFIER = 0x77n;
const opened: { close: () => Promise<void> }[] = [];

afterEach(async () => {
  await Promise.all(opened.splice(0).map((each) => each.close()));
});

function closing(server: Server) {
  return {
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

const withDispute = (asset: FakeAsset = registeredAsset()): FakeAsset => ({
  ...asset,
  disputes: [
    {
      disputer: AUTHORITY,
      origin: { kind: "email", keyId: 1n },
      targetId: 2n,
      identifier: IDENTIFIER,
      openedLedger: 5_990_000,
      deadline: 6_041_840,
      status: "Open",
      closedLedger: 0,
      burnedBond: 0n,
    },
  ],
});

/** Runs the check: the explorer reads one state, and the check reads another. */
async function check(shown: FakeAsset, read: FakeAsset) {
  const explorerEndpoint: FakeEndpoint = await startFakeRegistry(registries(shown));
  const checkEndpoint: FakeEndpoint = await startFakeRegistry(registries(read));
  opened.push(explorerEndpoint, checkEndpoint);
  const listener = await openExplorer({ port: 0, reader: readerOf(explorerEndpoint) });
  opened.push(closing(listener));
  const bound = listener.address();
  if (bound === null || typeof bound === "string") {
    throw new Error("the explorer bound no port");
  }
  const config = { network: NETWORK, rpcUrl: checkEndpoint.url, networkPassphrase: TEST_PASSPHRASE, allowHttp: true };
  return checkExplorer({
    explorer: `http://127.0.0.1:${bound.port}`,
    key: { registry: REGISTRY, asset: ASSET },
    disputes: [{ targetId: 2n, identifier: IDENTIFIER }],
    server: openServer(config),
    config,
    readOptions: {},
  });
}

describe("the live check", () => {
  it("passes every page when the explorer shows the values of the getters", async () => {
    const results = await check(withDispute(), withDispute());
    expect(results.flatMap((result) => result.problems)).toEqual([]);
    expect(results.map((result) => result.path)).toEqual([
      `/registries/${REGISTRY}/assets/${ASSET}`,
      `/registries/${REGISTRY}/assets/${ASSET}/attestations?from=1`,
      `/registries/${REGISTRY}/assets/${ASSET}/attestations/1`,
      `/registries/${REGISTRY}/assets/${ASSET}/attestations/2`,
      `/registries/${REGISTRY}/assets/${ASSET}/attestations/3`,
      `/registries/${REGISTRY}/assets/${ASSET}/observations?from=1`,
      `/registries/${REGISTRY}/assets/${ASSET}/observations/1`,
      `/registries/${REGISTRY}/assets/${ASSET}/observations/2`,
      `/registries/${REGISTRY}/assets/${ASSET}/observations/3`,
      `/registries/${REGISTRY}/assets/${ASSET}/attestations/2/disputes/0x${IDENTIFIER.toString(16).padStart(64, "0")}`,
    ]);
    expect(results.reduce((total, result) => total + result.fields, 0)).toBeGreaterThan(80);
  });

  it("names the field of a page that differs from its getter", async () => {
    const changed = withDispute();
    const results = await check(
      withDispute(),
      { ...changed, attestations: [attestation(1n, { reserveSum: 42n }), ...changed.attestations.slice(1)] },
    );
    const problems = results.flatMap((result) => result.problems.map((problem) => `${result.path} ${problem}`));
    expect(problems).toEqual([
      expect.stringMatching(/assets\/\w+ recent_attestation\.reserve_sum: the page shows \[2000002, 2000001\] and the getter returns \[2000002, 42\]/),
      expect.stringMatching(/attestations\?from=1 attestation\.reserve_sum: the page shows \[2000001, 2000002\] and the getter returns \[42, 2000002\]/),
      expect.stringMatching(/attestations\/1 attestation\.reserve_sum: the page shows \[2000001\] and the getter returns \[42\]/),
    ]);
  });

  it("fails a page that the explorer does not answer as the check expects", async () => {
    const results = await check(registeredAsset(), withDispute());
    const dispute = results.at(-1);
    expect(dispute?.problems).toEqual(["the explorer answered 404, and the check expects 200"]);
  });
});
