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
 * stylesheet is the one resource that a page loads. `form-action 'self'` keeps
 * each form submission on this process.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "style-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

/**
 * What a cache may keep of an answer.
 *
 * A page states the chain at the ledger of its reads, so no cache keeps one.
 * The address of the stylesheet carries the hash of its text, so a cache can
 * keep it without limit.
 */
export const CACHE_CONTROL = {
  page: "no-store",
  stylesheet: "public, max-age=31536000, immutable",
} as const;

/** The fixed paths and the path segments of the explorer. */
export const ROUTES = {
  home: "/",
  open: "/open",
  style: "/style.css",
  registries: "registries",
  assets: "assets",
  attestations: "attestations",
  observations: "observations",
  disputes: "disputes",
} as const;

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
  registry: "registry",
  attestation: "attestation",
  observations: "observations",
  ledgerLine: "ledger-line",
  registration: "registration",
  entries: "entries",
  entry: "entry",
  dispute: "dispute",
} as const;
