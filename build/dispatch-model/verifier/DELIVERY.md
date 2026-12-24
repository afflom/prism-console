# Continuous delivery in Prism

Maintainers sign changes to defined features, requirements, authority or admission policy.
A scoped operator may ship an implementation patch under existing delegation after independent
admission. Keep machine attribution and signed receipts. A branch, a version bump and a shared
account are insufficient proof. The candidate must never choose the rules that judge it.

## Current check

The contributor build runs `node tests/testnet-verdict.mjs` after building the pinned image.
It exercises `delivery-policy.json` via Prism's native and portable rule evaluators with the
verified operation witness plus synthetic differences and controller observations. The scenarios
compare declared contracts, protected services and release stamps. They test the routing policy.
They do **not** classify the branch, prove unchanged behavior across the application, grant a role
or authorize a deployment. No production access is needed.

## Publisher integration

1. Read the signed feature definitions and admission rules from the current parent. Build and
   independently reproduce the proposed model, emitted assets and operation set. Bind evidence to
   their digests, parent, rule revision, verifier identity, delegation and expiry. Reject stale
   or incomplete evidence. Recheck on promotion with a conditional head update.
2. Compare the public contract and test observed behavior, including permissions, defaults,
   journeys, accessibility and service objectives. Unknown impact stays on hold. Route changed
   requirements to maintainers for classification and signature even if labeled PATCH.
   No signature overrides a failed admission check.
3. For an unchanged contract, require a distinct verifier and an active scoped operator.
   Preserve publisher restrictions on kernel installation, policy edits and role grants.
   Reject out-of-scope operations. Never treat identity supplied by the patch as verified.
4. Stage a bounded rollout, record health against the signed objectives, stop on missing signals
   and revert to the previous admitted revision on regression. Record the outcome and add a
   failing probe for every escaped defect. Test new rules under the previous trusted rules.

Keep publisher control operations separate from session traffic. Partition high-volume work
by tenant and session. Check revocation at privileged actions. Measure load, isolation and
recovery before expanding rollout.
