#!/usr/bin/env bash
set -euo pipefail
umask 077

BUILD="${1:?missing BUILD path}"
[ -e "$BUILD" ] || exit 1
[ -r "${TEST_CERT:-}" ] || exit 1
case "${PRISM_EDGE_RUNTIME:-}" in
  /*) [ -x "$PRISM_EDGE_RUNTIME" ] || exit 1 ;;
  *) exit 1 ;;
esac

CUR_NS="$(readlink /proc/self/ns/net)"
[ -n "${PRISM_VERIFY_PARENT_NS:-}" ] && [ "$CUR_NS" != "$PRISM_VERIFY_PARENT_NS" ] || exit 1
# Read the network namespace directly. The mount namespace may be shared.
[ "$(ip -o link show | cut -d: -f2 | tr -d " ")" = "lo" ] || exit 1

mkdir -p build
TEMP="$(mktemp -d build/edge-test.XXXXXX)"
PID=""
cleanup() {
  if [ -n "$PID" ]; then
    kill "$PID" 2>/dev/null || true
    wait "$PID" 2>/dev/null || true
  fi
  for f in \
    "$TEMP/dist/edge-host.mjs" \
    "$TEMP/dist/SHA256SUMS" \
    "$TEMP/transport.mjs" \
    "$TEMP/local.crt" \
    "$TEMP/rehearsal.mjs" \
    "$TEMP/edge.capnp" \
    "$TEMP/test.log"; do
    if [ -f "$f" ]; then unlink "$f"; fi
  done
  if [ -d "$TEMP/host" ]; then
    find "$TEMP/host" -type f -delete
    find "$TEMP/host" -depth -type d -empty -delete
  fi
  if [ -d "$TEMP/dist" ]; then rmdir "$TEMP/dist"; fi
  if [ -d "$TEMP" ]; then rmdir "$TEMP"; fi
}
trap cleanup EXIT

cp "$TEST_CERT" "$TEMP/local.crt"
if [ "${PRISM_INGRESS_TEST:-}" = 1 ]; then
  node assemble-host.mjs "$BUILD" "$TEMP/host"
  (cd "$TEMP/host" && sha256sum --strict --check SHA256SUMS >/dev/null)
  cp "$TEMP/host/installation/device/receiver.mjs" build/ingress.mjs
  ./node_modules/.bin/esbuild ingress/launch-fixture-entry.mjs --bundle --format=esm --platform=browser --minify --target=es2022 --outfile=build/launch-fixture.mjs
  export PRISM_COMPOSED_REVIEW="$TEMP/host"
  cp ingress/rehearsal.mjs ingress/edge.capnp "$TEMP/"
else
  node assemble-edge.mjs "$BUILD" "$TEMP/dist"
  (cd "$TEMP/dist" && sha256sum -c SHA256SUMS >/dev/null)
  node edge-build.mjs "$TEMP/transport.mjs"
  cp rehearsal.mjs edge.capnp "$TEMP/"
fi

(
  cd "$TEMP"
  exec env -i PATH=/usr/bin:/bin "$PRISM_EDGE_RUNTIME" serve edge.capnp >test.log 2>&1
) &
PID=$!

READY=0
for _ in $(seq 1 50); do
  kill -0 "$PID" 2>/dev/null || exit 1
  if [ "$(curl -fsS --max-time 1 http://127.0.0.1:39043/features 2>/dev/null || true)" = '{"ok":true}' ]; then
    READY=1
    break
  fi
  sleep 0.1
done
[ "$READY" -eq 1 ]

PRISM_EDGE_TEST=1 timeout 90s node --dns-result-order=ipv4first ../participant.test.mjs "$BUILD"
if [ "${PRISM_INGRESS_TEST:-}" = 1 ]; then
  node assemble-nomination.mjs "$BUILD" "$TEMP/host/public.mjs" --participation
  node assemble-entry.mjs "$TEMP/host" "$TEMP/host/public.mjs" "$TEMP/host/installed-prism.mjs"
  PRISM_EDGE_TEST=1 PRISM_INSTALLED_MODULE="$(realpath "$TEMP/host/installed-prism.mjs")" \
    timeout 90s node --dns-result-order=ipv4first ../participant.test.mjs "$BUILD"
  echo "Combined publisher, simulated signed head and private browser: OK"
  node assemble-private-service.mjs "$TEMP/host"
  PRISM_EDGE_TEST=1 PRISM_INSTALLED_MODULE="$(realpath "$TEMP/host/installed-prism.mjs")" \
    PRISM_PRIVATE_SERVICE="$(realpath "$TEMP/host/prism-private-service.mjs")" \
    timeout 120s node --dns-result-order=ipv4first ../participant.test.mjs "$BUILD"
  echo "Assigned Prism relay, publisher and private browser: OK"
fi
echo "edge-test: OK"
