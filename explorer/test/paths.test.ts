import { describe, expect, it } from "vitest";
import { assetPath, isContractAddress, locate } from "../src/paths.js";
import { ASSET, AUTHORITY, REGISTRY } from "./support.js";

describe("the address of an asset page", () => {
  it("reads the path that the builder writes", () => {
    expect(locate(assetPath(REGISTRY, ASSET))).toEqual({ kind: "asset", registry: REGISTRY, asset: ASSET });
  });

  it.each([
    ["an account address as the registry", `/registries/${AUTHORITY}/assets/${ASSET}`, "registry"],
    ["an account address as the asset", `/registries/${REGISTRY}/assets/${AUTHORITY}`, "asset"],
    ["a lowercase registry", `/registries/${REGISTRY.toLowerCase()}/assets/${ASSET}`, "registry"],
    ["a short asset", `/registries/${REGISTRY}/assets/${ASSET.slice(0, 40)}`, "asset"],
    ["a wrong checksum", `/registries/${REGISTRY.slice(0, -1)}A/assets/${ASSET}`, "registry"],
    ["an empty asset", `/registries/${REGISTRY}/assets/`, "asset"],
  ])("refuses %s and names the segment", (_name, path, segment) => {
    const location = locate(path);
    expect(location.kind).toBe("invalid");
    expect(location.kind === "invalid" ? location.reason : "").toContain(`the ${segment} must be a contract address`);
  });

  it.each([
    `/registries/${REGISTRY}`,
    `/registries/${REGISTRY}/assets/${ASSET}/extra`,
    `/registry/${REGISTRY}/assets/${ASSET}`,
    `registries/${REGISTRY}/assets/${ASSET}`,
    "/favicon.ico",
  ])("names no page for %s", (path) => {
    expect(locate(path)).toEqual({ kind: "unknown" });
  });

  it("accepts a contract address only in its canonical form", () => {
    expect(isContractAddress(REGISTRY)).toBe(true);
    expect(isContractAddress(` ${REGISTRY}`)).toBe(false);
    expect(isContractAddress(AUTHORITY)).toBe(false);
  });
});
