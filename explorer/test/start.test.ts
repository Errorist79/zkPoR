/**
 * The command that starts the explorer, run as a process against a fake endpoint.
 *
 * The test builds the entry point into a directory that it owns. The result
 * then does not depend on a build of `dist` that another run can change.
 */

import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EXIT_USAGE } from "@zkpor/sdk";
import { PORT_ENV } from "../src/constants.js";
import { assetPath } from "../src/paths.js";
import { startFakeRegistry } from "./fake-registry.js";
import type { FakeEndpoint } from "./fake-registry.js";
import { ASSET, DEPLOYMENTS, REGISTRY, registries } from "./support.js";

const PACKAGE_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
// The build stays inside the package, so the entry point resolves the
// dependencies of the workspace.
const BUILDS = join(PACKAGE_ROOT, ".test-build");
mkdirSync(BUILDS, { recursive: true });
const work = mkdtempSync(join(BUILDS, "start-"));
const deployments = join(work, "deployments.json");
let main = "";
let endpoint: FakeEndpoint;

beforeAll(async () => {
  execFileSync("npx", ["tsup", "--out-dir", join(work, "dist")], { cwd: PACKAGE_ROOT, stdio: "ignore" });
  main = join(work, "dist", "main.js");
  writeFileSync(deployments, DEPLOYMENTS);
  endpoint = await startFakeRegistry(registries());
}, 120_000);

afterAll(async () => {
  await endpoint.close();
  rmSync(work, { recursive: true, force: true });
});

function environment(network: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env["PATH"],
    ZKPOR_NETWORK: network,
    ZKPOR_RPC_URL: endpoint.url,
    ZKPOR_DEPLOYMENTS: deployments,
    [PORT_ENV]: "0",
  };
}

describe("the explorer process", () => {
  it("prints its address and serves the asset page", async () => {
    const child = spawn(process.execPath, [main], { env: environment("testnet") });
    try {
      const address = await new Promise<string>((resolve, reject) => {
        child.stdout.on("data", (chunk: Buffer) => {
          const found = /http:\/\/127\.0\.0\.1:\d+\//.exec(chunk.toString());
          if (found !== null) {
            resolve(found[0]);
          }
        });
        child.once("exit", (code) => reject(new Error(`the process exited with ${String(code)}`)));
      });
      const target = new URL(assetPath({ registry: REGISTRY, asset: ASSET }).slice(1), address);
      const answer = await fetch(target);
      expect(answer.status).toBe(200);
      expect(await answer.text()).toContain(ASSET);
      const head = await fetch(target, { method: "HEAD" });
      expect(head.status).toBe(200);
      expect(await head.text()).toBe("");
    } finally {
      child.kill();
    }
  });

  it("refuses to start on a network that the deployments file does not record", async () => {
    const child = spawn(process.execPath, [main], { env: environment("mainnet") });
    let error = "";
    child.stderr.on("data", (chunk: Buffer) => {
      error += chunk.toString();
    });
    const code = await new Promise<number | null>((resolve) => child.once("exit", resolve));
    expect(code).toBe(EXIT_USAGE);
    expect(error).toContain("records no registry on the network mainnet");
  });
});
