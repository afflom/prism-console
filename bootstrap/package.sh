#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")/.."
mkdir -p build/delivery
# This archive is for diagnostic replay. Refuse stale or inconsistent evidence.
status=0
node verifier/release.mjs >build/verify.log || status=$?
if [ "$status" -ne 0 ] && [ "$status" -ne 2 ]; then exit "$status"; fi
node --input-type=module <<'JS'
import fs from 'node:fs';
import assert from 'node:assert/strict';
const raw=fs.readFileSync('build/bundle.json'), bundle=JSON.parse(raw);
const release=JSON.parse(fs.readFileSync('build/release-report.json'));
const receipt=JSON.parse(fs.readFileSync('build/receipt.json'));
assert.equal(receipt.bundleBlake3,release.bundleBlake3);
assert.equal(receipt.bundleBytes,raw.length);
assert.ok(fs.readFileSync('build/kernel.wasm').equals(Buffer.from(bundle.wasmBase64,'base64')));
const component=fs.readFileSync('build/machine.wasm');
assert.deepEqual(receipt.machineComponent,bundle.manifest.machineComponent);
assert.equal(component.length,receipt.machineComponent.bytes);
assert.equal((await import('node:crypto')).createHash('sha256').update(component).digest('hex'),release.observations.component.component);
const log=fs.readFileSync('build/isolated-replay.log','utf8');
assert.ok(log.includes('Identical bundle, kernel and '+Object.keys(bundle.assets).length+' assets'));
JS
find models src bootstrap tests verifier -type f |sort >build/delivery.files
printf '%s\n' WORKSPACE.md package.json package-lock.json SHA256SUMS work/merged.wasm work/bundle_v151.json work/uor_admission_v2.v1510.rs work/live_* build/bundle.json build/kernel.wasm build/machine.wasm build/receipt.json build/*-report.json build/live-testnet.json build/live-transition.json build/compiler.png build/editor.png build/projection-editor.png build/machine-editor.png build/flow-editor.png build/handoff.png build/stage-envelope.json build/reproduction-provenance.json build/input-integrity.log build/isolated-replay.log build/check.log build/verify.log build/rebuild.log >>build/delivery.files
xargs sha256sum <build/delivery.files >build/CANDIDATE-SHA256SUMS
archive=build/delivery/prism-1.52.0-closure-v53-testnet.tar.gz
tar -czf "$archive" -T build/delivery.files build/CANDIDATE-SHA256SUMS
fresh=$(mktemp -d build/verification.XXXXXXXX)
# Retain reports and the verified archive, release only this invocation's scratch tree.
cleanup_verification() {
  case "$fresh" in
    build/verification.????????) if [ -d "$fresh" ]; then rm -r -- "$fresh"; fi ;;
  esac
}
trap cleanup_verification EXIT
trap 'exit 1' HUP INT TERM
tar -xzf "$archive" -C "$fresh"
(cd "$fresh"
 sha256sum --check build/CANDIDATE-SHA256SUMS >../package-verification.log
 node bootstrap/rebuild.mjs
 node tests/live-transition.mjs
 node tests/rollout.mjs
 wasmtime run build/machine.wasm)
wc -l build/package-verification.log
sha256sum "$archive" |tee "$archive.sha256"
