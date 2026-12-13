/**
 * The addresses of the explorer.
 *
 * One function reads a request path into a location, and one function builds
 * each path. A page links only through the builders, so a link and the parser
 * cannot disagree about the form of a path. Each stored record has exactly one
 * path, because the parser accepts only the canonical text of each segment.
 */

import { createHash } from "node:crypto";
import { ADDRESS_TAG_CONTRACT, MAX_U64, PADDING_LEAF_ID, addressParts, inRange, toHex } from "@zkpor/sdk";
import { CONTENT_VERSION_LENGTH, CONTRACT_ADDRESS_LENGTH, FONT_FILES, QUERY_FIELDS, ROUTES } from "./constants.js";
import type { FontName } from "./constants.js";

/** True when a file name in a path names a font that the explorer serves. */
function isFontName(name: string): name is FontName {
  return Object.keys(FONT_FILES).some((key) => key === name);
}

/** One registry and one asset. Every record page names both. */
export interface AssetKey {
  readonly registry: string;
  readonly asset: string;
}

/** What one request path names. */
export type Location =
  | { readonly kind: "home" }
  | { readonly kind: "style" }
  | { readonly kind: "font"; readonly name: FontName }
  | { readonly kind: "open" }
  | ({ readonly kind: "asset" } & AssetKey)
  | ({ readonly kind: "attestations" } & AssetKey)
  | ({ readonly kind: "attestation"; readonly id: bigint } & AssetKey)
  | ({ readonly kind: "observations" } & AssetKey)
  | ({ readonly kind: "observation"; readonly id: bigint } & AssetKey)
  | ({ readonly kind: "disputes" } & AssetKey)
  | ({ readonly kind: "dispute"; readonly target: bigint; readonly identifier: bigint } & AssetKey)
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

/**
 * A record identifier in its canonical decimal form, or the reason it is not one.
 *
 * Identifiers start at one and fit a u64. A leading zero is a second spelling
 * of the same identifier, so the parser refuses it.
 */
export function recordId(name: string, text: string): bigint | string {
  if (!/^[1-9][0-9]*$/.test(text) || BigInt(text) > MAX_U64) {
    return `the ${name} must be a whole number from 1 to ${MAX_U64}, and "${text}" is not one`;
  }
  return BigInt(text);
}

/**
 * A dispute identifier that a reader typed, or the reason it is not one.
 *
 * The form accepts `0x` and up to 64 hexadecimal digits in either case. The
 * value must be a nonzero field element, because the registry refuses the
 * padding leaf and every value at or above the field modulus.
 */
export function typedIdentifier(text: string): bigint | string {
  if (!/^0x[0-9a-fA-F]{1,64}$/.test(text)) {
    return `the dispute identifier must be 0x and 1 to 64 hexadecimal digits, and "${text}" is not one`;
  }
  const value = BigInt(text);
  if (value === PADDING_LEAF_ID || !inRange(value)) {
    return "the dispute identifier must be a nonzero field element";
  }
  return value;
}

/** A dispute identifier in a path. Only the canonical form of `toHex` names a page. */
function pathIdentifier(text: string): bigint | string {
  const value = typedIdentifier(text);
  return typeof value === "bigint" && toHex(value) !== text
    ? `the dispute identifier in a path must be in the form ${toHex(value)}`
    : value;
}

/** The address of a file that this process serves, with the hash of its content in the query. */
export function contentPath(path: string, content: string | Uint8Array): string {
  return `${path}?v=${createHash("sha256").update(content).digest("hex").slice(0, CONTENT_VERSION_LENGTH)}`;
}

/** The path of the page of one asset at one registry. */
export function assetPath(key: AssetKey): string {
  return `/${ROUTES.registries}/${key.registry}/${ROUTES.assets}/${key.asset}`;
}

/** The path of one page of the attestation entries. */
export function attestationsPath(key: AssetKey, from?: bigint): string {
  return `${assetPath(key)}/${ROUTES.attestations}${from === undefined ? "" : `?${QUERY_FIELDS.from}=${from}`}`;
}

/** The stable path of one attestation entry. */
export function attestationPath(key: AssetKey, id: bigint): string {
  return `${assetPath(key)}/${ROUTES.attestations}/${id}`;
}

/** The path of one page of the observation entries. */
export function observationsPath(key: AssetKey, from?: bigint): string {
  return `${assetPath(key)}/${ROUTES.observations}${from === undefined ? "" : `?${QUERY_FIELDS.from}=${from}`}`;
}

/** The stable path of one observation entry. */
export function observationPath(key: AssetKey, id: bigint): string {
  return `${assetPath(key)}/${ROUTES.observations}/${id}`;
}

/** The path of the dispute lookup form of one asset. */
export function disputesPath(key: AssetKey): string {
  return `${assetPath(key)}/${ROUTES.disputes}`;
}

/** The stable path of one dispute: its target attestation and its identifier. */
export function disputePath(key: AssetKey, target: bigint, identifier: bigint): string {
  return `${attestationPath(key, target)}/${ROUTES.disputes}/${toHex(identifier)}`;
}

/** The location of the segments after the asset, or nothing when they name no page. */
function recordLocation(key: AssetKey, rest: readonly string[]): Location {
  const [collection, id, disputes, identifier, ...extra] = rest;
  if (extra.length > 0) {
    return { kind: "unknown" };
  }
  if (collection === undefined) {
    return { kind: "asset", ...key };
  }
  if (collection === ROUTES.disputes && id === undefined) {
    return { kind: "disputes", ...key };
  }
  if (collection !== ROUTES.attestations && collection !== ROUTES.observations) {
    return { kind: "unknown" };
  }
  const list = collection === ROUTES.attestations ? "attestations" : "observations";
  if (id === undefined) {
    return { kind: list, ...key };
  }
  const parsed = recordId(collection === ROUTES.attestations ? "attestation ID" : "observation ID", id);
  if (typeof parsed === "string") {
    return { kind: "invalid", reason: parsed };
  }
  if (disputes === undefined) {
    return list === "attestations" ? { kind: "attestation", id: parsed, ...key } : { kind: "observation", id: parsed, ...key };
  }
  if (list !== "attestations" || disputes !== ROUTES.disputes || identifier === undefined) {
    return { kind: "unknown" };
  }
  const value = pathIdentifier(identifier);
  return typeof value === "string"
    ? { kind: "invalid", reason: value }
    : { kind: "dispute", target: parsed, identifier: value, ...key };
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
  if (path.startsWith(ROUTES.fonts)) {
    const name = path.slice(ROUTES.fonts.length);
    return isFontName(name) ? { kind: "font", name } : { kind: "unknown" };
  }
  const [empty, registries, registry, assets, asset, ...rest] = path.split("/");
  if (
    empty !== "" ||
    registries !== ROUTES.registries ||
    registry === undefined ||
    assets !== ROUTES.assets ||
    asset === undefined
  ) {
    return { kind: "unknown" };
  }
  const problem = contractAddressProblem("registry", registry) ?? contractAddressProblem("asset", asset);
  if (problem !== undefined) {
    return { kind: "invalid", reason: problem };
  }
  return recordLocation({ registry, asset }, rest);
}
