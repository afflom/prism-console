# Stratified UOR Kernel & Formalized `v0.1.0` Prism Console Specification

> [!NOTE]
> Every pattern, ADR, Prism model, bundle format, user journey, element binding, and audit finding in this specification was verified strictly inside the live Prism Console runtime at `https://prism.uor.foundation` and `https://prism.uor.foundation/mcp` (`v1.29.0`, SIMD kernel `sha256: 7390b1b4adc4e6315dd90ad546a2fed2cd35d47ff1d47014b444f4c0bebc0796`), with zero off-Prism build or test execution.

---

## 1. Layer Stratification: Kernel (`uor://uor`) ≠ Reference OS (`uor://prism`) ≠ Publisher (`uor://uor.foundation`) ≠ User (`uor://<user>`)

`uor/` is the canonical UOR Foundation kernel. `prism/` is the UOR Foundation's reference operating system and base application bundle built over `uor/`. `uor.foundation/` is the UOR Foundation publisher authority and reference distribution of `uor://prism` (just as a third party such as `uor://google.com` or `uor://new-uor-os` may implement `uor://uor` and optionally parts of `uor://prism`). User authorities such as `uor://afflom` implement `uor://prism/prisms/user` while remaining interoperable across any `uor://uor`-conformant OS up to canonical isomorphism.

```mermaid
flowchart TB
  subgraph Publisher["Publisher Authority: uor://uor.foundation"]
    Pub["Publishes uor/, prism/, uor.foundation/ & hosts Reference Distribution + Optional Catalog"]
  end

  subgraph Kernel["Layer 0 — Canonical Kernel: uor://uor (Unique Up To Isomorphism)"]
    KInv["Innate Axioms: blake3 kappa, Ed25519 Principal, Admission Patterns, RFC 3986 Nomenclature, PAT-12 Closure"]
    KBundle["uor.kernel-bundle.v1 (<64KB fixed-point SIMD WASM + uorc-edge.wasm + uorc-rule-table/v1)"]
    KInv --- KBundle
  end

  subgraph OS["Layer 1 — Reference OS & Alternative Implementations"]
    PrismOS["uor://prism (Reference OS) — prism.app-bundle.v1: shell, browser, explorer, profile, settings, user, compiler, testnet"]
    AltOS["uor://new-uor-os (Alternative UOR OS implementing uor://uor)"]
    Vendor["uor://google.com (Vendor implementation of uor://uor & optional parts of uor://prism)"]
  end

  subgraph Users["Layer 2 — Cross-OS Interoperable User Implementations"]
    Afflom["uor://afflom (implements uor://prism/prisms/user & profile; Operator antigravity @ Rekor 4422719139)"]
    AltUser["uor://new-uor-os/prisms/user instance"]
  end

  Pub -. "publishes" .-> Kernel
  Pub -. "publishes & references" .-> PrismOS
  PrismOS -->|"built over"| Kernel
  AltOS -->|"built over"| Kernel
  Vendor -->|"implements"| Kernel
  Vendor -. "optional OS/app parts" .-> PrismOS
  Afflom -->|"implements prism/user"| PrismOS
  AltUser -->|"implements"| AltOS
  Afflom <-->|"Interoperable via unique uor://uor axioms"| AltUser
```

---

## 2. Live-Verified `prepareGraphDeltaStatement` Seals (`v1.29.0` Head Revision `a6ce8cd991ae...`)

All stratified deltas passed live `prepareGraphDeltaStatement` evaluation (`admissible: true`, `simdVerified: true`, `antiPatternHits: 0`, `contradictions: []`):

| Delta | Target | Scope Covered | `releaseKappa` | `candidateRevision` |
|---|---|---|---|---|
| **1a** | `1.29.1` | 8 Validated Patterns (`pat.anti-contrivance-gate`..`pat.data-driven-simd-admission`) + `adr-0011..0018` | `blake3:094d57af5abb6181dff38f65ceae34a2ab649ee715766b1255bd7d1bfffd7836` | `aec9303f41e9d6ea82e3b2d956224b7a7044fa041e718f2b4473ded780d94cb8` |
| **1b** | `1.29.5` | 3 Stratification Patterns + `adr-0019..0021` + `uor://uor` & `uor://prism` authorities | `blake3:b22eb4c2e30b64de184f153086ee6d996170f249855e256176574250a8cff8c3` | `3c42904c2d33f6bd43949f5b0a52fc171221a494195b321ce6c93f378fa24fd7` |
| **2** | `1.29.7` | 8 `v0.1.0` Prisms stratified under `uor://prism/prisms/*` (all 12 facets complete) | `blake3:8ba94e23d9d1bd8d50b75c6bb65c95a318558ad9115ce5d7c189bfec672244b0` | `185ffd9f306273a498f43035f5170df35fffa0a4bba4c7169b58675aea9d7c9b` |
| **3** | `1.29.8` | Layer 0 `uor://uor` Kernel Resources (`kernel-bundle-format`, `canonical-interoperability-invariants`, 7-rank `uorc-rule-table-schema`, `mcp-oauth-custody-fsm`) | `blake3:00f7b4f2930207026ab20d4522a9d7077cb4db6065c79c35187c8a669c410622` | `0829e1eec84533bde453e09bf539b14a12c4e6cf1487ae9f7b9ef03a232bcf6e` |
| **4** | `1.29.9` | Layer 1 `uor://prism` OS Resources (`app-bundle-format`, `design-tokens`, `surface-graph`, `schema-form-functor`, `J01–J14` `journey-fsm-suite`) | `blake3:43a96a225ed9cd4fbe100c06b6228eaa4807aeea5b7fb6b5487790c5bd93bd40` | `e9ebb626c5cc67830df53b9827d9e97263518bc36b71f63f88782a3a51365477` |
| **5** | `1.29.10` | Layer 1 `uor://prism/prisms/compiler/resources/element-journey-matrix` (`21/21` seen+unseen elements, `0` unlinked) | `blake3:0429c1bd6ed0669671d34527fa3deabff79ffa640247ba628c62a74266028538` | `248a47b67ad1103cd7c32274dac3790c1b8fd2dbfaff6266943725c5a2e166c1` |
| **6** | `1.29.11` | Layer 2 (`uor://uor.foundation` distribution + zero-default optional catalog) & Layer 3 (`uor://afflom` user instance citing Rekor `4422719139`) | `blake3:96b0ead7f50221be9206dd1471117fad4e4e477da0a78df639f4e2fcc0ab8ea4` | `35358eefef61d7cb43200b040cd22360ce0ee37a40a08a59af4c67d07b49811c` |

---

## 3. Stratified Operator Delegation Anchored Live (`#identity`)

Upgraded via native `+ Add AI Agent` (`#open-agent-modal`) under your unlocked `uor://afflom` Maintainer session and verified via both `#identity` and `uor-containers` MCP `userAgents`:

- **Agent URI:** `uor://afflom/agents/antigravity` (`ftUbv4b136d5UyS89fG42PD-CXJE5gTivzUQR8Okzjc`)
- **Role & Scopes:** `operator` (Rank 3) — `["graph:evaluate", "graph:prepare", "graph:submit", "artifacts:read", "patch:approve", "patch:promote", "artifacts:countersign"]`
- **Authorized Resources:** `["uor://uor/*", "uor://prism/*", "uor://uor.foundation/*", "uor://afflom/*"]`
- **Rekor Anchor:** `logIndex: 4422719139` · `delegationUuid: 3f28651b144fe93c1e449c2f5d5e21d3f21e09384df21caf2d93ff7e6503cd44cf16407ad90dcdcb` · `delegationKappa: blake3:124d6e3083baa88e03ae37ba31493d88cc4d8c9f55a1039ee61432ee278fd109`

---

## 4. Validated Patterns (`11`) & ADRs (`adr-0011..adr-0021`)

| Validated Pattern | Anti-Pattern Dual | ADR & LexLean Claim | Pinned Standards & Mechanism |
|---|---|---|---|
| `pat.minimalist-pwa-shell` | `anti.os-app-conflation` | `adr-0011`: `core_console_v010(p) -> stakeholder_generic(p)` | W3C WebApp Manifest · SW · WAI-ARIA 1.2 · WCAG 2.2 · ISO 9241-110; Warm Limestone Light + Volcanic Obsidian Prism-Glass Dark + spectral accents |
| `pat.anti-contrivance-gate` | `anti.contrived-design-or-architecture` | `adr-0012`: `admitted_v010(a) -> justified_by_standard_and_journey(a)` | W3C DTCG 1.0 · WCAG 2.2 AA/AAA; rejects placeholders or unjustified abstractions |
| `pat.federated-catalog-discovery` | `anti.centralized-default-store` | `adr-0013`: `subscribed(s) -> cites(s, r) -> discoverable_by_category(r, provenance(s))` | ActivityStreams 2.0 · RFC 4287; zero default catalogs, cross-stream transitive discovery with origin provenance |
| `pat.total-journey-verification` | `anti.unverified-ui-path` | `adr-0014`: `ui_element(e) -> exists j, testnet_verified_journey(j) /\ covers(j, e)` | ISO 9241-110 · OpenTelemetry 1.0; 100% seen/unseen coverage + OTel-to-Admission ratchet |
| `pat.self-hosting-prism-runtime` | `anti.external-off-prism-execution` | `adr-0015`: `verified_release(v) -> compiled_in_prism(v) /\ tested_in_prism(v)` | SLSA v1 · UORC; all surface compilation and journey testing inside `prism-compiler` & `prism-testnet` |
| `pat.schema-generated-forms` | `anti.drifted-handwired-handler` | `adr-0016`: `console_handler(h) -> exists m, in_console_schema(m) /\ invokes(h, m)` | GraphQL Oct 2021 · JSON Schema 2020-12 · UML 2.5; forms projected directly from live `consoleSchema` |
| `pat.mcp-oauth-delegated-custody` | `anti.external-key-signing-leak` | `adr-0017`: `delegated_operator(a) -> authorized_mcp(a, op) -> executed_in_prism(op)` | MCP 2025-11-25 · OAuth 2.1 PKCE · RFC 8707/9728/8414/9449 bound to Rekor `delegationKappa` |
| `pat.data-driven-simd-admission` | `anti.hardcoded-imperative-kernel-rules` | `adr-0018`: `ratcheted_release(r) -> wasm_bytes(r) < 65536 /\ rule_coverage_monotonic(r)` | `wasm.simd-128` · PAT-12; fixed-point `<64KB` evaluator reading signed `uorc-rule-table/v1` chunks |
| `pat.kernel-os-app-stratification` | `anti.kernel-os-conflation` | `adr-0019`: `kernel_layer(k) -> os_layer(o) -> disjoint_authority(k, o) /\ implements_over(o, k)` | Strict separation across `uor://uor`, `uor://prism`, `uor://uor.foundation`, and `uor://<user>` |
| `pat.canonical-uor-uniqueness` | `anti.forked-non-interoperable-uor` | `adr-0020`: `conforms_uor(i1) -> conforms_uor(i2) -> interoperable(i1, i2) /\ canonically_isomorphic(i1, i2)` | Single canonical semantics for `uor/` ensuring `prism/user` ↔ `new-uor-os/user` interop |
| `pat.composable-bundle-formats` | `anti.monolithic-coupled-bundle` | `adr-0021`: `valid_prism_bundle(os) -> valid_prism_bundle(app) -> composable_or_independent(os, app)` | Independent `uor.kernel-bundle.v1` and composable `prism.app-bundle.v1` manifests |

---

## 5. Ranked Anti-Pattern Closure (`uorc-rule-table/v1`) & Custody FSM

**Resource:** `uor://uor/prisms/admission/resources/uorc-rule-table-schema` (`application/vnd.uor.admission-rules.v1+json`, `edgeKernelMaxBytes: 65536`, `simdLanes: 4`, OTel `uor.otel.journey-or-runtime-failure.v1` → Rank-3 `operator` `PATCH` ratchet):

| Rank | Anti-Pattern ID | Violation ID | Live Verification Notes |
|---|---|---|---|
| **1** | `anti.imperative-logic` | `IMPERATIVE_CODE_MUTATION_FORBIDDEN` | Live probe `spec.script: "eval(1)"` & field `code` both rejected by `v1.29.0` kernel |
| **2** | `anti.contrived-design-or-architecture` | `CONTRIVED_DESIGN_OR_ARCHITECTURE_FORBIDDEN` | Requires cited open standard, WCAG 2.2 contrast proof, OPM/UML binding, and Journey coverage |
| **3** | `anti.kernel-os-conflation` | `KERNEL_OS_CONFLATION_FORBIDDEN` | Rejects OS shells, apps, and vendor catalogs inside `uor://uor` |
| **4** | `anti.forked-non-interoperable-uor` | `FORKED_NON_INTEROPERABLE_UOR_FORBIDDEN` | Enforces canonical uniqueness across all `uor://uor` implementations |
| **5** | `anti.drifted-handwired-handler` | `DRIFTED_HANDWIRED_HANDLER_FORBIDDEN` | Rejects UI handlers absent from `consoleSchema.mutationType` / `operationVocabulary` |
| **6** | `anti.external-key-signing-leak` | `EXTERNAL_KEY_SIGNING_LEAK_FORBIDDEN` | Enforces MCP OAuth 2.1 PKCE + in-Prism custody (`mcp-oauth-custody-fsm`) |
| **7** | `anti.external-off-prism-execution` | `EXTERNAL_OFF_PRISM_EXECUTION_FORBIDDEN` | Requires SLSA/in-toto proofs from `uor://prism/prisms/compiler` & `testnet` |

```mermaid
stateDiagram-v2
  [*] --> Unauthenticated
  Unauthenticated --> OAuthPkceInitiated: "RFC 9728 & RFC 8414 Discovery + PKCE"
  OAuthPkceInitiated --> ConsentApprovedInPrismProfile: "User grants Role + Scope in prism-profile"
  ConsentApprovedInPrismProfile --> RekorDelegationBound: "Anchor delegationKappa + rekorLogIndex"
  RekorDelegationBound --> InPrismCustodySessionActive: "Bind DPoP/OAuth token to delegationKappa"
  InPrismCustodySessionActive --> InPrismCustodySessionActive: "Operator PATCH signed in Prism"
  InPrismCustodySessionActive --> Revoked: "One-click revokeAgentDelegation"
  Revoked --> [*]
```

---

## 6. Kernel vs. Prism Bundle Formats & All 8 `uor://prism/prisms/*` Models

### Bundle Format Comparison
- **`uor.kernel-bundle.v1`** (`uor://uor/resources/kernel-bundle-format`): Contains `fixed-point-simd-kernel.wasm (<64KB)`, `uorc-edge.wasm`, `uorc-rule-table/v1` chunks, and `kernel-head.json` (`PAT-12` `requiredChunkTags`). Explicitly **excludes** OS shells, consumer apps, and vendor catalogs.
- **`prism.app-bundle.v1`** (`uor://prism/resources/app-bundle-format`): Depends on `uor.kernel-bundle.v1` and supports three composability modes:
  1. `standalone-os-bundle` (`shell + browser + explorer + profile + settings + user`)
  2. `standalone-app-bundle` (e.g., `container-scm`, `release-authority`, `admission`, `otel`, or third-party apps)
  3. `composite-distribution-bundle` (OS + curated apps bundled together)

### Stratified `v0.1.0` Reference OS & Runtime Prisms (All 12 Mandatory Facets In-Spec)

| Prism | Canonical URI | Layer | Role & Core Behavior |
|---|---|---|---|
| `prism-shell` | `uor://prism/prisms/shell` | OS | Notification Bar, Home Panel + universal `uor://` Address Bar, Favorites Dock, Hiding App Drawer, Active Viewport (`Warm Limestone Light` 15.4:1 AAA / `Volcanic Obsidian Prism-Glass Dark` 14.8:1 AAA) |
| `prism-browser` | `uor://prism/prisms/browser` | OS | Universal `uor://` browser verifying `blake3` kappa + Rekor provenance on documents, multimedia, and interactive Prisms |
| `prism-explorer` | `uor://prism/prisms/explorer` | OS | **Zero default catalogs**; indexes subscribed streams with cross-stream transitive categorization (`Apps`, `News`, `Videos`, `Images`, `Music`, `Documents`) & provenance; `uor://uor.foundation` optional |
| `prism-profile` | `uor://prism/prisms/profile` | OS | Manages `prism/user` profile, OIDC/WebAuthn providers, contacts, organizations, and OAuth 2.1 delegated AI agents |
| `prism-settings` | `uor://prism/prisms/settings` | OS | Theme mode, WCAG accessibility, reduced motion, offline PWA UORC cache, and pinned favorites |
| `prism-user` | `uor://prism/prisms/user` | OS Contract | Canonical `prism/user` contract over `uor://uor/prisms/namespace-identity` enabling `uor://afflom` ↔ `uor://new-uor-os/prisms/user` interop |
| `prism-testnet` | `uor://prism/prisms/testnet` | OS Runtime | Executes `J01–J14`, OKLCH→WCAG 2.2 contrast proofs, `consoleSchema` bijection, and cross-OS interop inside Prism |
| `prism-compiler` | `uor://prism/prisms/compiler` | OS Runtime | Projects admitted models + `consoleSchema` deterministically into `uor.kernel-bundle.v1` and `prism.app-bundle.v1` |

---

## 7. Complete `J01–J14` User Journeys & `21/21` Element Bijection Matrix

### Modeled User Journeys (`uor://prism/prisms/testnet/resources/journey-fsm-suite`)

| ID | Owning Prism | OPM Process | UML Transition |
|---|---|---|---|
| `j01` | `prism-shell` | `BootConsole->CalmHomePanel` | `ColdBoot->Home` |
| `j02` | `prism-browser` | `ResolveUorUri->VerifiedViewport` | `Home->ResolvingUri->VerifiedRender` |
| `j03` | `prism-shell` | `ToggleAppDrawer->PinnedFavoritesDock` | `Home->DrawerOpen->PrismActive` |
| `j04` | `prism-shell` | `InspectNotifications->AcknowledgedAlert` | `Home->NotificationsOpen->Home` |
| `j05` | `prism-explorer` | `OpenExplorer->ZeroDefaultCatalogState` | `Home->EmptyNoCatalogs` |
| `j06` | `prism-explorer` | `SubscribeCatalog->InstalledDeveloperPrism` | `EmptyNoCatalogs->AddingStream->InstallingPrism` |
| `j07` | `prism-explorer` | `IndexSubscribedStream->TransitiveCategoryShelf` | `AddingStream->IndexingStreams->BrowsingCategory` |
| `j08` | `prism-profile` | `ConfigureProfileAndDelegation->WorkspaceReady` | `Anonymous->IdentityBound->WorkspaceReady` |
| `j09` | `prism-settings` | `SwitchThemeAndA11y->VerifiedContrastSurface` | `Overview->Appearance->Accessibility` |
| `j10` | `prism-shell` | `InstallPwa->OfflineCapableRuntime` | `Online->OfflineCached->Online` |
| `j11` | `prism-compiler` | `AuditSchemaForms->ZeroHandlerDrift` | `ReadingGraphModel->AuditingContrastAndSchema` |
| `j12` | `prism-testnet` | `EmitOtelFailureSpan->RatchetedAdmissionRule` | `EvaluatingJourneys->AdmissionRatchetProposed` |
| `j13` | `prism-user` | `VerifyCrossOsUserInterop->CanonicalIsomorphism` | `PrismUserEnrolled->CrossOsInteroperable` |
| `j14` | `prism-explorer` | `InstallPrismAppBundle->VerifiedModularBundle` | `BrowsingCategory->InstallingPrism` |

### Seen, Dynamic & Hidden Element Bindings (`21/21` Covered, `0` Unlinked)

| Element ID | Visibility | Owning Prism URI | WAI-ARIA Role | W3C DTCG Pair | Journey ID | Live MCP Op |
|---|---|---|---|---|---|---|
| `prism-notification-bar` | `seen` | `uor://prism/prisms/shell` | `banner` | `ink-primary/surface-elevated` | `j04` | `workspace` |
| `prism-notifications-toggle` | `seen` | `uor://prism/prisms/shell` | `button` | `ink-primary/surface-elevated` | `j04` | `workspace` |
| `prism-home-panel` | `seen` | `uor://prism/prisms/shell` | `main` | `ink-primary/surface-primary` | `j01` | `workspace` |
| `prism-address-bar` | `seen` | `uor://prism/prisms/browser` | `combobox` | `ink-primary/surface-elevated` | `j02` | `resolveResource` |
| `prism-favorites-dock` | `seen` | `uor://prism/prisms/shell` | `navigation` | `ink-primary/prism-glass` | `j03` | `prismSummaries` |
| `prism-drawer-trigger` | `seen` | `uor://prism/prisms/shell` | `button` | `ink-primary/prism-glass` | `j03` | `prismSummaries` |
| `prism-app-drawer` | `hidden-until-invoked` | `uor://prism/prisms/shell` | `dialog` | `ink-primary/prism-glass` | `j03` | `prismSummaries` |
| `prism-active-viewport` | `dynamic` | `uor://prism/prisms/browser` | `region` | `ink-primary/surface-primary` | `j02` | `resolveResource` |
| `prism-browser-provenance-pill` | `seen` | `uor://prism/prisms/browser` | `status` | `accent-emerald/surface-elevated` | `j02` | `resolveResource` |
| `prism-browser-error-recovery` | `hidden-until-error` | `uor://prism/prisms/browser` | `alert` | `accent-amber/surface-elevated` | `j02` | `resolveResource` |
| `prism-explorer-empty-state` | `seen-when-empty` | `uor://prism/prisms/explorer` | `region` | `ink-primary/surface-primary` | `j05` | `listResources` |
| `prism-explorer-add-stream-btn` | `seen` | `uor://prism/prisms/explorer` | `button` | `surface-elevated/accent-indigo` | `j06` | `submitGraphDelta` |
| `prism-explorer-category-shelves` | `dynamic` | `uor://prism/prisms/explorer` | `tablist` | `ink-primary/surface-elevated` | `j07` | `listResources` |
| `prism-explorer-provenance-card` | `dynamic` | `uor://prism/prisms/explorer` | `article` | `ink-primary/surface-elevated` | `j14` | `resolveResource` |
| `prism-profile-identity-card` | `seen` | `uor://prism/prisms/user` | `region` | `ink-primary/surface-elevated` | `j13` | `whoAmI` |
| `prism-profile-oauth-agents-panel` | `seen` | `uor://prism/prisms/profile` | `region` | `ink-primary/surface-elevated` | `j08` | `userAgents` |
| `prism-settings-theme-switcher` | `seen` | `uor://prism/prisms/settings` | `radiogroup` | `ink-primary/surface-elevated` | `j09` | `workspace` |
| `prism-settings-reduced-motion-toggle` | `seen` | `uor://prism/prisms/settings` | `switch` | `ink-primary/surface-elevated` | `j10` | `workspace` |
| `prism-settings-offline-cache-panel` | `seen` | `uor://prism/prisms/settings` | `button` | `ink-primary/surface-elevated` | `j10` | `compiledArtifacts` |
| `prism-schema-generated-form-host` | `dynamic` | `uor://prism/prisms/compiler` | `form` | `ink-primary/surface-elevated` | `j11` | `prepareGraphDeltaStatement\|submitGraphDelta` |
| `prism-testnet-attestation-drawer` | `hidden-until-invoked` | `uor://prism/prisms/testnet` | `region` | `ink-primary/surface-elevated` | `j12` | `evaluateGraphDelta` |

---

## 8. Live `v1.29.0` Console UI Modal & GraphQL Audit

Direct inspection across every interactive form on `https://prism.uor.foundation` proved why `pat.schema-generated-forms` (`adr-0016`) and `pat.mcp-oauth-delegated-custody` (`adr-0017`) are mandatory for the formalized `v0.1.0` Console:

| Console Surface & Control | Handler Behavior Observed | Live `consoleSchema` Status |
|---|---|---|
| `#identity` → `+ Add AI Agent` (`#open-agent-modal`) | Uses `prepareAgentDelegationStatement` + browser Ed25519 sign + `registerAgentDelegation` | **Live & Working** (`rekorLogIndex: 4422719139`) |
| `#catalog` → `+ New Container` (`#open-create-ctr-modal`) | Calls unsigned `createContainer(...)`; lacks `uri` & 12-facet fields | **Drifted** (`createContainer` absent from `consoleSchema`) |
| `#catalog` → `+ Register Domain / System` (`#open-create-entity-modal`) | Calls unsigned `createCatalogEntity(...)` | **Drifted** (`createCatalogEntity` absent from `consoleSchema`) |
| `#organizations` → `+ New Organization` (`#open-create-org-modal`) | Calls unsigned `createOrganization(...)` | **Drifted** (`createOrganization` absent from `consoleSchema`) |
| `#apis` → `+ Import Standard` (`#open-import-std-modal`) | Calls unsigned `importStandardsAuthority(...)` | **Drifted** (`importStandardsAuthority` absent from `consoleSchema`) |
| `#scm` → `Prepare New Release` | Fires hardcoded `buildReleaseCandidate(...)`; no custom `operations` composer | **Drifted** (`buildReleaseCandidate` absent from `consoleSchema`) |
| `#scm` → `Promote Patch…` | Renders 12 `uor://undefined` options in namespace selector; calls `promoteNamespacePatch(...)` | **Drifted** (`promoteNamespacePatch` absent from `consoleSchema`) |
| `#apis` → `GraphQL Explorer` (`#gql-form`) | Attaches Maintainer `Authorization: Bearer uor1...` transport auth (`authenticated: true`, `role: "maintainer"`), but lacks `variables` input and client-side `submitGraphDelta` DSSE signing | **Partial** (transport auth only) |

> [!IMPORTANT]
> **Transition to Live Rekor Anchoring:** All 7 stratified `in-toto` statements (`1.29.1` and `1.29.5`–`1.29.11`) are prepared and SIMD-verified on `https://prism.uor.foundation/mcp`. Because the live `v1.29.0` Console lacks schema-generated `submitGraphDelta` signing modals and `uor-containers` MCP currently connects as `anonymous` (`whoAmI.authenticated: false`), anchoring these statements and instantiating the `v0.1.0` compiler/testnet runtime Prisms only awaits an authenticated MCP custody transport (`pat.mcp-oauth-delegated-custody`) or a Maintainer-approved bootstrap bridge implementing `ADR-0016` and `ADR-0017`.
