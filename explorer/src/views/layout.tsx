/**
 * The frame of every page.
 *
 * The page loads one stylesheet and two font files from this process and
 * nothing else. Every address in the markup is a path of this process.
 */

import type { ReactNode } from "react";
import { CONTRACT_ADDRESS_LENGTH, OPEN_FIELDS, ROUTES, SECTION_IDS } from "../constants.js";
import { FONTS } from "../fonts.js";
import type { Chrome, NetworkIdentity, RegistryIdentity } from "../model.js";
import type { AssetKey } from "../paths.js";
import { assetPath, attestationsPath, disputesPath, observationsPath } from "../paths.js";
import { STYLESHEET_PATH } from "../style.js";
import { Icon, IconSprite } from "./icons.js";
import type { IconName } from "./icons.js";
import { shortId } from "./parts.js";

/** The record pages of one asset. */
export type AssetTab = "asset" | "attestations" | "observations" | "disputes";

/** The entry counts that a page read, for the navigation to show beside each list. */
export interface EntryCounts {
  readonly attestations?: bigint | undefined;
  readonly observations?: bigint | undefined;
}

/** The pages of one asset, in the order of the navigation, with the count of each list that the page read. */
export function assetTabs(
  key: AssetKey,
  counts: EntryCounts = {},
): readonly { tab: AssetTab; href: string; label: string; icon: IconName; count: bigint | undefined }[] {
  return [
    { tab: "asset", href: assetPath(key), label: "Summary", icon: "summary", count: undefined },
    { tab: "attestations", href: attestationsPath(key), label: "Attestations", icon: "attestation", count: counts.attestations },
    { tab: "observations", href: observationsPath(key), label: "Observations", icon: "observation", count: counts.observations },
    { tab: "disputes", href: disputesPath(key), label: "Dispute lookup", icon: "dispute", count: undefined },
  ];
}

/** The asset of a page, the tab that the page shows, and the counts that the page read. */
export interface PageScope {
  readonly key: AssetKey;
  readonly current: AssetTab;
  readonly counts?: EntryCounts | undefined;
}

/** What the reads of a page found about the network and the registry. */
interface ReadStatus {
  readonly network: NetworkIdentity;
  readonly registry: RegistryIdentity;
  readonly ledger: number;
}

function Sidebar(input: { chrome: Chrome; scope: PageScope | undefined }) {
  const { chrome, scope } = input;
  return (
    <aside className="side">
      <a className="brand" href={ROUTES.home}>
        <svg className="brand-mark" viewBox="0 0 22 22" aria-hidden="true">
          <rect width="22" height="22" rx="6" />
          <rect className="cut" x="5" y="6" width="12" height="3" rx="1.5" />
          <rect className="cut" x="5" y="13" width="9" height="3" rx="1.5" />
        </svg>
        <span>
          zkPoR <span className="brand-sub">explorer</span>
        </span>
      </a>
      <nav className="side-nav" aria-label="Explorer">
        <a href={ROUTES.home}>
          <Icon name="search" />
          Open an asset
        </a>
        <a href={`${ROUTES.home}#${SECTION_IDS.registries}`}>
          <Icon name="registry" />
          Registries
          <span className="count">{chrome.newestFirst.length}</span>
        </a>
        {scope === undefined ? null : (
          <>
            <p className="side-group">This asset</p>
            {assetTabs(scope.key, scope.counts).map((entry) => (
              <a
                key={entry.tab}
                className="asset-link"
                href={entry.href}
                aria-current={entry.tab === scope.current ? "page" : undefined}
              >
                <Icon name={entry.icon} />
                {entry.label}
                {entry.count === undefined ? null : <span className="count">{entry.count.toString()}</span>}
              </a>
            ))}
          </>
        )}
        <p className="side-group">Network</p>
        <span className="side-item">
          <Icon name="network" />
          {chrome.network}
        </span>
      </nav>
      <p className="side-note">
        Read-only. No wallet and no transaction. The explorer reads only the registries that its deployments file
        records.
      </p>
    </aside>
  );
}

function StatusStrip(input: { chrome: Chrome; status: ReadStatus | undefined }) {
  const { status } = input;
  return (
    <div className="strip">
      <span>
        <span className="live-dot" aria-hidden="true" />
        Network <b>{input.chrome.network}</b>
      </span>
      {status === undefined ? null : (
        <>
          <span>
            Protocol <b>{status.network.protocolVersion}</b>
          </span>
          <span>
            Read at ledger <b className="mono">{status.ledger}</b>
          </span>
          <span>
            Registry generation{" "}
            <b>
              {status.registry.position} of {status.registry.generations}
            </b>
          </span>
        </>
      )}
      <span className="strip-end">Read-only. No wallet, no transaction</span>
    </div>
  );
}

/** The form that opens the page of one asset. It sends a GET request, so the browser runs no script. */
export function OpenForm(input: { chrome: Chrome; registry?: string | undefined; large?: boolean }) {
  const selected = input.registry ?? input.chrome.newestFirst[0]?.registry;
  return (
    <form className={input.large === true ? "open-form large" : "open-form"} method="get" action={ROUTES.open}>
      <label className="select">
        <Icon name="registry" />
        <span className="visually-hidden">Registry</span>
        <select name={OPEN_FIELDS.registry} defaultValue={selected}>
          {input.chrome.newestFirst.map((generation, index) => (
            <option key={generation.registry} value={generation.registry}>
              {`${shortId(generation.registry)}${index === 0 ? " (newest)" : ""}`}
            </option>
          ))}
        </select>
      </label>
      <label className="search">
        <Icon name="search" />
        <span className="visually-hidden">Asset contract address</span>
        <input
          name={OPEN_FIELDS.asset}
          required
          minLength={CONTRACT_ADDRESS_LENGTH}
          maxLength={CONTRACT_ADDRESS_LENGTH}
          spellCheck={false}
          autoComplete="off"
          placeholder="Asset contract address"
        />
      </label>
      <button type="submit">Open</button>
    </form>
  );
}

export function Layout(input: {
  title: string;
  chrome: Chrome;
  scope?: PageScope | undefined;
  status?: ReadStatus | undefined;
  /** False on the home page, which shows the form in its own body. */
  search?: boolean;
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="dark" />
        <title>{`${input.title} | zkPoR explorer`}</title>
        <link rel="preload" href={FONTS["geist.woff2"].path} as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="stylesheet" href={STYLESHEET_PATH} />
      </head>
      <body>
        <IconSprite />
        <div className="shell">
          <Sidebar chrome={input.chrome} scope={input.scope} />
          <div className="content">
            <StatusStrip chrome={input.chrome} status={input.status} />
            {input.search === false ? null : <OpenForm chrome={input.chrome} registry={input.scope?.key.registry} />}
            <main>{input.children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}

/**
 * A page that has no record to show.
 *
 * The statement says whether the registry answered, so a reader can separate
 * an absent record from a read that failed.
 */
export function Statement(input: {
  title: string;
  chrome: Chrome;
  reason: string;
  kind: "absent" | "unavailable" | "refused";
  /** The asset of the page, when the address named a recorded registry and a registered asset. */
  scope?: PageScope | undefined;
}) {
  const explanation = {
    absent: "The registry answered this. It is not a failure of the explorer or of the network.",
    unavailable:
      "The explorer has no answer from the registry. This is not a result. Try the same address later.",
    refused: "The explorer refused this address and read nothing from the network.",
  }[input.kind];
  return (
    <Layout title={input.title} chrome={input.chrome} scope={input.scope}>
      <section className={`card statement ${input.kind}`}>
        <Icon name={input.kind === "absent" ? "search" : "alert"} />
        <div>
          <h1>{input.title}</h1>
          <p className={input.kind === "absent" ? "absent" : "failure-text"}>{input.reason}</p>
          <p className="muted">{explanation}</p>
          {input.scope === undefined ? (
            <a className="button-link" href={ROUTES.home}>
              Open another asset
            </a>
          ) : (
            <a className="button-link" href={assetPath(input.scope.key)}>
              Open the asset summary
            </a>
          )}
        </div>
      </section>
    </Layout>
  );
}
