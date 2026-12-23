# Full-size queue readback

Run from build/dispatch-model with the 5b42b15d input built as described in
[head coverage](head-coverage.md). Set REVIEW to the absolute path of
build/dispatch-model/verifier/stable-release.mjs from #38 at 9037e80.

```sh
node --max-old-space-size=2450 bootstrap/compact-inventory.mjs --out build/compact-hardened.json
node --expose-gc tests/stage.mjs --bundle build/compact-hardened.json
node --max-old-space-size=2950 tests/staging-inventory.mjs --bundle build/compact-hardened.json --compact-review "$REVIEW" --evidence build/compact-queue-report.json
```

The installed 2e5b9684 service stages the distinct b01e5cd9 candidate from
the #8 inventory regression. This is an offline admission fixture with
synthetic evidence, disposable keys and isolated ledgers. The kernel head
binds the Wasm byte count and blob tag independently checked by #38.

The signed proposal commits to the inventory document through its staged
receipt. The document carries the ordered UUIDs and full inventory SHA-256.
The service retrieves all records, reconstructs their metadata from the
ledger and checks the inline references against the reconstructed list.
It checks the head and bundle, asset order, chunk ordinals and contents
before requesting the canonical inventory hash. A matching digest permits
the original signed request to proceed. The expanded commitment supplies
the pinned map for the same request's bounded head checks.

The test reads releaseProposals after submission, compares the inline
records and release commitment and retrieves the signed candidate from the
ledger by the returned UUID. The independent verifier checks the candidate
and inventory before voting. A separate prism_verify_countersign_closure
request must resolve the full record count. Submission must write exactly
one candidate, without changing the active revision. The oversized inline
control stays in place, as do the small complete control and resumable
upload. This test does not vote, sign a promotion or activate a release.

## Observations

The [4e84543 run](compact-queue-report.json) passed all 13 cases and
resumption on native and portable engines. The later aef43bc change
separates the oversized bad-operation test from the legacy control.
The service and queue checks are identical across these two commits.

| Measurement | Native and portable |
| --- | --- |
| Bundle chunks | 221 |
| Total signed inventory records including head | 398 |
| Additional inventory document receipts | 1 |
| Document bytes | 33,356 |
| Inline references | 12 |
| Signed payload bytes | 15,482 |
| Envelope bytes | 20,879 |
| Queue state | ready_to_sign |
| Verified closure count | 398 |
| Candidate writes | 1 |
| Active revision changed | No |

Both independent inventory digests were
`db090e47bd3af75ad13c666da0f3f6ffcdbc19aa7196b0998dac633066629e78`.
The installed image passed 86 staging checks on each engine. Approval and
production release are outside this fixture.

## Signed refusal controls

Repeat the service test with the fault cases enabled at d6f35b7.

```sh
node --max-old-space-size=2950 tests/staging-inventory.mjs --bundle build/compact-hardened.json --queue-faults --compact-review "$REVIEW" --evidence build/compact-faults.json
```

The first four requests use independently rebuilt documents with a missing
last record, repeated record, exchanged final pair or a valid UI receipt
from an older distribution. Each document commits to its own altered list.
The fifth keeps the correct list but changes the inventory digest. All
five use fresh signed index receipts. The sixth keeps the correct signed
document but changes an inline predicate hash.

The test snapshots the staged ledger entries, active state and write count
after staging each input and before submitting it. It compares them again
after each rejection, then submits the valid control to the same receiver.

The [signed refusal report](compact-faults.json) records 19 cases and
resumption per engine. Both engines refused all six mutations with
`INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`, zero additional writes and unchanged
staged entries and active revision. The valid proposal then reached
`ready_to_sign` on each. The only changes in the original 13 results
are the oversize case name and its explicit PAYLOAD_EXCEEDS_85KB_CAP
classification. The same 85 KB refusal appeared in both runs.
