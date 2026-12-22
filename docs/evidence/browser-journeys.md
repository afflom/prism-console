# Browser journeys on the contributor child

[Per-step report](browser-journeys.json) covers 158 controls across 37 reviewed IDs. The first 28 IDs and the nine additions are listed separately. MJ-38 and the later J-26 through J-33 use their full graph identifiers. The numerical prefixes for J-26, J-27 and J-28 each refer to two different journeys.

Ten suites ran in isolated directories with fresh Chromium sessions against one contributor build. Each suite saves private raw observations locally. The public report records only hashes, control names and outcomes. A passing suite can include an expected denial. It cannot attest to a live account, publication or provider exchange.

The signed-in diagnostic returned 36 passing IDs. J-29 rebuilt five files from 25 parts and refused a changed manager part. Independent verification remained pending, so release staging did not occur. The evidence review counts 32 fixture journeys as observed and five as incomplete. J-24 stopped before deployment. The original J-28 authorization test and J-32 used a simulated identity provider. J-33 used a disposable agent. These fixture outcomes must be replaced with publisher and provider observations on the same subject before sign-off.

The [MJ-38 proof](flow-resume.md) exercises encrypted recovery and single delivery. The signed J-26 run reopened the private draft, submitted the rebased operations, confirmed the public queue and observed dismissal. Its report hash is in the inventory. Follow [#29](https://github.com/afflom/prism-console/pull/29) for the multi-author checks and [#30](https://github.com/afflom/prism-console/pull/30) for complete staging.

After the contributor build, run in build/dispatch-model.

```sh
export CHROMIUM=/usr/bin/chromium
node tests/reviewed-browser.mjs
node tests/browser-inventory-review.mjs --diagnostic
node tests/browser-inventory-review.mjs
```

The last command exits 1 while evidence is incomplete. Review pins cover the complete journey definitions and bundle. Removing or substituting an ID, duplicating or omitting an outcome, changing a postcondition, reporting a failed postcondition as success or switching the candidate fails verification. The anonymous probe review separately rejected 137 altered observations and a substituted UI model.

## Integrated compiler and SCM

The [second report](browser-integrated.json) covers the same 37 IDs on SHA-256 5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b. It uses the [#8 build](https://github.com/afflom/prism-console/blob/54e13ee/docs/evidence/runtime-admission.md). Run the integration bootstrap in that checkout and copy build/runtime-integration.json to the same relative location here. Export `PRISM_REVIEW_IMAGE=runtime-integration` before the three commands above. Reports and private logs go to a separate directory. Omit the variable for the contributor build.

Two new page buttons initially had no action bindings. The signed-in run exposed this through J-13 and J-17. Both passed after the fix. The [#29 queue checks](collaborative-scm.md) informed the new rebase scenario. A draft on an unknown parent stays private. For the successful path the test supplied an unrelated promoted ancestor through the fixture history reader and required confirmation naming both revisions. The browser submitted the graph operations and dismissed the draft. A separate attempt to submit the full image stopped before staging. All ten suites completed, 36 signed-in cases passed, and the strict review still returned 1 with the same five gaps. The final run rejected 137 altered observations and all seven inventory and postcondition mutations.

After memory pressure interrupted concurrent runs, affected suites were repeated in fresh processes. The runner now invalidates a suite's earlier receipt before a retry, propagates suite failures and rejects unknown suite and image names.

## Same-image machine replay

The [integrated machine record](machine-integrated.json) comes from the #28 runner on the same 5d284546… bytes. Its independent verifier accepted 49 IDs on both engines across 649 requests and 99 sessions. It rejected 24 altered reports. Across 36 shared actions, 10 outcomes differed between direct GraphQL and MCP. Directory agent account reads returned 401 versus 200 and parameterized admission returned 502 versus 200. These match [the original discrepancies](machine-journeys.md). They remain open.

Together the two inventories contain 85 unique IDs. MJ-38 appears in both with the same three steps. The paired review checks redacted summaries after the separate raw checks. It rejects a substituted build, an omitted journey, a changed shared step, engine disagreement, a hidden browser gap and an omitted discrepancy.

```sh
CHROMIUM=/usr/bin/chromium node --max-old-space-size=1900 tests/machine-journeys.mjs --bundle build/runtime-integration.json
node verifier/machine-journeys.mjs
PRISM_REVIEW_IMAGE=runtime-integration node tests/paired-journeys.mjs
```

New non-baseline runs write the summary to build/machine-evidence.json. The last command checks the published summary pair. Run without PRISM_REVIEW_IMAGE for the original pair. No hosted run is claimed.

## Expanded runtime and Studio correction

Running #8's 89efdfd3… image exposed a new failure before saving the compiler handoff. The [expanded inventory](browser-expanded.json) records J-26 as incomplete along with the five earlier gaps. The emitted Studio numeric reader constructed a regular expression. The admission script rule correctly stopped the handoff with BRITTLE_ADMISSION_PATTERN_FORBIDDEN.

The replacement uses JSON.parse, refuses leading and trailing whitespace and accepts only finite numbers. It rejects nonnumeric JSON, hexadecimal, incomplete exponents and invalid leading zeros. The row editor still refuses unsafe integers. The updated standalone Studio rebuild passed 110 checks and rejected all 19 mutations, including a loose numeric parser. The installer also applies [the #35 kernel-head correction](https://github.com/afflom/prism-console/blob/15a71e4/build/dispatch-model/bootstrap/publisher-head.mjs) to the same controller. It checks the whole emitted manager against the two intended changes and the updated UI model digest.

Reproduce using the unmodified runtime-expanded.json built by [#8 at a33a3b5](https://github.com/afflom/prism-console/blob/a33a3b5/docs/evidence/runtime-admission.md#follow-up-to-the-callback-review). Copy that file to build/dispatch-model/build here. From build/dispatch-model run

```sh
node --expose-gc --max-old-space-size=1900 tests/studio-types.mjs
node tests/studio-types-mutations.mjs
node --max-old-space-size=1900 bootstrap/studio-handoff.mjs
node --max-old-space-size=1900 bootstrap/studio-handoff.mjs --publisher-head
node --expose-gc tests/stage.mjs --bundle build/combined-handoff.json
```

| Variant | SHA-256 |
|---|---|
| Studio only | 6e22e12603411e93ac0a787d2b4b6f42de2c00018cd8a7a0917226c1f634f962 |
| Studio and publisher head | 1497af91cb96844fcb7557fe88d8a802af7667542dfcd2318e843d71c1b9728b |

The 8,343,944-byte combined image passed 86 stage checks per engine. The [unsigned live response checks](combined-head-publisher.json) verified version 1.52.0 and the descriptor for all 217 bundle references against the stable 1.51.0 parent. The [isolated SCM run](combined-head-fixture.json) verified the generated manager's pre-signing logic and rejected eleven altered inputs with zero writes. These are separate checks. No chunks were staged and no head was signed.

To reproduce the head checks use an isolated checkout of #35 at 15a71e4. In verifier/publisher-images.mjs point the scm entry to the combined file and digest in the table, using the name combined and copying the file to build/publisher-combined.json. In build/dispatch-model run `node tests/publisher-scm.mjs`. The online check `node --use-env-proxy tests/publisher-head.mjs --scm --live` sends the hashes and version for assembly, checks the parent before and after and saves a local unsigned response. Keep the full response out of public evidence.

### Browser run on the corrected image

The [combined report](browser-combined.json) passed all ten suite processes. J-26 recovered the private draft and checked submission and dismissal. J-29 reproduced the edited bytes and refused a corrupt part, then stopped before staging because independent verification was pending. The review counts 36 signed-in results and 32 independently observed fixture journeys. The same five hosted gaps remain. The strict command returns 1.

The [standards comparison](handoff-standards.json) tests MJ-48 on three pinned images. The 89efdfd3… machine replay failed independent review with the additional UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN finding on manager-app.js. Both corrected images eliminated that finding on both engines. All three images still have two missing witness findings and the runtime and graphical refusals. The original expectation for MJ-48 remains unchanged.

```sh
export PRISM_REVIEW_IMAGE=combined-handoff CHROMIUM=/usr/bin/chromium
node tests/handoff-standards.mjs
node tests/reviewed-browser.mjs
node tests/browser-inventory-review.mjs --diagnostic
node tests/browser-inventory-review.mjs
```

### Machine review of the same combined bytes

The [combined machine summary](machine-combined.json) records 98 observations of 49 journeys, 669 requests in 103 sessions and all 33 tools. The independent review refused 24 altered reports. The browser and machine inventories share MJ-38, giving 85 unique IDs. The paired review refused six inconsistent summary pairs. Both previously reported direct GraphQL differences remain visible in the 36 shared-action observations. These results use disposable principals and local worker processes.

Use a fresh build directory for the following run. The init command creates an exclusive run ID. The five parts use disjoint request and session ranges. The review command combines only observations with the matching run ID and candidate bytes, then writes the redacted summary to build/migration-combined-1497af91/machines.json. The paired check compares the published redacted reports.

```sh
export PRISM_REVIEW_IMAGE=combined-handoff CHROMIUM=/usr/bin/chromium
node tests/combined-machines.mjs init
for part in native revisions reads heavy shared
do
  node tests/combined-machines.mjs "$part" || exit 1
done
node tests/combined-machines.mjs review
node tests/paired-journeys.mjs
```

## Installation identity

The combined machine review now emits `environment.ledger` as `fixture` alongside its fixture scope. Rechecking the five local parts yielded the same 49 IDs and 669 requests. The only change from the archived machine summary is this explicit fixture label. The archived report stays byte-identical for the #34 historical comparison.

For a hosted run, verify the publisher installation receipt independently. Use [observePublisherLedger](../../build/dispatch-model/verifier/publisher-ledger.mjs) with its redacted identity and each session's own MCP response headers. Both the browser and machine summaries must carry the observed identity in `environment.ledger`, with the publisher, installation receipt digest and ledger digest matching #34. Machine scope must be `publisher-testnet`. The combined fixture runner cannot set that scope. The paired test rejects missing or changed headers and a browser-only identity paired with the fixture machine report.
