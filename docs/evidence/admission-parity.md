# Admission parity evidence (PR #19)

Work branch: `migration/admission-parity`. Base revision: `77ce93b` (main).

| | Bundle SHA-256 | Kernel SHA-256 |
|---|---|---|
| Before: contributor build `build/handoff-files-child.json` | `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd` | `e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c` |
| After: `build/admission-parity.json` | `f683c27581f242f6338c7b9a4e9649d2db7bd955f0ec82fbd923b7fc289b6827` | `b91a7a9cf3d91e71edeca258fa3d891d2e5f3429c6a5a819d304810231ec910f` |

Environment: Node.js 22.21.0, Windows, LF checkout, external fetch disabled. Fixture run with an
in-memory ledger and disposable Ed25519 keys made by the test. Not a publisher run; no publisher
admission, signature or activation is claimed.

Records: [before](admission-parity-before.json), [after](admission-parity.json).

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node --max-old-space-size=1900 bootstrap/admission-parity.mjs
node --max-old-space-size=1900 tests/admission-parity.mjs --bundle build/admission-parity.json --evidence admission-parity.json
node tests/admission-parity-mutations.mjs build/admission-parity.json admission-parity.json
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/admission-parity.json
```

`tests/admission-parity.mjs` without `--bundle` runs the contributor build and gives the before
record. With `--require-parity` the test fails while any difference is open.

## Change under review

[bootstrap/admission-parity.mjs](../../build/dispatch-model/bootstrap/admission-parity.mjs)
installs two rule changes on the contributor seed and rebuilds with the installed compiler. No
rule is restated; both changes call the audit evaluator (`admission.evaluate`) that preview and
preparation already use.

1. Ledger replay. `admission.deltaEvaluation`, the wrapper through which `ledger.proposal`,
   `ledger.advance`, `ledger.workspace` and `release.admissible` judge a logged candidate, called
   the pattern and graph evaluator only. It now also calls the audit evaluator and joins the
   issues in preview's order.
2. Signed submission. `admission.proof` answered with the first audit issue alone, before the
   pattern verdict was known. That early refusal is removed; `ledger.admit` now joins pattern and
   audit issues and refuses once with the full list. Nothing is written before that verdict.

## Method

Each case is one list of operations, carried through preview (`evaluateGraphDelta`,
`prism_verify_testnet`, `prism_mutate`), preparation (`prepareGraphDeltaStatement`,
`prism_prepare_release_delta`), signing, signed submission (`submitGraphDelta`) and the ledger
replay that reads a logged candidate back and applies a promoted one. Each stage that writes gets
a fresh ledger. For the replay rows the signed candidate is placed in the ledger first; that one
record is the test's own write and is not counted. The hand-built statement is checked to equal
the kernel-prepared statement byte for byte on the valid control.

`verifier/admission-parity.mjs` recomputes every input digest and takes the public preview
verdict as the reference. Every case and both engines report one evaluator: rule table
`blake3:3043278960aed40dd5333c459c05722dda141f49cfea6162d3ba13baf4467e9a`, battery
`blake3:0fa173462115f0cda4bf7b0f3f28fd1c50d5441d751c46661916c1f7b2d5e4ec`, admission kernel 7.9.0.
Native and portable engines give identical records. The mutation check alters the record in 18
ways (a dropped code, a write, a changed revision, a missing case or engine, a changed digest);
the verifier reports or refuses all 18.

Codes: `EMPTY` = `EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN`, `PATTERN` =
`UNVALIDATED_PATTERN_FORBIDDEN`, `PARTIAL` = `UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN`,
`WITNESS` = `FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN`. "Writes" counts ledger records written by
the kernel at that stage.

## Case by boundary, after

Preview (3 surfaces) and preparation (2 surfaces) return the reference list in every row and
issue no signable payload for a rejected case; they write nothing.

| Case (input SHA-256) | Reference codes | Signed submission | Ledger replay |
|---|---|---|---|
| empty console concern (`d50b5d4d8e8f…`) | EMPTY | EMPTY, 0 writes | rejected: EMPTY; approval refused, 0 writes, 1.52.0 |
| unknown pattern, `implemented=false` (`6d77b3810bf1…`) | PATTERN, PARTIAL | PATTERN, PARTIAL, 0 writes | rejected: PATTERN, PARTIAL; approval refused, 0 writes, 1.52.0 |
| unknown pattern (`baf957be2be1…`) | PATTERN | PATTERN, 0 writes | rejected: PATTERN; approval refused, 0 writes, 1.52.0 |
| known pattern, `implemented=false` (`8b5baadc231f…`) | PARTIAL | PARTIAL, 0 writes | rejected: PARTIAL; approval refused, 0 writes, 1.52.0 |
| valid change with altered Testnet witness (`43fe368b8bbe…`) | WITNESS | WITNESS, 0 writes | **listed as admissible, approval statement offered**; signed approval refused (`Inadmissible`), 0 writes, 1.52.0 |
| valid control (`b9f270148a3f…`) | none | admitted, 1 write (candidate) | admissible; approved, promoted, 2 writes, 1.52.0 → 1.53.0 |

## Before, same cases

| Case | Signed submission | Ledger replay |
|---|---|---|
| empty console concern | EMPTY, 0 writes | judged admissible, no codes; 2 writes, 1.52.0 → 1.53.0 |
| unknown pattern, `implemented=false` | PARTIAL only | rejected: PATTERN only; 0 writes |
| unknown pattern | PATTERN | rejected: PATTERN; 0 writes |
| known pattern, `implemented=false` | PARTIAL | judged admissible, no codes; 2 writes, 1.52.0 → 1.53.0 |
| altered Testnet witness | WITNESS | judged admissible, no codes; 2 writes, 1.52.0 → 1.53.0 |
| valid control | admitted | approved, promoted, 1.52.0 → 1.53.0 |

Before, the replay evaluator omitted the audit rules; now the same evaluator runs at every
boundary. The verifier counts 40 differences before and 6 after (3 per engine, one case).

## Acceptance 1 — the three inputs are rejected; creation stays separate

- The empty console concern and the unknown pattern with `implemented=false` are rejected at all
  three preview surfaces, refused at both preparation surfaces, rejected at signed submission and
  rejected at replay.
- `prism_model_graph validate_completeness` with a bare URI answers `ok:false` with
  `VALIDATION_INPUT_MISSING` and returns no template.
- `prism_model_graph create_prism_graph` for the same URI answers `ok:true` with a generated
  12-facet template. Creation is a separate, explicit action.

## Acceptance 2 — same reason codes from the same evaluator

For the four rule cases every boundary returns the same full code list in the same order, and no
signable payload is issued. A diagnostic draft is stored but not signable:
`releaseSigningPayloads` and `prepareReleaseApprovalStatement` answer 404 `No candidate` for it.

One difference remains, in the added witness case. The Testnet witness is verified against the
rule table, which the kernel loads for admission requests (preview, preparation, submission,
approval, promotion) but not for a read of the proposal list. On a read, the replay therefore
evaluates every rule except the witness check: a logged candidate whose only defect is a failing
witness is listed as admissible and offered an approval statement. Signing that approval is
refused, so nothing is written. Closing this needs the rule table in the read flow.

## Acceptance 3 — failures leave ledger and active state untouched

For every rejected case, at every boundary including replay: no kernel write, no proposal created
by the kernel, workspace still 1.52.0, revision `daafc388…5e8f`. The valid control is admitted,
approved, promoted and applied (1.53.0). The verifier reports no open difference for this item.

The diagnostic draft path writes one ledger record, of kind
`https://uor.foundation/predicates/workspace-draft/v1`. It creates no proposal and leaves the
active revision unchanged. Open question for the maintainer: does "untouched" allow that record?

## Regression

`tests/stage.mjs --bundle build/admission-parity.json`: Native 86, Portable 86 checks pass.

## Manager-role case

The compiler task's manager-role case is recorded in
[compile-targets.md](compile-targets.md): a fetch-only handler supplied as `/manager-app.js`
gives `assembled:false` with `ARTIFACT_ROLE_MISMATCH_FORBIDDEN`. It was not rerun here.
