# Rehearse enrollment and MCP delegation with the identity compiler

Run from `build/dispatch-model` after [building the identity and handle models](authority-sites.md#account-handle-preview).
Select either row by its name. Use separate output paths for the two builds.
The first two commands add the isolated ledger adapter and recompile the
peer audience, OAuth endpoints and issuer discovery from the public test
model. The original runtime images stay unchanged.

```sh
name=handle
case "$name" in
  identity)
    image=bc92b613bd00f0468b122da0e476d741ca1d4003d95ed5408566c22f7f276951
    request=559f651ce5d4aa9001a8bc812acfd47a94e36e5c38950c2bc7855fd5137561cd ;;
  handle)
    image=9de86d5cdcd97990484b010545d31aa02bd75be8677eb9974561fb69f0768b27
    request=f399d1f0d3559bd0c1529c93f8428a8789dc1b1155258aac7e474aba1c670d11 ;;
esac
flag="--$name-browser"
file="build/isolated-$name.json"
model=tests/replay-bound-origin.json
pin=4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90
node bootstrap/testnet-ledger.mjs "$flag" "build/$name-browser.json"
node bootstrap/isolated-oauth.mjs "$flag" "$model" "$pin" "$file"
node tests/testnet-ledger.mjs "$flag"
node tests/reviewed-replay.mjs "$model" "$pin" "$file" "$image" "$request"
node tests/isolated-freshness.mjs "$file"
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

Each run checked 64 enrollment responses across three restarts and 12
membership transition responses, with zero off-ledger responses. Each
agent run verified 93 ledger headers. The SDK process reopened after
revocation and its edit was denied. The separate ledger probes reported
zero public workspace calls on both builds.
