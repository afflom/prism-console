#!/bin/sh
# Assemble the independent review package without any installation or candidate.
set -eu
cd "$(dirname "$0")/.."
mkdir -p build
exclude=
case "${1:-}" in
  '') artifact=build/workspace-reviewer.tar.gz ;;
  --from-workspace) artifact=build/remote-assembler-reviewer.tar.gz; exclude=--exclude=verifier/toolchain/wasm-tools.wasm.gz ;;
  --testnet-build) artifact=build/testnet-build-reviewer.tar.gz ;;
  --output)
    [ "$#" -eq 2 ] || exit 2
    case "$2" in ''|.*|*/*|*[!a-zA-Z0-9_.-]*) exit 2 ;; *.tar.gz) artifact=build/$2 ;; *) exit 2 ;; esac ;;
  *) exit 2 ;;
esac
temp=$(mktemp build/.workspace-reviewer-XXXXXX)
trap 'rm -f "$temp"' EXIT
tar ${exclude:+"$exclude"} --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -czf "$temp" \
  package.json package-lock.json verifier bootstrap/*.json tests/runtime.mjs tests/chatgpt-client.json
mv "$temp" "$artifact"
