#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -ne 1 ]; then
  echo "usage: bash verify.sh /path/to/verified-build" >&2
  exit 2
fi

SELF="$(realpath "$0")"
BUILD="$(realpath "$1")"
cd "$(dirname "$SELF")"

if [ ! -f "$BUILD/independent-review/final-bundle.json" ]; then
  echo "refusing: $BUILD/independent-review/final-bundle.json not found" >&2
  exit 1
fi
for f in worker-entry.mjs smoke.mjs browser-smoke.mjs ../participant.test.mjs node_modules/.bin/esbuild; do
  if [ ! -f "$f" ]; then
    echo "refusing: required test/build input missing: $f" >&2
    exit 1
  fi
done

if [ "${PRISM_VERIFY_NS:-}" != "1" ]; then
  PRISM_VERIFY_NS=1
  PRISM_VERIFY_PARENT_NS="$(readlink /proc/self/ns/net)"
  export PRISM_VERIFY_NS PRISM_VERIFY_PARENT_NS
  exec unshare --user --map-root-user --net -- bash "$SELF" "$BUILD"
fi

if [ "$(readlink /proc/self/ns/net)" = "${PRISM_VERIFY_PARENT_NS:?}" ]; then
  echo "refusing: network namespace matches parent" >&2
  exit 1
fi
ip link set lo up

umask 077
SCRATCH="$(mktemp -d /dev/shm/prism-verify.XXXXXX)"
cleanup() {
  for f in "$SCRATCH/local.key" "$SCRATCH/local.crt"; do
    if [ -f "$f" ]; then unlink "$f"; fi
  done
  rmdir "$SCRATCH"
}
trap cleanup EXIT

openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
  -subj /CN=localhost -addext subjectAltName=DNS:localhost,IP:127.0.0.1 \
  -days 1 -keyout "$SCRATCH/local.key" -out "$SCRATCH/local.crt" >/dev/null 2>&1
export TEST_CERT="$SCRATCH/local.crt"
export TEST_KEY="$SCRATCH/local.key"
export NODE_EXTRA_CA_CERTS="$SCRATCH/local.crt"

mkdir -p build
./node_modules/.bin/esbuild worker-entry.mjs --bundle --minify \
  --platform=browser --format=esm --target=es2022 --outfile=build/worker.mjs

node --test negative.test.mjs approval.test.mjs draft.test.mjs ingress/*.test.mjs
timeout 30s node --dns-result-order=ipv4first smoke.mjs
timeout 45s node --dns-result-order=ipv4first browser-smoke.mjs
./node_modules/.bin/esbuild ingress/issuer-key.mjs --bundle --minify --platform=browser --format=esm --target=es2022 --outfile=build/key-test.mjs
timeout 40s node issuer-key.test.mjs
node --test ../issuer-device.test.mjs
PRISM_ISSUER_DEVICE_TEST=1 timeout 90s node ../participant.test.mjs "$BUILD"
PRISM_CIRCUIT_TEST=1 timeout 90s node --dns-result-order=ipv4first ../participant.test.mjs "$BUILD"

if [ -n "${PRISM_EDGE_RUNTIME:-}" ]; then
  PRISM_INGRESS_TEST=0 bash run-edge-test.sh "$BUILD"
  PRISM_INGRESS_TEST=1 bash run-edge-test.sh "$BUILD"
fi
echo "verify: OK"
