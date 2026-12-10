/**
 * A JSON-RPC endpoint that answers registry getters from test data.
 *
 * The explorer reads it through the real client of the SDK, so every value
 * passes the same XDR decoding as a value from the network. Every value here is
 * test data and names nobody.
 */

import { createServer } from "node:http";
import type { Server, ServerResponse } from "node:http";
import { Address, Networks, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import type {
  AssetRecord,
  DisputeRecord,
  ObservationStatus,
  StoredAttestation,
  StoredReserveObservation,
} from "@zkpor/sdk";
import { invocationOf } from "@zkpor/sdk/replay";

/** The stored state of one asset. Identifiers start at one, in list order. */
export interface FakeAsset {
  readonly record: AssetRecord;
  readonly attestations: readonly StoredAttestation[];
  readonly observations: readonly StoredReserveObservation[];
  readonly status: ObservationStatus;
  readonly disputes: readonly DisputeRecord[];
  /** A count that differs from the list, for a test of a contradiction. */
  readonly attestationCount?: bigint;
}

/** One registry: the assets it holds, and whether it predates the stored observations. */
export interface FakeRegistryContract {
  readonly assets: Readonly<Record<string, FakeAsset>>;
  readonly legacy?: boolean;
}

/** What the endpoint answers. A test changes it between requests. */
export interface FakeChain {
  passphrase: string;
  protocolVersion: number;
  latestLedger: number;
  /** The ledger that one getter answers at, when it differs from the latest ledger. */
  ledgerOf: Partial<Record<string, number>>;
  /** When true, every request fails at the transport. */
  down: boolean;
  /** The getters that answer an error that names no contract code. */
  failing: Set<string>;
  registries: Record<string, FakeRegistryContract>;
}

export interface FakeEndpoint {
  readonly url: string;
  readonly chain: FakeChain;
  /** Each RPC method, and the getter of each simulation, in the order that the endpoint answered them. */
  readonly calls: string[];
  close: () => Promise<void>;
}

/** A contract struct: a map with symbol keys in sorted order, as the host writes it. */
function struct(fields: Readonly<Record<string, xdr.ScVal>>): xdr.ScVal {
  return xdr.ScVal.scvMap(
    Object.keys(fields)
      .sort()
      .map((key) => {
        const val = fields[key];
        if (val === undefined) {
          throw new Error(`the field ${key} holds no value`);
        }
        return new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key), val });
      }),
  );
}

function variant(name: string, payload?: xdr.ScVal): xdr.ScVal {
  const tag = xdr.ScVal.scvSymbol(name);
  return xdr.ScVal.scvVec(payload === undefined ? [tag] : [tag, payload]);
}

const u32 = (value: number) => nativeToScVal(value, { type: "u32" });
const u64 = (value: bigint) => nativeToScVal(value, { type: "u64" });
const u128 = (value: bigint) => nativeToScVal(value, { type: "u128" });
const i128 = (value: bigint) => nativeToScVal(value, { type: "i128" });
const u256 = (value: bigint) => nativeToScVal(value, { type: "u256" });
const address = (value: string) => nativeToScVal(Address.fromString(value));
const optionalU64 = (value: bigint | undefined) => (value === undefined ? xdr.ScVal.scvVoid() : u64(value));

function attestationFields(value: StoredAttestation | AssetRecord["attestation"]) {
  if (value === undefined) {
    throw new Error("no attestation to encode");
  }
  return {
    attested_ledger: u32(value.attestedLedger),
    final_root: u256(value.finalRoot),
    reserve_sum: i128(value.reserveSum),
    snapshot_ledger: u32(value.snapshotLedger),
    total_liabilities: u128(value.totalLiabilities),
  };
}

function entryValue(record: AssetRecord): xdr.ScVal {
  return struct({
    attestation:
      record.attestation === undefined
        ? variant("Empty")
        : variant("Filled", struct({ ...attestationFields(record.attestation), context_hash: u256(1n) })),
    authority: address(record.authority),
    reserve_set_hash: u256(record.reserveSetHash),
    reserves: xdr.ScVal.scvVec(record.reserves.map(address)),
    tier: variant(record.tier),
  });
}

function observationValue(value: StoredReserveObservation): xdr.ScVal {
  return struct({
    attestation_id: optionalU64(value.attestationId),
    below_attested: xdr.ScVal.scvBool(value.belowAttested),
    observation_id: u64(value.observationId),
    observed_ledger: u32(value.observedLedger),
    observed_sum: i128(value.observedSum),
    reserve_set_hash: u256(value.reserveSetHash),
  });
}

function disputeValue(value: DisputeRecord): xdr.ScVal {
  return struct({
    burned_bond: i128(value.burnedBond),
    closed_ledger: u32(value.closedLedger),
    deadline: u32(value.deadline),
    disputer: address(value.disputer),
    identifier: u256(value.identifier),
    opened_ledger: u32(value.openedLedger),
    origin:
      value.origin.kind === "inclusion"
        ? variant("Inclusion", u64(value.origin.attestationId))
        : variant("Email", u64(value.origin.keyId)),
    status: variant(value.status),
    target_id: u64(value.targetId),
  });
}

/** The answer of one getter: a value, or the text of a host error. */
function getter(chain: FakeChain, contract: string, method: string, args: readonly unknown[]): xdr.ScVal | string {
  const registry = chain.registries[contract];
  if (registry === undefined || chain.failing.has(method)) {
    return "HostError: Error(WasmVm, MissingValue)";
  }
  if (registry.legacy === true && (method === "observation_status" || method === "get_observation")) {
    return "HostError: Error(WasmVm, MissingValue)";
  }
  const [assetArg, idArg, identifierArg] = args;
  const asset = typeof assetArg === "string" ? registry.assets[assetArg] : undefined;
  const id = typeof idArg === "bigint" ? idArg : undefined;
  switch (method) {
    case "entry":
      return asset === undefined ? "HostError: Error(Contract, #7)" : entryValue(asset.record);
    case "attestation_count":
      return asset === undefined ? "HostError: Error(Contract, #7)" : u64(asset.attestationCount ?? BigInt(asset.attestations.length));
    case "get_attestation": {
      const found = asset?.attestations.find((each) => each.attestationId === id);
      return found === undefined
        ? "HostError: Error(Contract, #21)"
        : struct({ ...attestationFields(found), context_hash: u256(found.contextHash) });
    }
    case "observation_status":
      return asset === undefined
        ? "HostError: Error(Contract, #7)"
        : struct({
            first_low_observation: optionalU64(asset.status.firstLowObservation),
            observation_count: u64(asset.status.observationCount),
          });
    case "get_observation": {
      const found = asset?.observations.find((each) => each.observationId === id);
      return found === undefined ? "HostError: Error(Contract, #34)" : observationValue(found);
    }
    case "get_dispute": {
      // The registry keys a dispute by the asset, the target, and the
      // identifier, and it does not check the asset first.
      const found = asset?.disputes.find((each) => each.targetId === id && each.identifier === identifierArg);
      return found === undefined ? "HostError: Error(Contract, #27)" : disputeValue(found);
    }
    default:
      return "HostError: Error(WasmVm, MissingValue)";
  }
}

function paramsOf(parsed: Record<string, unknown>): Record<string, unknown> {
  const params = parsed["params"];
  return typeof params === "object" && params !== null && !Array.isArray(params) ? { ...params } : {};
}

/** The test network passphrase, which the explorer configuration of the tests also names. */
export const TEST_PASSPHRASE = Networks.TESTNET;

/** Starts the endpoint on the loopback address, on a port that the system chooses. */
export async function startFakeRegistry(registries: Record<string, FakeRegistryContract>): Promise<FakeEndpoint> {
  const chain: FakeChain = {
    passphrase: TEST_PASSPHRASE,
    protocolVersion: 30,
    latestLedger: 6_000_000,
    ledgerOf: {},
    down: false,
    failing: new Set(),
    registries,
  };
  const calls: string[] = [];
  const server: Server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk: Buffer) => {
      body += chunk.toString();
    });
    request.on("end", () => {
      try {
        respond(body, response);
      } catch (cause) {
        // A failure of the test data answers 500, so a test fails at once
        // instead of waiting for a connection that never closes.
        response.writeHead(500);
        response.end(cause instanceof Error ? cause.message : "the fake endpoint failed");
      }
    });
  });
  function respond(body: string, response: ServerResponse): void {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      response.writeHead(400);
      response.end();
      return;
    }
    const fields: Record<string, unknown> = { ...parsed };
    const method = String(fields["method"]);
    if (method !== "simulateTransaction") {
      calls.push(method);
    }
    if (chain.down) {
      response.writeHead(503);
      response.end();
      return;
    }
    const answer = (result: unknown): void => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ jsonrpc: "2.0", id: fields["id"] ?? 1, result }));
    };
    const latestLedger = chain.latestLedger;
    switch (method) {
      case "getNetwork":
        answer({ passphrase: chain.passphrase, protocolVersion: chain.protocolVersion });
        return;
      case "getHealth":
        answer({ status: "healthy", latestLedger, oldestLedger: latestLedger - 120_960, ledgerRetentionWindow: 120_960 });
        return;
      case "simulateTransaction": {
        const envelope = paramsOf(fields)["transaction"];
        const invocation = typeof envelope === "string" ? invocationOf(envelope) : undefined;
        if (invocation === undefined) {
          answer({ latestLedger, error: "the transaction holds no contract call", events: [] });
          return;
        }
        calls.push(`simulate ${invocation.method}`);
        const ledger = chain.ledgerOf[invocation.method] ?? latestLedger;
        const value = getter(chain, invocation.contract, invocation.method, invocation.args);
        if (typeof value === "string") {
          answer({ latestLedger: ledger, error: value, events: [] });
          return;
        }
        answer({
          latestLedger: ledger,
          results: [{ xdr: value.toXDR("base64"), auth: [] }],
          transactionData: "",
          minResourceFee: "0",
          events: [],
        });
        return;
      }
      default:
        response.writeHead(404);
        response.end();
    }
  }
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const bound = server.address();
  if (bound === null || typeof bound === "string") {
    throw new Error("the fake endpoint bound no port");
  }
  return {
    url: `http://127.0.0.1:${String(bound.port)}/`,
    chain,
    calls,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error === undefined ? resolve() : reject(error)));
      }),
  };
}
