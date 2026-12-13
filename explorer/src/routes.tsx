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
import { FONTS } from "./fonts.js";
import type { Chrome, RegistryIdentity } from "./model.js";
import { renderPage } from "./render.js";
import { STYLESHEET } from "./style.js";
import { AssetPage } from "./views/asset.js";
import { DisputeLookupPage, DisputePage } from "./views/dispute.js";
import { AttestationEntryPage, AttestationsPage, ObservationEntryPage, ObservationsPage } from "./views/entries.js";
import { Home } from "./views/home.js";
import type { AssetTab } from "./views/layout.js";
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
  /** The text of a page or a stylesheet, or the bytes of a font. */
  readonly body: string | Uint8Array;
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

/** What the frame of every page shows. It reads nothing from the network. */
function chromeOf(reader: Reader): Chrome {
  return {
    network: reader.config.network,
    newestFirst: generationsNewestFirst(reader.deploymentsText, reader.config.network),
  };
}

function page(status: number, element: ReactElement): ExplorerResponse {
  return { status, contentType: HTML, body: renderPage(element) };
}

/** The redirect of the form on the home page, or the home page with the reason it refused. */
function open(reader: Reader, chrome: Chrome, query: URLSearchParams): ExplorerResponse {
  const registry = (query.get(OPEN_FIELDS.registry) ?? "").trim();
  const asset = (query.get(OPEN_FIELDS.asset) ?? "").trim();
  const problem =
    contractAddressProblem("registry", registry) ??
    (recordedRegistry(reader, registry) === undefined
      ? `the deployments file of this explorer records no registry ${registry} on ${chrome.network}`
      : contractAddressProblem("asset", asset));
  if (problem !== undefined) {
    return page(400, <Home chrome={chrome} reason={problem} />);
  }
  return seeOther(assetPath({ registry, asset }));
}

function seeOther(location: string): ExplorerResponse {
  return { status: 303, contentType: "text/plain; charset=utf-8", body: `${location}\n`, location };
}

function refused(chrome: Chrome, title: string, reason: string, status: number): ExplorerResponse {
  return page(status, <Statement kind="refused" title={title} chrome={chrome} reason={reason} />);
}

/** The registry record of a page, or the answer that refuses a registry the deployments file does not record. */
function identityOf(reader: Reader, chrome: Chrome, key: AssetKey): RegistryIdentity | ExplorerResponse {
  return (
    recordedRegistry(reader, key.registry) ??
    refused(
      chrome,
      "Registry not recorded",
      `The deployments file of this explorer records no registry ${key.registry} on ${chrome.network}.`,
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
  chrome: Chrome,
  key: AssetKey,
  tab: AssetTab,
  title: string,
  read: (identity: RegistryIdentity) => Promise<Outcome<T>>,
  render: (value: T) => ReactElement,
): Promise<ExplorerResponse> {
  const identity = identityOf(reader, chrome, key);
  const scope = { key, current: tab };
  if ("status" in identity) {
    return identity;
  }
  const outcome = await read(identity);
  switch (outcome.kind) {
    case "found":
      return page(200, render(outcome.value));
    case "unavailable":
      return page(
        503,
        <Statement kind="unavailable" title={`${title} unavailable`} chrome={chrome} scope={scope} reason={outcome.reason} />,
      );
    case "not-registered":
      return page(
        404,
        <Statement
          kind="absent"
          title="Asset not registered"
          chrome={chrome}
          reason={`The registry ${key.registry} held no entry for the asset ${key.asset} at ledger ${outcome.ledger}.`}
        />,
      );
    case "missing":
      return page(
        404,
        <Statement
          kind="absent"
          title={`${title} not found`}
          chrome={chrome}
          scope={scope}
          reason={`${outcome.reason}, at ledger ${outcome.ledger}.`}
        />,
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
function lookup(reader: Reader, chrome: Chrome, key: AssetKey, query: URLSearchParams): ExplorerResponse {
  const targetText = query.get(QUERY_FIELDS.target)?.trim();
  const identifierText = query.get(QUERY_FIELDS.identifier)?.trim();
  const identity = identityOf(reader, chrome, key);
  if ("status" in identity) {
    return identity;
  }
  let reason: string | undefined;
  if (targetText !== undefined || identifierText !== undefined) {
    const target = recordId("target attestation ID", targetText ?? "");
    const identifier = typedIdentifier(identifierText ?? "");
    if (typeof target === "bigint" && typeof identifier === "bigint") {
      return seeOther(disputePath(key, target, identifier));
    }
    reason = typeof target === "string" ? target : typeof identifier === "string" ? identifier : undefined;
  }
  return page(
    reason === undefined ? 200 : 400,
    <DisputeLookupPage chrome={chrome} assetKey={key} reason={reason} target={targetText} identifier={identifierText} />,
  );
}

async function answer(
  method: string,
  location: Location,
  query: URLSearchParams,
  reader: Reader,
): Promise<ExplorerResponse> {
  if (!READ_METHODS.some((allowed) => allowed === method)) {
    return { status: 405, contentType: "text/plain; charset=utf-8", body: "The explorer is read-only.\n" };
  }
  if (location.kind === "style") {
    return { status: 200, contentType: "text/css; charset=utf-8", body: STYLESHEET, cacheControl: CACHE_CONTROL.asset };
  }
  if (location.kind === "font") {
    return { status: 200, contentType: "font/woff2", body: FONTS[location.name].bytes, cacheControl: CACHE_CONTROL.asset };
  }
  const chrome = chromeOf(reader);
  switch (location.kind) {
    case "home":
      return page(200, <Home chrome={chrome} />);
    case "open":
      return open(reader, chrome, query);
    case "asset":
      return record(reader, chrome, location, "asset", "Asset record", (identity) => readAssetView(reader, identity, location.asset), (view) => (
        <AssetPage view={view} chrome={chrome} />
      ));
    case "attestations":
    case "observations": {
      const from = fromOf(query);
      if (typeof from === "string") {
        return refused(chrome, "Invalid page", `The page address is not valid: ${from}.`, 400);
      }
      return location.kind === "attestations"
        ? record(reader, chrome, location, "attestations", "Attestation entries", (identity) =>
            readAttestationEntries(reader, identity, location.asset, from), (view) => <AttestationsPage view={view} chrome={chrome} />)
        : record(reader, chrome, location, "observations", "Observation entries", (identity) =>
            readObservationEntries(reader, identity, location.asset, from), (view) => <ObservationsPage view={view} chrome={chrome} />);
    }
    case "attestation":
      return record(reader, chrome, location, "attestations", "Attestation", (identity) =>
        readAttestationEntry(reader, identity, location.asset, location.id), (view) => <AttestationEntryPage view={view} chrome={chrome} />);
    case "observation":
      return record(reader, chrome, location, "observations", "Observation", (identity) =>
        readObservationEntry(reader, identity, location.asset, location.id), (view) => <ObservationEntryPage view={view} chrome={chrome} />);
    case "disputes":
      return lookup(reader, chrome, location, query);
    case "dispute":
      return record(reader, chrome, location, "disputes", "Dispute", (identity) =>
        readDispute(reader, identity, location.asset, location.target, location.identifier), (view) => <DisputePage view={view} chrome={chrome} />);
    case "invalid":
      return page(
        400,
        <Statement kind="refused" title="Invalid address" chrome={chrome} reason={`The address is not valid: ${location.reason}.`} />,
      );
    case "unknown":
      return page(
        404,
        <Statement kind="refused" title="No such page" chrome={chrome} reason="The explorer has no page at this address." />,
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
        chrome={chromeOf(reader)}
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
