# Ledger routing after the effect policy edit

The earlier transform only recognized a literal 15 second timeout. On the
combined images it now preserves the timeout read from the policy and the
existing retry loop. The transform requires one unambiguous fetch site.
Public Rekor requests go to the bound workspace ledger. Redirects on
other requests are refused. Existing inputs keep their original pins.

Use the images from #8 at 41b4555 and the
[signing model](https://github.com/afflom/prism-console/commit/957188922f9a7a7fbd62ab78eebe2840fb1af567).
Apply the machine callback reduction after the policy or signing edit
for the two machine variants. From build/dispatch-model, with the input
files named as below, run

```sh
for name in clock-effects clock-machine signing-combined signing-machine
do
  node bootstrap/testnet-ledger.mjs "--$name" "build/$name.json"
  node tests/testnet-ledger.mjs "--$name"
done
```

| Input | Isolated output | Bytes | Evidence |
| --- | --- | ---: | --- |
| dd2c1fdb | c49d6232 | 8,347,976 | [Clock and policy](publisher-clock-effects-ledger.json) |
| dff33217 | 5f722fbf | 8,349,263 | [Machine callbacks](publisher-clock-machine-ledger.json) |
| 59bc5508 | c611de81 | 8,356,839 | [Signing model](publisher-signing-combined-ledger.json) |
| 38e45931 | 5fc40cc7 | 8,358,126 | [Signing and machine callbacks](publisher-signing-machine-ledger.json) |

The [full input and output digests](../../build/dispatch-model/verifier/effect-ledgers.mjs)
bind the CLI options. For each image the native engine sealed two distinct
drafts with the same ID in different SQLite ledgers. The portable engine
reopened each and retrieved only the expected record. Six negative cases
covered missing, crossed, disconnected, inconsistent and redirecting
bindings plus disconnection after a successful probe. Each run observed
zero public workspace calls. All four remain isolated tests.

### Measured account profile

Use the measured-profile.json from #8 at 821bd6a or its byte-identical
single-branch build. From build/dispatch-model run

```sh
node bootstrap/testnet-ledger.mjs --measured-profile "$RUNTIME/build/measured-profile.json"
node tests/testnet-ledger.mjs --measured-profile
```

The [two-ledger control](publisher-measured-profile-ledger.json) converted
38ac0953 to 099bb725. It used 8,363,667 bytes, leaving 24,940 below the
limit. Both engines checked isolation and a cold reopen, with six refusals
and no public workspace calls. The extra storage binding consumes 6,332
bytes. Use the unconverted image for the original size measurement.
