#!/usr/bin/env node
/**
 * The one command that starts the explorer.
 *
 * It reads the network, the endpoint, and the deployments file from the same
 * environment variables as the `zkpor` command line. It holds no key.
 */

import {
  ConfigurationError,
  EXIT_USAGE,
  LOOPBACK_HOST,
  endpointOrigin,
  generationsNewestFirst,
  openServer,
  portFromEnvironment,
  readDeployments,
  resolveNetworkConfig,
  resolveReadOptions,
} from "@zkpor/sdk";
import { DEFAULT_PORT, PORT_ENV } from "./constants.js";
import { openLog } from "./log.js";
import { openExplorer } from "./server.js";

const log = openLog((line) => {
  process.stderr.write(line);
});

async function main(): Promise<void> {
  const config = resolveNetworkConfig(process.env);
  const deploymentsText = await readDeployments(process.env);
  const generations = generationsNewestFirst(deploymentsText, config.network).length;
  if (generations === 0) {
    throw new ConfigurationError(`the deployments file records no registry on the network ${config.network}`);
  }
  const server = await openExplorer({
    port: portFromEnvironment(process.env, PORT_ENV, DEFAULT_PORT),
    reader: {
      server: openServer(config),
      config,
      readOptions: resolveReadOptions(process.env),
      deploymentsText,
      log,
    },
  });
  const bound = server.address();
  if (bound === null || typeof bound === "string") {
    throw new ConfigurationError("the listener bound no port");
  }
  log({
    event: "process.started",
    host: LOOPBACK_HOST,
    port: bound.port,
    network: config.network,
    rpc_origin: endpointOrigin(config.rpcUrl),
    generations,
  });
  process.stdout.write(
    `The zkPoR explorer listens on http://${LOOPBACK_HOST}:${String(bound.port)}/ for the network ${config.network}.\n`,
  );
}

main().catch((cause: unknown) => {
  const message = cause instanceof Error ? cause.message : "the explorer cannot start";
  log({ event: "process.refused", error: message });
  process.stderr.write(`${message}\n`);
  process.exit(EXIT_USAGE);
});
