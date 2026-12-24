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

## Composition with the release trust rules

Start with the signing machine at
`eafca4c1f87b56ba26d33b98de4db6a2b56e976df208fb164141b18cdd922803`.
Run these commands once in a clean output directory.

```sh
node bootstrap/measured-profile.mjs build/signing-machine-fixed.json build/release-trust.json --release-trust
node bootstrap/measured-authority.mjs --release-trust
node tests/authority-composition.mjs
CHROMIUM=/usr/bin/chromium node tests/draft-signing-browser.mjs --authority --release-trust
```

The second build starts with the [release trust image](release-trust.md)
at 312b87db. The test starts each edit from the same resulting image,
then applies all four in one checkpoint. It checks native and portable bytes,
the unchanged release selection model, all directory and issuer settings,
the peer policy and the full translator. The host probes present the same
maintainer as active and revoked and check a contributor with the same
provider claims. They exercise wildcard streams, an agent inbox and a
stream belonging to somebody else.

| Input or edit | SHA-256 | Bytes |
| --- | --- | --- |
| authority-trust.json | a73709835045b131faa1153fe7d20b42389c3fd53f17d9ad537c9ebb9599dbf1 | 8355473 |
| setStreamWildcard | f4a100ff69b9805aa43023d405cbb9b3eaecbe3b1716b917803cd1ce9b7581bf | 8355477 |
| setLegacyClaims | 7acf72895693085adeb7ad1e00164ab4198a9d076334a42fc9b0f33ef8c6aa34 | 8355473 |
| setIssuerCodeLifetime | 4c60e13856231af6c384a117e5e7be096a01b8112ebdc64e05db42dff995df0a | 8355473 |
| setPeerFreshness | c75eab706973de4f68237f71a57335283395f128f6938f3852710dfde9be47f3 | 8355473 |
| authority-trust-edited.json | 42b75873b792c08750132b6bf424d5aa6d3808e81e62055de86d236d61a5ed41 | 8355477 |

Use the same scratch grant, directory and issuer commands on the first and
last images. The combined edit leaves 33,130 bytes below the upper bound.
The release certificate fallback in resolveEdgeKernel obtains a different
directory through IPNS. Testing the private directory does not establish
that fallback's role eligibility or revocation behavior.

### Signed time boundaries

From each scratch directory run the following with the absolute tests path
and a Playwright Chromium installation.

```sh
node "$TESTS/authority-freshness.mjs"
node "$TESTS/issuer.mjs" --lifetime
```

The peer test enrolls a disposable account and requests projections signed
by three different authorities. Both engines verify four observations per
successful request. Test durations are 15, 16, 30 and 31 seconds. The
30-second model accepts the first three and the 15-second model accepts
only the first. Both refuse revocation, a changed revision and a bad
signature. Issuer tests obtain a separate browser approval for every code,
advance only the redemption clock, and restore it after each request.

| Code lifetime | Age 39s | Age 40s | Age 59s | Age 60s |
| --- | --- | --- | --- | --- |
| 60s | 200 | 200 | 200 | 400 |
| 40s | 200 | 400 | 400 | 400 |

Both RS256 and EdDSA must agree. An expired code must return invalid_grant.

### Successor browser and isolation observations

The [six reports](authority-runtime) for the a7370983 authority baseline
cover all 158 forms and all 37 direct fields. Both engines produced the
same parent and two successors with filesystem, subprocesses, workers,
addons and WASI denied. Neither generation attempted a fetch. The replay
matched the previously recorded publisher rule results. The acceptance
command still refuses this image. Its 831 generated Wasm functions leave
zero inherited Wasm functions, but 21 groups still contain application
logic (679 callbacks). The authority controls remain in that count.

Use the [successor procedure](runtime-admission.md#36-runner-compatibility)
with tests/self-generation-engines.mjs and the following inputs. After
regenerating the reports, check the browser requests and independently
compare their digests with the checked-in index before using its pin.

```sh
image=build/authority-trust.json
digest=a73709835045b131faa1153fe7d20b42389c3fd53f17d9ad537c9ebb9599dbf1
edge=a434afd524b7166fd7a9988668899fa2ef1f96ee0e655f4dcaecbbac28447583
dir=../../docs/evidence/authority-runtime
pin=449397e6cb19f0cba4caa7ca06c7d73554bdefdd43749a7f09833d8399e7e97f
node tests/runtime-admission.mjs --successor="$image" --image-pin="$digest" --edge-pin="$edge" \
  --reports="$dir" --index="$dir/$digest-index.json" --index-pin="$pin"
```

To include current maintainer eligibility and the account controls, run

```sh
node bootstrap/measured-profile.mjs build/signing-machine-fixed.json build/account-eligibility.json --account-eligibility
node bootstrap/measured-authority.mjs --account-eligibility
```

Both engines emitted 9a4b1579 and then
732f305fd5b7afc76e43d848e09e530650d028a107abb90e23b8ec08aa75d802
(8,366,804 bytes, 21,803 spare). Chromium submitted all 158 forms on
both images and 34 and 38 direct fields respectively. The extra profile
photo request uses 128 pixels. On the latter image the direct request
SHA-256 was 5ead90e6554ddf55fbb22e63b1739599e1b1ac6e0c1d6ec0fd4ec70de0612a97.
These are request observations. Each new field and its menu option must
also survive the omission checks in runtime-admission.mjs.

### Current maintainer and account composition

Use the same admission command with these values for the
[combined index](authority-runtime/732f305fd5b7afc76e43d848e09e530650d028a107abb90e23b8ec08aa75d802-index.json).

```sh
image=build/authority-eligible.json
digest=732f305fd5b7afc76e43d848e09e530650d028a107abb90e23b8ec08aa75d802
edge=020a6a8f1a77754703f74dd738d5cf296bed8b9617ad11b1fb975e34a64ca032
pin=b9d6350456d0e767cbb837a473253d137d4f65a93199f0b25a4c28547c705a35
dir=../../docs/evidence/authority-runtime
node tests/runtime-admission.mjs --successor="$image" --image-pin="$digest" --edge-pin="$edge" \
  --reports="$dir" --index="$dir/$digest-index.json" --index-pin="$pin"
node tests/authority-composition.mjs --account-eligibility
```

Both engines rebuilt 42 outputs and reproduced both isolated generations
(f0dcee7c and 9a239b7b). Replaying all 158 forms and 38 direct requests
against the independently pinned reports passed, including the five new
omission checks for source and menu bindings. The two local verdicts agree
with the published evaluation for the same declaration and rule revision.
Requiring acceptance still stops on 21 unresolved groups. This image has
692 application callbacks and 166 generic callbacks. No group was promoted.

Each authority operation also ran separately and all four ran together.
The combined edit produced the same 8,366,808 bytes on both engines with
SHA-256 c7d8b1d60ec43ceccce76812c1bbb52bb3ceb2309683868d58be880381cae162.

### Directory policy and the served successor

Starting from the account eligibility composition above, run these commands
from build/dispatch-model. Set RELEASE to the absolute build/dispatch-model
directory of #34 at f2beda5. The builder reads the transform only at build
time. The browser and both kernels use the resulting image.

```sh
node bootstrap/measured-authority.mjs --directory-policy
node tests/directory-policy.mjs
node bootstrap/served-authority.mjs "$RELEASE/bootstrap/reviewed-successor.mjs"
node bootstrap/measured-operands.mjs
node tests/authority-inventory.mjs
```

The first build emits build/directory-eligible.json, SHA-256
72430a8389e5e9df410c7aca56f64d8602649221f47c29a9a3e00ecc923b5cca
(8,365,993 bytes). A single comparison normalizes the two editable
properties and checks the entire directory object. The compiler checks
their allowed values separately. This saves 811 bytes across the image
while adding the subject pattern, key length, wildcard subject, stream
prefix, namespace boundary, excluded agent segment and the in-process
identity URL and query. These are fixed protocol fields. Only the legacy
claims and stream wildcard settings have graphical controls here.

The grantee filter denies undecodable claims, empty resource lists, empty
stream names and resources outside the issuer namespace. This filter runs
in addition to grant verification. I ran tests/grants.mjs --sharing-only
and tests/directory.mjs in a scratch directory with build/bundle.json set
to these exact bytes. Named inbox and stream access passed. Cross-resource
and wildcard agent access failed. The directory suite checked revocation,
poisoned static data and anonymous and signed rebuilds.

The second build emits build/served-directory.json, SHA-256
dc66c91278a8b73747bb2e99b3f5dbe67f195b7d403fe447ed343c9619cfb1e2
(8,374,947 bytes). Both engines reproduced both images. The successor
controller adds seven application callbacks. Before independent review the count rose from
692 to 699 with 166 generic callbacks unchanged. The verifier checks the
nine complete controller declarations together, including the unchanged
proposalReview caller. The inventory test checks five compositions and
rejects five directory substitutions and nine changed declarations.
Reproducing those hashes grants no approval for the application logic.
The controller rehearsal uses the #34 child and a disposable signing key.
It does not submit a release or prove hosted admission.

### Sharing operand traversal

After the build above, run `node tests/factored-operands.mjs`. In the 130-case expandPlan interpreter,
cases 14 through 28 walk the operands starting at index two. Cases 95 through
130 walk them starting at index one. Each walk uses the same local variables
and returns immediately on a nested error. The measured transform compares
every leading walk within each range and checks that all cases dispatch on
a distinct integer in order. Two disjoint guards now perform those walks
before the original case bodies. A tag outside these ranges reaches the
original dispatch without executing either walk. The operation dictionary,
unknown-tag path and scope restoration remain intact.

The inverse test reconstructs the full original source and library after
restoring the deduplicated prefixes and the two content references. It also
alters operand order, loop contents, dispatch identity and fallback shape
individually and requires each attempted transformation to fail. Compare
the two emitted JavaScript modules by digest before using earlier host
observations. The kernel changes and requires fresh generation evidence.

Both engines reproduced build/factored-directory.json with SHA-256
d49cef419ad9de26dd403e7655065b448498704b1fb7c3a50cb5f251b5dd4c89
(8,345,694 bytes). The 29,253-byte saving leaves 42,913 bytes free.
The [reviewer's estimate](https://github.com/afflom/prism-console/pull/8)
of 29,119 additional bytes used an earlier rehearsal. Measure the actual
attached bytes again before admission.

Run `node tests/authority-redirects.mjs` on this image. The registered
OpenID client path accepts HTTPS only. The distinct MCP consent effect
also accepts HTTP on localhost, 127.0.0.1 and [::1]. Tests exercise both
paths with the same URLs, deny lookalikes, credentials and fragments,
check reserved callback parameters, verify per-page script nonces and
check the 512-character nonce and 2,048-character form field limits.

The six dc66c912 reports and [index](authority-runtime/dc66c91278a8b73747bb2e99b3f5dbe67f195b7d403fe447ed343c9619cfb1e2-index.json)
use index pin ec8c742098fdff69ccbef69de6cc1814b18b6404b8745afbb102739a0ef338c4
and edge pin 5f4c655557655a266f0d4825e6ef7dbdaf593fcd5b2a45e6d48e7a180d4c6281.
Use the successor procedure above with build/served-directory.json.
Chromium intercepted 158 form submissions and 38 direct edits. The two
engines regenerated 42 outputs, refused invalid paths and stale targets
and agreed on d6e8c2c2 and b23e4216 under isolation. The restricted
processes made zero fetch attempts. The acceptance check refused the
remaining 21 groups. These results describe the parent of d49cef41.

Run `node tests/authority-sites.mjs --factored` for the [access inventory](authority-factored.json).
The two builds have the same 24 enclosing declarations and 71 callbacks,
including any nested sites already reviewed separately. Each simultaneous
library and worker substitution failed on its enclosing declaration. This
report records numbers, operators and regular expressions in addition to
string literals. It confers no additional approval.

On d49cef41 as build/bundle.json in a scratch directory, tests/issuer.mjs
exercised both supported signing algorithms and rejected 25 bad requests.
tests/authority-freshness.mjs exercised four lifetimes and three signed
faults on each engine. tests/oauth.mjs, tests/directory.mjs and
tests/grants.mjs --sharing-only also passed.

### Independent access review

[Review 7987449482](https://github.com/afflom/prism-console/pull/8#issuecomment-7987449482)
approved four helpers on dc66c912 and d49cef41 only. The verifier requires
the full image and edge hashes, complete declaration and a unique callback
inside each owner. The helpers serialize responses (oidcJson), decode
identity fields (issuerDecode), sign and verify caller-supplied content
(issuerSign) and validate canonical byte strings (projectionBytes).
issuerDecode reuses its earlier site record. Each counts once.

The resulting inventory on each reviewed image has 695 application and
170 generic callbacks. Changing only the enclosing image restores 699
and 166. tests/authority-inventory.mjs checks both pairs and the named
occurrences. No whole group was approved.

On 72430a83 the grantee filter refused 20 malformed or out-of-scope
inputs. Both engines refused all 12 invalid compiler policies and
reproduced each of the other three combinations of the two switches.
The edited images start with d7cf5426 (deny wildcard), f4886c6c
(ignore legacy claims) and 309a208c (both).

The [factored index](authority-runtime/d49cef419ad9de26dd403e7655065b448498704b1fb7c3a50cb5f251b5dd4c89-index.json)
uses SHA-256 27ae4f4a3f1223580cda32a3c2c79c85b563bdf19226abfab2feb533feb1d814
and the dc66c912 edge pin above. Set image to build/factored-directory.json
and digest to its full SHA-256. Both engines reproduced 42 outputs and
two isolated successors (deb571b6 and 6e5625ec) without fetches. The
158 forms and 38 direct fields matched Chromium. The declaration and
rank responses still match the recorded publisher refusal. With
`--require-acceptance`, the test fails on the 21 outstanding groups.

The expanded tests/authority-freshness.mjs runs 27 failures per engine.
It checks revocation, principal mismatch, invalid signature and missing
payload at all four steps. It also checks expiry, lifetime, nonce,
namespace, reflection, audience, resolver availability, future issuance,
revision, step ordering and anchor replacement. Each refusal stops at the
expected observation and returns no statements. Unavailable resolution
is distinguished from invalid evidence.

### Issuer consent and session controls

The issuer model already had three bounded time settings. The editor
exposed only codeSeconds. This additional build gives requestSeconds and
sessionSeconds their own integer fields and applies the same edit limits
as the edge compiler. It retains the d49cef41 build as a separate input.

```sh
node bootstrap/measured-operands.mjs --issuer-controls
node tests/issuer-controls.mjs
```

Both engines reproduced build/issuer-controls.json, SHA-256
d2d1f9b2dcb109e0d8d370a6dd80f304e73a004e06262054140fe8c2a0427d08
(8,349,173 bytes, 39,434 free). The two fields cost 3,479 bytes.
The worker still matches 5f4c6555. The new image is outside the earlier
access approval. The verifier derives both fields from the edit limits even when a
negative test removes both at once.

| Field | Seconds allowed | Original | Edited | Single edit image |
| --- | --- | --- | --- | --- |
| setIssuerRequestLifetime | 30 to 600 | 300 | 120 | 08519ef8 |
| setIssuerSessionLifetime | 30 to 900 | 300 | 180 | ad01c51d |
| setIssuerCodeLifetime | 10 to 90 | 60 | 40 | Previously tested above |

Both engines refused 29 and 601 seconds for consent and 29 and 901 for
the session. The two individual edits and all three changes together
matched byte for byte across engines. The combined image is
build/issuer-controls-edited.json with SHA-256
fb967e4b8f2dbc6bf1eb5deb6f245373dd3659e022f619f67cd615a4793e33b9.

For each of the factored and combined images use its bytes as
build/bundle.json in an isolated directory. Run
`node "$TESTS/issuer.mjs" --lifetime` with Playwright Chromium.
The consent deadline fell within the measured request interval plus the
configured lifetime. On RS256 and EdDSA the ID and access token durations
matched the selected session value. Userinfo accepted the access token
one second before expiry and refused it at expiry. The code tests use
fresh browser approvals at ages 39, 40, 59 and 60. Both configurations
also rejected 25 invalid requests each.

The issuer image has 40 direct fields. After building it, run
`node tests/issuer-form-replay.mjs ../../docs/evidence/authority-runtime`.
This supplies the two captured Chromium submitForm operations individually
to rebuild_workspace on both engines, preserving text values and selection
arrays. The checkpoint operations and all bundle bytes match the direct
integer edits. Combining both forms into a single preview is refused
with INVALID_FORM, as required by compiler.replay.

The [issuer index](authority-runtime/d2d1f9b2dcb109e0d8d370a6dd80f304e73a004e06262054140fe8c2a0427d08-index.json)
has SHA-256 16769ef3d1441d678207b0250a68d9caf42b1edbb19c42045c4199754a09bb3b
with the unchanged edge pin above. Set image to build/issuer-controls.json
and use its full digest. The browser submitted 158 forms and 40 direct
fields. Both engines reproduced all 42 outputs. Both restricted generations
(d5c44cea and 283be42d) matched the ordinary runs, refused three invalid
parent edits, denied source and subprocess access and made no fetches.
Admission reproduced the existing negative verdict and refused all 21
outstanding groups under the strict check.

### Browser and worker identity checks

Starting with d2d1f9b2, run the following from build/dispatch-model.
Set CHROMIUM to the installed browser executable.

```sh
node bootstrap/measured-operands.mjs --identity-browser
node tests/identity-provenance.mjs
node tests/identity-projection.mjs
node tests/identity-browser.mjs
node tests/identity-browser.mjs --edited
```

The controller and worker read one runtime.interop model through separate
compiler projections. The controller uses its route, namespace, local
identity, audience, statement type, observation order and freshness.
Changing setPeerFreshness from 30 to 15 seconds changed both projections.

| Seconds | SHA-256 of the 8,352,121-byte image |
| --- | --- |
| 30 | 398d347aa93b5d06d0267db416c1855e2b5f94f21ad8af137a85faf676461449 |
| 15 | 51a392e35584b2e0ba03c81766ea4a8cc902026c143263b912a543637ef259c4 |

Both engines agreed byte for byte. The verifier rejected missing,
duplicate and literal markers, four invalid policies, a literal source
substitution and two changes to both the library and the emitted consumer.
The current image has 36,486 bytes free before evidence attachment.

The browser relies on the same-origin worker to check signatures against
its configured authority keys. The browser checks the response structure
and binds every observation to the request, subject and key digest, peer,
revision and time window. It rejects a revoked local profile. The test
enrolls a disposable holder, drives the profile check in Chromium and uses
three isolated signing authorities. It mutates replies only after the
worker has returned. It also exercises a revoked peer, unavailability
and recovery on the worker. No external identity is contacted.

The two new callbacks are still application logic. This composition has
701 application and 166 generic callbacks before independent review.

### Reconciled callback inventory

After building the four images above, run `node tests/authority-helpers.mjs`
from `build/dispatch-model`. The [independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-7988033838)
covers 22 browser callbacks and 16 edge callbacks per image. It reconciles
the 35 [clock sites](clock-sites.json) with the four access helpers.
Both lists include `issuerDecode`, which counts once.

| Image | Application callbacks | Generic callbacks | Total |
| --- | ---: | ---: | ---: |
| Served directory dc66c912 | 661 | 204 | 865 |
| Factored directory d49cef41 | 661 | 204 | 865 |
| Issuer controls d2d1f9b2 | 661 | 204 | 865 |
| Browser identity 398d347a | 663 | 204 | 867 |

These counts supersede the earlier measurements for these four images.
The test checks callback bytes and enclosing declarations, repeats the
edge checks with a separate inventory, and rejects moved callbacks.
A changed image loses the approval. In the changed release controller
the review covers only the digest in `checkedGraphOperations` and the
equality and encoding helpers in `releaseReview`. In the updated browser
identity check it covers only the byte formatter in
`runCrossOsUserInteropCheck`. The identity decisions remain application
logic. The runtime declaration and publisher verdict are unchanged.

The [identity browser index](authority-runtime/398d347aa93b5d06d0267db416c1855e2b5f94f21ad8af137a85faf676461449-index.json)
has SHA-256 e33ace318b13674599d8f3f0eaf5e6b5e614a9e256874b742fde7161203a6d31
with the same worker digest as d49cef41. Both engines regenerated 42
outputs and two isolated successors (548137fa and 088f6101) without
fetching external data. Chromium submitted 158 forms and 40 fields.
Replaying after the 38-site review above gives 663 application and 204
generic callbacks. Strict admission refused 21 outstanding groups.

### Account handle preview

After building 398d347a, run the commands below. CHROMIUM identifies
the installed Chromium executable.

```sh
node bootstrap/measured-operands.mjs --handle-browser
node tests/handle-browser.mjs
```

This produces build/handle-browser.json, SHA-256
fcbc698585dca99b1952f0257a6666efd80722f675c971a809c5585b90d3cac6
(8,356,021 bytes, 32,586 free). compiler.assetDocuments passes the
installed account.handle and syntax.handleCharacters definitions and
the diagnostic messages to compiler.controller. Seven bindings extract
the preview fields. The compiler keeps its existing expression limits.
The verifier checks the service definitions, extraction, marker and
consumers. Changing a grammar or replacing its extraction with a
constant requires review even if the displayed values match.

Chromium ran the emitted handle functions against the native and portable
GraphQL results. The 42 cases per engine include all 20 reserved entries,
length limits, aliases, non-ASCII input and conflicting errors. Invalid
inputs made zero browser lookup calls. The test intercepted six missing,
inconsistent or unavailable replies before custody and observed one
matching reply reach the custody stub. No enrollment was submitted.
The test also refused three marker changes, three grammar or extraction
changes and four browser consumer changes. This new image does not
inherit any of the earlier whole-image approvals.

The [handle browser index](authority-runtime/fcbc698585dca99b1952f0257a6666efd80722f675c971a809c5585b90d3cac6-index.json)
has SHA-256 486c905b4210336d89be90cae7f438145943b8e3989360ed1c94a53ecde79bf0.
Native and portable regeneration agreed on 42 outputs and both descendants
(48ca64d6 and 245b74f7). The isolated runs refused three source reads
and subprocess access and recorded zero fetch attempts. Chromium submitted
158 of 158 forms and 40 of 40 direct fields. The inventory at 06eea4c
counts 701 application and 166 generic callbacks. Strict admission
refused 21 unresolved groups and runtime.accepted remained false.

### Isolated identity rehearsal

Run `node tests/identity-browser.mjs --isolated <image>` with CHROMIUM
set and the corresponding production input under build/. The test accepts
only these reviewed-origin workspace builds for tests/replay-bound-origin.json.

| Input | Ledger | Isolated SHA-256 |
| --- | --- | --- |
| identity-browser (398d347a) | 462058db | bc92b613bd00f0468b122da0e476d741ca1d4003d95ed5408566c22f7f276951 |
| handle-browser (fcbc6985) | 2937da59 | 9de86d5cdcd97990484b010545d31aa02bd75be8677eb9974561fb69f0768b27 |

For each pair the compiler guard retained its editable lifetime and only
the peer audience changed in the identity policy. The emitted browser
and worker declarations matched that policy. The worker's three projection
functions matched the parent byte for byte. The production runtime review
rejected both installations with an unreviewed identity policy.

The test bound a disposable SQLite ledger to the decoded kernel. Each
run enrolled a holder with one ledger write, rejected 16 altered replies
in Chromium and observed signed revocation, an unavailable peer and
successful recovery. Requests ran through runKernelRequest on the isolated
origin with fixture peer authorities. This test does not exercise a
deployed resolver or authorize a release.

### Setup progress readback

Run the following from build/dispatch-model with build/handle-browser.json
and CHROMIUM set to the browser executable.

```sh
node bootstrap/measured-operands.mjs --progress-browser
node tests/identity-browser.mjs --progress
node tests/progress-provenance.mjs
```

On fcbc6985, changing completedSteps alone from 1 to 4 in a holder's
userAccount response displayed Setup 4/4 beside three unchecked tabs.
The child 70a6db96e7b252d434dce465c52b07983d093a59ab40f5d9f506389146cc8266
uses the tab fields and the recorded skips to check both totals and
the canonical order of the skipped sections. A verified step supersedes
a previous skip and counts once. Native and portable rebuilds produced
the same 8,356,814 bytes with 31,793 free.

Chromium rejected 12 altered account replies, clearing all four flags.
An actual signed profile skip persisted across reload. A simulated
later verification kept the total at two and changed the profile tab
from skipped to verified. The peer checks also refused all 16 substitutions.
The verifier rejected three consumer changes, two guest service changes
and two tab substitutions. No callbacks were reclassified.

The [progress index](authority-runtime/70a6db96e7b252d434dce465c52b07983d093a59ab40f5d9f506389146cc8266-index.json)
has SHA-256 c5245da96d576e733aceba918d9020f729f7dafdc5bbb9fed16680f37a5d67f6.
Both engines reproduced all 42 outputs and isolated generations 79c137b7
and 375e9121. Chromium submitted 158 forms and 40 direct fields.
Admission counted 701 application and 166 generic callbacks at this
revision and refused 21 unresolved groups.

### Common identity projection rules and span table

With build/progress-browser.json available, CHROMIUM set to the browser
executable and wasm-tools on PATH, run these commands in build/dispatch-model.

```sh
node bootstrap/measured-operands.mjs --peer-rules
node tests/identity-projection.mjs --peer-rules
node tests/identity-browser.mjs --peer-rules
node tests/identity-browser.mjs --peer-rules --edited
node tests/peer-rules.mjs
node bootstrap/measured-operands.mjs --shared-span
node tests/shared-span.mjs
```

The existing compiler builds the new guard before the policy changes.
The two consumers use the same runtime.interop record for the authenticated
holder, account and resource queries, profile view, peer address pattern
and active state. The browser also reads the expected contract type there.
The guard pins these seven fields and still permits the bounded freshness
edit. Production review checks the guard, policy, emitted declarations
and exact consumer functions. No helper approval carries over.

Both engines produced the following images. At both lifetimes Chromium
rejected 16 altered receipts and exercised signed revocation, unavailability
and recovery. Seven policy substitutions failed in each projection, four
consumer substitutions failed and a changed compiler guard failed.

| Image | SHA-256 |
| --- | --- |
| peer-rules | d238fe2fc521f3d003344a9834a91948c270e78a5a37d0f1a997200ce74fcffb |
| peer-rules-edited (15 seconds) | d114e694c3ab7218b310921caf3d6e196382dad5fc99f1b09c7af1cf5c64b821 |
| shared-span (30 seconds) | 79e31cf6fd1429e9ab4f91385c7fbea2695a8f424e1c5d64211274cd25af75b7 |

The last build shares the two identical ASCII constants in
compiler.spanCharacter. It uses 8,356,513 bytes, saving 2,065 and leaving
32,094 before evidence replacement. Expanding the binding recovers the
entire parent source and library. The installer refused a changed entry
in one or both tables. Exposing the existing function slot in memory on
parent and child returned the right value for every byte from 0 through
127 and INVALID_SPAN_BYTE for 11 invalid inputs on each engine.

The [peer policy index](authority-runtime/d238fe2fc521f3d003344a9834a91948c270e78a5a37d0f1a997200ce74fcffb-index.json)
has SHA-256 6875129eacfb3cd8b951677bd6b951934ec5c64cf1694800be96d761d74c8bce.
Both engines reproduced 42 outputs and the same two isolated descendants
(6db0a9a7 and 58fd9786). Chromium submitted all 158 forms and 40 fields.
The inventory counted 701 application and 166 generic callbacks and
strict admission refused 21 unresolved groups.

### Peer address admission correction

Do not stage d238fe2f or 79e31cf6. In the signed transaction probe
the latter failed BRITTLE_ADMISSION_PATTERN_FORBIDDEN on chunk index 4
of nine for /manager-app.js. The same dynamic regular expression was
introduced on d238fe2f. Both remain reproductions of intermediate steps.

With build/shared-span.json available, run these from build/dispatch-model.

```sh
node bootstrap/measured-operands.mjs --peer-address
node tests/peer-address.mjs
node tests/identity-browser.mjs --peer-address
```

The new compiler replaces peerPattern with a data record describing the
prefix, initial and subsequent characters, maximum host length and allowed
paths. The worker and browser use identical component checks. Both engines
produced build/peer-address.json with SHA-256
760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65
(8,358,531 bytes, 30,076 free). Each consumer matched the reference
grammar on 345 cases, including the 128-character maximum, path alternatives,
ASCII characters and invalid types. Chromium refused all 16 receipt
substitutions and handled revocation, unavailability and recovery.
The two new functions remain counted as application callbacks. The earlier
peer-rules compiler also refused seven altered policy fields on both engines.

For regression comparison the [shared table index](authority-runtime/79e31cf6fd1429e9ab4f91385c7fbea2695a8f424e1c5d64211274cd25af75b7-index.json)
has SHA-256 cf9649b68d18b651e775b9e19820569de49301ef67b193e4066c5c075bcfe99a.
The pre-correction build reproduced 42 outputs and both descendants
(030e3b42 and 2c7c37e6) on both engines, and submitted all 158 forms
and 40 fields. Strict admission refused 21 groups. These checks do not
cover the separate JS admission failure during signed staging.

The [corrected address index](authority-runtime/760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65-index.json)
has SHA-256 ab412efef496d4776e8c033d87dce6baca6f455c12f3b565aba5973a4c69d26c
and worker SHA-256 66e61d78fd8615c78c19d6746ba798183c330dcfad0b178aa07491621d08526f.
Both engines regenerated 42 outputs and the same two isolated descendants
(312b66ad and eaf6b9fd). Chromium submitted all 158 forms and 40 direct
fields. Before further independent review the count was 703 application
and 166 generic callbacks. Strict admission refused 21 groups. In the
#34 signed staging fixture all nine browser parts passed. Of 173 parts
over 40 non-evidence assets only runtime-capabilities.json failed, at rank 30.

### Independent helper review on the corrected address build

The [runtime admission report](authority-runtime/peer-address-admission.json)
lists the remaining work under `targets`, with one row per nonempty
application group. The corrected build has 665 application callbacks
in 21 such groups and 204 generic callbacks. Its 831 Wasm functions
have no inherited entries. Both engines rejected ranks 30 and 32 on
the actual declaration and on the respective negative controls.
The declaration digest and rule revision match the recorded publisher
evaluation. No fresh submission was made.

I checked the 22 browser and 16 worker helper occurrences previously
reviewed on 398d347a. All 38 bodies matched. Only the enclosing
`runCrossOsUserInteropCheck` changed. It now reads queries and profile
and contract values from the identity model. The reviewed expression
inside it only formats one byte as two hex digits. The peer validation,
account handling and progress decisions remain in the application count.

From build/dispatch-model with the two images available, run

```sh
node tests/compare-authority.mjs build/peer-address.json
node tests/authority-helpers.mjs --peer-address
image=760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65
edge=66e61d78fd8615c78c19d6746ba798183c330dcfad0b178aa07491621d08526f
reports=../../docs/evidence/authority-runtime
index=ab412efef496d4776e8c033d87dce6baca6f455c12f3b565aba5973a4c69d26c
node tests/runtime-admission.mjs --successor=build/peer-address.json \
  --image-pin="$image" --edge-pin="$edge" --reports="$reports" \
  --index="$reports/$image-index.json" --index-pin="$index" --require-acceptance
```

The last command writes the report and exits nonzero on the 21
remaining groups. For future reviews, pass candidate file paths to
`compare-authority.mjs` with the pinned `build/identity-browser.json`
available. It lists changed enclosing declarations and stops on a
missing, altered or ambiguous helper. It never updates classifications.
The reviewed image, browser and worker must all match. A change to
the enclosing image alone removed all 38 approvals, and moving any
occurrence outside its owner failed in each applicable inventory.

### Optional JSON response header factoring

Starting with 760e202a, reuse one local binding within each of the
six affected guest services. This replaces 22 copies of the same
no-store JSON header expression. The kernel version remains a model
lookup. Neither served JavaScript asset changed. This variant has no
new runtime admission or approval.

```sh
node bootstrap/measured-operands.mjs --headers
node tests/factor-headers.mjs
node tests/ingress.mjs build/peer-address.json
node tests/ingress.mjs build/json-headers.json
```

With wasm-tools on PATH, both engines rebuilt
`d0642aacef920c2a114235d15f6934acc8d3c6435942f8497bdeef6456c3d93a`
at 8,351,879 bytes. This saves 6,652 bytes and leaves 36,728 before
attachment. Re-expansion recovered the entire parent source and library.
Changing a no-cache header with a corresponding layout digest failed in
each of the six plans. Both builds agreed on 61 ingress and 54 reply
outputs per engine. The separate response visibility suite passed 48
cases on each engine and image.

The old standalone ingress runner passed the entire workspace object
as an origin, producing an invalid authorization target at case 19 on
both images. Passing the served origin also verified all 65 cases on
the isolated f440024d image, including the four stable-origin refusals.

### Private reads and delegated verification in the effect model

From the corrected peer image `760e202a`, run these commands in
`build/dispatch-model`. The two focused test suites use wasm-tools
for in-memory access to existing guest slots.

```sh
node bootstrap/measured-operands.mjs --effect-routes
node tests/effect-routes.mjs
node bootstrap/measured-operands.mjs --routed-headers
node tests/effect-routes.mjs --routed-headers
node tests/factor-headers.mjs --routed-headers
node tests/compare-authority.mjs build/routed-headers.json
```

The first build installs two records in `runtime.edgeEffectPolicy.routes`.
The private-directory path takes precedence over static assets for CID
and IPNS reads. A delegated prefix selects the grant check, which runs
only after signature verification succeeds. The shared asset reader
resolves an IPNS miss through its own name and restricts chunk manifests
to CID reads. Subsequent rebuilds consume the installed model. Editing
timeouts, retries and cache lifetime keeps the route restrictions intact.

| Image | SHA-256 | Bytes | Room before attachment |
| --- | --- | ---: | ---: |
| effect-routes | `34bf6d5663db1544fd6b5779ef0dc07166bf2b2baed0dae19b3800a8a034e31f` | 8,358,308 | 30,299 |
| routed-headers | `6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9` | 8,351,656 | 36,951 |

Both engines reproduced each image. The combined build applies the
six-plan header change after installing the routes. All 115 ingress and
reply results matched its parent on both engines. Six changed header sets
failed. The effect tests exercised ten operations, rejected eleven invalid
policies per engine and verified the default and edited projections. Both
inventories rejected coordinated substitutions in the library and worker.

The single `execEffect` callback has SHA-256
`548bcce6dc702fc880283fa93637d3f2302f0f236d19894f62ceb5cac865f3d3`.
It stays in the application count pending independent review. The raw
inventory for the combined image counts 703 application and 166 generic
callbacks. The comparison finds 38 matching helper bodies and the same
changed enclosing browser function as the reviewed peer image. It confers
no approval on either new image. The room figures exclude release evidence.

With each image as the disposable fixture's `build/bundle.json`,
`tests/grants.mjs --sharing-only` and `tests/directory.mjs` verified named
inbox and stream grants, cross-resource and wildcard refusals, role
changes, revocation, private reads despite a poisoned static asset, and
anonymous and signed rebuilds. The signers were throwaway test identities.

### Runtime review of the shared header build

The [six-report index](authority-runtime/d0642aacef920c2a114235d15f6934acc8d3c6435942f8497bdeef6456c3d93a-index.json)
has SHA-256 `739daeed6d57feb53e87a45b667b24ff98aa3cbe640c3743e8485fc94dea6a37`.
Use the successor replay commands with build/json-headers.json, the
d0642aac image pin, edge SHA-256
`66e61d78fd8615c78c19d6746ba798183c330dcfad0b178aa07491621d08526f`
and that index. Both engines agreed on the build and the c52a1f73
and d3dacf9c descendants, including in isolation. All 158 forms and 40
direct submissions ran. The inventory still has 703 application and 166
generic callbacks. Strict replay failed on 21 unresolved groups and
runtime.accepted remains false. The [separate evidence replay](https://github.com/afflom/prism-console/blob/93b6438/docs/evidence/json-headers-measurement.json)
also refused ranks 30 and 32. These results cover the header variant
alone, without the subsequent changes to effect routing.

### Device key persistence before enrollment

On the 6af1e036 controller, blocking IndexedDB still allowed enrollment
preparation. With four existing keys, a single failed index read reduced
the stored list to one key. The Chromium test reproduces both conditions
before exercising the revised controller.

Starting with build/routed-headers.json, run the following from
build/dispatch-model using the browser and wasm-tools setup above.

```sh
node bootstrap/measured-operands.mjs --custody-commit
node tests/custody-commit.mjs
node tests/handle-browser.mjs
node tests/release-sites.mjs --signing
```

The native and portable builds matched at
`cc6c9f96b9987a6790b932ae95aa2777bd2d8461bf5466dd1c90a7b9ed77163e`,
8,354,147 bytes. The optional step applies directly to 6af1e036. It
does not incorporate the later text.present service. The transaction
reads the existing index, appends the nonextractable key, updates its
index and any new active selection, then reads back the writes. The
caller receives the key only after commit. A read-only enumeration
never prunes the index. This cannot recover a previously lost key.

Both creation paths stopped on unavailable storage, rejected writes,
a late transaction abort and a missing index update. Two read failures
and an attempted duplicate insertion left the list intact. Four keys
including three concurrent additions signed and verified after reload.
The verifier rejected eight changed functions and six combinations of
old and new writers. Historical checks passed 42 handle cases per engine
and rejected all 35 modified signing functions. The changed storage
adapter remains a model target pending independent review.

### Successor attachment policy

From the custody build in build/dispatch-model run

```sh
node bootstrap/measured-operands.mjs --successor-policy
node --max-old-space-size=2650 tests/successor-policy.mjs
```

Both engines built
9571739dda285a1985c42c70832f384add5c6ebef1f6a55ced67189d5953345a
(8,356,955 bytes). The handoff model supplies the same-origin endpoint,
transport options, required documents, standards fields and predicates.
The compiler checks the canonical model digest before emitting the
controller. A receipt must still be the object admitted in this browser
and its contents must still match. These helpers retain their application
classification pending independent review.

The verifier rejected five consumer substitutions, sixteen changed policy
inputs and a deleted projection guard. Both compilers refused changes
to the destination, document order, initial conditions and capability
checks. Setting the review part limit to 24,000 retained the policy in
the model and emitted controller and produced the same child on both
engines (d76d10da).

The isolated Chromium receiver rehearsal succeeded, but signed staging
on #34 stopped on the sixth browser chunk. At byte 228,000 this build
splits the public authority after `uor://uor.foun`. The publisher
rejected the fragment as unauthorized user discovery. Do not use this
intermediate image as a distribution.

### Preserve authorities during browser staging

```sh
node bootstrap/measured-operands.mjs --authority-parts
node tests/authority-parts.mjs
```

Native and portable regeneration from 9571739d produced
91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2
(8,358,540 bytes, 30,067 free). The partition model describes the
prefix and alphabet for an indivisible token in /manager-app.js.
The browser now moves an interior boundary to the start of the token.
A token too large for a part stops staging. The publisher's privacy
checks are unchanged.

Applying this plan to the original failing bytes moves the entire
public authority to the seventh chunk. At widths 38,000 and 38,500
the test shifted every internal boundary of five names, including
a private name and a lookalike. All 160 cases preserved the bytes
and agreed with an independent match over the complete text. The
independent staging plan also reproduced each browser chunk on both
images. Changing the prefix or alphabet failed review. This change
does not transfer the earlier review of stageParts to the new helper.

### Successor policy regression inventory

The [9571739d index](authority-runtime/9571739dda285a1985c42c70832f384add5c6ebef1f6a55ced67189d5953345a-index.json)
has SHA-256 e73e03daf8afe162f70fb587f6463b23c3dcc34437c7140a62aa2eb70a6ca5e2.
Use the peer-address runtime-admission command above with
`build/successor-policy.json`, the digest in the index filename and
the worker digest in the index. Native and portable runs agreed on
42 outputs and the two isolated descendants 0479e3a6 and eb66e7dd.
All 158 forms and 40 direct fields submitted. None of 831 Wasm functions
were inherited. The uncorrected build still had 22 open groups and
both engines refused ranks 30 and 32. The declaration, rule revision
and results matched the recorded publisher check. This historical
comparison predates the corrected partition review and cannot establish
staging success.

### Identity observations

From the [authority text build](named-text-test.md#authority-partition-build)
in build/dispatch-model, with Chromium installed, run

```sh
node --max-old-space-size=2650 bootstrap/measured-operands.mjs --identity-observations
node --max-old-space-size=2500 tests/identity-observations.mjs
CHROMIUM=/usr/bin/chromium node tests/identity-browser.mjs --identity-observations
```

Both engines emitted
99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354
(8,319,637 bytes, 68,970 free before evidence). The compiler checks
the identity rules along with the existing projection policy. The
browser applies eight groups of predicates using the existing handoff
interpreter. Account and profile binding, visibility, authentication,
permission to request a signed check, and the returned envelope and
statement fields are now explicit in runtime.interop.decisions.
Authentication requires boolean true and contract views must be an
array. The adapter still performs the GraphQL reads, computes digests,
checks encoding and validity intervals and displays the verdict.
These changes have no independent classification here.

The tests rejected 42 missing or invalid facts, eight rule deletions
and five browser substitutions. Native and portable compilation refused
a missing request, contract or statement condition. Chromium verified
the holder and refused 16 altered receipts. Revocation failed, a service
outage returned incomplete and recovery verified the holder again.

### Corrected authority partition inventory

The [91c8d15c index](authority-runtime/91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2-index.json)
has SHA-256 e8f0fa8d4283d2846310ccd13fff9c367e94a0fc4a4e290980df1005bfbe9350.
The worker digest is identical to the previous regression case.
Use the same command with `build/authority-parts.json` and these pins.
Native and portable execution agreed on all 42 outputs and the isolated
descendants e6154109 and aef25fc9. Chromium submitted 158 forms and 40
direct fields. None of 831 Wasm functions were inherited.

After [independent review](routed-handoff.md#projected-successor-and-corrected-authority-partitions)
619 application and 256 generic callbacks remain. Of 22 model groups,
21 still have application callbacks. The strict command fails on that
count. Both engines reproduced the recorded publisher refusal at ranks
30 and 32, including the counterexamples. The [separate signed staging
and measurement](https://github.com/afflom/prism-console/blob/3aa23cb/docs/evidence/release-evidence.md#successor-policy-and-authority-staging)
left 946 bytes available after evidence attachment in the measurement copy.

### Directory filters and handoff transaction

Starting with 99642ea5 in build/dispatch-model, run

```sh
node bootstrap/measured-operands.mjs --directory-decisions
node bootstrap/measured-operands.mjs --directory-transaction
node tests/directory-decisions.mjs
node tests/handoff-transaction.mjs --directory-transaction --compiler
node tests/successor-consumer.mjs --directory-transaction
CHROMIUM=/usr/bin/chromium node tests/identity-browser.mjs --directory-transaction
node --expose-gc tests/stage.mjs --bundle build/directory-transaction.json
```

The directory build is
ff4f333d34b21409935cb044a7e9d9a1e13d47e7aca072b83003346fd8dcc08c
(8,328,747 bytes). The model selects certificate and legacy claim fields
and describes directory, grant, resource and grantee checks. The worker
checks key uniqueness before omitting revoked rows. It reads only own
properties. Fields outside the projection do not pass through. The
compiler binds the decisions while retaining the two bounded switches.

Both adapters refused 16 directory and 14 grant cases. To run the
signed behavior tests separately, put a copy of the directory build
at build/bundle.json under a scratch working directory. Run
`node "$TESTS/directory.mjs"` and `node "$TESTS/grants.mjs" --sharing-only`
there with TESTS set to the absolute dispatch-model/tests path. Roles,
revocation, poisoned static assets, anonymous and signed rebuilds and
named stream and inbox grants passed. Other resources and wildcard
agent access were refused.

Applying the [handoff transaction](handoff-transaction.md) to this
directory build produced
36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de
(8,329,541 bytes, 59,066 free before evidence). Both engines reproduced
the readiness change on the parent, accepted the unchanged batch in
the fixture and refused late changes on the child. A weakened commit
failed both compilers. The consumer refused 37 cases. Both staging
suites passed 86 checks. This does not authorize a release or transfer
independent classification from an earlier image.

Chromium suppressed peer calls for 12 local changes and rejected 21
receipt substitutions, then verified the holder after recovery. Signed
staging in the #34 fixture checked 174 signatures on 40 assets. Only
the runtime declaration failed, leaving 173 writes. The separate
browser rehearsal used a disposable signer and a synthetic queue.

The compiler refused adding a private output field, dropping a resource
restriction and removing the active condition on each engine. Disabling
both wildcard streams and legacy claims produced the same child
dc341bc71b1f15f3af02fa7bb72bcaf7d9bc910a6b431556540eef4616f0c1be.
It rejected the wildcard grant and returned no legacy claims.

### Identity observations inventory

The [99642ea5 index](authority-runtime/99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354-index.json)
has SHA-256 ce6318f11493fa3ca446a1fd49e2b06304f88ea7fed95aadad8ed100b2636a53.
Use the peer-address runtime-admission command with the image and edge
pins in this index and `build/identity-observations.json`. The inventory
checks the original admission.inventory slot, followed by the exact
text.present projection only when the source contains that service.
All 832 Wasm functions were generated. The two engines reproduced 42
outputs and isolated descendants 0c179600 and 4b6761ae. Chromium submitted
all 158 forms and 40 fields, with 1,009 options. Earlier host reviews do
not carry over to these bytes. Strict admission failed on 22 nonempty
groups. Both ranks still match the recorded publisher refusal.

### Independent directory review on the combined editor

The [combined build](workspace-editor.md#combined-editor-directory-and-handoff-review)
has SHA-256 `263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e`.
Retain the preceding `directory-transaction` image for the comparison.
Run from `build/dispatch-model`.

```sh
node tests/directory-review.mjs
node tests/directory-decisions.mjs --transaction-editor
node tests/composed-review.mjs
node tests/editor-review.mjs --transaction-editor
```

On this image, five functions interpret the directory model.
`directoryValue` reads own properties, `directoryMatches` evaluates
typed predicates and `directoryFields` projects the allowed paths.
`readDirectory` applies these to the directory, keys, active
certificates and legacy claims. It checks uniqueness before skipping
revoked entries. `acceptsGrantee` applies the grant predicates,
checks each resource and resolves a named grantee using the configured
identity query. The error constructor and `directoryEffect` implement
the host response. No other worker or issuer functions receive credit
from this review.

Each of 26 predicates, seven projection paths and the uniqueness
selector affected an observation in isolation. All 34 changed
policies failed the independent check on both engines. Both compilers
also rejected an additional private field, a missing resource check
and an empty active filter. The two graphical controls were present.
Disabling both legacy claims and wildcard sharing produced the same
distribution on both engines at
`775ebf7fc23f168292d96c035b4fea9e1c2397471aaa779bb595064e9548d711`.

To repeat the signed directory and grant tests, run the following with
disposable working directories. No publisher credentials are used.

```sh
(
set -eu
root="$PWD"
scratch=$(mktemp -d)
for engine in native portable
do
  mkdir -p "$scratch/$engine/build"
  ln -s "$root/build/transaction-editor.json" "$scratch/$engine/build/bundle.json"
  set --
  if [ "$engine" = portable ]; then set -- --portable; fi
  (cd "$scratch/$engine" &&
   node "$root/tests/directory.mjs" "$@" &&
   node "$root/tests/grants.mjs" --sharing-only "$@")
done
for report in directory-report.json sharing-only.json
do
  cmp "$scratch/native/build/$report" "$scratch/portable/build/$report"
done
rm -r -- "$scratch"
)
```

The native and portable reports were byte-identical. Three rebuilds
on each engine matched the original public distribution. The directory
test checked roles, revocation, duplicate keys, a misleading static
asset and refusal to include private data in generated output. The
sharing test exercised signed MCP grants for an inbox and stream,
including refusal of unrelated resources and wildcard agent access.

Together with the [handoff review](handoff-transaction.md), the two
inventories agree on 106 browser and 23 worker callbacks. Relocating
any one of those callbacks failed review. The page substitution
withdrew all 155 classifications including 26 storage callbacks.
There are 303 generic and 606 application callbacks. This leaves 19
nonempty application groups. This evidence is local to the specified
build and does not change the release declaration.

### Directory transaction inventory before the editor change

The [six reports](authority-runtime/36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de-index.json)
have index SHA-256 `78d19a1add0926dcd42cf41a1bf60b0878274320366863694e15bc524ba500a1`.
Replay the peer-address admission command with the image and edge pins
from this index and build/directory-transaction.json. The
[admission result](authority-runtime/directory-transaction-admission.json)
records the declaration digest, rule revision and both engines' verdicts.

Chromium submitted 158 bindings and all 40 direct controls. Native and
portable produced matching isolated successors 499ccf43 and 4e13b774.
All 832 Wasm functions were generated. On these bytes 206 callbacks
were generic and 671 remained application logic. Strict admission
refused 21 nonempty groups. Both engines rejected ranks 30 and 32
and runtime.accepted failed.

### Combined transaction editor inventory

The [263051a0 index](authority-runtime/263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e-index.json)
has SHA-256 `fd5a6330a7be1b7ca56f1b55c283592a9016154241c6eaa89e21a226d854ca6e`.
Use the peer-address admission command with build/transaction-editor.json
and the pins from this index. With the independent reviews through
795dbb0, the [admission report](authority-runtime/transaction-editor-admission.json)
counts 337 generic and 572 application callbacks. Both engines
generated all 832 Wasm functions and matched on successors eb1d6d4e
and 72d3678b. Chromium submitted 158 bindings and 40 direct controls.
Strict admission still refused 17 groups. Both engines failed ranks
30 and 32 and runtime.accepted.

The composed review checked 106 browser and 57 worker sites, refused
relocation of each and rejected 38 altered release fields. The command
`node tests/graph-operations-review.mjs 3000 build/transaction-editor.json`
accepted 449 sessions and refused 2,563. These runs use the same
application bytes as the #34 transaction-editor measurement.

### Issuer registration with dispatcher and signing adapter reviews

The [six-report index](authority-runtime/d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56-index.json)
has SHA-256 538269885c83f59799a7b862a1a97a7afee8a7f8b034eb46b6dc18450a58d2a7.
The [admission report](authority-runtime/issuer-registration-admission.json)
records 832 generated functions with zero inherited Wasm, 158 browser
bindings and 40 direct controls. Both engines reproduced 3515c02b and
5ead3938. Strict admission refused 16 groups with 551 application
callbacks remaining. The 358 generic callbacks include the reviewed
dispatcher and the [20 signing adapters](signing-journey.md#independent-review-of-shared-signing-adapters). Ranks 30 and 32 remain open.

Run `node tests/composed-review.mjs --issuer-registration` and repeat
with `--issuer-browser-checks`. Both runs refused moves of each of the
126 browser and 58 worker sites and 38 fixed release substitutions.

### Combined issuer and browser checks

The [six-report index](authority-runtime/5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757-index.json)
has SHA-256 ebcc44986d647dbea69813913237d0c663ed266fefbd000f436f1c130225e178.
The [admission report](authority-runtime/issuer-browser-checks-admission.json)
includes the dispatcher and signing adapter reviews. It found 551
application callbacks and 358 generic callbacks. Strict admission
refused 16 groups. The 832 generated functions inherited no Wasm.
Chromium submitted all 158 bindings and 40 direct controls. Native
and portable both reproduced 3403b995 and 88a47686 in sequence and
in separate processes. Integrated runtime checked 42 cases and nine
refusals per engine. The runtime.accepted result remains false.

### Live continuity

The [six-report index](authority-runtime/f56572cc5832b59025a2b8aa775ba4114bddc4f30558223336acc49a60ae38a6-index.json)
has SHA-256 f2823cf42a20634b0b48dfdb66be2694750c89488ddb55a6f8bece091b0ad5a7.
The [admission report](authority-runtime/live-continuity-admission.json)
records 832 generated functions and zero inherited Wasm. Chromium
submitted 158 bindings and 40 direct controls. Native and portable
reproduced 7c79c5f2 and 80c28b55 in sequence and in separate processes.
Integrated runtime checked 42 cases and nine refusals per engine.
The complete-image approvals on 5f55d2ca do not carry over to the
changed worker and controller. This run found 764 application callbacks
and 148 generic callbacks. Strict admission refused 22 groups and
runtime.accepted remained false.

### Worker helpers on combined-paths and browsing-paths

Run the following on 352aa7f3 and a31e6353.

```sh
for name in combined-paths browsing-paths
do
  node tests/worker-helpers.mjs "$name"
  node tests/composed-review.mjs "--$name"
done
```

Of the 20 callbacks grouped under serveGraphPreview, three already
had reviews. Eight additional nested functions are identical on these
two images. The review checks the complete image, owner, digest and
position. The response constructor preserves arbitrary rejection codes
and headers. The replacement callback inserts supplied details literally,
including dollar sequences. Two Proxy callbacks always refuse host calls.
The asset reader verifies exact UTF-8 bytes before JSON parsing. The
instantiation closure forwards the supplied imports. The response and
error adapters preserve JSON-RPC IDs and return private, uncached MCP
results.

The comparison refused substitutions and relocation of the eight
helpers. It checked 72 worker sites on each image, 132 or 141 browser
sites respectively and 38 fixed release substitutions. The remaining
nine callbacks in the group include all five enclosing decisions,
comparison operations, path selection and draft key policy. The
renderBootstrapAnchorHtml group retains four application callbacks.
Strict inventory still has 16 open groups on both images. These reviews
do not apply to the modified live-preview worker.

### Edge response and offline bootstrap title

The [six-report index](authority-runtime/51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e-index.json)
has SHA-256 35e1018341a160c326825800f413fd4577945b4359565d3c76d9af7586f8c79c.
The [admission report](authority-runtime/edge-response-admission.json)
on 8e3fe26 records 832 generated functions with zero inherited Wasm,
158 browser form submissions and all 41 direct controls. Both engines
reproduced 95d823de and 31f3dc0e in sequence and in separate processes.
Integrated runtime checked 42 cases and nine refusals per engine.
Independent owner checks retain 363 generic callbacks. The 579
application callbacks leave 16 groups open. Strict admission refused
the image and runtime.accepted remained false.

### Account model readers on 6d0bb02f

Run `node tests/account-readers.mjs` and
`node tests/composed-review.mjs --combined-live` after the builds in
[compiler-parts.md](compiler-parts.md). The first eight callbacks in
delegationResults match the five enclosing functions in authority-text.
accountIs and accountStep interpret supplied rules, identity and limits.
accountText, accountView and accountList apply the model's text, views,
bindings and empty rows. The test intercepts calls to their dependencies,
including negative decisions, and substitutes a new list with an empty
case. The composed review rejected all eight digest substitutions, all
160 moved browser sites and 72 moved worker sites.

The remaining 51 callbacks in this group include the account decisions,
credential operations and failure handling. Across the image 561
application callbacks remain in 15 groups, with 406 generic callbacks.
These independent reviews apply only to the pinned combined image.

### Combined generation and admission

Use the six-report procedure above on build/combined-live.json with
[index](authority-runtime/6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be-index.json)
SHA-256 `f7be552bb5e7c33d29f43000260c412959e89f683e89d347a27a83e2439225ad`.
The [admission record](authority-runtime/combined-live-admission.json)
includes both engines and the rank 30 and 32 counterexamples.
Chromium submitted 158 forms and 40 direct controls. Each engine
reproduced 42 targets, checked nine refusals and generated dec708f7
then 21da50cd, including in isolated processes. The independent
inventory found 15 unresolved groups. Strict admission refused the
image and runtime.accepted remained false.

### Combined account display generation and admission

Use the six-report procedure with build/combined-account-views.json.
The [index](authority-runtime/5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8-index.json)
has SHA-256 `7f52bcf1fdcbde4df3aca7e079f3487b9aa20920ad77a8c3a657924673a8c916`.
The [admission record](authority-runtime/combined-account-views-admission.json)
includes the independent source adapter review. Chromium submitted all
158 required forms and 42 direct controls. Each engine reproduced 42
targets, checked nine refusals and generated 3db3a7e3 and ae5e1324 in
order. The isolated runs reproduced both successors. The inventory
counted 482 generic and 493 application callbacks, with 15 nonempty
application groups. Strict admission refused the image. Both engines
also refused the rank 30 and rank 32 counterexamples.
