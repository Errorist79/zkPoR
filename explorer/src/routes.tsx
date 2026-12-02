/**
 * The answer to one request.
 *
 * The function takes a method and a target and returns bytes. It touches no
 * socket, so a test drives every page without a listener. The explorer
 * changes no state, so it answers GET and HEAD only.
 */

import type { ReactElement } from "react";
import { generationsNewestFirst } from "@zkpor/sdk";
import { CACHE_CONTROL, CONTENT_SECURITY_POLICY, OPEN_FIELDS } from "./constants.js";
import type { Location } from "./paths.js";
import { assetPath, contractAddressProblem, locate } from "./paths.js";
import { readAssetView, recordedRegistry } from "./reads.js";
import type { Reader } from "./reads.js";
import { renderPage } from "./render.js";
import { STYLESHEET } from "./style.js";
import { AssetPage } from "./views/asset.js";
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
  const location = assetPath(registry, asset);
  return { status: 303, contentType: "text/plain; charset=utf-8", body: `${location}\n`, location };
}

async function asset(reader: Reader, registry: string, assetAddress: string): Promise<ExplorerResponse> {
  const network = reader.config.network;
  const identity = recordedRegistry(reader, registry);
  if (identity === undefined) {
    return page(
      404,
      <Statement
        kind="refused"
        title="Registry not recorded"
        network={network}
        reason={`The deployments file of this explorer records no registry ${registry} on ${network}.`}
      />,
    );
  }
  const outcome = await readAssetView(reader, identity, assetAddress);
  if (outcome.kind === "unavailable") {
    return page(
      503,
      <Statement kind="unavailable" title="Asset record unavailable" network={network} reason={outcome.reason} />,
    );
  }
  if (outcome.kind === "not-registered") {
    return page(
      404,
      <Statement
        kind="absent"
        title="Asset not registered"
        network={network}
        reason={`The registry ${registry} held no entry for the asset ${assetAddress} at ledger ${outcome.ledger}.`}
      />,
    );
  }
  return page(200, <AssetPage view={outcome.view} />);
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
      return asset(reader, location.registry, location.asset);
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
