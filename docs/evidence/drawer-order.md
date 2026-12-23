# Personal display ownership and successful reads

The optional child of [namespace refresh](namespace-refresh.md) is
`abf14aef22e6eaf77db281fe3ffb5e394ec03ab35bd0d7197e20baa97e140832`.
Both engines produced 8,351,837 bytes with 36,770 left before evidence
and passed 15 script chunks and 86 admission checks each.

The release page and drawer record the signer and the public key before
waiting. Switching owners clears the old page list and status and removes
personal rows from the drawer. System entries survive. Reloading the same
public key for the same subject preserves the current rows. When no key
identifier is available, only the same custody object qualifies.

Requests are numbered at start. A successful merge prevents an older reply
from replacing it. A failed read cannot prevent a still-valid earlier answer
from reaching the drawer. A newer page request separately owns the page
list and status. The model also supplies an empty string for an untitled
app whose address ends in a slash, so search and card rendering receive text.

From build/dispatch-model, retain the parent images and run

```sh
node --max-old-space-size=2850 bootstrap/measured-operands.mjs --drawer-order
node --expose-gc --max-old-space-size=2600 tests/stage.mjs --bundle build/drawer-order.json
node tests/drawer-order.mjs
node --max-old-space-size=2700 tests/drawer-order.mjs --compiler
node tests/browsing.mjs 8000 build/namespace-refresh.json build/drawer-order.json
export CHROMIUM=/usr/bin/chromium
node tests/drawer-collection.mjs --drawer-order
node tests/browsing-overlap.mjs --drawer-order
node tests/installed-intents.mjs --drawer-order
```

The populated case uses the emitted custody loader, page refresh, drawer
opening and sync functions with synthetic vault, display and transport.
It starts with a system entry and a personal app, reloads the same owner,
then switches owners and inspects every redraw before either key resolves.
Both new reads fail and a retry succeeds. The old image retained the prior
account's display through the failure. The child kept only the system row
until retry and left the old page list and status empty.

8,000 sequential cases matched. Chromium passed 3,000 drawer sessions,
six overlap controls and 15 navigation schedules. All 163 listener bindings
and 33 row controls matched. The contract check refused 95 omissions and
the page attributed all 315 injected faults.

The verifier refused mutations of the four drawer declarations and three
model fields. At 73a6454 plus this change, all 528 approvals matched and the
new owner check increased open callbacks from 348 to 349. Independent review
and a fresh publisher measurement are still required.

## Together with stream and stage ordering

The three drawer model edits failed on both compilers on abf14aef. An
[independent replay](https://github.com/afflom/prism-console/pull/8#issuecomment-8004991282)
reported no wrong results across 20,000 randomized schedules and 141,072
steps. A [second reviewer](https://github.com/afflom/prism-console/pull/8#issuecomment-8005034765)
confirmed the populated switch and retry cases.

The same projection on [stage-commit](stage-commit.md) produces
`8360bb8d0003a6077bcfe30b6b2901c479fe3194561f430f45f1e06cec25f4cc`,
8,354,799 bytes with 33,808 left before evidence. The release page has the
same guarded refresh as abf14aef. All top-level browser declarations outside
the browsing model and the two stream and two stage functions match abf14aef,
as does the worker.

```sh
node --max-old-space-size=2850 bootstrap/measured-operands.mjs --browser-order
node --expose-gc --max-old-space-size=2600 tests/stage.mjs --bundle build/browser-order.json
node tests/browsing.mjs 8000 build/drawer-order.json build/browser-order.json
export CHROMIUM=/usr/bin/chromium
for suite in drawer-order stream-collection stage-commit browsing-overlap drawer-collection installed-intents
do
  node "tests/$suite.mjs" --browser-order
done
for suite in drawer-order stream-collection stage-commit
do
  node --max-old-space-size=2700 "tests/$suite.mjs" --browser-order --compiler
done
```

Both engines reproduced the same bytes, passed 15 chunks and 86 admission
controls and refused all 11 model edits each. The 8,000 sequential cases
matched. Drawer ownership, five subscription races, overlapping launch and
event checks, 15 navigation schedules, 3,000 drawer cases and the installed
intent checks passed. At 4704dfa plus this integration the 528 prior approvals
are unchanged and 353 callbacks remain open. Lock still needs a refresh to
clear previously displayed rows. This build is for comparison only.
