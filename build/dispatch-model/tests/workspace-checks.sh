#!/usr/bin/env bash
# Bundled runtime only. Synthetic identities and intercepted network.
set -euo pipefail
cd "$(dirname "$0")/.."
for name in standards-status stage authoring-restart testnet;do
  echo "$name"
  if ! node "tests/$name.mjs" --workspace >"build/workspace-$name.log" 2>&1;then
    tail -c510 "build/workspace-$name.log";exit 1
  fi
done
