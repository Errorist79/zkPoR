#!/usr/bin/env node
/**
 * The command of the live check.
 *
 * usage: zkpor-explorer-check <explorer-origin> <example.json>
 *
 * The example file names the registry, the asset, and the disputes to open.
 * The network and the endpoint of the getter reads come from the same
 * environment variables as the `zkpor` command line. The command exits 0 when
 * every page equals the getters, and 1 when a page differs or a read fails. It
 * exits 2 for a usage error.
 */

import { readFile } from "node:fs/promises";
import {
  ConfigurationError,
  EXIT_USAGE,
  openServer,
  parseHex,
  resolveNetworkConfig,
  resolveReadOptions,
} from "@zkpor/sdk";
import type { DisputeKey } from "./check.js";
import { checkExplorer } from "./check.js";
import { contractAddressProblem } from "./paths.js";

/** The exit code of a check that found a page that differs from the getters. */
const EXIT_MISMATCH = 1;

class UsageError extends Error {}

/** One field of an object that the example file must carry. */
function field(source: unknown, name: string): unknown {
  if (typeof source !== "object" || source === null || !(name in source)) {
    throw new UsageError(`the example file carries no ${name}`);
  }
  const value: unknown = Object.getOwnPropertyDescriptor(source, name)?.value;
  return value;
}

function text(source: unknown, name: string): string {
  const value = field(source, name);
  if (typeof value !== "string") {
    throw new UsageError(`the field ${name} of the example file is not text`);
  }
  return value;
}

/** Reads the example file: the asset key and the dispute keys. */
function example(json: string): { registry: string; asset: string; disputes: DisputeKey[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new UsageError("the example file is not JSON");
  }
  const registry = text(parsed, "registry");
  const asset = text(parsed, "asset");
  const problem = contractAddressProblem("registry", registry) ?? contractAddressProblem("asset", asset);
  if (problem !== undefined) {
    throw new UsageError(problem);
  }
  const disputes = field(parsed, "disputes");
  if (!Array.isArray(disputes)) {
    throw new UsageError("the field disputes of the example file is not a list");
  }
  const entries: unknown[] = disputes;
  return {
    registry,
    asset,
    disputes: entries.map((entry) => {
      const target = field(entry, "target_id");
      if (typeof target !== "number" || !Number.isSafeInteger(target) || target < 1) {
        throw new UsageError("a dispute of the example file has no positive target_id");
      }
      return { targetId: BigInt(target), identifier: parseHex(text(entry, "identifier"), "the dispute identifier") };
    }),
  };
}

async function main(): Promise<number> {
  const [explorer, file] = process.argv.slice(2);
  if (explorer === undefined || file === undefined) {
    throw new UsageError("usage: zkpor-explorer-check <explorer-origin> <example.json>");
  }
  const origin = URL.canParse(explorer) ? new URL(explorer) : undefined;
  if (origin === undefined || (origin.protocol !== "http:" && origin.protocol !== "https:")) {
    throw new UsageError(`the explorer origin must be an http or https URL: ${explorer}`);
  }
  const target = example(await readFile(file, "utf8"));
  const config = resolveNetworkConfig(process.env);
  const results = await checkExplorer({
    explorer,
    key: { registry: target.registry, asset: target.asset },
    disputes: target.disputes,
    server: openServer(config),
    config,
    readOptions: resolveReadOptions(process.env),
  });
  let failed = 0;
  let fields = 0;
  for (const result of results) {
    fields += result.fields;
    if (result.problems.length === 0) {
      process.stdout.write(`PASS ${result.path} (${result.fields} fields)\n`);
    } else {
      failed += 1;
      process.stdout.write(`FAIL ${result.path}\n${result.problems.map((problem) => `  ${problem}\n`).join("")}`);
    }
  }
  process.stdout.write(
    `${results.length - failed} of ${results.length} pages equal the getters; ${fields} fields compared.\n`,
  );
  return failed === 0 ? 0 : EXIT_MISMATCH;
}

main().then(
  (code) => process.exit(code),
  (cause: unknown) => {
    process.stderr.write(`${cause instanceof Error ? cause.message : "the check cannot run"}\n`);
    process.exit(cause instanceof UsageError || cause instanceof ConfigurationError ? EXIT_USAGE : EXIT_MISMATCH);
  },
);
