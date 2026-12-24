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
- On `352aa7f3`, [composed-review.mjs](../../build/dispatch-model/tests/composed-review.mjs) checks 132 browser and 64 worker sites and refuses each when moved. 16 groups with 569 callbacks remain
  after the signing and shared identity reviews. The count rose because small functions replaced large ones.
- Chromium was exercised with a disposable ledger and no live provider. See the independent replay below.

## For the reviewer

The shared interpreters have an independent review. Both groups still have application code to review.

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
node tests/setup-refusals.mjs --combined-paths
node tests/composed-review.mjs --combined-paths
```

## Independent replay on the combined image

The native and portable rebuilds reproduced the four combined images through
`352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8`.
The final image has 8,347,556 bytes and kernel SHA-256
`9b4e137a0535fc9f5536e9c9cedc92826ec109cde2ee9fe40cb1da5d7df09d09`.

The [separate reader test](../../build/dispatch-model/tests/shared-identity-review.mjs)
uses the emitted rule readers on the same inputs, including rules that only
one side normally consumes. Both readers agreed on 191 checks across 18
groups and 69 clauses, 60 peer addresses and seven revision values. The
comparison with `dd5a7da1` checks the full functions and their nested calls.
This credits six interpreter callbacks on each side for reading rules,
alphabet and peer addresses. The protocol order, actor selection and
receipt handling remain in the application inventory.

The random replay gave the expected outcomes for 6,000 requests and
6,000 page reports. Of 155 policy changes, only the deployment binding
had no effect on either reader. The 12,000 account sessions had zero
differences. All 62 effect edits were observed over 40,000 calls.

```sh
node tests/shared-identity-review.mjs
node tests/account-setup.mjs 12000 build/combined-identity.json build/combined-setup.json
node tests/signing-adapter-review.mjs build/combined-paths.json
node tests/effect-dispatch-review.mjs 40000 build/combined-paths.json
node tests/setup-refusals.mjs --combined-paths
node --expose-gc tests/stage.mjs --bundle build/combined-paths.json
```

Using the #27 runner at `b20972f`, Chromium 151.0.7922.34 and Node
22.23.2 passed the 12 identity scenarios on the browser and both engines.
The enrolled session passed 33 of 37 journeys, including private publish
and launch. Revocation withdrew J-13 and J-14. Each run caught eight
altered readings. J-24 failed and J-26, J-29 and J-32 were missing.
These disposable accounts and authorities give no live release approval.

From the #27 checkout with the same image in its build directory, the
following reproduces the public comparison. It excludes host versions
and subject digests from the comparison between images.

```sh
node --max-old-space-size=2560 tests/cross-os-identity.mjs --measurements --personal \
  --bundle build/combined-paths.json --evidence build/combined-peer.json
for file in build/combined-peer.json ../../docs/evidence/peer-personal.json
do
  jq -S '{probes,review,scope}' "$file" | sha256sum
done
```

Both projections yielded
`04192d34275b080170a37e66ccd036427588ad4c38a723acb31b5fdcb0f7a907`.

#30's private handoff journey passes in full on both engines, on private copies of
`352aa7f3…` and `6d0bb02f…`. 36 altered reports were refused each time.
