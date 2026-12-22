# MJ-38 private flow recovery

[Redacted observations](flow-resume.json) cover the contributor child, Chromium and a local transparency ledger fixture. The installed Prism worker executes each flow transition using the sealed revision. The Node agent in [flow-resume.mjs](../../build/dispatch-model/src/flow-resume.mjs) keeps an encrypted checkpoint and an encrypted recipient inbox in a persistent SQLite file. The checkpoint lookup uses the immutable revision reference and run ID. An update succeeds only if the observed head still matches.

The browser and MCP submitted the same createFlowRun mutation and received identical typed results, including the checkpoint and both queued steps. Direct GraphQL and MCP also agreed on workspace version, revision, maintainer and guest roles, the enrolled member's account and anonymous refusal. The console uses execute_graphql for account lookup. For a directory-only agent without an enrolled account the console and MCP return the same account lookup, while direct /graphql returns 401. The regression records this transport difference explicitly.

## Recovery sequence

1. Save the two-credit policy as a private revision and start two dependent steps. Chromium dispatches only the first step. Its accepted effect is a single encrypted delivery.
2. Terminate the worker, wait over three seconds, then open a new worker from the original distribution and SQLite file. The ledger service remains available. The caller passes no old flow object. Check the entire returned state against the former worker's response.
3. Retry delivery from MCP. The receipt matches and the inbox still has one row. A changed payload with the same key fails. Reject another authenticated principal even with the same draft key, a changed ciphertext and the obsolete head.
4. Confirm the first step with a fixture causal witness and dispatch the dependent step from Chromium. Both have exactly one attempt. A stale delivery after confirmation also fails.

The exactly-once guarantee covers the transactional inbox insert. An external service would need its own durable idempotency handling. Recovery requires the agent's database, draft key and access to the saved revision. The exercise uses no production account.

## Reproduce

Run the contributor build, then run the following from build/dispatch-model with Node 24 and Chromium.

```sh
CHROMIUM=/usr/bin/chromium node tests/flow-resume.mjs
```

Use `--graphql-only` for the shorter transport check. No credentials, message bodies or raw private references appear in the report.
