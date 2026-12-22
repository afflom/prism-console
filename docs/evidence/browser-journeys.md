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
