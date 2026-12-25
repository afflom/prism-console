#!/usr/bin/env bash
# Reproduce the signed release and exercise the proposed device integration.
# The handoff, approval key and writer in the tests are disposable fixtures.
set -euo pipefail
umask 077
if [[ $# != 2 ]]; then
  echo "Usage: bash publisher/ledger/active/verify.sh UNSIGNED_BUNDLE NEW_DIRECTORY" >&2
  exit 2
fi
source_bundle=$(realpath -- "$1")
mkdir -- "$2"
out=$(realpath -- "$2")
cd "$(dirname "$0")/../../.."
mkdir "$out/independent-review"
final="$out/independent-review/final-bundle.json"
node publisher/ledger/active/restore.mjs "$source_bundle" "$final"
node publisher/ledger/account-bootstrap-package.mjs "$out"
node publisher/ledger/account-bootstrap-host.mjs "$final" "$out/translator.mjs"
(
  cd "$out"
  sha256sum --strict --check - <<'PINS'
feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb  independent-review/final-bundle.json
6497bd6005dae1a9f508d68d1d301ed83c32b4405cc6b502aefe64fb709646b0  edge-kernel-rekor-statement.json
5f166a5beeca7cc55fbbbd81e64052d236209b1797ab53f1f9df40907eeca02e  translator.mjs
PINS
)
node publisher/ledger/account-bootstrap-test.mjs "$out"
node publisher/ledger/active/runtime.mjs "$final" "$out/participant"
(cd "$out/participant" && sha256sum --strict --check SHA256SUMS)
node publisher/ledger/active/runtime.test.mjs "$final"
node publisher/ledger/active/browser.mjs "$final"
node publisher/ledger/active/participant.test.mjs "$out"
node publisher/ledger/active/agent-package.mjs "$final" "$out/prism-agent-reader.mjs" > "$out/prism-agent-reader.sha256"
(cd "$out" && sha256sum --strict --check prism-agent-reader.sha256 && node --check prism-agent-reader.mjs)
node publisher/ledger/active/assistant.test.mjs "$out"
node publisher/ledger/active/continuity-package.mjs "$final" "$out/continuity"
(cd "$out/continuity" && sha256sum --strict --check SHA256SUMS)
node publisher/ledger/active/continuity.test.mjs "$out"
node publisher/ledger/active/peer-package.mjs "$final" "$out/peer"
(cd "$out/peer" && sha256sum --strict --check SHA256SUMS)
node --test publisher/ledger/active/admit.test.mjs
if [[ "${PRISM_PRIVATE_RTC_REPLAY:-0}" == 1 ]]; then
  node publisher/ledger/active/remote.test.mjs "$out"
fi
