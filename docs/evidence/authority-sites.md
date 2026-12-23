# Directory, issuer and interop on the measured images

From build/dispatch-model, put the two pinned builds at build/owner-fixed.json
and build/measured-wide.json and run `node tests/authority-sites.mjs`. The
file names and complete SHA-256 values are in authority-sites.json. The test
matches callback coordinates, bytes, enclosing declarations and the served
policy projection against the workspace source in both builds. It then
changes each enclosing declaration in the first build in both the host and
library, preserving the callback count and checking JavaScript syntax.
Each of the 24 substitutions must fail runtimeReview with the changed
declaration named in inventoryError. The inventory pins the enclosing code
on both profiles. All 71 callbacks remain under review.

| Workspace source | Projected controls | Host decisions still under review |
| --- | --- | --- |
| runtime.directory | Private binding, path, issuer and role lists, grant settings | readDirectory checks role data and acceptsGrantee interprets wildcard sharing |
| runtime.issuer | Binding, request, code and session durations, discovery | The issuer and consent helpers implement client validation, provider handling, grant redemption, signing and errors |
| runtime.interop | Route, audience, namespace, freshness and observations | projectionActor selects identity, projectionBytes constructs output and projectionRequest controls requests |

The JSON names each enclosing declaration and its string constants. A projected
value can still be fixed by compiler validation. In particular, the edge host
checks directory and interop policy. This run does not demonstrate graphical
editing of those choices.

For the behavior replay use a scratch directory with the wide image at
build/bundle.json. Run the following with TESTS set to the absolute path to
build/dispatch-model/tests and Playwright Chromium installed.

```sh
node "$TESTS/directory.mjs"
node "$TESTS/grants.mjs" --sharing-only
node "$TESTS/issuer.mjs"
```

Directory revocation and rebuilds passed. Named stream and inbox grants passed
with cross-resource and wildcard denials. Issuer consent and two algorithms
passed with 25 rejected requests. The sharing-only run writes sharing-only.json
and omits the legacy semverIsPatch export absent from the measured host.
It cannot stand in for a complete J-27 report or a publisher session.

## Editable authority settings

The measured wide build is the input to the following local experiment.
Use a clean build directory with that input, Node 24 and Chromium.

```sh
node bootstrap/measured-authority.mjs
node tests/authority-controls.mjs
CHROMIUM=/usr/bin/chromium node tests/draft-signing-browser.mjs --authority
node tests/authority-controls.mjs --bounds
```

The bootstrap first builds the compiler with its previous directory input,
then uses the resulting kernel to build the new policy. It compares the
entire output from the native and portable engines. The controls test
requires identical checkpoint operations, exact source policy and served
projection, identical output bytes and a successful runtime inventory.
The optional bounds run also submits the endpoints, out-of-range values
and six wrong types per setting on each engine.

| Operation | Allowed | Edit |
| --- | --- | --- |
| setStreamWildcard | 0 denies, 1 permits streams only | 0 |
| setLegacyClaims | 0 ignores, 1 verifies legacy maintainer claims | 0 |
| setIssuerCodeLifetime | 10 through 90 seconds | 40 |
| setPeerFreshness | 1 through 30 seconds | 15 |

| File | SHA-256 | Bytes |
| --- | --- | --- |
| authority-scoped.json | a12a422aaf219fe8e9033e98049c45484a012707a96f4d8c3f459bd427936c96 | 8352884 |
| scoped-edited.json | 8e051b149fe5bdde17f67d2c9f9a5fdb2e7b6ec7c8ea16ff1af460d0617b0359 | 8352888 |

Both files use kernel d484ad95572ea416667fb6652625ab5af616602f40dede9b21d423d6116904be.
Use the scratch replay above for each file, changing the grants option to
`--without-wildcard` for the edited file. The same wildcard stream grant
admits a peer, another reader and an anonymous reader before the edit.
All three receive 403 afterwards. The named stream and inbox grants still
admit only the recipient. The tests include expiry, cross-resource use,
a revoked certificate, a contributor presenting legacy claims, an unrelated
issuer and a noncanonical encoding of the same key.

The directory still interprets certificate data in the host. The compiler
limits legacy claims to the fixed issuer and maintainer role. Grant checking
still runs in acceptsGrantee. The lifetime and freshness edits demonstrate
projection, with no claim of exhaustive timing coverage. This build does
not close the host inventory or enable release.
