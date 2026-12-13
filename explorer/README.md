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
| `.../attestations?from={id}` | one page of attestation entries, from the first ID; no `from` gives the newest page |
| `.../attestations/{id}` | one attestation entry |
| `.../observations?from={id}` | one page of reserve observation entries |
| `.../observations/{id}` | one reserve observation entry |
| `.../disputes` | the dispute lookup form |
| `.../disputes?target={id}&identifier=0x...` | a redirect to the dispute page |
| `.../attestations/{target}/disputes/{identifier}` | one dispute |
| `/style.css`, `/fonts/geist.woff2`, `/fonts/geist-mono.woff2` | the stylesheet and the two font files; the query `v` names the content, so a browser keeps each file |

In the table, `...` is the path of the asset page.

A registry and an asset are contract addresses in their canonical form. An ID
is a decimal number from 1, with no leading zero. A dispute identifier in a path
is `0x` and 64 lowercase hexadecimal digits. Each record has one URL, so a link
stays valid for as long as the registry keeps the record.

A list page shows ten entries in ascending ID order. The page of a full range
always shows the same entries, because the registry never changes a stored
entry.

## The dispute lookup

The registry stores a dispute under the asset, the target attestation ID, and
the dispute identifier. It has no getter that lists disputes. The explorer
therefore finds one dispute by that exact key and does not claim to list every
dispute.

The form accepts `0x` and 1 to 64 hexadecimal digits in either case, and it
redirects to the canonical address. The dispute page states the status at the
ledger of the read:

- `Open` at or before the deadline ledger: the authority can still answer.
- `Open` after the deadline: any account can send the resolution transaction.
- `Answered`: the authority proved the identifier under the target root.
- `OmissionProven`: the registry recorded no answer by the deadline ledger. This
  is a protocol outcome and not a cryptographic proof of omission.

## The asset page

The page has these sections:

- **Latest accepted attestation.** The entry with the highest ID, with these
  values:
  - the total liabilities and the reserve sum;
  - the snapshot ledger and the ledger of the reserve read;
  - the liabilities root and the context hash.

  The page compares the two numbers of that one record and says so.
- **Solvency claim.** Whether the claim of the latest attestation is current,
  lapsed, or stopped by a reserve change at the ledger of the read. A bar
  shows the used share of the age window.
- **Observation count.** The count, and how many of the newest observations
  fell below their baseline.
- **Reserves of the newest records.** A bar chart of the reserves of the
  newest attestations and observations, in ledger order, at one scale from
  zero. A dashed line marks the liabilities of the latest attestation.
- **Ledger line.** The record ledgers in order, up to the ledger of the read.
  Each record states how many ledgers before the read it lies.
- **Reserve observations.** The latest observation and the first low
  observation. Each observation shows these values:
  - the observed sum and the observed ledger;
  - the baseline attestation and the reserve set.

  A low observation does not establish insolvency.
- **Newest attestations** and **Newest reserve observations.** The five newest
  entries of each kind, newest first. The list pages show every entry.
- **Registration.** The authority, the tier, the reserve addresses, and the
  reserve set hash.
- **Dispute lookup.** The form that opens one dispute by its exact key.
- **Network** and **Registry contract.** The network ID, the protocol version,
  and the deployment record of the registry.

Each newest entry costs one simulated read, so the asset page makes about
twenty simulated reads.

Each chain value is a `data` element with the raw value and the name of the
record field, for example
`<data value="1000002" data-field="latest_attestation.total_liabilities">`. A
program can compare the page with the getters without a parse of the display
text.

Each section shows one of these states:

| state | what the page shows |
|-------|---------------------|
| the record exists | the values, the getter, and the ledger of the read |
| the count is zero | a statement that the registry holds no record of that kind |
| the read failed | "Unavailable" with the reason, and no value |
| a count names a record that does not read | "Unavailable", because the two answers contradict each other |
| the first low marker names an observation that is not low | "Unavailable" |
| the registry generation has no stored observations | "Unavailable" for the observations, with the host error |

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
| 400 | the address or the query is not valid, or the form names a registry that the deployments file does not record; the explorer read nothing |
| 404 | no such page, a registry that the deployments file does not record, an asset without an entry, an ID after the last entry, or a dispute key that holds no dispute |
| 405 | a method other than GET or HEAD |
| 500 | the explorer failed for a reason that no read describes; the page shows no record |
| 503 | the endpoint failed, or it serves another network; the page shows no record |

An absent record and a failed read never look the same. The registry answers
absence with its not-found error. Any other failure is unavailable, and the page
says that it is not a result.

## Properties

- Every page renders on the server and carries no script. The charts are SVG
  that the server draws.
- Every answer carries `default-src 'none'`. The stylesheet comes from this
  process under `style-src 'self'`. The Geist and Geist Mono font files come
  from this process under `font-src 'self'`. They are files of the pinned
  packages `@fontsource-variable/geist` and `@fontsource-variable/geist-mono`
  under the SIL Open Font License.
- The icons are paths of Lucide under the ISC license. Six of them come from
  the Feather project under the MIT license. The file
  `explorer/src/views/icons.LICENSE` holds both notices. Each page carries the
  icons once as SVG symbols.
- The explorer does not verify a proof again. The registry verified the proof in
  the attestation transaction.

## The synthetic testnet example

`fixtures/explorer-example/testnet.json` names one synthetic asset on the
newest testnet registry. Its reserves are balances of a synthetic token, and
every value is test data. The asset has these records:

- three attestations;
- three reserve observations, of which the second is low;
- one answered dispute and one dispute that stays open until its deadline.

The file also holds the hash of each transaction that created a record.

The public explorer shows the example at
https://zkpor.hoodrun.io/registries/CAZP766ZNSUOW3G735AWI7ROBURGE6PENXQROVD2NZCDTSALQCZF4MPH/assets/CCIHUPFOLQRHT2IRCJWX5UCFOJ6DDK5QCZI7GYU2MRY4XKGKB7MIWCN5.

Repeat the example with a new asset. The run proves two liability sets, so it
needs the pinned proving toolchain of `scripts/setup.sh`:

```sh
npm run build --workspace sdk
ZKPOR_NETWORK=testnet \
ZKPOR_REGISTRY="<registry-id>" \
ZKPOR_VERIFIER="<verifier-id>" \
ZKPOR_DEMO_WORK=/absolute/path/to/new-directory \
  bash scripts/explorer_example.sh
```

The script writes `public/explorer-example.json` in the work directory, in the
same form as the fixture.

## The live check

The live check compares every page of one asset with the registry getters. It
fetches the asset page, every list page, every entry page, the page after the
last attestation, and each dispute that the example file names. It then reads
the same records through the SDK and compares each `data` field.

```sh
npm run build --workspace sdk
npm run build --workspace explorer
ZKPOR_NETWORK=testnet ZKPOR_RPC_URL=https://soroban-testnet.stellar.org \
  node explorer/dist/check-main.js https://zkpor.hoodrun.io fixtures/explorer-example/testnet.json
```

The command prints one line for each page. It exits 0 when every page equals
the getters. It exits 1 when a page differs or a read fails, and 2 for a usage
error. Any account can record an observation at any time, so the check reads a
page that differs a second time before it reports the page.

The `explorer-live` workflow runs the same command every day against the public
explorer.

## Deploy it

`explorer/deploy/install.sh` installs or updates the explorer on one Linux host
with nginx, certbot, Node 22, and git. First, point a DNS record of the public
host at the machine. The host must be a name that you control. Then run:

```sh
sudo bash explorer/deploy/install.sh <public-host> <git-ref>
```

The public explorer at https://zkpor.hoodrun.io runs from this script.

The script does these steps:

1. It clones the repository into `/opt/zkpor-explorer` at the given ref and
   builds the SDK and the explorer.
2. It writes `/etc/zkpor-explorer.env` with the testnet endpoint, if the file
   does not exist.
3. It installs `explorer/deploy/zkpor-explorer.service`, which runs the
   explorer as the unprivileged user `zkpor-explorer` on `127.0.0.1:7979`.
4. It gets a Let's Encrypt certificate for the host, and adds a certbot hook
   that reloads nginx after each renewal.
5. It installs `explorer/deploy/nginx.conf`. The site redirects HTTP to HTTPS
   and limits each client address to 4 requests each second with a burst
   of 20.

Run the script again to update the explorer to another ref.
