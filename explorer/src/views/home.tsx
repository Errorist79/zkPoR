import { SECTION_IDS } from "../constants.js";
import type { Chrome } from "../model.js";
import { CardHead, Chip, IdPill } from "./parts.js";
import { Icon } from "./icons.js";
import { Layout, OpenForm } from "./layout.js";

/** The column names of the registry table. A narrow screen shows each name beside its cell. */
const REGISTRY_COLUMNS = {
  generation: "Generation",
  registry: "Registry contract",
  verifier: "Proof verifier",
  wasm: "WASM SHA-256",
} as const;

/**
 * The page that opens the record of one asset.
 *
 * The form sends a GET request, so the browser runs no script and the answer
 * is a redirect to the stable address of the page.
 */
export function Home(input: { chrome: Chrome; reason?: string | undefined }) {
  const { chrome } = input;
  return (
    <Layout title="Open an asset" chrome={chrome} search={false}>
      <section className="card intro">
        <h1>Open the record of one asset</h1>
        <p className="muted">
          Select a registry and enter the contract address of a registered asset. The page shows the registration of
          the asset and the attestation and reserve observation records that the registry stores for it.
        </p>
        {input.reason === undefined ? null : (
          <p className="failure">
            <Icon name="alert" />
            <span>{input.reason}</span>
          </p>
        )}
        <OpenForm chrome={chrome} large />
      </section>
      <section id={SECTION_IDS.registries} className="card">
        <CardHead icon="registry" title="Recorded registries" source={`${chrome.newestFirst.length} on ${chrome.network}`} />
        <p className="note">
          The explorer reads only the registries that its deployments file records for the network {chrome.network}. A
          contract that is not on this list can return any values, so the explorer does not read it.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{REGISTRY_COLUMNS.generation}</th>
                <th scope="col">{REGISTRY_COLUMNS.registry}</th>
                <th scope="col">{REGISTRY_COLUMNS.verifier}</th>
                <th scope="col">{REGISTRY_COLUMNS.wasm}</th>
              </tr>
            </thead>
            <tbody>
              {chrome.newestFirst.map((generation, index) => (
                <tr key={generation.registry}>
                  <td data-label={REGISTRY_COLUMNS.generation}>
                    <span className="pill mono">{chrome.newestFirst.length - index}</span>
                    {index === 0 ? <Chip tone="accent">newest</Chip> : null}
                  </td>
                  <td data-label={REGISTRY_COLUMNS.registry}>
                    <code>{generation.registry}</code>
                  </td>
                  <td data-label={REGISTRY_COLUMNS.verifier}>
                    <IdPill value={generation.verifier} />
                  </td>
                  <td data-label={REGISTRY_COLUMNS.wasm}>
                    <IdPill value={generation.registryWasmSha256} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </Layout>
  );
}
