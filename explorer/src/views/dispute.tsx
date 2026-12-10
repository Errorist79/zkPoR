/**
 * The exact dispute lookup.
 *
 * The registry stores a dispute under the asset, the target attestation, and
 * the identifier, and it has no getter that lists disputes. The explorer
 * therefore finds one dispute by its exact key, and it never claims to list
 * every dispute.
 */

import type { DisputeRecord } from "@zkpor/sdk";
import { QUERY_FIELDS, SECTION_IDS } from "../constants.js";
import type { DisputeView } from "../model.js";
import type { AssetKey } from "../paths.js";
import { assetPath, attestationPath, disputesPath } from "../paths.js";
import { Layout } from "./layout.js";
import { Field, Hash, Identifier, Quantity, ReadStamp } from "./parts.js";
import { AssetNav, RecordHead, keyOf } from "./records.js";

/** The statement that the explorer does not list disputes. */
function NoListNote() {
  return (
    <p className="note">
      The registry keeps no list of disputes. The explorer finds one dispute by its asset, its target attestation, and
      its identifier. A dispute that you do not name stays out of view.
    </p>
  );
}

/** The form that finds one dispute. It sends a GET request, so the result has a stable address. */
export function DisputeLookupForm(input: { assetKey: AssetKey; target?: string | undefined; identifier?: string | undefined }) {
  return (
    <form method="get" action={disputesPath(input.assetKey)}>
      <label>
        Target attestation ID
        <input
          name={QUERY_FIELDS.target}
          inputMode="numeric"
          required
          autoComplete="off"
          defaultValue={input.target ?? ""}
        />
      </label>
      <label>
        Dispute identifier (0x and up to 64 hexadecimal digits)
        <input
          name={QUERY_FIELDS.identifier}
          required
          spellCheck={false}
          autoComplete="off"
          defaultValue={input.identifier ?? ""}
        />
      </label>
      <button type="submit">Find the dispute</button>
    </form>
  );
}

/** The page of the lookup form, with the reason that the last lookup failed when there is one. */
export function DisputeLookupPage(input: {
  network: string;
  assetKey: AssetKey;
  reason?: string | undefined;
  target?: string | undefined;
  identifier?: string | undefined;
}) {
  const { assetKey } = input;
  return (
    <Layout title={`Dispute lookup for ${assetKey.asset}`} network={input.network}>
      <div className="page-head">
        <h1>Dispute lookup</h1>
        <p className="subject">
          <a href={assetPath(assetKey)}>
            <code>{assetKey.asset}</code>
          </a>
        </p>
        <p className="muted">
          At registry <code>{assetKey.registry}</code> on {input.network}
        </p>
      </div>
      <AssetNav assetKey={assetKey} current="disputes" />
      <section id={SECTION_IDS.dispute}>
        <h2>Find one dispute</h2>
        {input.reason === undefined ? null : <p className="failure">{input.reason}</p>}
        <DisputeLookupForm assetKey={assetKey} target={input.target} identifier={input.identifier} />
        <NoListNote />
      </section>
    </Layout>
  );
}

/** What the status of a dispute means at the ledger of the read. */
function statusStatement(dispute: DisputeRecord, ledger: number): string {
  switch (dispute.status) {
    case "Open":
      return ledger <= dispute.deadline
        ? `Open. The authority can answer through ledger ${dispute.deadline}.`
        : `Open after its deadline at ledger ${dispute.deadline}. The dispute stays open until an account sends the resolution transaction. That transaction returns the deposit and locks the bond.`;
    case "Answered":
      return `Answered at ledger ${dispute.closedLedger}. The authority proved the identifier under the target root, and the deposit went to the authority.`;
    case "OmissionProven":
      return `Resolved without an answer at ledger ${dispute.closedLedger}. The deposit went back to the disputer, and the registry locked the available bond. This records nonresponse under the protocol. It is not a cryptographic proof of omission.`;
  }
}

export function DisputePage(input: { view: DisputeView }) {
  const { view } = input;
  const { dispute } = view;
  const assetKey = keyOf(view);
  return (
    <Layout title={`Dispute of ${view.asset}`} network={view.network.name}>
      <RecordHead title="Dispute" assetKey={assetKey} network={view.network.name} readLedger={view.ledger} />
      <AssetNav assetKey={assetKey} current="disputes" />
      <section id={SECTION_IDS.dispute} className="moment">
        <header className="section-head">
          <h2>
            <Field name="dispute.status" raw={dispute.status}>
              {dispute.status}
            </Field>
          </h2>
          <ReadStamp ledger={view.ledger} call="get_dispute" />
        </header>
        <p className="lead">{statusStatement(dispute, view.ledger)}</p>
        <dl>
          <dt>Target attestation</dt>
          <dd>
            <a href={attestationPath(assetKey, dispute.targetId)}>
              <Identifier name="dispute.target_id" value={dispute.targetId} />
            </a>
          </dd>
          <dt>Identifier</dt>
          <dd>
            <Hash name="dispute.identifier" value={dispute.identifier} />
          </dd>
          <dt>Evidence</dt>
          <dd>
            {dispute.origin.kind === "inclusion" ? (
              <>
                Inclusion in{" "}
                <a href={attestationPath(assetKey, dispute.origin.attestationId)}>
                  <Field name="dispute.origin" raw={`inclusion:${dispute.origin.attestationId}`}>
                    attestation {dispute.origin.attestationId.toString()}
                  </Field>
                </a>
              </>
            ) : (
              <Field name="dispute.origin" raw={`email:${dispute.origin.keyId}`}>
                A signed email under DKIM key {dispute.origin.keyId.toString()}
              </Field>
            )}
          </dd>
          <dt>Disputer</dt>
          <dd>
            <Field name="dispute.disputer" raw={dispute.disputer}>
              <code>{dispute.disputer}</code>
            </Field>
          </dd>
          <dt>Opened at ledger</dt>
          <dd>
            <Identifier name="dispute.opened_ledger" value={dispute.openedLedger} />
          </dd>
          <dt>Answer deadline ledger</dt>
          <dd>
            <Identifier name="dispute.deadline" value={dispute.deadline} />
          </dd>
          <dt>Closed at ledger</dt>
          <dd>
            {dispute.status === "Open" ? (
              <Field name="dispute.closed_ledger" raw={String(dispute.closedLedger)}>
                Not closed
              </Field>
            ) : (
              <Identifier name="dispute.closed_ledger" value={dispute.closedLedger} />
            )}
          </dd>
          <dt>Bond locked, in stroops</dt>
          <dd>
            <Quantity name="dispute.burned_bond" value={dispute.burnedBond} />
          </dd>
        </dl>
      </section>
      <section>
        <h2>Find another dispute</h2>
        <DisputeLookupForm assetKey={assetKey} />
        <NoListNote />
      </section>
    </Layout>
  );
}
