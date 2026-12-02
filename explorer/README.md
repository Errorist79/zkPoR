# @zkpor/explorer

The public, read-only explorer for the records of a zkPoR registry.

A visitor opens one URL for one registry and one asset. The page needs no
wallet. The explorer holds no key, accepts no file, and sends no transaction.
It reads the registry through simulated calls of the SDK.

## Start it

Install and build from the root of the repository:

```sh
npm install
npm run build
ZKPOR_NETWORK=testnet ZKPOR_RPC_URL=https://soroban-testnet.stellar.org \
  npx zkpor-explorer
```

The command prints the address to open. The listener binds `127.0.0.1` only.
A reverse proxy on the same machine publishes it.

| variable | content |
|----------|---------|
| `ZKPOR_NETWORK` | the network name that the deployments file records |
| `ZKPOR_RPC_URL` | the RPC endpoint |
| `ZKPOR_DEPLOYMENTS` | the deployments file; the default is `scripts/deployments.json` |
| `ZKPOR_EXPLORER_PORT` | the port; the default is 7979, and 0 asks for any free port |

`sdk/README.md` records the other variables of the SDK.

## Addresses

| path | page |
|------|------|
| `/` | the form that opens an asset page, and the list of the recorded registries |
| `/open?registry=C...&asset=C...` | a redirect to the asset page |
| `/registries/{registry}/assets/{asset}` | the asset page |

A registry and an asset are contract addresses in their canonical form.
Each record has one URL, so a link stays valid.

## Which registries it reads

The explorer reads only a registry that its deployments file records for its
network. Another contract can answer the same function names with any values.
A page about such a contract would show those values under the name of this
explorer, so the explorer refuses the address and reads nothing.

Before it reads a registry, the explorer reads the network passphrase from the
endpoint. If the passphrase differs from the configured network, the page stops.

## Read paths and ledger labels

Each chain value comes from one getter. The page states the getter and the
ledger of its simulation beside the value. The registry address and its WASM
hash come from the deployments file. The record ledgers below are part of the
stored records.

| value | getter | ledger label |
|-------|--------|--------------|
| network passphrase, protocol version | RPC `getNetwork` | none; the endpoint reports the current network |
| network ID | SHA-256 of the passphrase | none |
| authority, tier, reserve addresses, reserve set hash | `entry(asset)` | the read ledger |
| attestation slot of the entry | `entry(asset)` | a filled slot repeats the latest attestation, so the explorer shows the stored entry from `get_attestation` instead |
| attestation count | `attestation_count(asset)` | the read ledger |
| one attestation entry | `get_attestation(asset, id)` | the snapshot ledger of the liabilities, the attested ledger of the reserve sum, and the read ledger |
| observation count, first low observation ID | `observation_status(asset)` | the read ledger |
| one observation entry | `get_observation(asset, id)` | the observed ledger, and the read ledger |
| one dispute | `get_dispute(asset, target_id, identifier)` | the open ledger, the deadline ledger, the close ledger, and the read ledger |

The read ledger is the ledger of the simulation that answered. The SDK reports
it through the `onReadLedger` read option. The difference between the read
ledger and a record ledger is the age of the record. An earlier observation
therefore cannot appear current.

## Answers

| status | meaning |
|--------|---------|
| 200 | the page shows the records that the registry returned |
| 303 | the form redirects to the stable address of a page |
| 400 | the address is not valid, or the form names a registry that the deployments file does not record; the explorer read nothing |
| 404 | no such page, a registry that the deployments file does not record, or a record that the registry answered as absent |
| 405 | a method other than GET or HEAD |
| 500 | the explorer failed for a reason that no read describes; the page shows no record |
| 503 | the endpoint failed, or it serves another network; the page shows no record |

An absent record and a failed read never look the same. The registry answers
absence with its not-found error. Any other failure is unavailable, and the page
says that it is not a result.

## Properties

- Every page renders on the server and carries no script.
- Every answer carries `default-src 'none'`. The stylesheet comes from this
  process under `style-src 'self'`.
- The explorer does not verify a proof again. The registry verified the proof in
  the attestation transaction.
