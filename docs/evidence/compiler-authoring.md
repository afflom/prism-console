# Review a new compiler service

This run used the pinned local compiler and a disposable publisher directory, ledger and browser identity. The [ordered edits](../../build/dispatch-model/models/compiler-service.json) can be replayed without a controller patch. The [review record](compiler-service-review.json) gives the exact layouts, caller dependencies, schema digest, negative cases and execution results. The [browser record](compiler-service-browser.json) gives the bundle digest after each private restore.

## Author the services

Use the following sequence in the graphical compiler. Preview, save and reopen each revision before adding the next operation. The MCP regression submits the same five operations together, closes the session, and opens the immutable reference in a fresh session.

| Operation | Inputs | Result |
|---|---|---|
| Define an editor case for `defineOperator/add` | `Arithmetic/Combine` | A new editor command |
| Run that command | `Combine` | A named integer primitive backed by the reviewed addition operation |
| Define a revision preview interface | `RevisionSize` with `draft.edits` and `draft.bytes` | A new two-field record type |
| Calculate with Combine | `draft.edits` and `draft.bytes` | `RevisionCost` returns their sum |
| Require at least | `RevisionCost` and `number.one` | `NonemptyRevision` checks the dependent result |

The new primitive uses the frozen evaluator. The editor accepts no new host code or raw evaluator instructions. The independent reviewer replays each prefix and derives slots 830 and 831 from the pinned parent. It reconstructs the receipt caller at slot 821, checks both new service bodies and their typed dependencies, compares the graphical choices and all three emitted edit schemas, then reconstructs the Wasm and distribution. The private MCP replay yielded 8,374,415 bytes and SHA-256 `1d2ffaf0821c415fda06f91beb792ffa2c1712ee6e6952802fa59378c01e0290`. Both engines returned 0, 1 and 103 for the three cost cases, with dependent results false, true and true. Native and portable staging each passed 86 checks.

## Reproduce the fixture

From the repository root, with Chromium installed, run

```sh
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node tests/compiler-service-mcp.mjs
node tests/compiler-service-review.mjs
CHROMIUM=/usr/bin/chromium node tests/compiler-service-browser.mjs --record-authoring
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/compiler-service-child.json
```

The fixture creates independent author and reviewer key pairs in memory. It checks 20 refusals, including an author signature, absent authority on archive readback, an undeclared effect and a substituted verifier. It grants no publisher approval.

## Review a private service binding

Use the authenticated workspace reviewer with the installation digest and public keys obtained independently from the publisher. The author key must identify the authenticated author. Keep the reviewer key outside the draft and obtain it from the trusted reviewer registry. Use a separate journal for the pure service changes. The service reviewer accepts editor cases, primitive registration, interface definition and typed composition.

```sh
node verifier/workspace-revision.mjs "$INSTALLATION" "$REFERENCE" \
  --service-keys author.pub reviewer.pub --service-statement > binding.json
```

An independent reviewer checks the intent and signs the exact canonical bytes with Ed25519. Supply the detached 64-byte signature to save the reviewed compiler lineage.

```sh
node verifier/workspace-revision.mjs "$INSTALLATION" "$REFERENCE" \
  --service-keys author.pub reviewer.pub --signature binding.sig --save-lineage
```

Reopening the lineage with `--service-keys author.pub reviewer.pub --lineage "$LINEAGE"` verifies the stored signature again. Neither key is taken from the saved record. Preview and private edits remain available before approval. Saving a reviewed service lineage requires the signature. These checks do not sign or activate a release.
