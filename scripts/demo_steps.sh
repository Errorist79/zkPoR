#!/usr/bin/env bash
# The step functions of the testnet demonstration scripts.
#
# A caller sets DEMO_NAME before it sources this file. DEMO_NAME names the
# script in every message. The caller sets DEMO_PUBLIC before its first step.
# DEMO_PUBLIC is the directory that keeps the output and the log of each step.

die() { printf '%s: %s\n' "$DEMO_NAME" "$*" >&2; exit 1; }

# Runs one step. The standard output goes to <label>.out and the standard
# error goes to <label>.log, because a later step reads the output.
run() {
  local label=$1
  shift
  printf '[%s] %s\n' "$DEMO_NAME" "$label"
  if ! "$@" >"$DEMO_PUBLIC/$label.out" 2>"$DEMO_PUBLIC/$label.log"; then
    cat "$DEMO_PUBLIC/$label.out" "$DEMO_PUBLIC/$label.log" >&2
    die "$label failed; the completed steps remain in $DEMO_PUBLIC"
  fi
}
