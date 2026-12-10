/**
 * The network configuration and the one source of the current ledger.
 *
 * The client obtains its remote procedure call endpoint and its network
 * passphrase from its own configuration, never from a package or from a
 * record it reads. A supplied current ledger could hide a lapsed solvency
 * claim, so the value comes from the network that holds the registry.
 */

import { rpc } from "@stellar/stellar-sdk";

/** The configuration that every operation against one network needs. */
export interface NetworkConfig {
  /** The network name, as the deployments file records it. */
  readonly network: string;
  /** The address of the remote procedure call endpoint. */
  readonly rpcUrl: string;
  /** The network passphrase that every signature commits to. */
  readonly networkPassphrase: string;
  /** True when the endpoint serves plain HTTP, which a local network does. */
  readonly allowHttp?: boolean;
}

/** A failure of the infrastructure. A failure of this kind is not a verdict. */
export class InfrastructureError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "InfrastructureError";
  }
}

/** The client of one endpoint. A consumer names it without a second import of the Stellar library. */
export type RpcServer = rpc.Server;

/** Opens a client for the endpoint of the configuration. */
export function openServer(config: NetworkConfig): RpcServer {
  return new rpc.Server(config.rpcUrl, { allowHttp: config.allowHttp ?? false });
}

/**
 * The address of the endpoint, as its origin and nothing else.
 *
 * Some endpoints carry a key in the path of the address, so a log that named
 * the address would publish it to every reader of the file. The origin holds
 * the scheme, the host and the port, and it drops the user information, the
 * path and the query. An address that this process cannot read gives a
 * statement rather than the text, because the text is what may carry the key.
 */
export function endpointOrigin(address: string): string {
  try {
    return new URL(address).origin;
  } catch {
    return "an address that this process cannot read";
  }
}

/** The latest closed ledger sequence of the network. */
export async function latestLedger(server: rpc.Server): Promise<number> {
  try {
    // The health call carries this number. The ledger call carries it inside a
    // whole ledger close meta, which the client library decodes on the way
    // past, so that call decodes the transactions of one ledger to read one
    // integer. Do not switch this back for looking more direct.
    //
    // The two answer from one view of the node, measured rather than assumed:
    // asking health, then ledger, then health again, the ledger answer sat
    // inside the bracket of the two health answers in eight of eight samples on
    // the public test endpoint.
    const answer = await server.getHealth();
    return answer.latestLedger;
  } catch (cause) {
    throw new InfrastructureError("the client cannot read the latest ledger", { cause });
  }
}

/** The oldest ledger that the endpoint still retains, and the latest one. */
export interface RetainedLedgers {
  readonly oldestLedger: number;
  readonly latestLedger: number;
}

/**
 * The retained ledger window of the endpoint.
 *
 * An event query answers from this window only, so a report of history states
 * the oldest ledger that the query covered.
 */
export async function retainedLedgers(server: rpc.Server): Promise<RetainedLedgers> {
  try {
    const health = await server.getHealth();
    return { oldestLedger: health.oldestLedger, latestLedger: health.latestLedger };
  } catch (cause) {
    throw new InfrastructureError("the client cannot read the retained ledger window", { cause });
  }
}
