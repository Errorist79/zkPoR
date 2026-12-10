/**
 * The addresses of the explorer.
 *
 * One function reads a request path into a location, and one function builds
 * each path. A page links only through the builders, so a link and the parser
 * cannot disagree about the form of a path.
 */

import { ADDRESS_TAG_CONTRACT, addressParts } from "@zkpor/sdk";
import { CONTRACT_ADDRESS_LENGTH, ROUTES } from "./constants.js";

/** What one request path names. */
export type Location =
  | { readonly kind: "home" }
  | { readonly kind: "style" }
  | { readonly kind: "open" }
  | { readonly kind: "asset"; readonly registry: string; readonly asset: string }
  | { readonly kind: "invalid"; readonly reason: string }
  | { readonly kind: "unknown" };

/**
 * True when the text is a contract address in its canonical form.
 *
 * A registry and a registered asset are both contracts. The comparison with
 * the canonical text refuses a second spelling of one address, so one record
 * has one URL.
 */
export function isContractAddress(text: string): boolean {
  try {
    const parts = addressParts(text);
    return parts.tag === ADDRESS_TAG_CONTRACT && parts.strkey === text;
  } catch {
    return false;
  }
}

/** The reason that one address segment is not a contract address, or nothing. */
export function contractAddressProblem(name: string, text: string): string | undefined {
  return isContractAddress(text)
    ? undefined
    : `the ${name} must be a contract address of ${CONTRACT_ADDRESS_LENGTH} characters that starts with C, and "${text}" is not one`;
}

/** The path of the page of one asset at one registry. */
export function assetPath(registry: string, asset: string): string {
  return `/${ROUTES.registries}/${registry}/${ROUTES.assets}/${asset}`;
}

/** Reads the path of a request target. The query is not part of the path. */
export function locate(path: string): Location {
  if (path === ROUTES.home) {
    return { kind: "home" };
  }
  if (path === ROUTES.style) {
    return { kind: "style" };
  }
  if (path === ROUTES.open) {
    return { kind: "open" };
  }
  const segments = path.split("/");
  const [empty, registries, registry, assets, asset, ...rest] = segments;
  if (
    empty !== "" ||
    registries !== ROUTES.registries ||
    registry === undefined ||
    assets !== ROUTES.assets ||
    asset === undefined ||
    rest.length > 0
  ) {
    return { kind: "unknown" };
  }
  const problem = contractAddressProblem("registry", registry) ?? contractAddressProblem("asset", asset);
  if (problem !== undefined) {
    return { kind: "invalid", reason: problem };
  }
  return { kind: "asset", registry, asset };
}
