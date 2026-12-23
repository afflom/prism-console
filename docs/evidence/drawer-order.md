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
