# Recovery policy on the shared forms build

From 77801a81, build and exercise the fallback page locally.

```sh
node bootstrap/measured-operands.mjs --recovery-policy
node tests/stage.mjs --bundle build/recovery-policy.json
node tests/recovery-policy.mjs
node tests/recovery-policy.mjs --compiler
node tests/worker-dispatch-review.mjs 4000 --page --image=recovery-policy
node tests/recovery-browser.mjs --recovery-policy
```

Both engines emitted c915ebacf6317e0239b60f7ce122afbd78adcc2a483c5b5e68b88f68dbc3bc69
(8,204,938 bytes, 183,669 free). Each staged 17 chunks and passed 86 checks.
The controller stayed identical. The only changed callback was
renderBootstrapAnchorHtml d262d6b5. It remains open for independent review.
The other 762 approvals survived. The verifier refused five policy edits,
a weakened compiler guard, a substituted display and a changed renderer.

The model selects the publisher or recovery view, package fields and submission
order, custody location and authorization requirements, statement encoding
and algorithms, and ledger request and response settings. The origin still
comes from the release ledger. The compiler checks the entire recovery object
alongside the existing publisher view type.

The 4,000 entry cases had no findings. Eleven invalid inputs stopped before
any signature or post. The suite checked Unicode statements, the existing-entry
response, ordering and a failed submission. Chromium verified a disposable
signature and both hashes and refused an unlisted key and altered chunk.
All ledger requests were intercepted.
