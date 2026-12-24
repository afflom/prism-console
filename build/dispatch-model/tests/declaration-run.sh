#!/usr/bin/env bash
# Run from build/dispatch-model. Supply independently reviewed digests.
set -euo pipefail
[[ $# -ge 4 ]] || { echo 'Expected phase image image-sha256 edge-sha256 [reviewed digests]' >&2; exit 2; }
phase=$1 image=$2 pin=$3 edge=$4
shift 4
[[ $pin =~ ^[0-9a-f]{64}$ && $edge =~ ^[0-9a-f]{64}$ ]] || exit 2
node --input-type=module - "$image" "$pin" "$edge" <<'JS'
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const [path,pin,edge]=process.argv.slice(2);
const raw=readFileSync(path);
assert.equal(sha(raw),pin,'Unexpected image');
assert.equal(sha(JSON.parse(raw).assets['/artifacts/edge-translator-shim.js'].bodyText),edge,'Unexpected edge');
JS
args=("--successor=$image" "--image-pin=$pin" "--edge-pin=$edge")
index="build/review-$pin-index.json"
case "$phase" in
  observe)
    [[ $# == 0 ]] || exit 2
    node tests/compiler-service-browser.mjs --bindings "${args[@]}"
    node tests/compiler-service-browser.mjs --direct "${args[@]}"
    node tests/runtime-isolation.mjs "${args[@]}"
    ;;
  generate)
    [[ $# == 3 ]] || { echo 'Expected bindings, fields and isolation SHA-256 digests' >&2; exit 2; }
    for digest in "$@"; do [[ $digest =~ ^[0-9a-f]{64}$ ]] || exit 2; done
    printf '%s  %s\n' "$1" "build/review-$pin-bindings.json" "$2" "build/review-$pin-fields.json" "$3" "build/review-$pin-isolation.json" | sha256sum --check
    node tests/integrated-runtime.mjs "${args[@]}" --reports=build "--bindings-pin=$1" "--fields-pin=$2" "--isolation-pin=$3"
    node tests/runtime-lineage.mjs tests/self-generation-engines.mjs "${args[@]}"
    node tests/isolated-generations.mjs "${args[@]}"
    node tests/index-successor.mjs "${args[@]}" --reports=build "--index=$index"
    ;;
  prepare|verify)
    [[ $# == 1 && $1 =~ ^[0-9a-f]{64}$ ]] || exit 2
    mode=--require-acceptance
    if [[ $phase == prepare ]]; then mode=--prepare-declaration; fi
    node tests/runtime-admission.mjs "${args[@]}" --reports=build "--index=$index" "--index-pin=$1" "$mode"
    ;;
  *) echo 'Unknown declaration phase' >&2; exit 2 ;;
esac
