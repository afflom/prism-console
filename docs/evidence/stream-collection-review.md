# `APP_STREAM_TYPES` Independent Review (`72effce9` Lineage)

Independent host-site review of the 8 model-driven callbacks in `APP_STREAM_TYPES` requested on PR #8 (`19:20:53Z`), covering `combined-browser` (`72effce9`) and its stream-collection lineage (`2a91b5da`, `a5a8da0e`, `8360bb8d`, `72effce9`, `1550aa33`). Zero changes to any measured image bytes.

## Images & Scope

- **Approved lineage (byte-identical `extractStreamEntities` and `subscribeSource`):**
  - `2a91b5dac45233af73586435b9cf8dd63fdcfe8ad3d86ad0cdb319d02ff3c903` (`stream-collection`)
  - `a5a8da0ef350708561adf847dd2cca285088e5ce4d1181b9a34de08fd208a364` (`stage-commit`)
  - `8360bb8d0003a6077bcfe30b6b2901c479fe3194561f430f45f1e06cec25f4cc` (`browser-order`)
  - `72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800` (`combined-browser`)
  - `1550aa33a687512589f4c3e5cf1600846d42d695957a93b08a03d13e09935754` (`display-session`)
- **Pre-stream isolation (0 clearances):** `51a56416` (`shared-browser`) and `e78f20a3` (`issuer-transport`) have different `extractStreamEntities` / `subscribeSource` bodies and receive none of these clearances.
- **Count delta on `72effce9`:** `modelTargetCallbacks` `336 → 328` (`-8`), `genericCallbacks` `709 → 717` (`+8`).

## Cleared Callbacks (8)

| Owner | Callback | SHA-256 | Category | Role |
|---|---|---|---|---|
| `extractStreamEntities` | `extractStreamEntities` | `8b08e8253c7a08ced8cb53c1ea2fb76d63fd01d82e91f0c173016cc229f68f7f` | `generic-interpreter` | Reads `browse.stream` title, lists, groups, and record spec |
| `extractStreamEntities` | `(anonymous)` | `8b94add8dfcb19cb571dae7578b7a032a520f7646cc508e78f015db5f373fa87` | `generic-interpreter` | List key lookup (`h => e?.[h]`) |
| `extractStreamEntities` | `(anonymous)` | `2356dc367b31da0d6a839eddecc2df2fa7b3ac2b7fd7bdac13bfe83dcc0a6850` | `generic-interpreter` | Flattens each row across `browse.stream.groups` |
| `extractStreamEntities` | `(anonymous)` | `f09af842282c7d24a20da9cfb006af12aae291ce7eb51cf8c87dcef4ff343601` | `generic-interpreter` | `null` → `[row]`, array property → property, else `[]` |
| `extractStreamEntities` | `(anonymous)` | `0e978bcaf5f3a19e27317568883d245236cc9b4fd087b414b5491824c288b74d` | `generic-interpreter` | Passes `(row, title, uri)` to `normalizeTypedItem` |
| `subscribeSource` | `(anonymous)` | `f89679c9b62a11a190ac9bf614af34478b5754fdb07447faaf8d42ae4d1ad25c` | `generic-interpreter` | Deduplication filter (`old => old[rules.key] !== stream[rules.key]`) |
| `subscribeSource` | `store` | `14c110b8ac4e737da9ef8aee56c315bdf2b0edf6cda246344a57fa842e55d409` | `generic-storage` | Calls `browseStore(rules.storage, state[rules.items])` |
| `subscribeSource` | `tell` | `e179881ab127c2d490078be2d4d3af6e20b6efa30fb7b7aec0f1dd06ffd2c05c` | `generic-display` | Calls `pushNotification(rules.event, browseText(rules.message, {stream}))` |

## Explicitly Kept Open (6)

- **Normalization:** `normalizeTypedItem` (`248b5ab14d3f...`) and its inner predicate closure (`fc9b2ae2117a...`).
- **Routing, request lifetime, and placement:** `subscribeSource` (`33ea660480ee...`), `read` (`b9a75a9e074e...`), `check` (`f479d2ee766e...`), and `keep` (`a9ac173ef188...`).

## Verification (`tests/stream-collection-review.mjs`)

- Pure-Node emitted-code execution with substituted `browse.stream` models (`title`, `lists` priority order, `groups` with `null`/array/non-array, `record`, `key`, `storage`, `items`, `event`, `message`, and `normalizeTypedItem` pass-through).
- Pre-stream isolation confirmed on `51a56416` and `e78f20a3`.
- Tampering (`sha256`) and relocation (`line = 0`) refused via `primitiveReviewSnapshot` for all 8 cleared sites (`16/16` refusals).
- Conservation check (`modelTargetCallbacks + genericCallbacks === inv.totals.libraryAndMixed`) verified across all 5 images.
