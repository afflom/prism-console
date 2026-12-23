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

## Composition with browser measurements

Apply the same edit to [b758f28b](browser-probes.md) with these commands.

```sh
node --max-old-space-size=2700 bootstrap/measured-operands.mjs --combined-account-views
node tests/account-control.mjs --combined-account-views
node tests/browser-probes.mjs 12000 build/combined-response.json build/combined-account-views.json
node tests/composed-review.mjs --combined-account-views
node tests/account-views.mjs --combined-account-views
node tests/account-views.mjs --combined-account-views --portable
node tests/compiler-service-browser.mjs --direct --successor=build/combined-account-views.json \
  --image-pin=5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8 \
  --edge-pin=7067f588e3101be0012ecdecb98e9d236acad61a59c8bb89fb1edcdfa32ed229
```

Native and portable rebuilds produced the same 8,309,021 bytes, leaving
79,586 bytes before evidence. The 8,000 account comparisons matched.
All 28 display substitutions were detected. The profile test also checks
each valid initials length with an image and without one.
[Chromium recorded 42 direct requests](authority-runtime/review-5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8-fields.json),
including the bootstrap title and profile initials. The capture stops
before compilation.

The browser probe comparison found zero differences in 12,000 sessions.
Of 363 top-level browser declarations, only the account model and five
functions changed. The edge worker matched byte for byte. Composed review
compared every existing callback approval with b758f28b and excluded all
14 changed callbacks. It verified 199 browser and 70 worker sites and
refused the same number of relocated sites. The inventory retains 442
generic callbacks and 533 application callbacks in 15 nonempty groups.
Run `CHROMIUM=/usr/bin/chromium node tests/queue-controls-review.mjs`
for the separate paging and selection check. It compared emitted queue
code and inputs and stopped at a recorder before any signature.

## Independent Chromium display review

Run `CHROMIUM=/usr/bin/chromium node tests/account-display-review.mjs` from
build/dispatch-model with the two builds above and their exact parents.
The test inspects the emitted controller, source models and HTML. It
compares all 59 callback names, kinds and digests for each pair. The same
14 positions change in both pairs. They belong to five functions.

| Function | Changed callbacks | Browser observation |
|---|---:|---|
| setOnboardingStep | 1 | First and last limits, selected tabs, current step and visible panels agree |
| renderOnboardingWizard | 1 | The normalized handle fills an empty field and leaves a user's draft intact |
| renderProfileFields | 3 | The organization and contact lists match. Changing the initials length from two to one, three or four changes only the observed initials |
| handleAvatarFile | 3 | A rectangular sample with transparent margins produces a centered 160 × 160 WebP. The recorder observes save, render and the modeled notification in order |
| renderAccountView | 6 | Locking removes the active key label. Provider, unverified contact, linked identity and assistant rows match the prior controller |

The test uses in-memory identities and a generated sample file. Chromium
executes the selected emitted functions with the page's actual controls.
Row actions, persistence, notifications and progress updates are replaced
by local handlers. The initials changes exercise rendering in memory.
The compiler tests above cover authoring and invalid inputs. These
observations do not establish identity, grant authority or exercise
persistence. All 14 stay in the application inventory for this review.
