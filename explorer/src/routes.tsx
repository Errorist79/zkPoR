/**
 * The answer to one request.
 *
 * The function takes a method and a target and returns bytes. It touches no
 * socket, so a test drives every page without a listener. The explorer
 * changes no state, so it answers GET and HEAD only.
 */

import type { ReactElement } from "react";
import { generationsNewestFirst } from "@zkpor/sdk";
import { CACHE_CONTROL, CONTENT_SECURITY_POLICY, OPEN_FIELDS, QUERY_FIELDS } from "./constants.js";
import type { AssetKey, Location } from "./paths.js";
import { assetPath, contractAddressProblem, disputePath, locate, recordId, typedIdentifier } from "./paths.js";
import {
  readAssetView,
  readAttestationEntries,
  readAttestationEntry,
  readDispute,
  readObservationEntries,
  readObservationEntry,
  recordedRegistry,
} from "./reads.js";
import type { Outcome, Reader } from "./reads.js";
import type { RegistryIdentity } from "./model.js";
import { renderPage } from "./render.js";
import { STYLESHEET } from "./style.js";
import { AssetPage } from "./views/asset.js";
import { DisputeLookupPage, DisputePage } from "./views/dispute.js";
import { AttestationEntryPage, AttestationsPage, ObservationEntryPage, ObservationsPage } from "./views/entries.js";
import { Home } from "./views/home.js";
import { Statement } from "./views/layout.js";

/** One request, with the parts that a route reads. */
export interface ExplorerRequest {
  readonly method: string;
  /** The request target: the path and the query. */
  readonly target: string;
}

/** One answer. */
export interface ExplorerResponse {
  readonly status: number;
  readonly contentType: string;
  readonly body: string;
  /** The address of a redirect, which is always a path of this process. */
  readonly location?: string;
  /** What a cache may keep. An answer that names nothing is a page. */
  readonly cacheControl?: string;
}

/** The methods that the explorer answers. */
const READ_METHODS = ["GET", "HEAD"] as const;

const HTML = "text/html; charset=utf-8";

/** The headers of one answer. Every answer carries the policy. */
export function responseHeaders(response: ExplorerResponse): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": response.contentType,
    "content-security-policy": CONTENT_SECURITY_POLICY,
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "cache-control": response.cacheControl ?? CACHE_CONTROL.page,
  };
  if (response.location !== undefined) {
    headers["location"] = response.location;
  }
  if (response.status === 405) {
    headers["allow"] = READ_METHODS.join(", ");
  }
  return headers;
}

function page(status: number, element: ReactElement): ExplorerResponse {
  return { status, contentType: HTML, body: renderPage(element) };
}

/** The redirect of the form on the home page, or the home page with the reason it refused. */
function open(reader: Reader, query: URLSearchParams): ExplorerResponse {
  const network = reader.config.network;
  const registry = (query.get(OPEN_FIELDS.registry) ?? "").trim();
  const asset = (query.get(OPEN_FIELDS.asset) ?? "").trim();
  const problem =
    contractAddressProblem("registry", registry) ??
    (recordedRegistry(reader, registry) === undefined
      ? `the deployments file of this explorer records no registry ${registry} on ${network}`
      : contractAddressProblem("asset", asset));
  if (problem !== undefined) {
    return page(400, <Home network={network} newestFirst={generationsNewestFirst(reader.deploymentsText, network)} reason={problem} />);
  }
  return seeOther(assetPath({ registry, asset }));
}

function seeOther(location: string): ExplorerResponse {
  return { status: 303, contentType: "text/plain; charset=utf-8", body: `${location}\n`, location };
}

function refused(reader: Reader, title: string, reason: string, status: number): ExplorerResponse {
  return page(status, <Statement kind="refused" title={title} network={reader.config.network} reason={reason} />);
}

/** The registry record of a page, or the answer that refuses a registry the deployments file does not record. */
function identityOf(reader: Reader, key: AssetKey): RegistryIdentity | ExplorerResponse {
  return (
    recordedRegistry(reader, key.registry) ??
    refused(
      reader,
      "Registry not recorded",
      `The deployments file of this explorer records no registry ${key.registry} on ${reader.config.network}.`,
      404,
    )
  );
}

/**
 * The answer for one record page.
 *
 * A found record is a page. The other outcomes are statements, and each one
 * says whether the registry answered or the read failed.
 */
async function record<T>(
  reader: Reader,
  key: AssetKey,
  title: string,
  read: (identity: RegistryIdentity) => Promise<Outcome<T>>,
  render: (value: T) => ReactElement,
): Promise<ExplorerResponse> {
  const network = reader.config.network;
  const identity = identityOf(reader, key);
  if ("status" in identity) {
    return identity;
  }
  const outcome = await read(identity);
  switch (outcome.kind) {
    case "found":
      return page(200, render(outcome.value));
    case "unavailable":
      return page(503, <Statement kind="unavailable" title={`${title} unavailable`} network={network} reason={outcome.reason} />);
    case "not-registered":
      return page(
        404,
        <Statement
          kind="absent"
          title="Asset not registered"
          network={network}
          reason={`The registry ${key.registry} held no entry for the asset ${key.asset} at ledger ${outcome.ledger}.`}
        />,
      );
    case "missing":
      return page(
        404,
        <Statement kind="absent" title={`${title} not found`} network={network} reason={`${outcome.reason}, at ledger ${outcome.ledger}.`} />,
      );
  }
}

/** The first identifier of a list page, or nothing for the newest page. */
function fromOf(query: URLSearchParams): bigint | string | undefined {
  const text = query.get(QUERY_FIELDS.from);
  return text === null ? undefined : recordId("first ID of the page", text);
}

/**
 * The dispute lookup.
 *
 * With no query it shows the form. With a valid query it redirects to the
 * stable address of the dispute. It reads nothing from the network in any case.
 */
function lookup(reader: Reader, key: AssetKey, query: URLSearchParams): ExplorerResponse {
  const targetText = query.get(QUERY_FIELDS.target)?.trim();
  const identifierText = query.get(QUERY_FIELDS.identifier)?.trim();
  let reason: string | undefined;
  if (targetText !== undefined || identifierText !== undefined) {
    const target = recordId("target attestation ID", targetText ?? "");
    const identifier = typedIdentifier(identifierText ?? "");
    if (typeof target === "bigint" && typeof identifier === "bigint") {
      const identity = identityOf(reader, key);
      return "status" in identity ? identity : seeOther(disputePath(key, target, identifier));
    }
    reason = typeof target === "string" ? target : typeof identifier === "string" ? identifier : undefined;
  }
  const identity = identityOf(reader, key);
  if ("status" in identity) {
    return identity;
  }
  return page(
    reason === undefined ? 200 : 400,
    <DisputeLookupPage
      network={reader.config.network}
      assetKey={key}
      reason={reason}
      target={targetText}
      identifier={identifierText}
    />,
  );
}

async function answer(
  method: string,
  location: Location,
  query: URLSearchParams,
  reader: Reader,
): Promise<ExplorerResponse> {
  const network = reader.config.network;
  if (!READ_METHODS.some((allowed) => allowed === method)) {
    return { status: 405, contentType: "text/plain; charset=utf-8", body: "The explorer is read-only.\n" };
  }
  switch (location.kind) {
    case "home":
      return page(200, <Home network={network} newestFirst={generationsNewestFirst(reader.deploymentsText, network)} />);
    case "style":
      return {
        status: 200,
        contentType: "text/css; charset=utf-8",
        body: STYLESHEET,
        cacheControl: CACHE_CONTROL.stylesheet,
      };
    case "open":
      return open(reader, query);
    case "asset":
      return record(reader, location, "Asset record", (identity) => readAssetView(reader, identity, location.asset), (view) => (
        <AssetPage view={view} />
      ));
    case "attestations":
    case "observations": {
      const from = fromOf(query);
      if (typeof from === "string") {
        return refused(reader, "Invalid page", `The page address is not valid: ${from}.`, 400);
      }
      return location.kind === "attestations"
        ? record(reader, location, "Attestation entries", (identity) =>
            readAttestationEntries(reader, identity, location.asset, from), (view) => <AttestationsPage view={view} />)
        : record(reader, location, "Observation entries", (identity) =>
            readObservationEntries(reader, identity, location.asset, from), (view) => <ObservationsPage view={view} />);
    }
    case "attestation":
      return record(reader, location, "Attestation", (identity) =>
        readAttestationEntry(reader, identity, location.asset, location.id), (view) => <AttestationEntryPage view={view} />);
    case "observation":
      return record(reader, location, "Observation", (identity) =>
        readObservationEntry(reader, identity, location.asset, location.id), (view) => <ObservationEntryPage view={view} />);
    case "disputes":
      return lookup(reader, location, query);
    case "dispute":
      return record(reader, location, "Dispute", (identity) =>
        readDispute(reader, identity, location.asset, location.target, location.identifier), (view) => <DisputePage view={view} />);
    case "invalid":
      return page(
        400,
        <Statement kind="refused" title="Invalid address" network={network} reason={`The address is not valid: ${location.reason}.`} />,
      );
    case "unknown":
      return page(
        404,
        <Statement kind="refused" title="No such page" network={network} reason="The explorer has no page at this address." />,
      );
  }
}

/** The answer to one request. A failure that no read describes becomes a 500 page. */
export async function route(request: ExplorerRequest, reader: Reader): Promise<ExplorerResponse> {
  const started = Date.now();
  // The parser needs an origin, and no page names this one. The target is
  // appended and not resolved, so a target such as `//host/path` stays a path.
  // A target that is not a path, such as an absolute address, names no page.
  const { pathname, searchParams } = new URL(
    request.target.startsWith("/") ? `http://explorer.invalid${request.target}` : "http://explorer.invalid",
  );
  const location: Location = request.target.startsWith("/") ? locate(pathname) : { kind: "unknown" };
  let answered: ExplorerResponse;
  try {
    answered = await answer(request.method, location, searchParams, reader);
  } catch (cause) {
    reader.log({
      event: "request.failed",
      method: request.method,
      page: location.kind,
      error: cause instanceof Error ? cause.message : "a failure that names no reason",
    });
    answered = page(
      500,
      <Statement
        kind="unavailable"
        title="Explorer failure"
        network={reader.config.network}
        reason="The explorer failed while it prepared this page."
      />,
    );
  }
  reader.log({
    event: "request.answered",
    method: request.method,
    page: location.kind,
    status: answered.status,
    ms: Date.now() - started,
  });
  return answered;
}
