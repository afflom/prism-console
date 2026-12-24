# Prism 1.52 identity and MCP on Cloudflare

The adapter connects the generated host to a private Foundation directory and transactional OAuth grant storage. It does not modify the signed host, add a public administration endpoint or infer membership from DNS. Only the two Worker modules go to Cloudflare.

## Install on the dedicated Prism Worker

Use Node 22 or later, npm, curl and an authenticated Wrangler session. Open this folder in a terminal. Use the exact existing Worker name from the Cloudflare dashboard. Confirm that it serves only prism.uor.foundation.

The supplied configuration is for a dedicated module Worker without other managed bindings, routes in its Wrangler configuration, or earlier object migrations. Save the current deployment ID and configuration. For a shared Worker or an existing managed configuration, preserve the other routes and bindings and merge worker/wrangler.fragment.json into that project instead. Append the migration only once. Never replace a live directory with an example.

1. Run `node prepare.mjs` to verify the downloaded generated host or obtain the exact host from Prism.
2. Choose one directory source. For the first installation use an independently reviewed, private Foundation directory JSON file outside this folder. Each active maintainer entry grants publisher authority to the specified subject and public key. Check the entire key against the enrolled account before proceeding. Do not use a browser private key or a DNS record. If a valid PRISM_DIRECTORY binding already exists use `--existing` in place of the file. Never set both PRISM_DIRECTORY and PRISM_DIRECTORY_SEED.
3. Set the two shell variables to the actual Worker name and private file path, then run the checks below. The first command makes a local dry run. The second deploys only when explicitly selected.

```sh
node install.mjs "$WORKER_NAME" "$DIRECTORY_FILE"
node install.mjs --deploy "$WORKER_NAME" "$DIRECTORY_FILE"
```

The installer checks the initial directory locally, passes a temporary secret file to Wrangler, checks both output hashes and starts the public readback after deployment. It never uploads the test fixtures as Worker assets. Use `node verify-live.mjs` to repeat the checks. A short delay can occur after activation.

4. Start a fresh authorization in the Prism Console app. Check your account and permissions. Verify who_am_i returns the intended subject, role and scope. Check get_workspace and a private save and reopen. Public checks do not prove authenticated access.
5. After confirming the resident directory, remove only the temporary PRISM_DIRECTORY_SEED secret in Cloudflare. The same private object persists the verified structure across cold starts. Do not delete the object or remove a live PRISM_DIRECTORY binding. For later deployments use `--existing` with the same namespace.

## Authority and recovery

The first valid private seed initializes the directory in a transaction. A conflicting seed fails closed. A directory outage is reported before consent. The Worker reads the directory on every dynamic request. Grant redemption and refresh use the same SQLite-backed object. The initial directory entry is an operator-approved appointment, separate from the kernel signature. Automatic membership updates from approved Prism proposals are still pending.

To revoke or replace a resident appointment today, the operator must supply a complete validated PRISM_DIRECTORY and remove the seed. This explicitly switches to external mode on the next identity request. The object records the change and discards its old copy. Removing the external binding after that point fails closed. Keep a private current backup. Never recover an obsolete role assignment from a historical seed. Roll back code using the previously saved source with the object class, binding and migration history retained. Recheck active revocations.

## Reproduce with disposable identities

```sh
node prepare.mjs --fixtures
cd verification
npm install --no-save --no-audit --no-fund miniflare@4.20260730.0
node replay.mjs --resident
node replay.mjs --external
```

The replay tests the unmodified generated host with public signed kernel and asset records, simulated DNS, client metadata and disposable accounts. It exercises directory outage and restart, anonymous workspace, consent, redirect rejection, OAuth redemption and rotation, authenticated MCP and revocation. It does not use production user data, complete a browser consent click or authorize a real account.
