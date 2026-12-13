/**
 * The fixed values of the explorer.
 *
 * The explorer is public and read-only. It holds no key, it accepts no file,
 * and it sends no transaction. Every page renders on the server and carries no
 * script, so the policy below refuses every script and every remote resource.
 */

/** The port that the listener takes when the environment names none. */
export const DEFAULT_PORT = 7979;

/** The environment variable that names the port. The value 0 asks for any free port. */
export const PORT_ENV = "ZKPOR_EXPLORER_PORT";

/**
 * The policy that every response carries.
 *
 * `default-src 'none'` refuses every fetch that a page can start. The
 * stylesheet and the two font files are the only resources that a page loads,
 * and this process serves all three. The policy refuses a `style` attribute,
 * so the markup sets every size and color through a class or an SVG attribute.
 * `form-action 'self'` keeps each form submission on this process.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "style-src 'self'",
  "font-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

/**
 * What a cache may keep of an answer.
 *
 * A page states the chain at the ledger of its reads, so no cache keeps one.
 * The address of the stylesheet and of each font carries the hash of its
 * content, so a cache can keep them without limit.
 */
export const CACHE_CONTROL = {
  page: "no-store",
  asset: "public, max-age=31536000, immutable",
} as const;

/**
 * The characters of the content hash that the address of the stylesheet and
 * of each font carries. A change of the content changes the address.
 */
export const CONTENT_VERSION_LENGTH = 16;

/** The fixed paths and the path segments of the explorer. */
export const ROUTES = {
  home: "/",
  open: "/open",
  style: "/style.css",
  fonts: "/fonts/",
  registries: "registries",
  assets: "assets",
  attestations: "attestations",
  observations: "observations",
  disputes: "disputes",
} as const;

/**
 * The font files that the explorer serves, by the file name in their path.
 *
 * Each value names a file of a pinned package. The Latin subset covers every
 * character of the pages.
 */
export const FONT_FILES = {
  "geist.woff2": "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
  "geist-mono.woff2": "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2",
} as const;

/** The name of one font file that the explorer serves. */
export type FontName = keyof typeof FONT_FILES;

/** The query fields of the record pages. */
export const QUERY_FIELDS = {
  /** The first identifier of one page of entries. */
  from: "from",
  /** The target attestation ID of a dispute lookup. */
  target: "target",
  /** The identifier of a dispute lookup. */
  identifier: "identifier",
} as const;

/**
 * The entries on one page of a list.
 *
 * Each entry costs one simulated read, so the page stays small. The SDK limit
 * for one history read is larger.
 */
export const ENTRY_PAGE_SIZE = 10;

/**
 * The newest entries of each kind that the asset page shows.
 *
 * Each entry costs one simulated read, so the summary stays shorter than one
 * list page. The list pages show every entry.
 */
export const SUMMARY_ROWS = 5;

/** The number of characters of a contract address in its text form. */
export const CONTRACT_ADDRESS_LENGTH = 56;

/** The query fields of the form that opens an asset page. */
export const OPEN_FIELDS = {
  registry: "registry",
  asset: "asset",
} as const;

/**
 * The identifier of each section that a page renders.
 *
 * A test names a section through this record, and not through a phrase of the
 * page.
 */
export const SECTION_IDS = {
  network: "network",
  registries: "registries",
  registry: "registry",
  attestation: "attestation",
  observations: "observations",
  claim: "claim",
  chart: "chart",
  recentAttestations: "recent-attestations",
  recentObservations: "recent-observations",
  ledgerLine: "ledger-line",
  registration: "registration",
  entries: "entries",
  entry: "entry",
  dispute: "dispute",
} as const;
