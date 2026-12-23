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
