# Browser decision inventory

Each scope includes its nested functions. A changed row means the ordered list of scopes, predicate types or expressions changed. The full inventories include source positions and expressions. Run the [browser checks](browser-models.md) to regenerate them. The driver model row groups expressions projected by the compiler across all scopes.

Scope | Seed | Child | Changed | Operation | Inputs
---|---:|---:|---|---|---
`@driverModel` | 814 | 814 |  | Projected driverModel | `compiler.driverModule`
`accountProgressReceipt` | 10 | 10 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`advanceFlowRun` | 1 | 1 |  | Surface emission and flow response input | `models./artifacts/emission-policy.json`, `models./artifacts/flow-control-model.json`
`applyRoute` | 8 | 8 |  | Route selection, active panel and navigation actions | `ui.configuration.navigation`
`assemblyReadback` | 3 | 3 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`b64d` | 2 | 2 |  | Binary decoding, canonicalization and integrity checks | Browser API
`b64e` | 1 | 1 |  | Binary decoding, canonicalization and integrity checks | Browser API
`b64u` | 1 | 1 |  | Binary decoding, canonicalization and integrity checks | Browser API
`b64uD` | 1 | 1 |  | Binary decoding, canonicalization and integrity checks | Browser API
`bindButtonData` | 1 | 1 |  | DOM, clipboard, focus and media input/output | Browser API
`bindRow` | 17 | 17 |  | Row binding and event consent | `ui.dynamicControls`
`browserSamples` | 33 | 33 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`buildBearer` | 4 | 4 |  | Browser storage and credential input | Browser API
`callback` | 2 | 2 |  | Environment, preference and local state input | Browser API
`canonJsonStr` | 3 | 3 |  | Binary decoding, canonicalization and integrity checks | Browser API
`checkHandleLive` | 6 | 6 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`checkPersonalStatement` | 41 | 41 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`checkPrivatePlan` | 22 | 22 |  | Artifact and private handoff receipt checks | `graph.handoff`, `compiler.handoff`, `compiler.reviewSubject`
`checkSubmitted` | 10 | 10 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`checkTransitions` | 2 | 2 |  | Machine diagrams, fields, form selection and workspace actions | `graph.authoring`, `ui.configuration.authoring`, `ui.interactionFlows.workspace`
`checkedGraphOperations` | 41 | 41 |  | Graph input and prepared statement checks | `release.prepareDelta`, `statement.review`
`checkedReviewStatement` | 4 | 4 |  | Graph input and prepared statement checks | `release.prepareDelta`, `statement.review`
`closeDrawer` | 4 | 4 |  | DOM, clipboard, focus and media input/output | Browser API
`cmpSemver` | 6 | 6 |  | Binary decoding, canonicalization and integrity checks | Browser API
`commitAccountUpdate` | 25 | 25 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`copyTextWithFeedback` | 7 | 7 |  | DOM, clipboard, focus and media input/output | Browser API
`coversStandards` | 15 | 15 |  | Artifact and private handoff receipt checks | `graph.handoff`, `compiler.handoff`, `compiler.reviewSubject`
`createFlowRun` | 2 | 2 |  | Surface emission and flow response input | `models./artifacts/emission-policy.json`, `models./artifacts/flow-control-model.json`
`custodyAddOnly` | 1 | 1 |  | Browser storage and credential input | Browser API
`custodyGet` | 2 | 2 |  | Browser storage and credential input | Browser API
`custodyGetAllVaultKeys` | 15 | 15 |  | Browser storage and credential input | Browser API
`custodyPutMeta` | 3 | 3 |  | Browser storage and credential input | Browser API
`decodeJwtPayloadUnsafe` | 3 | 3 |  | Binary decoding, canonicalization and integrity checks | Browser API
`decodeUorcFrame` | 20 | 20 |  | Binary decoding, canonicalization and integrity checks | Browser API
`delegatedQuery` | 15 | 15 |  | Delegation input and account readback | `delegation.verify`, `account.agents`
`deriveDraftKey` | 4 | 4 |  | Browser storage and credential input | Browser API
`dismissScmDraft` | 5 | 5 |  | Proposal list, signature and revision input | `ui.dynamicControls`, `release.approval`, `release.promotion`
`displayHandoff` | 3 | 3 |  | Artifact and private handoff receipt checks | `graph.handoff`, `compiler.handoff`, `compiler.reviewSubject`
`draftRequest` | 10 | 10 |  | Request, response and receipt input | Browser API
`drawMachine` | 7 | 7 |  | Machine diagrams, fields, form selection and workspace actions | `graph.authoring`, `ui.configuration.authoring`, `ui.interactionFlows.workspace`
`editWorkspace` | 152 | 156 | yes | Machine diagrams, fields, form selection and workspace actions | `graph.authoring`, `ui.configuration.authoring`, `ui.interactionFlows.workspace`
`emitSurfaceViaGraphQL` | 5 | 5 |  | Surface emission and flow response input | `models./artifacts/emission-policy.json`, `models./artifacts/flow-control-model.json`
`enrollNewUserAccount` | 17 | 17 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`ensureLocalCustodyKey` | 6 | 6 |  | Browser storage and credential input | Browser API
`ensureScmInstalled` | 1 | 1 |  | Route selection, active panel and navigation actions | `ui.configuration.navigation`
`evaluateBrowserProbe` | 14 | 14 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`evaluateDiagnostic` | 12 | 12 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`executeMachine` | 11 | 11 |  | Machine diagrams, fields, form selection and workspace actions | `graph.authoring`, `ui.configuration.authoring`, `ui.interactionFlows.workspace`
`extractStreamEntities` | 14 | 14 |  | Discovery, categorization and stream display | `ui.configuration.display.streams`, `ui.dynamicControls`
`extractUorUris` | 6 | 6 |  | URI, history, collection rendering and app receipt input | `ui.configuration.display.reader`, `ui.configuration.openRoutes`, `ui.dynamicControls`
`finishGraphHandoff` | 24 | 24 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`generateAndRegisterAgent` | 6 | 6 |  | Delegation input and account readback | `delegation.verify`, `account.agents`
`getFlowControlModel` | 1 | 1 |  | Surface emission and flow response input | `models./artifacts/emission-policy.json`, `models./artifacts/flow-control-model.json`
`getOidcLinkNonce` | 4 | 4 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`gql` | 2 | 2 |  | Request, response and receipt input | Browser API
`gqlFull` | 24 | 24 |  | Request, response and receipt input | Browser API
`graphPredicate` | 6 | 6 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`handleAvatarFile` | 2 | 2 |  | DOM, clipboard, focus and media input/output | Browser API
`hydrateUserAccountFromRekor` | 41 | 41 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`inspectHandoff` | 20 | 20 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`installInteractions` | 173 | 175 | yes | Binding resolution, direct input guards and effect execution | `ui.interactions`, `ui.interactionFlows`
`isValidHandleLocal` | 14 | 14 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`linkOidcIdentity` | 28 | 28 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`loadConnectedAgents` | 10 | 10 |  | Delegation input and account readback | `delegation.verify`, `account.agents`
`loadExistingCustody` | 38 | 38 |  | Browser storage and credential input | Browser API
`loadHandoffFile` | 20 | 20 |  | Artifact and private handoff receipt checks | `graph.handoff`, `compiler.handoff`, `compiler.reviewSubject`
`loadPlatformData` | 33 | 32 | yes | Proposal list, signature and revision input | `ui.dynamicControls`, `release.approval`, `release.promotion`
`loadSchemaStudio` | 25 | 20 | yes | Schema selection and typed input conversion | `ui.configuration.display.studio`, `ui.dynamicControls`
`localPasskey` | 52 | 52 |  | Browser storage and credential input | Browser API
`machineField` | 1 | 1 |  | Machine diagrams, fields, form selection and workspace actions | `graph.authoring`, `ui.configuration.authoring`, `ui.interactionFlows.workspace`
`markContact` | 6 | 6 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`markLinked` | 9 | 9 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`mcpCall` | 19 | 19 |  | Request, response and receipt input | Browser API
`measureContrast` | 8 | 8 |  | DOM, clipboard, focus and media input/output | Browser API
`mergePersonalPrisms` | 10 | 10 |  | Pinned items and personal drawer rows | `ui.configuration.display`, `ui.dynamicControls`, `namespace.personal`
`mkDrawerCard` | 4 | 4 |  | Pinned items and personal drawer rows | `ui.configuration.display`, `ui.dynamicControls`, `namespace.personal`
`mkEl` | 2 | 2 |  | DOM, clipboard, focus and media input/output | Browser API
`mkUorBtn` | 1 | 1 |  | URI, history, collection rendering and app receipt input | `ui.configuration.display.reader`, `ui.configuration.openRoutes`, `ui.dynamicControls`
`module` | 19 | 19 |  | Environment, preference and local state input | Browser API
`normalizeHandleLocal` | 4 | 4 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`normalizeTypedItem` | 34 | 34 | yes | Discovery, categorization and stream display | `ui.configuration.display.streams`, `ui.dynamicControls`
`observeAccount` | 66 | 66 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`observeDelegation` | 12 | 12 |  | Delegation input and account readback | `delegation.verify`, `account.agents`
`observeHandoff` | 21 | 21 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`observeJourney` | 45 | 45 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`observePersonal` | 44 | 44 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`observeReview` | 32 | 32 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`openBrowserUri` | 31 | 31 | yes | URI, history, collection rendering and app receipt input | `ui.configuration.display.reader`, `ui.configuration.openRoutes`, `ui.dynamicControls`
`openCustodyDb` | 2 | 2 |  | Browser storage and credential input | Browser API
`openDrawer` | 5 | 5 |  | DOM, clipboard, focus and media input/output | Browser API
`openPersonalAppStage` | 52 | 52 | yes | URI, history, collection rendering and app receipt input | `ui.configuration.display.reader`, `ui.configuration.openRoutes`, `ui.dynamicControls`
`passkeySignature` | 8 | 8 |  | Browser storage and credential input | Browser API
`preparedStatement` | 3 | 3 |  | Graph input and prepared statement checks | `release.prepareDelta`, `statement.review`
`pushNotification` | 11 | 11 |  | DOM, clipboard, focus and media input/output | Browser API
`readOwnAccount` | 9 | 9 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`rebuildWorkspace` | 40 | 40 |  | Artifact and private handoff receipt checks | `graph.handoff`, `compiler.handoff`, `compiler.reviewSubject`
`recordAccountAction` | 14 | 14 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`recordPersonalCommit` | 7 | 7 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`refreshPersonalNamespacePrisms` | 30 | 30 |  | Proposal list, signature and revision input | `ui.dynamicControls`, `release.approval`, `release.promotion`
`refreshScmDrafts` | 57 | 57 |  | Proposal list, signature and revision input | `ui.dynamicControls`, `release.approval`, `release.promotion`
`registerAssistantToAccount` | 11 | 11 |  | Delegation input and account readback | `delegation.verify`, `account.agents`
`renderAccountProgress` | 28 | 28 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`renderAccountView` | 28 | 28 |  | UI preferences and identity display | `ui.interactionFlows`
`renderAvatarWidgets` | 25 | 25 |  | UI preferences and identity display | `ui.interactionFlows`
`renderBrowserSurface` | 81 | 78 | yes | URI, history, collection rendering and app receipt input | `ui.configuration.display.reader`, `ui.configuration.openRoutes`, `ui.dynamicControls`
`renderCustodySummary` | 20 | 20 |  | UI preferences and identity display | `ui.interactionFlows`
`renderDockPinned` | 3 | 3 |  | Pinned items and personal drawer rows | `ui.configuration.display`, `ui.dynamicControls`, `namespace.personal`
`renderDrawer` | 11 | 11 |  | Pinned items and personal drawer rows | `ui.configuration.display`, `ui.dynamicControls`, `namespace.personal`
`renderExplorer` | 12 | 12 | yes | Discovery, categorization and stream display | `ui.configuration.display.streams`, `ui.dynamicControls`
`renderHome` | 11 | 9 | yes | Pinned items and personal drawer rows | `ui.configuration.display`, `ui.dynamicControls`, `namespace.personal`
`renderMediaStage` | 10 | 10 | yes | Discovery, categorization and stream display | `ui.configuration.display.streams`, `ui.dynamicControls`
`renderOnboardingWizard` | 30 | 30 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`renderProfileFields` | 14 | 14 |  | UI preferences and identity display | `ui.interactionFlows`
`renderSettingsFavorites` | 3 | 3 |  | UI preferences and identity display | `ui.interactionFlows`
`renderStudioFields` | 32 | 32 |  | Schema selection and typed input conversion | `ui.configuration.display.studio`, `ui.dynamicControls`
`renderValNode` | 23 | 23 |  | URI, history, collection rendering and app receipt input | `ui.configuration.display.reader`, `ui.configuration.openRoutes`, `ui.dynamicControls`
`requireMatch` | 1 | 1 |  | Request, response and receipt input | Browser API
`resolveSurface` | 3 | 3 |  | Route selection, active panel and navigation actions | `ui.configuration.navigation`
`resumePins` | 7 | 7 |  | Artifact and private handoff receipt checks | `graph.handoff`, `compiler.handoff`, `compiler.reviewSubject`
`reviewHandoff` | 7 | 7 |  | Artifact and private handoff receipt checks | `graph.handoff`, `compiler.handoff`, `compiler.reviewSubject`
`reviewedProposal` | 4 | 4 |  | Proposal list, signature and revision input | `ui.dynamicControls`, `release.approval`, `release.promotion`
`revokeSelectedAssistant` | 24 | 24 |  | Delegation input and account readback | `delegation.verify`, `account.agents`
`routeFromHash` | 1 | 1 |  | Route selection, active panel and navigation actions | `ui.configuration.navigation`
`runCrossOsUserInteropCheck` | 57 | 57 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`runInPrismTestnet` | 9 | 9 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`runPrivateRow` | 12 | 12 |  | Artifact and private handoff receipt checks | `graph.handoff`, `compiler.handoff`, `compiler.reviewSubject`
`saveHandoff` | 6 | 6 |  | Artifact and private handoff receipt checks | `graph.handoff`, `compiler.handoff`, `compiler.reviewSubject`
`savePersonalPins` | 1 | 1 |  | Pinned items and personal drawer rows | `ui.configuration.display`, `ui.dynamicControls`, `namespace.personal`
`selectService` | 104 | 107 | yes | Machine diagrams, fields, form selection and workspace actions | `graph.authoring`, `ui.configuration.authoring`, `ui.interactionFlows.workspace`
`serviceField` | 1 | 1 |  | Machine diagrams, fields, form selection and workspace actions | `graph.authoring`, `ui.configuration.authoring`, `ui.interactionFlows.workspace`
`setOnboardingStep` | 5 | 4 | yes | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`setPresence` | 2 | 2 |  | UI preferences and identity display | `ui.interactionFlows`
`setScmNamespaceScope` | 10 | 10 |  | Proposal list, signature and revision input | `ui.dynamicControls`, `release.approval`, `release.promotion`
`setTheme` | 2 | 2 |  | UI preferences and identity display | `ui.interactionFlows`
`showContract` | 11 | 11 |  | Machine diagrams, fields, form selection and workspace actions | `graph.authoring`, `ui.configuration.authoring`, `ui.interactionFlows.workspace`
`showWorkspaceGraph` | 7 | 7 |  | Machine diagrams, fields, form selection and workspace actions | `graph.authoring`, `ui.configuration.authoring`, `ui.interactionFlows.workspace`
`signAndPromoteProposal` | 49 | 49 |  | Proposal list, signature and revision input | `ui.dynamicControls`, `release.approval`, `release.promotion`
`signAndPublishPersonalDraft` | 60 | 60 |  | Proposal list, signature and revision input | `ui.dynamicControls`, `release.approval`, `release.promotion`
`signAndSubmitDraft` | 83 | 83 |  | Proposal list, signature and revision input | `ui.dynamicControls`, `release.approval`, `release.promotion`
`signPaeB64` | 6 | 6 |  | Browser storage and credential input | Browser API
`signReviewedRow` | 10 | 10 |  | Proposal list, signature and revision input | `ui.dynamicControls`, `release.approval`, `release.promotion`
`stageAction` | 29 | 29 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`stageParts` | 20 | 20 |  | Artifact and private handoff receipt checks | `graph.handoff`, `compiler.handoff`, `compiler.reviewSubject`
`stepPersonalAppEvent` | 21 | 21 |  | URI, history, collection rendering and app receipt input | `ui.configuration.display.reader`, `ui.configuration.openRoutes`, `ui.dynamicControls`
`subscribeSource` | 11 | 11 |  | Discovery, categorization and stream display | `ui.configuration.display.streams`, `ui.dynamicControls`
`summarizeJourneys` | 8 | 8 |  | Journey observations, diagnostic and Testnet result checks | `testnet.inventory`, `ui.userJourneys`
`syncMediaSession` | 3 | 3 |  | DOM, clipboard, focus and media input/output | Browser API
`syncPersonalPrismsIntoDrawer` | 11 | 11 |  | Pinned items and personal drawer rows | `ui.configuration.display`, `ui.dynamicControls`, `namespace.personal`
`syncQuickControls` | 13 | 13 |  | UI preferences and identity display | `ui.interactionFlows`
`testTemporaryAssistant` | 25 | 25 |  | Delegation input and account readback | `delegation.verify`, `account.agents`
`toggleOnboardingSkip` | 3 | 3 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`toggleProfileDrawer` | 7 | 7 |  | DOM, clipboard, focus and media input/output | Browser API
`txt` | 1 | 1 |  | DOM, clipboard, focus and media input/output | Browser API
`unlinkOidcIdentity` | 25 | 25 |  | Identity, profile and enrollment inputs | `account.handle`, `account.progress`, `account.enrollment`, `ui.configuration.onboarding`
`uorBlake3Hex` | 20 | 20 |  | Binary decoding, canonicalization and integrity checks | Browser API
`updateStudioValue` | 9 | 9 |  | Schema selection and typed input conversion | `ui.configuration.display.studio`, `ui.dynamicControls`
`verifyEmissionBeforeRender` | 5 | 5 |  | Surface emission and flow response input | `models./artifacts/emission-policy.json`, `models./artifacts/flow-control-model.json`
`visibleProposals` | 15 | 15 |  | Proposal list, signature and revision input | `ui.dynamicControls`, `release.approval`, `release.promotion`
`waitForCausalWrite` | 24 | 24 |  | Request, response and receipt input | Browser API
`workspaceRequest` | 6 | 6 |  | Request, response and receipt input | Browser API
