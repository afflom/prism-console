# No unknown fields in the identity rules

`compiler.workspaceCheck` accepted a field that an identity rule does not define, such as
`{"domain":…,"input":…,"digest":…,"extra":1}`. The gap is as old as the first published
workspace (`133c7da7`). [identity-fields.mjs](../../build/dispatch-model/bootstrap/identity-fields.mjs)
closes it: a rule must have exactly three fields. The checks before it already require
`domain`, `input` and `digest`, so no other field can pass. The reply is `INVALID_IDENTITY_RULE`.

| Image | SHA-256 | Bytes |
|---|---|---|
| Before, `--ownership-wide` | `823780b8…` | 8,341,887 |
| After, `--identity-fields` | `95154a62…` | 8,342,210 |

The [test](../../build/dispatch-model/tests/identity-fields.mjs) wrote this
[report](identity-fields.json):

- 51 cases with an unknown field are refused, in each of the seven rules, with seven kinds of
  name and value. The compiler before the change accepts one.
- 127 rules that were already broken are refused for the same reason as before.
- Two valid workspaces build the same bytes in both.
- One service changed, with its layout digest. The console, the edge translator and the tool
  manifest did not.
- The test passes on both engines. So do the rebuild, 86 staging checks, the 37 + 26 ownership
  checks from #31 at `a945f6c5`, and #30's journey on a private copy (`5891c395…`).

```sh
node --max-old-space-size=2400 bootstrap/measured-profile.mjs build/signing-machine.json build/identity-fields.json --identity-fields
node --max-old-space-size=2300 tests/identity-fields.mjs
node --max-old-space-size=2300 tests/identity-fields.mjs --portable
```

`1b420669` and `823780b8` still reproduce. No approval carries over to this image.
