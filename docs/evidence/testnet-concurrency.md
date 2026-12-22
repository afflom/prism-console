# Competing Testnet commands

The [registry results](testnet-concurrency.json) and [browser results](testnet-concurrency-browser.json) use an authenticated local ledger fixture. The registry test uses synthetic instance references to isolate ordering. The graphical test saves real private compiler revisions and runs their generated code.

## Ledger ordering and reconnect

Two writers reach the append boundary with the same parent before either sees a response. The fixture orders upgrade before stop, then returns records in reverse order alongside 65 unrelated entries. The reducer retains the upgrade and records the stop among the rejected entries. The losing writer has an immutable receipt, but no authority to stop the upgraded instance. A fresh reader can use either receipt to recover the same head without repeating the write. The report lists truncated SHA-256 fingerprints of the parent and the two ordered receipts.

With the upgrade hidden in the index, reading the receipt fails with TESTNET_INDEX_BEHIND while the other name remains selectable. A different account cannot read the receipt. Native and portable readers reject incorrect owners and old heads. Missing owner or head fields fail selection. In Chromium, the pending receipt survives reload and migration of an older tab. A second name provisions while the first still refuses a run.

## Browser checks

The browser validates the complete returned successor with the existing workspace release verifier, including generated Wasm, model and asset hashes. It checks the selected name, owner, reference and instance again against a fresh registry read after both builds and runs. The test substitutes an owner, a missing or foreign reference, a bundle digest, a stale head and changed Wasm bytes. It then stops the selected name while a valid build response is in flight. After reconnecting it observes the stop receipt, restarts the instance and races another stop against the run's selection check. The run never reaches replay.

## Reproduce

Run from build/dispatch-model with locked dependencies. The probe inserts a pause at the granted effect boundary for deterministic scheduling. The staged candidate contains no scheduling hook.

```sh
node bootstrap/testnet-concurrency.mjs
node tests/testnet-registry.mjs --testnet-concurrency
CHROMIUM=/usr/bin/chromium node tests/browser.mjs --testnet-concurrency --testnet-console
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/testnet-concurrency.json
```
