# Stream replies across concurrent refusals and issuance

Both engines produced SHA-256
`b3ab72e8efc4c62b0678d777d4611393bd34ec3fc6c6a049056a37a66d0bcbde`,
8,166,907 bytes with 221,700 available before attaching evidence.
The parent is the shared enrollment build
`5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2`,
which is unchanged and was reproduced first. Runtime admission is
still open.

It corrects the [three cases](https://github.com/afflom/prism-console/pull/8#issuecomment-8012078225)
in which a pending stream lost its own reply without an error.

| Case | Parent | This build |
| --- | --- | --- |
| Two streams are both refused with 401, in either order | The second is dropped | Both are kept |
| Another page request is refused first, then the stream | Dropped | Kept |
| The request starts unsigned and the certificate arrives | Dropped | Kept |

`checkStream` compared the unissued flag before and after the request
and only excused the request that changed it. Now each request may use
its public retry after its own 401. A request that started unsigned
stays valid when the key is issued, because its reply is public. The
new model value `stream.identity.allowIssuanceAfterPublicStart` in
[stream-issuance.json](../../build/dispatch-model/models/stream-issuance.json)
controls the second rule. `allowPublicRetry` still controls the first.

A signed reply is still dropped when another request has marked the
key unissued. A lock, an unlock, or a change of account, key or
credential still ends every pending request, including one in a
permitted retry. A 401 that arrives after such a change sends no retry.

From build/dispatch-model with the reviewed reader-signing.json, build
only the missing fixtures. Each build uses a new file. The compiler check
takes about two minutes and 4 GB for each rule, so `--compiler 0/3` runs
one part of it.

```sh
node bootstrap/measured-operands.mjs --shared-enrollment
node bootstrap/measured-operands.mjs --stream-issuance
node bootstrap/measured-operands.mjs --enrollment
node bootstrap/measured-operands.mjs --combined-enrollment
node bootstrap/measured-operands.mjs --stream-session
node tests/stream-issuance.mjs --compiler
node tests/stream-session.mjs --stream-issuance
node tests/stream-retry.mjs --stream-issuance
node tests/stream-schedules.mjs --stream-issuance
node tests/drawer-policy.mjs --stream-issuance
node tests/browsing.mjs 8000 build/shared-enrollment.json build/stream-issuance.json
node tests/installed-intents.mjs --stream-issuance
node --expose-gc tests/stage.mjs --bundle build/stream-issuance.json
```

The new test runs 28 cases on the parent and this build with the
installed `gql`, `gqlFull`, `mcpCall`, stream and drawer functions. The
parent reproduces every loss. Turning off either model value brings its
loss back. Both compiler engines and the verifier refused all seven
altered rule sets. All 1,536 stream schedules passed and eight
alterations were detected. The 8,000 browsing sessions matched the
parent. The installed page had 163 listeners and 33 row controls, with
95 omissions rejected and 315 faults attributed. Both engines passed 17
chunks and 86 checks.

Relative to the parent, the page changes only `browse` and
`subscribeSource`. The source changes only the new model value, its
compiler guard and the library digest. The worker is byte for byte the
same.

## Reviews

The author of this change did not review it. `checkStream`
and `subscribeSource` stay open for an independent check. The inventory
is 702 reviewed and 113 open. That includes the 32 sites whose reviews
are bound to the shared enrollment image alone. Their code is unchanged
here, but they must be replayed before they carry forward.

The installation, receiver and enrollment flow have not been run on
this image. It is for review only.

## Independent dispatch and retry review

With both pinned images restored, also run

```sh
node tests/stream-triples.mjs
node tests/stream-issuance.mjs
CHROMIUM=/usr/bin/chromium node tests/installed-intents.mjs --stream-issuance
```

The builds reproduced b3ab72e8 on both engines. Three concurrent
requests reproduced the loss in every one of six parent refusal
orders. The corrected image retained the exact URI and title for every
reply in all 36 refusal and retry orders. Twelve more orders checked
first issuance and lock. Each refused request used its own unsigned
retry. The test checked events and pending state after completion.

The 28 existing cases, 1,536 schedules, drawer checks, 8,000 browsing
comparisons, intercepted browser intents and both staging runs passed.
Independent review covers checkStream and subscribeSource under the
exact identity policy. The remaining 33 reviews from the shared image
also retained their digests and owners. All 70 digest and placement
substitutions failed. At this revision 737 callbacks are reviewed and
78 remain open. The server responses were controlled locally.
