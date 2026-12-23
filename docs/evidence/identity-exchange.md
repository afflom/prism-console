# Identity check and account setup read one set of rules

[The review](edge-reviews.md) found that the worker carried the identity rules and never read them. It also listed the
account setup functions that still decided in code. Two steps fix both.

| Step | On `263051a0` | On the combined `5f55d2ca` | Left |
|---|---|---|---|
| `--identity-exchange`, `--combined-identity` | `9346d9ba…` | `dd5a7da1…` | 28,277 |
| `--account-setup`, `--combined-setup` | `7bf1ae95…` | `58ffec7b…` | 19,497 |
| `--combined-paths`, [nested lookups](flat-paths.md) last | | **`352aa7f3…`** | **41,051** |

The combined column also has the [interaction rules](interaction-rules.md), as `--combined-interaction` (`e8293e70…`).

## Identity check

[The model](../../build/dispatch-model/models/identity-exchange.json) now has 18 rule groups for both sides: the call, its
one field, the holder, the account and profile, the peer address, the anchors, each statement and its times,
and what may not change while the peers answer. It also has the limits, the form of a revision, the field
order of a statement, statuses, verdicts and error names.

[The functions](../../build/dispatch-model/bootstrap/identity-exchange.mjs) read them with `exchangeFacts` in the worker and
`identityFacts` on the page. The compiler keeps a digest of the rules in place of a second copy.

[The review test](../../build/dispatch-model/tests/identity-exchange-review.mjs) was written against the old image and runs unchanged on
the new one:

- 6,000 requests to the worker and 6,000 answers to the page, with up to two faults each, decide as expected.
- Of 155 changes to the model, 154 change a result. The exception is `binding`, the name of a deployment
  setting that neither function reads. Before, all 42 decision rules had no effect on the worker.

Unchanged: the page does not check the peers' signatures. The worker does, against its own anchors.

## Account setup

[The model](../../build/dispatch-model/models/account-setup.json) holds the requests, 15 checks with their messages, 7 rule sets, the
order in which saved and typed profile values are used, stored names, providers and texts.
[The functions](../../build/dispatch-model/src) are in `account-setup.js`, `account-progress.js` and `account-links.js`.

[The test](../../build/dispatch-model/tests/account-setup.mjs) compares both pages:

- 12,000 random sessions over 12 operations are equal in every request, text, stored value and state. Answers
  come late, empty or refused, and the session locks or changes in between.
- Of 157 changes to rules and values, 155 change a result. The other two are backstops: `present answer.valid`
  after an accepted availability answer, and `present subject` in an unlocked account.

## Refusals and staging

- [34 altered functions and 3 altered rules](../../build/dispatch-model/tests/setup-refusals.mjs) are refused by the release review, with the
  library and the served file changed together.
- The compiler refuses 5 altered rule sets on both engines.
- `9346d9ba`, `7bf1ae95` and `352aa7f3` pass 86 staging checks per engine. `7bf1ae95` and `352aa7f3` pass #31's
  ownership checks (37 and 26).
- On `352aa7f3`, [composed-review.mjs](../../build/dispatch-model/tests/composed-review.mjs) finds the 164 approved sites unchanged and
  refuses each when moved. 16 groups with 601 callbacks remain. The count rose because small functions replaced
  large ones.
- **Not run:** Chromium and a live Testnet. The enrolled browser run of #27 fits `352aa7f3`.

## For the reviewer

Someone other than the author has to review both groups, so they stay open. Still in code:

- `projectionActor`, `projectionRequest`: the order of the steps, and the facts given to each rule.
- `enrollNewUserAccount`, `hydrateUserAccountFromRekor`, `commitAccountUpdate`, `linkOidcIdentity`: the order of the
  steps, key generation and signing.
- `progressMatches`, `decodeJwtPayloadUnsafe`, `toggleOnboardingSkip`, `isValidHandleLocal`: unchanged and now pinned.

## Run again

```sh
node bootstrap/measured-operands.mjs --combined-interaction
node bootstrap/measured-operands.mjs --combined-identity
node bootstrap/measured-operands.mjs --combined-setup
node bootstrap/measured-operands.mjs --combined-paths
node tests/identity-exchange-review.mjs build/combined-paths.json
node tests/account-setup.mjs build/combined-identity.json build/combined-setup.json
node tests/setup-refusals.mjs
node tests/composed-review.mjs --combined-paths
```
