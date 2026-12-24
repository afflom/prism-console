# Browser navigation, launch and event ordering

This optional image combines [stream collection](stream-collection.md) with
the [namespace refresh](namespace-refresh.md) and the stage model. Its digest
is `a5a8da0ef350708561adf847dd2cca285088e5ce4d1181b9a34de08fd208a364`.
It occupies 8,353,079 bytes with 35,528 left before evidence. It still has
the b0a69a79 limitations for an already populated drawer and a failed newer
refresh. Keep it as a comparison input.

A launch shares the URI reader's request identity. The model places checks
after key acquisition, execution and receipt fetch. A late receipt must not
clear or replace a newer app. The current receipt still has to verify before
rendering. The event flow checks the navigation, app object and most recent
event before applying state, logging, rendering and recording an observation.
A reset selects its explicit state even when that state is zero.

## Reproduce

From build/dispatch-model, build the namespace-refresh and stream-collection
parents and retain the baseline images used by the overlap and drawer tests.

```sh
node --max-old-space-size=2850 bootstrap/measured-operands.mjs --stage-commit
node --expose-gc --max-old-space-size=2600 tests/stage.mjs --bundle build/stage-commit.json
node tests/stage-commit.mjs
node --max-old-space-size=2700 tests/stage-commit.mjs --compiler
node tests/namespace-refresh.mjs --stage-commit
node tests/browsing.mjs 8000 build/stream-collection.json build/stage-commit.json
export CHROMIUM=/usr/bin/chromium
node tests/browsing-overlap.mjs --stage-commit
node tests/drawer-collection.mjs --stage-commit
node tests/installed-intents.mjs --stage-commit
```

Both engines reproduced the image and passed 15 script chunks and 86
admission controls each. Each refused four changes to the flow and state
rules. The same changes altered the expected results in an in-memory replay.
Two changed declarations were rejected. Six stale receipt cases covered
success, rejection and transport failure on the same and different addresses.
Tests also crossed navigation and launch in both directions, checked a
current invalid receipt and exercised overlapping events and resets.

The 8,000 sequential cases matched the stream parent, including 1,486 launches
and 343 event operations. Chromium preserved all 15 navigation results on
each corrected image. The combined image passed 3,000 drawer cases and six
overlap checks. Both images matched 163 listeners and 33 row controls, refused
95 declaration omissions and attributed 315 intent faults each.

At 791da66 plus this step, all 528 prior site approvals match the stream
parent. Four new callback sites bring the open count from 348 to 352.
This replay grants no new approval or release evidence.
