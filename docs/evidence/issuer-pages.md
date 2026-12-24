# The issuer's pages and grant rules in the model

`--issuer-pages` continues from the combined account views
[`5a7c0e23`](account-views.md#composition-with-browser-measurements). It gives
`61f5683c7290e5af58f4be12f48349d27bf629a158e266df8c5ca254473c1fec`,
8,315,796 bytes, with 72,811 left before the evidence documents. Both engines
rebuild it byte for byte. The two steps give the same bytes in either order.
The browser module doesn't change.

`--issuer-transport` is the same step on the
[account query transport](account-transport.md) `d9ba3c6f`. It gives
`e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536`,
8,316,762 bytes, with 71,845 left. Please build on this image, which holds all
steps so far. The same checks pass on it, with 6,000 sessions.

## What moved

`runtime.issuer` gets three more sections, 54 values in total. They are in
[issuer-pages.json](../../build/dispatch-model/models/issuer-pages.json).

| Section | Values |
| --- | --- |
| `algorithms` | the key type, smallest RSA size and hash of each signature algorithm |
| `grants` | the resource, token endpoint, content type, methods, size limits, refused client secrets, loopback names, cleanup batch and the four served paths |
| `pages` | the texts, styles, security policy, key store name and account query of the sign-in page and the consent page |

The compiler accepts only these values (`INVALID_ISSUER_POLICY`), as it already
does for the request rules. The three lifetimes stay the only editable numbers.
Discovery is still the last check, so moving the image to another origin works
as before.

The two pages now come from one function, `issuerDocument`. It escapes each
text, and only the two script elements with the nonce run.

## What stays in the code

- The formats of the tokens and codes: `prism_oidc1`, `uor1`, `uor_code1`,
  `uor_rt1`, and the length of their random parts.
- The OAuth error names, and which check gives which error.
- The storage keys and the order of the reads and writes in a transaction.
- The order of the steps on the two pages, and their HTML elements.

## Results

- **Same behavior:** 12,000 random sessions give the same answers, headers,
  pages, storage writes and errors as the parent image. They cover the signing
  keys, both pages with their scripts, access and refresh tokens, code exchange
  and the routes. The pages ran on a small stand-in for the browser.
- **Each value matters:** all 54 changes to the model change a session.
- **Refused:** the release review refuses 16 altered functions and 3 rules that
  were changed in the source and the worker together. The compiler refuses 3
  altered rules on both engines.
- **Release checks:** 86 staging checks per engine and the ownership review pass.
- **Provider sign-in:** A live client remains untested. See the separate Chromium run below.

## Independent review of four functions

`issuerClient`, `issuerForm`, `issuerUserInfo` and `finishGrant` were written on
the other side and don't change here. [issuer-review.mjs](../../build/dispatch-model/tests/issuer-review.mjs)
computes each answer again from the rules, with separate code and Node's own
signatures, for the current rules and for another set. 9 callbacks are accepted
on this image only.

- `issuerClient` accepts one registration with a listed algorithm and a plain
  https return address.
- `issuerForm` accepts only listed fields, each once, not empty and not too long.
- `issuerUserInfo` accepts a token of this issuer for this address, within its
  lifetime, whose account is still in the directory.
- `finishGrant` gives both tokens their own random part and stores only digests.

## Independent review of the issuer adapters

The two images 61f5683c and e78f20a3 have byte-identical workers.
Their page scripts changed relative to their parents. The review binds
the 12 previously inspected storage and signing helpers to the new callers
and checks both upgrade handlers. On a clean origin Chromium confirmed
that neither page creates a custody database. Both pages still require
a user choice to sign. See the browser run below.

The text encoder and its replacement callback passed a character-by-character
comparison over printable ASCII and Unicode text. The issuer key adapter and
its parameter check selected the two algorithms in discovery order and
reproduced both public JWKs and key IDs. Missing keys, substituted algorithms,
an extractable signing key and a mismatched RSA hash were refused in six
cases. Only temporary key pairs were used.

Each of these 18 sites must occur in its reviewed function with the
reviewed bytes. Altering the digest or moving the site fails the check.
The parent inventory is loaded once per test and reused across comparisons.

## Still open

27 callbacks in the issuer group still need review or modeling. These include
the page decisions in `browserConsent` and `runConsentDialog`, the document
builders, grant transactions, code exchange and identity routing. Approval
of the nested adapters does not cover their callers.

## Replay from build/dispatch-model

```sh
node bootstrap/measured-operands.mjs --combined-account-views
node bootstrap/measured-operands.mjs --issuer-pages
node tests/issuer-pages.mjs 12000
node tests/issuer-pages.mjs --rules
node tests/issuer-review.mjs
node tests/setup-refusals.mjs --issuer-pages
node tests/setup-refusals.mjs --issuer-pages --compiler
node tests/composed-review.mjs --issuer-pages
node bootstrap/measured-operands.mjs --account-transport
node bootstrap/measured-operands.mjs --issuer-transport
node tests/issuer-pages.mjs 6000 --transport
node tests/issuer-pages.mjs --rules --transport
node tests/issuer-review.mjs --transport
node tests/setup-refusals.mjs --issuer-transport
node tests/setup-refusals.mjs --issuer-transport --compiler
node tests/composed-review.mjs --issuer-transport
```

## Independent integration on e78f20a3

The combined build includes the delegated account transport and issuer
model. Both engines reproduced d9ba3c6f and then e78f20a3. Chromium
opened the actual responses from the new issuer code with their headers
and ran the embedded scripts. Each page handled an empty key store, then
a duplicate entry for one temporary browser key. Each denial returned
the original state and no code. Each approval returned a signature
verified separately against the ephemeral public key and request fields.

The test intercepts every browser request. The account lookup uses a
disposable response. No external provider participates in this check.
Do not use it as the Google sign-in observation.

The same 15 measurement adapters match byte for byte across b758f28b,
5a7c0e23, d9ba3c6f and e78f20a3. The combined review checked 239 browser
and 97 worker sites, rejected all relocations and refused 38 altered
release fields. The issuer comparison matched 6,000 sessions and the
independent verifier refused 19 function and rule substitutions.

After building the images above, run these additional commands from
build/dispatch-model with Chromium available.

```sh
node tests/issuer-browser-review.mjs
node tests/probe-sources-review.mjs --issuer-transport
```
