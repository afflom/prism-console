# Prism Console 1.51.0 audit

**Release recommendation — hold promotion until independent checks pass.** The stable workspace remained at `daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f`. No signature, submission or deployment was made. This audit used Prism MCP, GraphQL and the bundled files. It did not run a signed transaction, a real provider login or an interactive browser journey.

## Admission failures

| Input | Observed result | Required rejection |
|---|---|---|
| Empty console-ui concern | GraphQL approved, Testnet reported 44/44, release preparation returned signing material with no staged artifacts | Reject the empty payload before preparing a statement |
| Unregistered pattern and implemented=false | GraphQL rejected the pattern, Testnet reported userAdmissible | Both must use the same evaluator and reason codes |
| Only the console URI | Validation generated a custom-prism template and reported all 12 facets complete | Separate creation from validation. Validate the original input |
| Console shell projected to /manager-app.js | Preview emitted a 422-byte fetch handler. Assembly accepted it. Live manager is 181,211 bytes | Check the artifact role by running it and testing every control |

The last result demonstrates a functional mismatch. Byte length is diagnostic only. An unsigned preparation result does not establish that a signed commit would succeed.

## Shipped browser implementation

Line numbers refer to the inspected manager-app.js with BLAKE3 digest `blake3:83898ed835d000c4a2e5e1c4fc303b9dbeacfd61e7b54eb6017dae1606aef404`.

| Area | Line | Observed behavior | Required implementation and check |
|---|---:|---|---|
| Release evidence | 1472 | SCM treats absent results as success, substitutes counts and asserts zero failures. Existing telemetry skips the verification block. | Run independent validators on the sealed candidate. Only the verifier may supply results. Require exact true, userAdmissible, no contradictions and a complete test set. Reject missing, failed or stale results even when telemetry is supplied. |
| Standards | 1416 | The rebuild fallback re-labels a prior standards witness with a new version, catalog and kernel. | Regenerate the witness from the actual candidate or reuse only a verified unchanged dependency closure. Change one byte and check that replay fails. |
| Cross-OS identity | 1793 | Both projections copy one subject and hardcode success. No peer is queried. | Resolve both signed projections independently against the same namespace identity. Verify current authority. Missing, mismatched and revoked bindings must fail. |
| Compiler | 1752 | The Compile action reads manifests and sets success without invoking compilation. | Compile the selected graph, assemble both targets and verify emitted bytes against receipts. Fail on missing outputs or a fetch handler in the manager role. |
| Identity linking | 1967 | The browser records issuer and typed email via an account update. This shows no provider verification. Server-side acceptance was not tested. | Require provider proof bound to the signed-in account and to the issuer and subject. Distinguish contact data from verified identity. Test cancellation, mismatched identity, unlink and fresh login. |
| Onboarding | 2377 | The event helper expects three arguments. Finish supplies no click event. Local readiness also treats an assistant as sufficient after account creation. | Bind click and keyboard activation, read back persisted progress, support explicit skips without marking those steps verified and verify home navigation after reload. |
| Studio | 1729 | Field changes replace the entire operation array with its first item and write text over typed values. | Generate typed editors from the full operation schemas. Round-trip a mixed operation batch, change one nested value, and compare all other operations and types before signing. |
| Personal apps | 898 | The app stage checks receipt fields and uses bodyText. The separate GraphQL helper performs content verification. | Verify body, target and model against the receipt and executing model before rendering. Modified content or wrong target must produce no stage. |
| Testnet | 2196 | The notification always ends in PASS. The summary considers only recorded results. Some checks inspect buttons or metadata alone. | Derive the expected journey set from the graph. Compare exact IDs and per-step outcomes, reject skipped, repeated or unobserved results. Use one verdict for UI, SCM and telemetry. |
| Intent | 2153 | Six purpose strings satisfy the check for nine built-ins. User, Compiler and Testnet lack intentContract. | Define contracts for each built-in and verify each action against its declared postcondition. A missing binding must fail the relevant journey. |
| Clipboard | 2251 | Copy actions suppress errors and immediately report success. | Await the write and report failure or a manual copy option when unavailable or denied. |

## Coverage and provenance

The browser runner names 28 of the 37 model journeys. The remaining nine are listed below. A named check alone does not establish execution. The four newest onboarding rows lack explicit postconditions. Testnet reports 49 journeys without identifying individual executions in its response. The snapshot reports 29 qualification defects and Testnet reports 44. Publish each suite's inventory, revision and outcomes so the populations can be reconciled.

- **MJ-38** — Browser and MCP execute identical GraphQL over HTTP & stateless κ-sealed checkpoints survive 3s cache expiration
- **J-26-durable-rekor-draft-scm-handoff** — Durable Rekor drafts load in #scm, auto-rebase against live workspace revision on sign, and cleanly submit to #scm
- **J-27-namespace-sovereign-personal-scm** — Personal namespace drafts publish E2EE private-by-default directly to uor://{handle} without touching uor://uor/containers, and published personal Prisms resolve, compile, and run first-class
- **J-28-personal-prism-app-launch** — Published personal Prisms populate #drawer-personal-grid, pin to Home/Dock, decrypt via x-uor-draft-key in #browser, and launch interactively inside App Stage
- **J-29-zero-host-web-agent-release-handoff** — Web-only MCP agents stage arbitrarily large UI/model files in <=38.5KB UOR chunks and #scm rebuilds and stages the complete UORC bundle + kernel-head inside the browser
- **J-30-guided-onboarding-account-creation** — Proposed check — Fresh account resolves to the enrolled key after reload. A duplicate handle leaves the first binding intact.
- **J-31-onboarding-profile-publish** — Proposed check — Reopen the committed profile from a clean session. An unrelated reader sees only permitted fields.
- **J-32-onboarding-oidc-link-and-verify** — Proposed check — Verify issuer and subject through a provider round trip. Reject an unproved address. After unlink the old binding cannot establish a session.
- **J-33-onboarding-assistant-connect** — Proposed check — Use a delegated assistant for an authorized operation. Deny an out-of-scope operation and verify revocation on a fresh request.

The model and promoted telemetry agree on `blake3:42997ba279215694dd7944acaa68d21858a2a184f37474b87894331a02ef01e9`. The manager header and app manifest instead reference `blake3:027c2578687b47d7484b999abd313cd9d36543c81425e4959b8c71d9c5630f0a`. Require a verified derivation between the two identities or reject the bundle. The identifiers alone cannot establish why they differ.

## Integration sequence

1. Fix raw validation and forbid success defaults. Recheck the same candidate at all boundaries including store.apply. Keep diagnostic drafts separate from signable candidates.
2. Restore role-specific generation. The published model uses specification where compile_wasm requires facets. Mapping the field produced a 460-byte module. The control-plane synthesizer returned seven metadata artifacts without the manager or admission executable. The SCM rebuild reads existing WASM from the live bundle.
3. Bind receipts to the parent, candidate graph, actual rendered bytes, executing kernel and rule revision. Run independent browser and machine checks and reject absent, stale, skipped or contradictory results. Require all approved journeys plus new journeys, with explicit review of removals.
4. Run the attached Prism rule only on verifier-built context. The positive fixture is synthetic and deliberately reuses a digest. The rule checks data shape and verdicts. It cannot supply or authenticate observations. Never register it as a standalone proof of behavior.
5. On an isolated candidate, repeat all negative cases through preparation and signed submission. Require no commit or promotion on failure. Verify a complete positive change through activation and fresh readback before signing a release.

