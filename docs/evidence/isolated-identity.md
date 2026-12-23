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
