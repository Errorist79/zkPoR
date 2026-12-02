import type { Generation } from "@zkpor/sdk";
import { CONTRACT_ADDRESS_LENGTH, OPEN_FIELDS, ROUTES } from "../constants.js";
import { Layout } from "./layout.js";

/**
 * The form that opens the page of one asset.
 *
 * The form sends a GET request, so the browser runs no script and the answer
 * is a redirect to the stable address of the page.
 */
export function Home(input: {
  network: string;
  newestFirst: readonly Generation[];
  reason?: string | undefined;
}) {
  const { newestFirst } = input;
  return (
    <Layout title="Open an asset" network={input.network}>
      <h1>Open the record of one asset</h1>
      <p>
        Select a registry and enter the contract address of a registered asset. The page shows the
        registration of the asset and the attestation and reserve observation records that the
        registry stores for it.
      </p>
      {input.reason === undefined ? null : <p className="failure">{input.reason}</p>}
      <form method="get" action={ROUTES.open}>
        <label>
          Registry
          <select name={OPEN_FIELDS.registry}>
            {newestFirst.map((generation, index) => (
              <option key={generation.registry} value={generation.registry}>
                {`${generation.registry}${index === 0 ? " (newest)" : ""}`}
              </option>
            ))}
          </select>
        </label>
        <label>
          Asset contract address
          <input
            name={OPEN_FIELDS.asset}
            required
            minLength={CONTRACT_ADDRESS_LENGTH}
            maxLength={CONTRACT_ADDRESS_LENGTH}
            spellCheck={false}
            autoComplete="off"
          />
        </label>
        <button type="submit">Open the asset page</button>
      </form>
      <section>
        <h2>Recorded registries</h2>
        <p>
          The explorer reads only the registries that its deployments file records for the network{" "}
          {input.network}. A contract that is not on this list can return any values, so the explorer
          does not read it.
        </p>
        <ol reversed className="registries">
          {newestFirst.map((generation) => (
            <li key={generation.registry}>
              <code>{generation.registry}</code>
            </li>
          ))}
        </ol>
      </section>
    </Layout>
  );
}
