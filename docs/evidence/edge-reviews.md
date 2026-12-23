# Independent reviews of the worker's dispatcher and the identity check

Both reviews run the functions that `263051a0` serves, with stand-ins for the network, the clock and the keys.
The expected answers are written out again in the tests and share no code with the image. Alex's side wrote
the reviewed code. The reviews are by an AI agent (Claude) acting for Kevin.

## `execEffect`: accepted

[The test](../../build/dispatch-model/tests/effect-dispatch-review.mjs) sends 40,000 random effects, batches
included. Every answer and every outside call is as expected.

- The publisher directory is never read from the release or the network, with or without the leading slash.
- A capability needs both its signature and its grant. Text that is not a string is refused before either.
- No service of the kernel sends a signature request with both a text and data, so a capability cannot pass
  as data.
- Each of 62 changes to `edgeEffectPolicy` changes a result: operations, routes, prefixes, limits, texts.

What remains in the function is a route reader and transport. Its one callback is recorded in
[host-sites.mjs](../../build/dispatch-model/verifier/host-sites.mjs) for this image, and for `352aa7f3`
after the same replay. On `263051a0`, 571 application callbacks in 16 groups remain.

## `INTEROP` and `runCrossOsUserInteropCheck`: correct, not accepted yet

This is about `263051a0`. [identity-exchange.md](identity-exchange.md) has the fix.

[The test](../../build/dispatch-model/tests/identity-exchange-review.mjs) puts up to two faults in 6,000
requests to the worker and in 6,000 answers to the page. Both decide as expected every time. Neither accepts a
wrong peer, key, step, time, principal or revision.

It then makes 72 changes to `runtime.interop`. On the page, all but five have an effect. On the worker, 45 have none,
**among them all 42 decision rules**. The worker carries `decisions` and never reads it. It repeats those rules in code, so
an edit of the model would change the page and not the worker.

Decisions that are still outside the model:

| Where | Decision |
|---|---|
| Worker, `projectionActor` | what makes the holder, account and profile valid |
| Worker, `projectionRequest` | method, type and `Bearer uor1.` of a request; 96 bytes; the one field; every rule for a statement; that nothing changed while the peers answered; statuses, error and verdict names |
| Both | 32-byte keys and nonces, 64-byte signatures, 12 fields, the form of a revision, another host than the local one |
| Page | the verdict for each outcome |

The rest of the page's group also decides in code: `accountProgressReceipt`, `checkHandleLive`,
`hydrateUserAccountFromRekor`, `enrollNewUserAccount`, `commitAccountUpdate`, `getOidcLinkNonce`,
`linkOidcIdentity`, `toggleOnboardingSkip`, `renderAccountProgress` and `copyTextWithFeedback`.
`normalizeHandleLocal`, `isValidHandleLocal` and `progressMatches` read their rules from the model, apart from
the `uor://` and `@` prefixes.

A smaller point: the body `null` gets 403 and other malformed bodies get 400.

## Run again

```
node tests/effect-dispatch-review.mjs
node tests/identity-exchange-review.mjs
node tests/composed-review.mjs
```

### Dispatcher on the combined issuer images

Run `node tests/dispatcher-equivalence.mjs` with the transaction-editor,
issuer-registration and issuer-browser-checks JSON files in build/. It
pins all three files, compares the directory and effect policy and checks
122 top-level statements in order. The only changes from 263051a0 are
ISSUER, issuerClient, issuerForm, issuerUserInfo, exchangeIdentityCode
and consentDocument. Fourteen substitutions in the dispatcher, helpers,
directory and policy were refused.

For each file run `node tests/effect-dispatch-review.mjs 40000 build/NAME.json`.
Each replay exercised all 62 policy changes. None of the ten signature
requests combined text and data. This extends only the dispatcher
assignment to d119b883 and 5f55d2ca. Issuer changes require their own review.
