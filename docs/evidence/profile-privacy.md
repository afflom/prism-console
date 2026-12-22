# J-31 profile privacy

Run from build/dispatch-model after the contributor install, using a local Chromium executable.

```sh
node bootstrap/profile-privacy.mjs
CHROMIUM=/usr/bin/chromium node tests/profile-privacy.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/profile-privacy.json
```

[Redacted results](profile-privacy.json) record the rebuilt bundle digest, Chromium version, field names and discovery statuses. The test uses separate browser contexts, two disposable enrollments and a local ledger fixture. It submits both changes through onboarding, verifies both Ed25519 signatures against the prepared bytes and checks decoded ledger payloads for the private bio and contact.

| Signed visibility | Owner | Unrelated member | Anonymous |
| --- | --- | --- | --- |
| Everyone | Bio and sealed contact | Public bio, no contact or envelope | Same as member |
| Private | Sealed bio and contact | Denied | Denied |

The reader opens the profile URI through Home. A denied read renders ResolutionError. Browser fetch, kernel GraphQL over MCP and direct resolve_resource agree on every projection. Only the unlocked owner's editor opens the envelope. The test clears both web storage areas, retains the non-exportable identity in IndexedDB, recompiles the kernel and recovers the private fields. A 503 on the next mutation leaves the ledger count unchanged. The editor restores the signed values immediately and again on a cold read.

The profile policy only grants public access for everyone. Restricted audiences without a verified relationship remain owner-only. The envelope binds account identity and visibility. Recovery requires the same custody key. Visibility changes affect subsequent resolution and cannot retract earlier public ledger entries. No publisher account or production ledger was used.
