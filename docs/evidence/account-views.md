# Account display and graphical initials

This step takes the [combined platform image](compiler-parts.md) and
moves the account display settings to runtime.accountControl v3.
The default profile preview still shows two initials. In the workspace
editor choose **Profile initials (1–4 characters)** and submit a number
in that range. The profile preview uses that many characters from the
display name when the user has no avatar. The separate photo size
field retains its 96–320 range.

The [display model](../../build/dispatch-model/models/account-views.json)
names the setup controls, profile and account rows, avatar and initials
targets, notification channel and assistant detail fields. The compiler
normalizes both editable numbers only after checking their bounds and
checks the remaining model against its reviewed digest. The independent
verifier pins the full callback inventory for each version. Older account
controllers retain their original checks.

## Replay from build/dispatch-model

Start with build/combined-live.json and use Chromium for the last step.

```sh
node --max-old-space-size=2700 bootstrap/measured-operands.mjs --account-views
node tests/account-control.mjs --account-views
node --max-old-space-size=2700 tests/account-views.mjs
node --max-old-space-size=2700 tests/account-views.mjs --portable
node tests/compiler-service-browser.mjs --direct --successor=build/account-views.json \
  --image-pin=9657d6bb650d4e4c2d146d3eeb9618987a1699fbd9a6fa45b8863b597c9f9b9f \
  --edge-pin=ade850cb4d781e36fffa9df6ec4d7fe5472a3805144fd3c382939ae8b7c2d94b
```

Both engines reproduced 8,300,182 bytes, leaving 88,425 bytes before
evidence. The worker remained byte-identical. The default controller
matched the previous image across 8,000 account cases. Each of the
28 new model values changed an observed outcome when substituted.
Both engines accepted initials lengths 1, 3 and 4, refused five invalid
edits and rejected six altered models. The inventory verifier refused
all 59 callback substitutions. The
[Chromium observations](authority-runtime/review-9657d6bb650d4e4c2d146d3eeb9618987a1699fbd9a6fa45b8863b597c9f9b9f-fields.json)
include 41 direct edits and the new setProfileInitials request with
text 3.

Fourteen callback bodies changed in the delegationResults group. Their
positions and digests are listed in verifier/account-control.mjs for
independent review. No new generic classifications are granted here.
The account actions, credential and delegation decisions still need
review. This development image carries no positive declaration.
