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
