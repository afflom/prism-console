# Identity and access

Decides who is asking and what they may do.

**Services.** `identity.*`, `account.*`, `authority.*`, `access.*`, `delegation.*`, `capability.*`, `oauth.*`, `oidc.*` and `namespace.*`.

**Files.** In [`src/`](../../build/dispatch-model/src/):

- **At the edge:** `directory.js`, `issuer.js`, `consent.js`, `interop.js`
- **In the browser:** `passkey.js`, `delegation-journey.js`, `profile-privacy.js`

**Private inputs.** The publisher supplies `PRISM_DIRECTORY` and `PRISM_OPENID` to the running service. They never go in a model, a bundle or this repository.

**Belongs elsewhere.** Whether a change is acceptable, once we know who sent it, belongs in [Admission and release](admission-and-release.md).

**Check it.** `verifier/grants.mjs`, `verifier/publisher-identity.mjs`, `verifier/foundation-membership.mjs` and `verifier/cross-os-identity.mjs`. Tests use disposable keys and a simulated ledger.
