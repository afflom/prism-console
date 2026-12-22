# Connect the publisher directory and OAuth grant store to hosted workers

Make identity and authorization survive a cold worker and a different worker. Supply the private publisher directory and transactional grant storage through the deployment environment.

## Acceptance scenarios

- Bind PRISM_DIRECTORY and PRISM_OPENID to the intended publisher Testnet. Confirm issuer, subject, key status, roles and revocation across workers.
- Exercise consent, PKCE, one-time code redemption, concurrent refresh, expiry and revocation with an actual MCP client.
- Reject absent, malformed or spoofed bindings. Inspect the public models, logs and bundle for accidental exposure of credentials.

## Evidence for review

Provide redacted deployment binding identifiers, client and worker observations, and denial results. Keep directory contents and credentials private.

## Starting points

- [src/directory.js](../../build/dispatch-model/src/directory.js)
- [src/issuer.js](../../build/dispatch-model/src/issuer.js)
- [src/consent.js](../../build/dispatch-model/src/consent.js)
- [tests/directory.mjs](../../build/dispatch-model/tests/directory.mjs)
- [tests/grant-store.mjs](../../build/dispatch-model/tests/grant-store.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
