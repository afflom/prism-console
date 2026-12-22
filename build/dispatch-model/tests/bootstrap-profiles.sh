#!/bin/bash
# Invoke via ../run-limited from the contracts workspace.
set -eu
for name in transactions issuer navigation passkey testnet component standards; do
  printf '%s\n' "$name"
  case "$name" in
    passkey) set -- tests/onboarding.mjs --passkey ;;
    standards) set -- verifier/standards.mjs ;;
    *) set -- "tests/$name.mjs" ;;
  esac
  node "$@" >"build/$name.log" 2>&1 || { tail -c 550 "build/$name.log";exit 1; }
done
