# Offline UOR Circuit Verification

Package `build/dispatch-model/publisher/ledger/active/circuit` verifies offline UOR circuit transport inside an unshared Linux network namespace.

## Requirements

Parent Playwright and Chromium installed, Node 22.23.2, Linux `unshare --user --net`, `iproute2`, `openssl`, and `bash`.

## Run

```bash
npm ci --ignore-scripts --no-fund --no-audit
bash verify.sh /path/to/verified-build
```

## Verified Scope

Tests use a local disposable libp2p WSS circuit relay on loopback with a test TLS cert and temporary browser localhost permission only. Connections target the exact relay destination using Noise with pinned peer identities, Yamux, and binary bounded frames. WebRTC and device public listeners remain absent.

1. Node smoke test with both peers outbound.
2. Chromium dedicated worker test.
3. `participant.test.mjs` with `PRISM_CIRCUIT_TEST=1` via `browser-circuit.mjs`, verifying the signed Prism 1.52.1 session guest with the participant translator on Node. Chromium IndexedDB is the only grant store. The test exercises concurrent exchange, cold restart, replay denial, refresh rotation and loss of maintainer access.

## Boundaries and Release Gates

This work involves no public account, ChatGPT use, live published writer, selected public relay, real keys, or operator changes. A relay can see traffic metadata and interrupt data. User release requires publisher approval, stable private custody of device and runtime identities, relay reservation and current placement routing, and actual deployed edge engine verification.

## Release handoff

workerd version 1.20261223.1 is tested. `node assemble-edge.mjs BUILD NEW_DIRECTORY` produces a standalone importable ESM exposing `createEdgeHost(resolve)` with no default fetch, private keys, test endpoints, or publisher approval. `PRISM_EDGE_RUNTIME=/absolute/path/to/workerd bash verify.sh BUILD` enables a loopback-only real workerd local isolated test.

Tested behavior includes native WSS Noise libp2p through a disposable relay, one reservation on a persistent Chromium IndexedDB writer, and a per-request temporary synthetic issuer with an admission callback used only for the fixture. A signed 1.52.1 guest runs with the participant variant translator. Concurrent code and refresh races yield exactly one winner. The issuer refuses spent credentials and stops using a withdrawn writer.

Production still requires a publisher-approved authenticated resolver and route, protected peer credentials, and release admission.

## Signed private route

The [approval model](approval.json) describes the link between the release, the storage placement and the destination. The [verifier](approval.mjs) checks an Ed25519 DSSE signature over a compact in-toto statement. The issuer takes its verification key, release digest, statement digest, placement pin and store ID from an independently authenticated current publisher decision. The signature alone cannot establish that decision. The route never authorizes an incoming client.

The publisher-installed resolver supplies the signed envelope and a synchronous `currentHead()` reader alongside its existing private authorization checks. The issuer uses only the verified relay address and writer peer ID. It checks the decision again before sending data and accepting a response. Withdrawal, expiration or a failed read requires a new admission. The runtime must keep its current decision available and invalidate it on withdrawal.

The isolated rehearsal uses a disposable authority and a fresh decision per request. The route, writer permission and client approvals there are test inputs. Production still needs an authenticated source for each and a current release approved by the publisher. Do not ship the rehearsal entry point or its local services.

## Publisher preparation

The browser module [draft.mjs](draft.mjs) turns a private placement and time window into the exact bytes for publisher review. Supply the release digest, placement pin, store ID, relay address, writer peer ID, issue time and expiration time to `prepareRoute`. Times are integer seconds since the Unix epoch. Keep both the input and output private.

The result includes the payload, its media type, its SHA-256 digest and a `signingBytes()` function. Preparing the bytes neither signs them nor installs a current publisher decision. The isolated rehearsal uses this same generator with a disposable signer. The review artifact includes a browser build named `route-draft.mjs`.

## Browser issuer

The [device package](../issuer-package.mjs) runs the verified participant and its authorized grant writers in one browser. It opens existing assigned stores and passes private MessageChannel ports to the issuer. The package has no relay, network listener, writer admission endpoint or automatic commissioning. It requires the publisher to provide current placement, membership and writer authorization. A changed assignment, lost authorization or disconnect closes the device until a fresh admission.

The offline verifier exercises consent, concurrent exchanges, refresh rotation, restart, withdrawal and membership changes with disposable participants. External lookups are simulated. This path verifies the local issuer and storage only. It does not establish a public route for OAuth or authenticated MCP. The release artifact contains no running device or authority.

## Issuer request channel

The [ingress model](ingress/model.json) defines a different protocol for the combined browser issuer. Only the token and authenticated MCP POST requests cross it. The issuer evaluates the request using the Prism participant. Its storage stays local. The translator uses a fresh caller key for each circuit. It holds no persistent peer secret. JSON replies carry `Cache-Control: no-store`. Streaming responses are outside this prototype.

The issuer statement uses its own predicate, service and peer field. A signature for the storage protocol cannot admit an issuer. The caller needs a publisher-authenticated current decision independent of the signed envelope. The issuer also needs a current appointment, an authorized private placement and durable custody of the approved peer identity.

With `PRISM_EDGE_RUNTIME` set, the isolated verifier exercises both channels. The issuer rehearsal uses a disposable publisher and a loopback decision source. The browser handles the consent page and public lookups inside the fixture. The edge runtime sends the token and authenticated MCP requests through the encrypted circuit. No request goes to an external relay or production user.

The two transport builds are review modules. Neither contains the rehearsal's routing source or provides an activated fetch handler. Keep both rehearsal entry points out of releases. Live use requires publisher approval of the credential boundary, an installed current decision and the admitted participant.

## Publisher integration

The [translator](ingress/translator.mjs) installs through `createIngress({resolve, fallback})`. The publisher supplies its existing request handler as the fallback. Only token and authenticated MCP POST requests use the issuer channel. The resolver receives an abort signal and no request data. It supplies the signed envelope and an independent synchronous `readDecision()` backed by the current private publisher installation. Each authorization decision is specific to the measured 1.52.1 release. Resolve or transport failure ends a protected request with an unavailable response.

The [receiver](ingress/receiver.mjs) opens on an existing authorized device via `openReceiver`. The browser retains custody of a dedicated non-exportable issuer key and the host provides a private binding for one existing storage assignment. The receiver checks both the authorization and the device key against the approved route. A failed check closes the receiver. Device startup and a changed placement require a fresh admission.

The browser review module exports the receiver and issuer draft functions. The translator module exposes only the ingress factory. The isolated test installs these entry points with disposable decisions, never distributing the test decision source in either module. Both remain inactive until the publisher provides live bindings.

## Commissioning an issuer

The [commissioning model](ingress/commissioning.json) governs private appointments. The publisher provides a trusted local decision through `readDecision()`. The issuer and translator both evaluate this model and verify the signed route. The decision contains the publisher, namespace, origin, service, release, protocol, scope, visibility, writer count, approval status, validity interval, installation revision and the independently authenticated route head. The [admission implementation](ingress/commissioning.mjs) checks the exact fields, refuses a changed decision and requires fresh admission after withdrawal. Never derive the decision from a client request or the route being verified.

First use creates one [issuer peer](ingress/issuer-key.mjs) per authorized store in persistent IndexedDB. The issuer uses a separate database from user identities. The receiver opens only the existing assignment matching its signed public peer ID. Missing storage or a changed key stops the receiver. A restart never automatically enrolls a replacement. Peer persistence cannot guarantee availability while a browser is closed or after its storage is deleted.

The isolated verifier tests duplicate creation, missing storage, cold restart, a different peer ID, withdrawal, and OAuth over the same persistent issuer identity. It uses disposable publisher approvals. The commissioning rule alone confers no authority and provisions no production storage.

## Enrollment and installation

Run `node assemble-installation.mjs BUILD NEW_OUTPUT` in this directory with a verified release build. The installer checks the pinned release and copies its signed public handler byte for byte. The result includes the browser participant, the request transport and the publisher entry point. Verify the manifest against the release pipeline and run `sha256sum --strict --check SHA256SUMS` inside the output. The package contains no appointment, live route, user credentials or automatic authorization.

The browser entry point exposes `enrollIssuer` and `renewIssuer`. Both require current placement, an authorized writer, explicit issuer consent and an active term. Enrollment also requires first-use authority and the participant's commissioning function. Renewal requires an independently approved peer identity. It cannot initialize or replace storage. Both return a private draft for the publisher. Keep the draft inside the publisher's private workflow.

The publisher independently checks the request and authorizes the route. Only a signed envelope and a matching current publisher decision allow the receiver to start. Load the device with its authorized assignment and the translator with its trusted resolver. The publisher remains responsible for the current decision, actual relay, membership projection and permission withdrawal. The isolated rehearsal compares the browser's exact signing bytes with the publisher's independently reconstructed request.

The installed translator exports `createPublisher({resolve,bindings})` for the host runtime. The public site and discovery requests use the existing signed handler. A protected request cannot use that fallback if issuer resolution fails. Keep the installation inactive until the publisher supplies real approvals and an available participant.

## Participate from a device

Browsers, desktops, agents and edge runtimes can check the same public files. The service rules in `ingress/runtime-participation.json` select by capability. A device inherits no service permissions from the person using it.

Run `node assemble-nomination.mjs BUILD NEWFILE --participation` for both bootstrap pages. The general entry point is `/?bootstrap=1&action=participation`. The existing private proposal stays under `/?bootstrap=1&action=issuer-request`. Use the combined module as a single replacement. No registration or background work is required.

- Import `verifyArtifact(path, bytes)` from `ingress/participation.mjs` to compare a local Uint8Array against the pinned file digest without network or storage. The return value identifies the checked bytes. It does not establish freshness.
- Call `verifyRelease({consent:true})` for an explicit online check. The origin checks the signed active release. The caller independently checks the four public files against their expected lengths and hashes. No verification results are published.
- The optional issuer launcher verifies a private assignment, the dedicated device identity, persistent storage and an exclusive writer lock. It applies the device rule before opening the participant. A running receiver and an approved private route are still required. A public verifier cannot take ownership of an unavailable writer’s records.

Run `node participation-browser.test.mjs BUILD NEWFILE` to verify the four pins against the release bundle and check two separate disposable browser contexts, including a changed file. The existing nomination test also runs against the combined module.

## Propose a browser from Prism

Run `node assemble-nomination.mjs BUILD NEWFILE` here to extend the pinned 1.52.1 bootstrap translator. The module serves one additional GET at `https://prism.uor.foundation/?bootstrap=1&action=issuer-request` after the original bootstrap verifies the active signed release. Other routes keep the previous handler. The module is an optional enrollment step and cannot activate the issuer.

On the chosen device, review the consent text and select **Create private request**. Keep the request private. The page stores a separate non-exportable peer key and its unsigned nomination on this origin. It does not use the account vault. A partial write, a missing key or a different placement stops the flow. Reopening a complete nomination shows the same public device ID.

The receiver's `enrollNominatedIssuer` path checks the nominated device against the independently authorized peer ID, store and placement before commissioning. The browser still needs a current publisher decision, a signed route with an approved relay and explicit consent to run. A nomination must never supply its own approval.

## Verify a private issuer assignment

Run `node assemble-resolver.mjs BUILD NEWFILE` to build an independent module for the translator's `resolve` hook. It has no fetch handler and cannot be deployed on its own. Instantiate `createResolver(assignment)` from the trusted private installation and pass the result to `createPublisher`. The assignment contains the approved decision, its signed route envelope and a fresh random 32-byte nonce encoded as lowercase hex. Never accept these values from HTTP input.

Each protected request checks the signed active kernel, the publisher keys and the separate issuer approval log for this installation revision. The public statement contains only the record type, publisher, release digest, opaque revision, status and a commitment to the private decision. Generate a new opaque revision for each assignment. Do not reuse a revoked revision. The commitment uses the canonical decision returned by the existing admission model. The receiver must independently verify its assignment and keep checking authority throughout operation.

A missing or conflicting approval, a failed read, or an observed signed withdrawal rejects the next request. An in-flight request has its own snapshot for up to 15 seconds. The translator keeps no cross-request approval cache. The read path relies on the completeness of the existing public ledger index. It does not guarantee immediate revocation during propagation delays. Check publisher approval and relay availability separately before activation.

## Review and prepare the issuer appointment

Build the private review module with `./node_modules/.bin/esbuild ingress/appointment-entry.mjs --bundle --format=esm --platform=browser --minify --target=es2022 --outfile=build/issuer-appointment.mjs`. The panel renders the [appointment model](ingress/appointment.json) on the Prism origin. Its caller supplies the selected public key, the approved relay, a validity interval in Unix seconds and independent checks for publisher and relay authority. The panel reads only the existing device nomination. Canceling, changing the selection or losing the peer aborts the review.

Confirming review yields three unsigned statements. The private issuer route belongs only in the private installation. The independent public approval commits to that decision using fresh randomness. The withdrawal is a separate statement to retain for future use. Each statement has its own signing bytes. Never publish the private route or treat the review as a signature. Use `bindPrivateRoute` on a reviewed plan and its externally signed route. Only a separately verified public approval permits resolution. A withdrawal for this revision is terminal.

The isolated test generates disposable keys and compares the browser request to the appointment, checks approval and withdrawal with the resolver and exercises OAuth through the browser writer. This module has no automatic submission, key access to the account vault, or activation path.

## Start a nominated participant

The measured host calls `launchIssuer` only after the operator agrees to run the approved assignment. The host supplies a current independently verified publisher record, explicit consent, a cancellation signal, current membership bindings, the measured session WASM and the installed participant and receiver modules. It must return no approval when it cannot verify a current record.

The launcher compares the appointment to the local peer and placement and holds an exclusive browser lock for the lifetime of the writer. First use requires a separate authorization to commission that specific store and revision. A restart opens the existing grant store only. Loss of consent, withdrawal, or closing the page stops the receiver and releases the lock. This device has no automatic fallback writer.

The isolated ingress rehearsal now creates the nomination inside the persistent browser, compares the original device and store across restarts, checks the independent route and runs the issuer using this launcher. Relay, appointments and membership are test fixtures. This module is not a standalone deployment.

## Build and test the host

From the circuit directory run `node assemble-host.mjs BUILD NEWDIR`. Supply the same reconstructed 1.52.1 build used by the nomination and resolver checks. Verify the resulting SHA256SUMS from inside NEWDIR. The review package contains the browser runtime, private publisher adapter, and the modules they import. It contains no assignment. Keep the server-side publisher and resolver separate from the modules served to a participant.

The device fetches only the current approval at `/.well-known/prism/issuer-head` with no cookies, authorization header, query or referrer. The publisher verifies its installed revision against the signed release and ledger. The browser compares that public record with its private assignment. It rejects redirected, stale, oversized or malformed responses. The decision refresh runs every ten seconds with a maximum age of fifteen seconds. The host supplies a current membership projection for each directory read. No membership or grant data belongs in the public response.

The resolver test exercises this HTTP path through a disposable browser and simulated signed log. The isolated issuer exercise uses these same packaged browser modules with a private writer, an actual test relay and the signed release kernel. Production approval, delivery of a private assignment, and a live participant remain separate steps.

## Integrated Prism publisher

`node assemble-entry.mjs HOST PANEL NEWFILE` builds a portable ES module. HOST is the verified output of `assemble-host.mjs`. PANEL is the combined output of `assemble-nomination.mjs` with `--participation`. The build accepts the pinned module and 24 pinned files only. It never reads an appointment or a private key.

A trusted Prism installation calls `install({assignment, bindings})` once per installation, then dispatches requests through its returned fetch method. The installation privately supplies the publisher-approved assignment. Only the original release bindings reach the public handler. This module has no default handler and is unsuitable for a standalone translator upload.

The same origin now serves all 17 reviewed browser files under `/.well-known/prism/device/`. The issuer device can import `device-host.mjs` from that path. An import cannot start a service. Launch still requires the private assignment, current membership, a matching nomination, a current publisher decision and the device's live consent. Public MCP requests continue through the public release. Protected requests go through the measured ingress, including its bounds and current publisher approval check.

`node resolver.test.mjs BUILD HOST/resolver.mjs HOST/publisher-host.mjs NEWFILE` checks the assembled entry against the simulated signed release, browser loading and revocation. Run `bash verify.sh BUILD` with PRISM_EDGE_RUNTIME set to the pinned executable to also exercise a private browser issuer and local relay in an isolated network namespace. The last exercise routes public consent, head refreshes, browser modules, token redemption and authenticated MCP through the assembled module in Node. The earlier exercise covers the transport in the edge runtime. All log records, test signers and grants in these exercises are disposable. No production appointment or relay availability follows from a test.

## Restricted issuer relay

The Prism runtime can now provide the private circuit alongside its publisher. Run `node assemble-private-service.mjs DIRECTORY` with the verified `installed-prism.mjs` in that directory. Keep the two modules together. The generated relay service is for a capable Node 22 participant with a TLS WebSocket listener matching its approved address. A browser can still verify files or run the appointed issuer without taking on the listener.

The private host calls `startPrivateService({assignment, bindings, signal, consent, identity, tls, listen})`. It provides its existing private installation, an AbortSignal, a live consent callback, the relay identity handle, its TLS options and the local listener address. Neither the build nor a web request supplies any of these. Only the returned fetch handler dispatches site traffic. Aborting the signal or calling stop withdraws service. The isCurrent method checks approval freshness, while a successful authenticated workspace read tests end-to-end availability.

The host verifies the signed head, the appointment commitment, and the relay identity and port before it starts listening. It renews approval every ten seconds and closes the relay on withdrawal, staleness or consent loss. Each authenticated client connection is limited to one hop to the appointed issuer. The publisher registers a temporary caller identity internally after approval, then releases it when the request ends. No application credential enters the relay permission table. The capacity and required facts are in `host/relay.json`.

The final isolated rehearsal in `run-edge-test.sh` exercises the actual packaged service with a disposable TLS identity, simulated signed records, a loopback-only network and a persistent test browser. It checks consent refusal, a mismatched peer, a mismatched listening port, renewal past the freshness limit, concurrent redemption, authenticated calls, cold starts, rotation and revoked access. It cannot establish the reachability or authority of a live participant.
