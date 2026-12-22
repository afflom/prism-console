#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build
rustc --target wasm32-unknown-unknown --crate-type=cdylib --edition=2021 -C lto=fat -C opt-level=s -C panic=abort -C link-arg=-zstack-size=2097152 -C target-feature=-sign-ext -o build/compiler.wasm src/kernel.rs
node bootstrap/link.mjs
node bootstrap/source.mjs
node bootstrap/import-models.mjs
node bootstrap/inputs.mjs
node tests/first.mjs
