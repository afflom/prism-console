# Testnets

The word covers two things here, and they change for different reasons.

- **Named Testnets** are private running instances. Someone provisions one, upgrades it, rolls it back and retires it.
- **The Testnet suite** plants known defects and reports whether each was caught. The contributor build has 52, named `D-1` to `D-52`.

**Services.** `testnet.*` is the suite. The named instances use `agent.namedRunPermit`, `agent.testPermit` and the `workspaceProtocol` table in the workspace source.

**Files.** `testnet-*` in [`models/`](../../build/dispatch-model/models/), [`bootstrap/`](../../build/dispatch-model/bootstrap/) and [`verifier/`](../../build/dispatch-model/verifier/). `models/testnet-ledger-v1.json` declares the states and events of an instance.

**Rule of thumb.** The ledger decides an instance's state. The page and MCP both read it, and a command names the state it was based on, so a stale one is refused.

**Check it.** `tests/testnet-verdict.mjs` runs on every pull request. `tests/testnet-lifecycle.mjs` and `tests/testnet-registry.mjs` cover the instances.
