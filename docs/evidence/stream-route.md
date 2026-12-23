# Stream address and transport selection

This separate child of [combined-browser](combined-browser.md) reads
[the route table](../../build/dispatch-model/models/stream-route.json)
in order. The table selects trimming and empty input handling. It tries
the file mapping first, then a query matching the configured scheme.
The query variable, field, missing record and query text all come from
the model. A matched transport failure still reaches the caller.

From build/dispatch-model with combined-browser.json built, run

```sh
node bootstrap/measured-operands.mjs --stream-route
node --expose-gc tests/stage.mjs --bundle build/stream-route.json
node tests/browsing.mjs 8000 build/combined-browser.json build/stream-route.json
node tests/stream-schedules.mjs --stream-route
node tests/stream-route.mjs --compiler
```

SHA-256 is `0a2cbf79017140c20287be59ebb82cb0d0b8bc676b2371898aa8ae7e2a38c193`
at 7,997,627 bytes. The worker is byte-identical. Apart from the browsing
model and subscription function, every top-level controller statement
matches the parent. The tests substitute the previous consumer, change a
function byte, change route precedence and exercise an alternate prefix,
variable name and missing-record policy in isolation. The tests compare
the existing reviews and grant no new approvals.
