# Combined effect policy, profile visibility and clock

Use the editable clock input from [edge calls](edge-calls.md). Set JOURNEYS to
the absolute build/dispatch-model directory of #27 at 5f620e8. The profile
transform used here is the one introduced at 8e282ba. From build/dispatch-model run

```sh
node tests/edge-effect-policy.mjs --compose-check
node --expose-gc tests/edge-effect-policy.mjs --journeys "$JOURNEYS" --out build/clock-effects-report.json
node tests/clock-effects-review.mjs
node --expose-gc tests/stage.mjs --bundle build/clock-effects.json
```

Both engines built the same 8,341,644 bytes. The independent reader pins
the whole image dd2c1fdb and kernel 29bc52fd. The kernel changes because
the compiler layout includes the rule digest. The inline policy fields
from 4951a85 leave the compiler at eight bindings. The eighth check
combines the release and policy predicates, so both violations report
`INVALID_RELEASE_SELECTION` in this image. The standalone policy still
reports `INVALID_EDGE_EFFECT_POLICY`.

The reader rejected nine substitutions, including removal of either
predicate, removing the emitted policy declaration,
and changing the source field. Staging passed 86 checks per engine.
The callback inventory has 672 application callbacks across 22 groups
and 166 generic callbacks. No adapter approvals carried over from cda5d650.
This is an intermediate offline image. Publisher acceptance remains open.

Run `node tests/call-site-comparison.mjs --clock-effects` to compare
[35 adapter sites](clock-effects-sites.json). The full enclosing functions
match the reviewed clock image, even where offsets moved. The comparison
asserts that the sites have no approval on this new image.

The [full execution review](clock-effects-report.json) exercised all ten
operations with each policy. The default used two attempts, a 15 second
timeout and three seconds of caching. Editing the policy produced
`0afe28a72eceba398592a68c52cb2e9173217ab13c84328806b247bfafd8446a`
on both engines and changed observed behavior to three attempts, 25 seconds
and seven seconds respectively. Both engines refused all 14 malformed
policies. The report's scope label was corrected after the run to identify
the combined input. The execution data is unchanged.
