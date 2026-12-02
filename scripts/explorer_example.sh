#!/usr/bin/env bash
# Create the synthetic testnet example that the public explorer shows.
#
# Required: ZKPOR_NETWORK=testnet, ZKPOR_REGISTRY, ZKPOR_VERIFIER, and
# ZKPOR_DEMO_WORK, an absolute directory that does not exist yet.
# Optional: ZKPOR_DEMO_PREFIX selects the identity aliases.
#
# The script runs the dispute demonstration first. That step registers a
# synthetic token, records three attestations, answers one dispute, and opens
# a second dispute that stays open until its deadline. This script then
# records three reserve observations:
#
#   1. at the attested reserves;
#   2. after the reserve account sends a tenth of its balance to the issuer,
#      so the observation is below the attested reserves;
#   3. after the issuer sends the same amount back.
#
# The third observation shows that the first low marker stays set after the
# reserves recover. Every balance belongs to the synthetic token.
#
# The public directory receives explorer-example.json, which names the
# registry, the asset, the records, and the transaction hashes.
source "$(dirname "${BASH_SOURCE[0]}")/config.sh"
set -euo pipefail
umask 077

DEMO_NAME="explorer example"
source "$ROOT_DIR/scripts/demo_steps.sh"
[[ "$ZKPOR_NETWORK" == testnet ]] || die "set ZKPOR_NETWORK=testnet"
: "${ZKPOR_REGISTRY:?set the deployed registry}"
: "${ZKPOR_DEMO_WORK:?set a new absolute output directory}"

export ZKPOR_DEMO_PREFIX=${ZKPOR_DEMO_PREFIX:-zkpor-explorer-example}
bash "$ROOT_DIR/scripts/dispute_demo.sh"

DEMO_PUBLIC="$ZKPOR_DEMO_WORK/public"
ISSUER_ALIAS="$ZKPOR_DEMO_PREFIX-issuer"
RESERVE_ALIAS="$ZKPOR_DEMO_PREFIX-reserve"
CALLER_ALIAS="$ZKPOR_DEMO_PREFIX-customer"
read -r ASSET ISSUER RESERVE < <(python3 - "$DEMO_PUBLIC/evidence.json" <<'PYTHON'
import json, sys
evidence = json.load(open(sys.argv[1]))
print(evidence["asset"], evidence["issuer"], evidence["reserve"])
PYTHON
)

token() {
  local source=$1 send=$2
  shift 2
  stellar contract invoke --id "$ASSET" --source "$source" --network testnet --send "$send" -- "$@"
}

observe() {
  run "$1" env STELLAR_SOURCE_ACCOUNT="$CALLER_ALIAS" \
    bash "$ROOT_DIR/scripts/observe_reserves.sh" submit "$ASSET"
}

observe observe-attested
run reserve-balance token "$RESERVE_ALIAS" no balance --id "$RESERVE"
REDUCTION=$(python3 -c 'import json,sys;print(max(1, int(json.load(open(sys.argv[1]))) // 10))' \
  "$DEMO_PUBLIC/reserve-balance.out")
run reserve-decrease token "$RESERVE_ALIAS" yes transfer --from "$RESERVE" --to "$ISSUER" --amount "$REDUCTION"
observe observe-low
run reserve-recover token "$ISSUER_ALIAS" yes transfer --from "$ISSUER" --to "$RESERVE" --amount "$REDUCTION"
observe observe-recovered

python3 - "$DEMO_PUBLIC" "$REDUCTION" <<'PYTHON'
import json, pathlib, re, sys
directory = pathlib.Path(sys.argv[1])
evidence = json.loads((directory / "evidence.json").read_text())
read = lambda label: json.loads((directory / (label + ".out")).read_text())

def hashes(label):
    text = (directory / (label + ".out")).read_text() + (directory / (label + ".log")).read_text()
    found = list(dict.fromkeys(re.findall(r"(?:Signing transaction: |transaction )([0-9a-f]{64})", text)))
    if not found:
        raise SystemExit("no transaction hash for " + label)
    return found

observations = {label: read(label) for label in ("observe-attested", "observe-low", "observe-recovered")}
if [bool(observation["below_attested"]) for observation in observations.values()] != [False, True, False]:
    raise SystemExit("the observations do not show one low reading between two others")

def dispute(record):
    return {
        "target_id": int(record["target_id"]),
        "identifier": "0x%064x" % int(record["identifier"]),
        "status": record["status"] if isinstance(record["status"], str) else record["status"][0],
    }

transactions = dict(evidence["transactions"])
for label in ("observe-attested", "reserve-decrease", "observe-low", "reserve-recover", "observe-recovered"):
    transactions[label] = hashes(label)
example = {
    "network": evidence["network"],
    "registry": evidence["registry"],
    "verifier": evidence["verifier"],
    "asset": evidence["asset"],
    "issuer": evidence["issuer"],
    "reserve": evidence["reserve"],
    "disputer": evidence["disputer"],
    "reserve_kind": evidence["reserve_kind"],
    "attestation_count": int(evidence["pending_dispute"]["target_id"]),
    "observation_ids": [int(observation["observation_id"]) for observation in observations.values()],
    "first_low_observation": int(observations["observe-low"]["observation_id"]),
    # A token amount can exceed the exact integer range of a JSON reader.
    "reserve_reduction": sys.argv[2],
    "disputes": [dispute(evidence["answered_dispute"]), dispute(evidence["pending_dispute"])],
    "transactions": transactions,
}
(directory / "explorer-example.json").write_text(json.dumps(example, indent=2) + "\n")
print("Explorer example: " + str(directory / "explorer-example.json"))
PYTHON
