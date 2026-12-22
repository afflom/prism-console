# Admission parity evidence (PR #19) — local draft, no item ticked

Work branch: `migration/admission-parity`. Base revision: `77ce93b` (main), merged locally.
Fixture candidate: `build/dispatch-model/build/handoff-files-child.json`,
SHA-256 `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`
(kernel SHA-256 `e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c`).

Environment: Node.js 22.21.0, Windows, LF checkout, external fetch disabled. Fixture run with an
in-memory ledger and disposable Ed25519 keys made by the test. Not a publisher run; no publisher
admission, signature or activation is claimed. The candidate kernel is unchanged.

Status: acceptance 1 is met on this candidate. Acceptance 2 and 3 are **not met**; the differences
are listed below as open. The full record is [admission-parity.json](admission-parity.json).

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node --max-old-space-size=1900 tests/admission-parity.mjs
```

The test passes while differences are open and prints them. With `--require-parity` it fails until
every boundary agrees; that is the run that must pass before items 2 and 3 are ticked.

## Method

Each case is one list of operations. The test carries it through preview (`evaluateGraphDelta`,
`prism_verify_testnet`, `prism_mutate`), preparation (`prepareGraphDeltaStatement`,
`prism_prepare_release_delta`), signing, signed submission (`submitGraphDelta`) and the ledger
replay that reads a logged candidate back and applies a promoted one. Each stage that writes gets
a fresh ledger. For the replay rows the signed candidate is placed in the ledger first, so the
replay is asked the question on its own. The hand-built statement is checked to equal the
kernel-prepared statement byte for byte on the valid control.

`verifier/admission-parity.mjs` recomputes every input digest and takes the public preview verdict
as the reference. Every case and both engines report one evaluator: rule table
`blake3:3043278960aed40dd5333c459c05722dda141f49cfea6162d3ba13baf4467e9a`, battery
`blake3:0fa173462115f0cda4bf7b0f3f28fd1c50d5441d751c46661916c1f7b2d5e4ec`, admission kernel 7.9.0.
Native and portable engines give identical records.

Codes: `EMPTY` = `EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN`, `PATTERN` =
`UNVALIDATED_PATTERN_FORBIDDEN`, `PARTIAL` = `UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN`.
"Writes" counts ledger records written by the kernel at that stage.

## Case by boundary

| Case (input SHA-256) | Preview, 3 surfaces | Preparation, 2 surfaces | Signing | Signed submission | Ledger replay |
|---|---|---|---|---|---|
| empty console concern (`d50b5d4d8e8f…`) | reject: EMPTY | refused: EMPTY | no payload | reject: EMPTY, 0 writes | **admissible, no codes; approval and promotion accepted, 2 writes, 1.52.0 → 1.53.0** |
| unknown pattern, `implemented=false` (`6d77b3810bf1…`) | reject: PATTERN, PARTIAL | refused: PATTERN, PARTIAL | no payload | reject: **PARTIAL only**, 0 writes | rejected: **PATTERN only**; approval refused, 0 writes, 1.52.0 |
| unknown pattern (`baf957be2be1…`) | reject: PATTERN | refused: PATTERN | no payload | reject: PATTERN, 0 writes | rejected: PATTERN; approval refused, 0 writes, 1.52.0 |
| known pattern, `implemented=false` (`8b5baadc231f…`) | reject: PARTIAL | refused: PARTIAL | no payload | reject: PARTIAL, 0 writes | **admissible, no codes; approval and promotion accepted, 2 writes, 1.52.0 → 1.53.0** |
| valid control (`b9f270148a3f…`) | admit | prepared | payload issued | admitted, 1 write (candidate) | admissible; approved and promoted, 2 writes, 1.52.0 → 1.53.0 |

Bold cells differ from the preview verdict.

## Acceptance 1 — the three inputs are rejected; creation stays separate

- The empty console concern and the unknown pattern with `implemented=false` are rejected at all
  three preview surfaces, refused at both preparation surfaces and rejected at signed submission.
- `prism_model_graph validate_completeness` with a bare URI answers `ok:false` with
  `VALIDATION_INPUT_MISSING` and returns no template.
- `prism_model_graph create_prism_graph` for the same URI answers `ok:true` with a generated
  12-facet template. Creation is a separate, explicit action.

## Acceptance 2 — same reason codes from the same evaluator: not met

Holds: the three preview surfaces and the two preparation surfaces return the same full code list
for every case, and no signable payload is issued for a rejected case. A diagnostic draft of the
second case is stored but is not signable: `releaseSigningPayloads` and
`prepareReleaseApprovalStatement` answer 404 `No candidate` for it.

Open:

1. Signed submission reports one code. For an input that breaks both a pattern rule and an audit
   rule it names `PARTIAL` where preview lists `PATTERN, PARTIAL`.
2. The ledger replay evaluates pattern and graph rules only. It reports no code for the empty
   concern or for `implemented=false`, and `PATTERN` alone for the second case.

## Acceptance 3 — failures leave ledger and active state untouched: not met

Holds: preview and preparation write nothing. Signed submission of each rejected case writes
nothing, creates no proposal and leaves the workspace at 1.52.0, revision `daafc388…5e8f`. The
valid control is admitted, approved, promoted and applied (1.53.0).

Open: on this candidate the replay evaluator omits the empty-operation and `implemented` rules.
A logged candidate with those inputs is read back as admissible, and approval and promotion then
change the active revision. The rows above are the "before" column; the fix is for the same
evaluator to run at every boundary, and the same rows are the acceptance rows for it.

The diagnostic draft path writes one ledger record, of kind
`https://uor.foundation/predicates/workspace-draft/v1`. It creates no proposal and leaves the
active revision unchanged. Open question for the maintainer: does "untouched" allow that record?

## Why this is not fixed here

A `setProjection` edit that made the replay wrapper `admission.deltaEvaluation` also call
`admission.evaluate` was refused by the development compiler with
`INVALID_PROJECTION_DEPENDENCY`: an edit can replace a service's rule, not the services it may
call. The services that build the submission refusal are layout-pinned. Both changes need a
binding the maintainer reviews. No partial copy of the rules was added.

## Manager-role case

The compiler task's manager-role case is recorded in
[compile-targets.md](compile-targets.md): a fetch-only handler supplied as `/manager-app.js`
gives `assembled:false` with `ARTIFACT_ROLE_MISMATCH_FORBIDDEN`. It was not rerun here.
