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
