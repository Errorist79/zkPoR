#!/usr/bin/env python3
"""Print the transaction hashes of demonstration steps as one JSON object.

Each step keeps its output in <label>.out and its log in <label>.log. The
stellar command line writes the hash of each transaction that it signs to
one of these files. A step can name one hash more than once, so each list
keeps a hash once, at its first place. A step without a hash stops the
script, because each listed step must send a transaction.

usage: step_hashes.py <step-directory> <label>...
"""
import json
import pathlib
import re
import sys

HASH = re.compile(r"(?:Signing transaction: |transaction )([0-9a-f]{64})")


def hashes(directory, label):
    text = (directory / (label + ".out")).read_text() + (directory / (label + ".log")).read_text()
    found = list(dict.fromkeys(HASH.findall(text)))
    if not found:
        raise SystemExit("no transaction hash for " + label)
    return found


def main():
    if len(sys.argv) < 3:
        raise SystemExit("usage: step_hashes.py <step-directory> <label>...")
    directory = pathlib.Path(sys.argv[1])
    print(json.dumps({label: hashes(directory, label) for label in sys.argv[2:]}))


main()
