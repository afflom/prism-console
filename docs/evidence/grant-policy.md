# Grant sessions on the shared worker

From build/dispatch-model, restore the shared worker 5c182ab6 and run

```sh
node bootstrap/measured-operands.mjs --grant-policy
node tests/stage.mjs --bundle build/grant-policy.json
node tests/issuer-pages.mjs --grant-policy 12000
node tests/issuer-pages.mjs --grant-policy --rules
node tests/grant-policy.mjs
node tests/grant-policy.mjs --compiler
```

Both engines produced
`05dc63908db6b320234c700c4ea0a74e06cb1955ba9e86293ccb5fcf3ef0b807`,
8,169,455 bytes with 219,152 available. The browser is unchanged.
Each engine passed 17 script chunks and 86 checks.

The new rules live in runtime.issuer.grants.session. Only the grants
digest changes in the issuer guard. Discovery stays last for origin
rebinding. The grant processor still enforces bearer and signature
grammar, canonical base64url, fatal UTF-8 decoding, active status,
scope checks and the existing request limits. The publisher binding,
transaction boundary and order of writes are unchanged.

All 12,000 request outcomes matched the parent including modified
request bodies, scope calls and storage effects. Issuance and missing
storage are exercised separately. Each of the 27 new policy values
changes an observation. A transaction with 40 expired sessions removed
32 on creation. Failed rotation rolled back after the new value had
been written to the draft. Successful rotation cleared the remainder
and preserved the original index. Read-only presentation and rejected
replay wrote nothing.

At d37d764 all 726 prior approvals carry over, including the exact
client-secret predicate. The 89 open callbacks still include these
four under ISSUER pending independent review.

| Callback | SHA-256 |
| --- | --- |
| transactGrant | `1179bc7fe340ada9cd76c45df1382bb87af7e66b59bc9ee15653ebce0ea9fe9e` |
| transaction in transactGrant | `c0a816f192d8d4862ae3b8bd87d6c2dace0071e28e5a7fa5ec024212d4a08ce4` |
| openGrant | `da29f510b503889276bc8b017874b5b689b7de148d2739b80708d01ca2b9ea45` |
| denied in openGrant | `25de3366fec520f5c3795005bad4471b7c55fd5338ee37b4811efe0672a9faeb` |

## Version selection with grant sessions

[Independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-8012385463)
covers checkVersion, parse and graphTarget under releaseReview. The
outer decision and the staging checks remain open. On a22463b2 this
gives 707 reviewed and 107 open at this revision.

```sh
node bootstrap/measured-operands.mjs --grant-version
node tests/stage.mjs --bundle build/grant-version.json
node tests/graph-version.mjs --grant-version
node tests/graph-version.mjs --grant-version --compiler
```

Building on 05dc6390 yielded
`7514e4cb0fbcd4ab3abc55641dd8d5fa66d76f23d242d5427fe633be4cdfe8ff`
on both engines, 8,170,799 bytes with 217,808 available. The worker is
unchanged. Both engines passed 17 chunks and 86 checks. All 12,013
version comparisons matched. Kernel targets stayed explicit on SCM and
MCP. Six digest and owner substitutions failed on each variant. Here
729 callbacks are reviewed and 86 remain open.

## Independent grant review

[Review 8012555957](https://github.com/afflom/prism-console/pull/8#issuecomment-8012555957)
interrupted four creation and four rotation operations separately.
Committed state survived each interruption. One of twelve serialized
rotation attempts succeeded. Presentation remained read-only. The
review also exercised wrong publisher, missing storage, inactive grant,
wrong target and denied permission.

The four callback digests above now require their exact owners.
Eight wrong digest or owner substitutions failed on 05dc6390. Its
inventory moved to 730 reviewed and 85 open. On 7514e4cb the same
bindings leave 733 reviewed and 82 open. The client-secret predicate
keeps its earlier review.

## Default issuer UI integration diagnostic

All seven grant and four version compiler substitutions above returned
the expected refusal on both engines. To check the default forms on
the [operation parent](operation-review.md), run

```sh
node bootstrap/measured-operands.mjs --grant-ui
node tests/stage.mjs --bundle build/grant-ui.json
node tests/issuer-ui.mjs --grant-ui
CHROMIUM=/usr/bin/chromium node tests/issuer-browser-review.mjs --grant-ui
node tests/issuer-ui.mjs --grant-ui --compiler
```

The integrated image
`5f626c4cd653be5a5c01ea8e9032e3e433224e3485f15c979753ba5e3c3d1f8b`
uses 8,181,848 bytes with 206,759 available. Both engines agreed on the
bytes, 17 chunks and 86 checks. Five altered UI helpers failed. Chromium
passed missing custody, duplicate key, denial and signed approval on both
pages with intercepted requests. The changed sign helper loses its
previous review, leaving 732 reviewed and 83 open here. This diagnostic
preserves the [known field substitution defect](issuer-ui.md#independent-chromium-check-on-14b40ff4).
The fake DOM does not prove that changed controls work in Chromium.
Use this image for comparison only.
