# Prism 1.52 identity and MCP on Cloudflare

The adapter connects the generated host to a private Foundation directory and transactional OAuth grant storage. It does not modify the signed host, add a public administration endpoint or infer membership from DNS. Only the two Worker modules go to Cloudflare.

## Install on the dedicated Prism Worker

Use Node 22 or later, npm, curl and an authenticated Wrangler session. Open this folder in a terminal. Use the exact existing Worker name from the Cloudflare dashboard. Confirm that it serves only prism.uor.foundation.

The supplied configuration is for a dedicated module Worker without other managed bindings, routes in its Wrangler configuration, or earlier object migrations. Save the current deployment ID and configuration. For a shared Worker or an existing managed configuration, preserve the other routes and bindings and merge worker/wrangler.fragment.json into that project instead. Append the migration only once. Never replace a live directory with an example.

### One-time founding appointment

For an existing dedicated Worker with no bindings and no earlier directory, set `WORKER_NAME` to its exact name. Run these commands in a private terminal.

```sh
node prepare.mjs
node install.mjs --deploy "$WORKER_NAME" --founder
```

This mode is for the human who signed the activated 1.52.0 kernel head. Compare the **entire** displayed public key with an independently trusted enrollment record, then enter only the enrolled human Prism subject URI. If the keys differ, cancel. For another key use a separately reviewed appointment. A shortened Account label is insufficient. Never paste a private key, seed phrase or token. No Google claim is added. Confirm only if authorized to appoint this subject as a continuing Foundation maintainer. Press Enter at confirmation to cancel. Omit `--deploy` for an offline dry run with a prepared host and cached Wrangler.

The installer checks active Worker metadata before the appointment and again before deployment. It refuses split traffic, existing bindings, visible prior migrations or a changed version. Active version metadata cannot rule out detached namespaces or prove which domain the Worker serves. Check those in the dashboard. Avoid concurrent deployments. The resident store also refuses conflicting initialization. The approval appoints the key explicitly. No DNS key or previous release signature grants a role automatically.

### Existing directory or reviewed import

If the publisher already maintains a valid PRISM_DIRECTORY binding or a resident directory in the same namespace, preserve its configuration and use `--existing` instead of `--founder`. For a separately reviewed initial private directory, pass its file path outside this folder instead. Never set both PRISM_DIRECTORY and PRISM_DIRECTORY_SEED. Never replace an existing directory with a single appointment.

### Verify the installation

The installer checks the initial directory locally, passes a temporary secret file to Wrangler, checks both output hashes and starts the public readback after deployment. It never uploads the test fixtures as Worker assets. Use `node verify-live.mjs` to repeat the checks. A short delay can occur after activation.

1. Start a fresh authorization in the Prism Console app. Check your account and permissions. Verify who_am_i returns the intended subject, role and scope. Check get_workspace and a private save and reopen. Public checks do not prove authenticated access.
2. After confirming the resident directory, remove only the temporary PRISM_DIRECTORY_SEED secret in Cloudflare. The same private object persists the verified structure across cold starts. Do not delete the object or remove a live PRISM_DIRECTORY binding. The installer cannot prove authenticated continuity or safely delete a particular secret version from public checks alone. Repeat the authenticated checks after removal. For later deployments use `--existing` with the same namespace.

## Authority and recovery

The first valid private seed initializes the directory in a transaction. A conflicting seed fails closed. A directory outage is reported before consent. The Worker reads the directory on every dynamic request. Grant redemption and refresh use the same SQLite-backed object. The initial directory entry is an operator-approved appointment, separate from the kernel signature. Automatic membership updates from approved Prism proposals are still pending.

To revoke or replace a resident appointment today, the operator must supply a complete validated PRISM_DIRECTORY and remove the seed. This explicitly switches to external mode on the next identity request. The object records the change and discards its old copy. Removing the external binding after that point fails closed. Keep a private current backup. Never recover an obsolete role assignment from a historical seed. Roll back code using the previously saved source with the object class, binding and migration history retained. Recheck active revocations.

## Reproduce with disposable identities

```sh
node verification/check.mjs
```

With the pinned generated host and public log already prepared, use `node verification/check.mjs --cached`.

The replay tests the unmodified generated host with public signed kernel and asset records, simulated DNS, client metadata and disposable accounts. It exercises directory outage and restart, anonymous workspace, consent, redirect rejection, OAuth redemption and rotation, authenticated MCP and revocation. It does not use production user data, complete a browser consent click or authorize a real account.
