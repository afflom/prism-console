# Rehearse enrollment and MCP delegation with the identity compiler

Run from `build/dispatch-model` after [building the identity and handle models](authority-sites.md#account-handle-preview).
For the address variant also [build the corrected peer consumer](authority-sites.md#peer-address-admission-correction).
Select a row by its name. Use separate output paths for each build.
The first two commands add the isolated ledger adapter and recompile the
peer audience, OAuth endpoints and issuer discovery from the public test
model. The original runtime images stay unchanged.

```sh
name=address
flag="--$name-browser"
input="build/$name-browser.json"
case "$name" in
  address)
    flag=--peer-address
    input=build/peer-address.json
    image=f440024de065d4c773976c57ec93d99ff8003e053c5681081b61035b6ca86dd2
    request=6734c3df548062d85f5dbca3c1b6d18407fabf9356d821cac369aade50e32d9f ;;
  identity)
    image=bc92b613bd00f0468b122da0e476d741ca1d4003d95ed5408566c22f7f276951
    request=559f651ce5d4aa9001a8bc812acfd47a94e36e5c38950c2bc7855fd5137561cd ;;
  handle)
    image=9de86d5cdcd97990484b010545d31aa02bd75be8677eb9974561fb69f0768b27
    request=f399d1f0d3559bd0c1529c93f8428a8789dc1b1155258aac7e474aba1c670d11 ;;
  *) exit 1 ;;
esac
file="build/isolated-$name.json"
model=tests/replay-bound-origin.json
pin=4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90
node bootstrap/testnet-ledger.mjs "$flag" "$input"
node bootstrap/isolated-oauth.mjs "$flag" "$model" "$pin" "$file"
node tests/testnet-ledger.mjs "$flag"
node tests/reviewed-replay.mjs "$model" "$pin" "$file" "$image" "$request"
node tests/isolated-freshness.mjs "$file"
node tests/identity-browser.mjs --isolated "$file"
```

The ledger test uses two temporary SQLite stores. The origin replay
requires identical MCP and GraphQL responses, including refusals for
unrelated issuers and resources. The compiler test changes the maximum
age from 30 seconds to 15 and checks the browser and worker projections
on both engines. Neither test supplies runtime admission.

## Connect an agent after a steward approves the new contributor

Set `JOURNEYS` to the absolute `build/dispatch-model` directory on
the browser journeys branch (tested at 42d88ced). Install the locked
dependencies there. The separate SDK process can read only its client,
package manifest and dependencies inside that checkout. Set `CHROMIUM`
to the installed browser executable if necessary.

```sh
bridge="$PWD"
(
  cd "$JOURNEYS" || exit 1
  PRISM_DISPOSABLE_IMAGE_SHA256="$image" node tests/delegation-demand.mjs "$bridge" "$bridge" "$bridge"
)
```

The three paths select the workspace, enrollment and founding access
implementations. The test creates disposable identities and a fresh local
workspace with the selected image. It retains the contributor browser
profile across restarts, applies a disposable steward approval, and checks
the agent's delegated edit, unrelated account denial, reconnect and
revocation. The test retires the workspace and removes the temporary
profile. It gives no hosted J-33 credit.

Omitting the selector keeps the original dd10b701 rehearsal. Unknown
digests and mismatched files fail before installation. The public
publisher configuration and stable release are unchanged.

## Reproduction results

| Build | Parent | Ledger adapter | Isolated origin | Edited to 15 seconds |
| --- | --- | --- | --- | --- |
| identity | 398d347a | 462058db | bc92b613 | 999bb277 |
| handle | fcbc6985 | 2937da59 | 9de86d5c | ad92e1e1 |
| address | 760e202a | 844a192b | f440024d | 2b90f12e |

The identity and handle runs each checked 64 enrollment responses across three restarts and 12
membership transition responses, with zero off-ledger responses. Each
agent run verified 93 ledger headers. The SDK process reopened after
revocation and its edit was denied. The separate ledger probes reported
zero public workspace calls on the identity and handle builds.

For the corrected address build, #27 at ebda731 checked 63 enrollment
responses over three restarts, 12 membership transitions and six resumed
approval checks. All were on the disposable ledger. The agent run checked
93 ledger headers and refused the edit after revocation. Both engines
agreed on the 15-second edit, refused two wrong issuers and two wrong
resources, and recorded zero public workspace calls. Chromium refused
16 altered receipts and recovered after revocation and unavailability.
The production identity review refused the isolated origin.

### Atomic device key storage

Start from the [custody variant](authority-sites.md#device-key-persistence-before-enrollment)
and use fresh output paths. These steps retain the modeled test origin
and use only generated member and steward identities.

```sh
node bootstrap/testnet-ledger.mjs --custody-commit build/custody-commit.json
node tests/testnet-ledger.mjs --custody-commit
node bootstrap/isolated-oauth.mjs --custody-commit tests/replay-bound-origin.json \
  4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90 build/isolated-custody.json
node tests/identity-browser.mjs --isolated build/isolated-custody.json
export PRISM_DISPOSABLE_IMAGE_SHA256=a54154f225e101dd7f3d33eb2ca72dfb6fa66358766c0c25bd15e1c8ebfd3a27
node tests/on-demand-member.mjs "$PWD" "$PWD" "$PWD"
```

The cc6c9f96 input produced the b1fef6b1 ledger build and the
a54154f2 isolated installation. Both ledger engines made zero public
workspace calls. Chromium verified holder, revocation, unavailable
service and recovery, rejected 16 mutated receipts and exercised one
write and 916 reads. Enrollment checked 62 responses across three
restarts. The member transition checked 12 more and the subsequent
cold profile checked six. No response was off ledger. Neither derivative
represents a signed distribution.

### Offline J-29 with peer address review

From build/dispatch-model with the measured peer-address image, run

```sh
node bootstrap/testnet-ledger.mjs --peer-address build/peer-address.json
node tests/release-handoff.mjs --peer-address
```

The offline console resolves the relative review POST against the same
worker. Both engines returned “Independent verification pending. No
assets were staged.” with zero ledger writes. Each checked 1,611 MCP
responses and made no public workspace calls. The private edit rebuilt
252bef95c1abbcdddf93fcbcb48cb8675aaebaa91ea33cf63552228f5fb0f912
(8,367,923 bytes) on both engines. The separate staging fixture compared
395 records per engine and rejected seven altered submissions per engine.
The verifier rejected 36 altered reports. This does not cover the three
missing release documents or authorize a release.

### Identity decisions and delegated edits on the handoff build

Start from the [handoff transaction build](handoff-transaction.md#reproduce).
Run these commands from `build/dispatch-model` with Chromium available.

```sh
node tests/identity-browser.mjs --identity-observations
node tests/identity-browser.mjs --handoff-transaction
node bootstrap/testnet-ledger.mjs --handoff-transaction build/handoff-transaction.json
node tests/testnet-ledger.mjs --handoff-transaction
node bootstrap/isolated-oauth.mjs --handoff-transaction tests/replay-bound-origin.json \
  4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90 build/isolated-handoff.json
node tests/identity-browser.mjs --isolated build/isolated-handoff.json
bridge="$PWD"
```

The measured parent was `1b67562fdfb03ce257154b2e1ae71c517302b4833ea36176a16c2531d5a600b1`.
The ledger build repeated byte for byte at
`93b3cafad3c4ca47084090f1f7001aaa8d5e33e3c2911eea56a9e1fe9c99215a`.
Neither engine made a public workspace call. The two original images
and the isolated OAuth build each withheld the peer request on 12
altered GraphQL observations. A clean retry sent one request. All
three rejected 21 altered receipts and handled revocation, unavailability
and recovery. The isolated browser run made 1,456 reads and one write.

In the same shell change to the journey checkout at `7f3af3c6`,
also under `build/dispatch-model`. Install dependencies in that
directory so the separate SDK process can read them within its
permission boundary. Use the isolated build measured above.

```sh
PRISM_DISPOSABLE_IMAGE_SHA256=7aed16fbc0b612dfc280ce97622bcde83b25beca3faad01ebc23d7e727593c6d \
  node tests/delegation-demand.mjs "$bridge" "$bridge" "$bridge"
```

On Node 22.23.2 the disposable member run checked six resumed approval
responses, 64 enrollment responses across three restarts and 12 member
transition responses. The retained browser profile reopened and verified
the identity. The SDK exercised edits, reconnect and revocation with
93 ledger headers checked. The browser and SDK suites use separate
temporary installations. These runs demonstrate the isolated workflow.
They provide no hosted provider or signed release evidence.

Running `node tests/isolated-freshness.mjs build/isolated-handoff.json`
changed the peer lifetime from 30 to 15 seconds through the workspace
editor operation. Both engines produced identical bytes at
`26ae3dc29c775da88b7e7ed1fde2daeacda86c63a9a4c84d25688c66565b3a2c`
with release readiness false.

### Combined editor and directory installation

Run from build/dispatch-model with Chromium available. The source image
is the transaction editor on the directory and handoff transaction build.

```sh
node bootstrap/measured-operands.mjs --transaction-editor
node tests/successor-consumer.mjs --transaction-editor
node tests/identity-browser.mjs --transaction-editor
node tests/handoff-transaction.mjs --transaction-editor --compiler
node --expose-gc tests/stage.mjs --bundle build/transaction-editor.json
node bootstrap/testnet-ledger.mjs --transaction-editor build/transaction-editor.json
node tests/testnet-ledger.mjs --transaction-editor
node bootstrap/isolated-oauth.mjs --transaction-editor tests/replay-bound-origin.json \
  4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90 build/isolated-editor.json
node tests/identity-browser.mjs --isolated build/isolated-editor.json
```

Both compilers emitted
263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e
(8,342,671 bytes, 45,936 free before attaching evidence).
The private ledger rebuild matched
2ebb5950cc6b232da1ebd9754516a91c8eef5da9433c0c6960697f7a855edee1.
Neither engine called the public workspace. The disposable binding is
ad5d42da0af0023104c988e5ae0f1c3a6fc1f2835ff94f5d3fcee07971a1cd1c.
This identifies the 8,348,104 byte installation for the on-demand runner.

The original and disposable browsers suppressed peer requests for 12
altered local observations, rejected 21 altered receipts and handled
revocation, unavailable service and recovery. The disposable browser
made 1,456 reads and one write. Both engines passed 86 stage checks.
The successor consumer refused 37 cases. Both engines reproduced the
parent readiness change on ff4f333d and refused late changes on the
combined build. The unchanged fixture passed. The disposable origin
does not qualify as the reviewed production origin.

### Issuer request policy

The [request model](../../build/dispatch-model/models/issuer-requests.json)
on 493f4ccd supplies the authorization and exchange fields, reserved
redirect names, prompts and four size limits. The compiler checks
the policy independently of the three editable lifetimes and of
the discovery document used to rebind the isolated origin. The
verifier checks the source rules, compiler check, worker projection
and five consuming functions. These checks do not classify those
functions as generic.

Run after generating transaction-editor. The issuer test uses
Playwright Chromium and a scratch build directory.

```sh
node bootstrap/measured-operands.mjs --issuer-requests
node tests/issuer-requests.mjs
root=$PWD
scratch=$(mktemp -d)
mkdir "$scratch/build"
ln -s "$root/build/issuer-requests.json" "$scratch/build/bundle.json"
(cd "$scratch" && node "$root/tests/issuer.mjs")
node tests/identity-browser.mjs --issuer-requests
node tests/successor-consumer.mjs --issuer-requests
node --expose-gc tests/stage.mjs --bundle build/issuer-requests.json
node bootstrap/testnet-ledger.mjs --issuer-requests build/issuer-requests.json
node tests/testnet-ledger.mjs --issuer-requests
node bootstrap/isolated-oauth.mjs --issuer-requests tests/replay-bound-origin.json \
  4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90 build/isolated-issuer-requests.json
node tests/identity-browser.mjs --isolated build/isolated-issuer-requests.json
```

The 8,345,051-byte image leaves 43,556 bytes before evidence. Chromium
exercised consent with both signing algorithms and rejected 25 invalid
requests. The comparison against 263051a0 tested blank, duplicate,
unknown and oversized fields and the 2,048-character boundary.
Eight changed uses of policy values and a missing compiler guard
failed verification. Both engines passed 86 stage checks each.

The 54225006 ledger made zero public workspace calls on either engine.
On isolated installation 97d445f6 Chromium made 1,456 reads and one
write. Both browser runs suppressed peer requests on 12 local changes
and refused 21 receipt substitutions. The successor test rejected 37
changes. This is a disposable installation with no release approval.

Both engines refused accepting client_secret, removing a reserved
name and increasing the field limit. Editing request, code and session
lifetimes to 120, 30 and 180 seconds produced byte-identical child
`31b44d7f683f77b68aaf9d30776492dfead34178f54814cac45045ff02cc52dd`.
The signed proof still checks nonce length separately on this build.

### Issuer profile and assistant registration installation

Use the [combined build](account-control.md#registration-with-the-issuer-profile)
and run from build/dispatch-model.

```sh
node bootstrap/testnet-ledger.mjs --issuer-registration build/issuer-registration.json
node tests/testnet-ledger.mjs --issuer-registration
node bootstrap/isolated-oauth.mjs --issuer-registration tests/replay-bound-origin.json \
  4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90 build/isolated-issuer-registration.json
node tests/identity-browser.mjs --isolated build/isolated-issuer-registration.json
node tests/identity-browser.mjs --issuer-registration
node tests/successor-consumer.mjs --issuer-registration
```

The 3bd77857 ledger made zero public calls on native and portable.
The isolated installation is 8,352,664 bytes with SHA-256
`2faa484a3e616e00663b091d00703b9699f6c54285b4ad62c8771f8632c1d520`.
Chromium made 1,456 reads and one write and completed recovery.
Both browser runs suppressed 12 local changes and refused 21 incorrect
receipts. The independent successor test rejected 37 substitutions.
The combined registration projection rejected both paired adapter
changes and four model substitutions.

### Browser summary controls and retained member

On ac6c127e both engines rejected all three weakened issuer policies.
Changing all three lifetimes gave the same child on each engine,
`0ffd079a0a9a196ae1c65ede8abd9df8b5753f871113d70efc5a5b1067038b9e`.
On d119b883 the #27 retained identity test used the disposable
workspace's setTestIdentityPeer hook to supply a test operator binding
on a cold start. It used the enrolled browser key. No signing key was
imported into the page. The two successful launches verified an
independent peer. Revocation and a bad signature prevented verification.

For the [summary control build](browser-checks.md) run the preceding
installation commands with `issuer-browser-checks` in place of
`issuer-registration` throughout. The 5f55d2ca image produced the
cc963f30 ledger and 8,354,310-byte isolated installation
`63210fd15e75860c1b3439d6b317f3e6baca447b6e789ad8c2887fa1545a7b49`.
Both engines passed 86 staging checks each and the ledger made no public
calls. The isolated browser made 1,456 reads and one write, suppressed
12 local changes, refused 21 receipt changes and recovered. This
signed-in check does not change the anonymous J-14 result.

### Matching the client ID at an isolated origin

The production workspace correctly requires the production OAuth client.
On isolated image 63210fd1, J-23 still expected that client even though
the metadata named https://bridge.test/oauth/client-metadata.json.
The other values matched (410 registration, 400 private redirect,
dynamic registration disabled, 42 ranks and registration rejection).

Use the optional final flag to bind the single clientId equality to the
reviewed origin model. The builder compares the full emitted UI with
the parent, changing only the clientId equality and the independently
recomputed model digest. It checks the emitted metadata separately.
No expected value comes from the response under test.

```sh
pin=4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90
node bootstrap/isolated-oauth.mjs --issuer-browser-checks tests/replay-bound-origin.json "$pin" build/isolated-cimd.json --bind-client-check
node tests/identity-browser.mjs --isolated build/isolated-cimd.json
node bootstrap/testnet-ledger.mjs --live-version build/live-version.json
node tests/testnet-ledger.mjs --live-version
node bootstrap/isolated-oauth.mjs --live-version tests/replay-bound-origin.json "$pin" build/isolated-live-version.json --bind-client-check
node tests/identity-browser.mjs --isolated build/isolated-live-version.json
```

The first output is f1095ed2. The [live graph variant](live-version-review.md)
produced ledger d0126b73 and image a90056ef. The ledger test reported zero
public calls on both engines. Each isolated Chromium identity run made
1,456 reads and one write. It suppressed requests for 12 local changes,
refused 21 receipt substitutions and recovered from revocation and
unavailability. The isolated pins do not authorize production use.
