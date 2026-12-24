import {installRecoveryPolicy} from './recovery-policy.mjs';
import {installSharedEditor} from './shared-editor.mjs';
import {installReadbackContext} from './readback-context.mjs';
import {installProposalDecisions} from './proposal-decisions.mjs';
import {installOperationReview} from './operation-review.mjs';
import {installGrantPolicy} from './grant-policy.mjs';
import {installGraphVersion} from './graph-version.mjs';
import {changePrivateRows} from './private-rows.mjs';
import {installStreamSession,installStreamRetry,installStreamIssuance} from './stream-session.mjs';
import {installRequestReview,installWorkerReview,installProjectionReview} from './worker-review.mjs';
import {installDrawerPolicy,installStagePlan,installStageTransition} from './stage-plan.mjs';
import {installNamespacePage} from './namespace-page.mjs';
import {installReaderMedia} from './reader-media.mjs';
import {installReaderOwner} from './reader-owner.mjs';
import {installReaderActions} from './reader-actions.mjs';
import {installReaderReset} from './reader-reset.mjs';
import {installReaderSession} from './reader-session.mjs';
import {installStagePorts} from './stage-ports.mjs';
import {installReaderFlow} from './reader-flow.mjs';
import {installStreamRoute} from './stream-route.mjs';
import {installSessionPins} from './session-pins.mjs';
import {installDisplaySession} from './display-session.mjs';
import {installDrawerOrder} from './drawer-order.mjs';
import {installStageCommit} from './stage-commit.mjs';
import {installNamespaceRefresh} from './namespace-refresh.mjs';
import {installStreamCollection} from './stream-collection.mjs';
import {installRecoveryPage} from './recovery-page.mjs';
import {installDrawerCollection} from './drawer-collection.mjs';
import {installAccountTransport} from './account-transport.mjs';
import {installAccountFlows} from './account-flows.mjs';
import {installAccountFlowsPolicy} from './account-flows-policy.mjs';
import {installAccountFlowsSession} from './account-flows-session.mjs';
import {installReadbackFlows,installReadbackDefault} from './readback-flows.mjs';
import {installAccountViews} from './account-views.mjs';
import {installEdgeResponse} from './edge-response.mjs';
import {installJourneyReadback} from './journey-readback.mjs';
import {installLivePreview} from './live-preview.mjs';
import {installLiveReadback,installLiveContinuity,installLiveApproval} from './live-readback.mjs';
import {installLiveVersion} from './live-version-review.mjs';
import {installPlatformView} from './platform-view.mjs';
import {installIssuerProfile} from './issuer-profile.mjs';
import {installIssuerRequests} from './issuer-requests.mjs';
import {installBrowserChecks} from './browser-checks.mjs';
import {installAssistantRegistration} from './assistant-registration.mjs';
import {installDirectoryDecisions} from './directory-decisions.mjs';
import {installHandoffTransaction} from './handoff-transaction.mjs';
import {installBrowsing} from './browsing.mjs';
import {installAccountSetup} from './account-setup.mjs';
import {installIdentityExchange} from './identity-exchange.mjs';
import {installIdentityObservations} from './identity-observations.mjs';
import {installAuthorityParts} from './authority-parts.mjs';
import {installSuccessorPolicy} from './successor-policy.mjs';
import {installEffectRoutes} from './effect-routes.mjs';
import {installCustodyCommit} from './custody-commit.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

import {installCatalogLocals} from './catalog-locals.mjs';
import {factorOperands} from './factor-operands.mjs';
import {installIssuerControls} from './authority-controls.mjs';
import {installIdentityBrowser} from './identity-browser.mjs';
import {installHandleBrowser} from './handle-browser.mjs';
import {installProgressBrowser} from './progress-browser.mjs';
import {installTextTest} from './named-text-test.mjs';
import {installPeerRules} from './peer-rules.mjs';
import {factorSpan} from './factor-span.mjs';
import {factorHeaders} from './factor-headers.mjs';
import {installWorkspaceEditor} from './workspace-editor.mjs';
import {installInteractionDispatch} from './interaction-dispatch.mjs';
import {installEditorFlows} from './editor-flows.mjs';
import {installEditorPolicy} from './editor-policy.mjs';
import {installSigningFlows} from './signing-flows.mjs';
import {installSetupFlows} from './setup-flows.mjs';
import {installEditorChoices} from './editor-choices.mjs';
import {installSelfTest} from './self-test.mjs';
import {installUnusedData} from './unused-data.mjs';
import {installInteractionRules} from './interaction-rules.mjs';
import {installCompilerParts} from './compiler-parts.mjs';
import {installMediaLabels} from './media-labels.mjs';
import {installBrowserProbes} from './browser-probes.mjs';
import {installLatestNavigation} from './latest-navigation.mjs';
import {installBrowsingOrder} from './browsing-order.mjs';
import {installIssuerPages} from './issuer-pages.mjs';
import {installIssuerUi} from './issuer-ui.mjs';
import {installIssuerForms} from './issuer-forms.mjs';
import {installIssuerExchange} from './issuer-exchange.mjs';
import {installInteractionPolicy} from './interaction-policy.mjs';
import {installFlatPaths} from './flat-paths.mjs';
import {installEdgeDispatch} from './edge-dispatch.mjs';
import {installPeerAddress} from './peer-address.mjs';
const identity='398d347aa93b5d06d0267db416c1855e2b5f94f21ad8af137a85faf676461449';
const factored='d49cef419ad9de26dd403e7655065b448498704b1fb7c3a50cb5f251b5dd4c89';
const issuer='d2d1f9b2dcb109e0d8d370a6dd80f304e73a004e06262054140fe8c2a0427d08';
function installCombinedPreview(source,lib){
 for(const step of [installLiveVersion,installLiveReadback,installLiveContinuity,installLiveApproval,installLivePreview])
   step(source,lib);
}
// The reviewed ordered browser supplies its own readback rules. Apply
// only the drawer projection and the offline worker correction here.
function installSharedBrowser(source,lib,host){
 const finish=installDrawerCollection(source,lib,host);
 installRecoveryPage(source,lib);
 return finish;
}
function installCombinedBrowser(source,lib,host){
 installEdgeDispatch(source,lib,host);
 installUnusedData(source,lib);
 return installEditorFlows(source,lib,host);
}
// Compile all three controller guards together, then switch the rule
// sets in one rebuild. The reader step already installs stream routing.
function installCombinedFlows(source,lib,host){
 installDisplaySession(source,lib,host);
 installSessionPins(source,lib,host);
 const finish=[installReaderFlow,installEditorPolicy,installAccountFlows]
   .map(step=>step(source,lib,host));
 return ()=>{for(const apply of finish)apply()};
}
// Compile the guards together, then switch the four model inputs at once.
function installCutover(source,lib,host){
 const finish=[installStagePlan,installNamespacePage,installAccountFlowsSession,installReadbackFlows]
  .map(step=>step(source,lib,host));
 return ()=>{for(const apply of finish)apply()};
}
// Use the validated transition in place of the initial stage plan.
// Install all five guards before changing any of the model inputs.
function installEnrollment(source,lib,host){
 const finish=[installStageTransition,installNamespacePage,installAccountFlowsSession,installReadbackFlows,installSetupFlows]
  .map(step=>step(source,lib,host));
 return ()=>{for(const apply of finish)apply()};
}
// Drawer policy includes the transition fix. Compile the seven guards
// in one pass before the runtime starts consuming the new models.
function installPrivateRows(source,lib,host){
 return installCombinedEnrollment(source,lib,host,changePrivateRows);
}
function installCombinedEnrollment(source,lib,host,extend){
 const finish=[installDrawerPolicy,installNamespacePage,installAccountFlowsSession,installReadbackFlows,
  installSetupFlows,(s,l,h)=>installInteractionDispatch(s,l,h,extend),installWorkerReview].map(step=>step(source,lib,host));
 return ()=>{for(const apply of finish)apply()};
}
// Apply the two checked stream steps to the drawer projection in order.
// Restore the original browser model until its replacement guard is compiled.
function installSharedEnrollment(source,lib,host){
 const original=source.runtime.browsing;
 installDrawerPolicy(source,lib,host)();
 installStreamSession(source,lib,host)();
 const stream=installStreamRetry(source,lib,host);
 source.runtime.browsing=original;
 const finish=[installNamespacePage,installAccountFlowsSession,installReadbackDefault,
  installSetupFlows,(s,l,h)=>installInteractionDispatch(s,l,h,changePrivateRows),
  installRequestReview].map(step=>step(source,lib,host));
 return ()=>{stream();for(const apply of finish)apply()};
}
const variants=new Map([
 ['--self-test',['shared-interactions','self-test',installSelfTest,'7199852d9fb6b197acc9ac00bf8b8a3db9a66ca0572744880a625d6179a3b7c2','9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f']],
 ['--shared-interactions',['shared-exchange','shared-interactions',installInteractionPolicy,'a33da371a5eedf90037141f81d626571573e488fa0d9d70fe9628ecce285f457','7199852d9fb6b197acc9ac00bf8b8a3db9a66ca0572744880a625d6179a3b7c2']],
 ['--shared-exchange',['recovery-policy','shared-exchange',installIssuerExchange,'c915ebacf6317e0239b60f7ce122afbd78adcc2a483c5b5e68b88f68dbc3bc69','a33da371a5eedf90037141f81d626571573e488fa0d9d70fe9628ecce285f457']],
 ['--recovery-policy',['shared-forms','recovery-policy',installRecoveryPolicy,'77801a811bd2da72f6d26a91eca121cd33f9136eeb166dae05c98c5cef7dbbd8','c915ebacf6317e0239b60f7ce122afbd78adcc2a483c5b5e68b88f68dbc3bc69']],
 ['--shared-forms',['shared-editor','shared-forms',installIssuerForms,'816ccf387bfea67d401fbf70f50d7b0c53b572f754c504f04a2535e19e5a4487','77801a811bd2da72f6d26a91eca121cd33f9136eeb166dae05c98c5cef7dbbd8']],
 ['--shared-editor',['proposal-editor','shared-editor',installSharedEditor,'307a71f295261fa8313e343c18b73d9b1b27f254f4d1155d6f7e27ebc728be73','816ccf387bfea67d401fbf70f50d7b0c53b572f754c504f04a2535e19e5a4487']],
 ['--readback-context',['proposal-decisions','readback-context',installReadbackContext,'1d51b81abee018b73ca523c9349da9f8d6bd33e0348a0714bba1092e85d16a73','c8535b01f2cd66a19d7ca8762219238758cde8f7c8f02d699fbe8bc0140bed35']],
 ['--stream-issuance',['shared-enrollment','stream-issuance',installStreamIssuance,
   '5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2','b3ab72e8efc4c62b0678d777d4611393bd34ec3fc6c6a049056a37a66d0bcbde']],
 ['--proposal-decisions',['operation-review','proposal-decisions',installProposalDecisions,'f68290ecd837d1bfa3ca01547acc4a20dd3d4326f0a7b5ee02eb737511b686cf','1d51b81abee018b73ca523c9349da9f8d6bd33e0348a0714bba1092e85d16a73']],
 ['--grant-ui',['operation-review','grant-ui',installIssuerUi,'f68290ecd837d1bfa3ca01547acc4a20dd3d4326f0a7b5ee02eb737511b686cf','5f626c4cd653be5a5c01ea8e9032e3e433224e3485f15c979753ba5e3c3d1f8b']],
 ['--operation-review',['grant-version','operation-review',installOperationReview,'7514e4cb0fbcd4ab3abc55641dd8d5fa66d76f23d242d5427fe633be4cdfe8ff','f68290ecd837d1bfa3ca01547acc4a20dd3d4326f0a7b5ee02eb737511b686cf']],
 ['--proposal-editor',['proposal-decisions','proposal-editor',installEditorChoices,'1d51b81abee018b73ca523c9349da9f8d6bd33e0348a0714bba1092e85d16a73','307a71f295261fa8313e343c18b73d9b1b27f254f4d1155d6f7e27ebc728be73']],
 ['--editor-choices',['combined-enrollment','editor-choices',installEditorChoices,
   '54f2c2b8855bf6203fab0281664bbe036e4db7411da5fc532ac6cda45ca9ce2a','d803af5e11804726393ef1463409ee4a9adaf2016b87b354182b79014f9a5b7b']],
 ['--grant-version',['grant-policy','grant-version',installGraphVersion,'05dc63908db6b320234c700c4ea0a74e06cb1955ba9e86293ccb5fcf3ef0b807','7514e4cb0fbcd4ab3abc55641dd8d5fa66d76f23d242d5427fe633be4cdfe8ff']],
 ['--grant-policy',['shared-enrollment','grant-policy',installGrantPolicy,'5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2','05dc63908db6b320234c700c4ea0a74e06cb1955ba9e86293ccb5fcf3ef0b807']],
 ['--shared-enrollment',['reader-signing','shared-enrollment',installSharedEnrollment,
   'd8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2']],
 ['--issuer-ui',['shared-enrollment','issuer-ui',installIssuerUi,
   '5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2','14b40ff41bcf5a710d8d19b878345eea071f8dde8af1b96bff3c4699cbd0b8df']],
 ['--issuer-forms',['shared-enrollment','issuer-forms',installIssuerForms,
   '5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2','5809fabde3394de4f1eaa6a8eddb9ace357ea14573a9497c2834bc5e96ceb3ae']],
 ['--issuer-exchange',['shared-enrollment','issuer-exchange',installIssuerExchange,
   '5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2','d3a4315b31726bc7f25004c184e579f9e9c7186ce929acf8788074e04c3b95ff']],
 ['--interaction-policy',['shared-enrollment','interaction-policy',installInteractionPolicy,
   '5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2','f302d30c5b57c7e26a0fdd4cd8dcf51b94156be5404cd4bbecba22593b366007']],
 ['--stream-retry',['stream-session','stream-retry',installStreamRetry,
   '1282595277ada29f54bfd3445895acff6c21f3088704b56f3f9d55f8b81a3e0c','941a2dc8b11a5e8cff0b975c8e8874f9543a62f184182e033ad31aaaf1809f5b']],
 ['--graph-version',['combined-enrollment','graph-version',installGraphVersion,
   '54f2c2b8855bf6203fab0281664bbe036e4db7411da5fc532ac6cda45ca9ce2a','a22463b2f9adeeeadb87bcf6c51e3ecf376161f0483815ae0b265e9d3416c190']],
 ['--stream-session',['combined-enrollment','stream-session',installStreamSession,
   '54f2c2b8855bf6203fab0281664bbe036e4db7411da5fc532ac6cda45ca9ce2a','1282595277ada29f54bfd3445895acff6c21f3088704b56f3f9d55f8b81a3e0c']],
 ['--private-rows',['reader-signing','private-rows',installPrivateRows,
   'd8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','05fb6138d196370426eb2225c036dabb8056d358d9755d7570eb6cdf276b309b']],
 ['--combined-enrollment',['reader-signing','combined-enrollment',installCombinedEnrollment,
   'd8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','54f2c2b8855bf6203fab0281664bbe036e4db7411da5fc532ac6cda45ca9ce2a']],
 ['--enrollment',['reader-signing','enrollment',installEnrollment,
   'd8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1']],
 ['--setup-flows',['reader-signing','setup-flows',installSetupFlows,
   'd8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','fe4c0693b976c58f4e1da2e65b307e7016ecd2c7c903a7565c61a15719cdfa0d']],
 ['--cutover',['reader-signing','cutover',installCutover,
   'd8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','9cd89c0fa91e79fbd56410ab898f821f41a5f06990d05970af5d7426e5b62b5e']],
 ['--request-review',['reader-signing','request-review',installRequestReview,'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','28cbccd01713e03d0d40f3faa9c7dfd4da6c4802beffba21ecaeca9f7e61dfc5']],
 ['--projection-review',['reader-signing','projection-review',installProjectionReview,'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','efe670991b4f842ad424cc2d640cb3107317eb9471ecf06b652f6d4b3418f97c']],
 ['--worker-review',['reader-signing','worker-review',installWorkerReview,'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','de539338004304a4a37bbef9949dc629beb62756700512d79d4795f924ca2fe6']],
 ['--drawer-policy',['reader-signing','drawer-policy',installDrawerPolicy,'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','1be8a6bfeea5cac456e2edca5863bd49a5645881af068ce592e9cc433d731b06']],
 ['--stage-transition',['reader-signing','stage-transition',installStageTransition,'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','2f992d5b608a1777fd0e3adc7128f470c92aebb4399c93e5e6d2119dc39e009d']],
 ['--stage-plan',['reader-signing','stage-plan',installStagePlan,'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','1979e06385122dc48b65ecbc303bd885a62d5e229861ed898ee7084a73bdfbbc']],
 ['--namespace-page',['reader-signing','namespace-page',installNamespacePage,
   'd8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0','d2edc57747c3f2b7280328d5770925656a53f405f0f661f9fcb56e8fb3d72b88']],
 ['--reader-signing',['reader-media','reader-signing',installSigningFlows,
   'b689766bc5afce53cf401b25bdbdc158b5b20f34cce0951e8fb6af95ead2593b','d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0']],
 ['--reader-media',['reader-owner','reader-media',installReaderMedia,'9b0920a0a5de29159a560c85a4247cc49bd34400378dcd3c893252b8941ca44d','b689766bc5afce53cf401b25bdbdc158b5b20f34cce0951e8fb6af95ead2593b']],
 ['--signing-flows',['combined-flows','signing-flows',installSigningFlows,
   'c1194cc961fc2da37f45bb2ce19875d2b5b0bb2572e096b202ebd74bf2d1a613','6376f76ae2c92eb386ec5cdeaa8e44144a3219d910013eb154fb02350f9e8761']],
 ['--reader-owner',['reader-actions','reader-owner',installReaderOwner,
   'a67fd8eb79edd707a5d00e9c6923396a3f3c39d6c5e463cc2fc06661bf5232c9','9b0920a0a5de29159a560c85a4247cc49bd34400378dcd3c893252b8941ca44d']],
 ['--reader-actions',['reader-reset','reader-actions',installReaderActions,
   'ae4a084b4742f75bac480a939b57bee43378178a3391f521d3f2d2d9ccb5c241','a67fd8eb79edd707a5d00e9c6923396a3f3c39d6c5e463cc2fc06661bf5232c9']],
 ['--reader-reset',['reader-session','reader-reset',installReaderReset,
   '1638ad93aa9a87d2f4b65af26700d7ee5d173b4d4cb074dceca9cde7bd57cf51','ae4a084b4742f75bac480a939b57bee43378178a3391f521d3f2d2d9ccb5c241']],
 ['--reader-session',['combined-ports','reader-session',installReaderSession,
   '7204f2e76392625660c3acf584fcddff9ba4ed59626ad6a1a1f6498873efeb87','1638ad93aa9a87d2f4b65af26700d7ee5d173b4d4cb074dceca9cde7bd57cf51']],
 ['--combined-ports',['combined-flows','combined-ports',installStagePorts,
   'c1194cc961fc2da37f45bb2ce19875d2b5b0bb2572e096b202ebd74bf2d1a613','7204f2e76392625660c3acf584fcddff9ba4ed59626ad6a1a1f6498873efeb87']],
 ['--combined-flows',['combined-browser','combined-flows',installCombinedFlows,
   '72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800','c1194cc961fc2da37f45bb2ce19875d2b5b0bb2572e096b202ebd74bf2d1a613']],
 ['--stage-ports',['reader-flow','stage-ports',installStagePorts,
   '0efd278a219739c627e9e4095631d499219d7fbd642db495c652868cea64e11d','d8ab0d0c58d304323e776ccc25df30ceafc71a0b0f1963ce3c673e92487a10f7']],
 ['--reader-flow',['session-pins','reader-flow',installReaderFlow,
   '385361435b30b3d09daee9a49b2e72dd9997c4bc5cf26c33da9155746c5bbde1','0efd278a219739c627e9e4095631d499219d7fbd642db495c652868cea64e11d']],
 ['--stream-route',['combined-browser','stream-route',installStreamRoute,
   '72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800','0a2cbf79017140c20287be59ebb82cb0d0b8bc676b2371898aa8ae7e2a38c193']],
 ['--session-pins',['combined-session','session-pins',installSessionPins,
   'e0206a82b7f809977fc1f3cf8639db1452c6610932b61fb9f645386d618ab5ed','385361435b30b3d09daee9a49b2e72dd9997c4bc5cf26c33da9155746c5bbde1']],
 ['--combined-session',['combined-browser','combined-session',installDisplaySession,
   '72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800','e0206a82b7f809977fc1f3cf8639db1452c6610932b61fb9f645386d618ab5ed']],
 ['--combined-browser',['browser-order','combined-browser',installCombinedBrowser,
   '8360bb8d0003a6077bcfe30b6b2901c479fe3194561f430f45f1e06cec25f4cc','72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800']],
 ['--account-flows',['issuer-transport','account-flows',installAccountFlows,
   'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','201db9530fb5dbf874d4b80bcbe49e8fa4a763585cc12e860b0af221b18a22f2']],
 ['--readback-flows',['combined-browser','readback-flows',installReadbackFlows,
   '72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800','eccf7716b625c1ed25f756062a3cd2d6d73d5839d64a42b5e56a7d1c38b6be05']],
 ['--readback-default',['combined-browser','readback-default',installReadbackDefault,
   '72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800','b3f77dee27cbacaef22be599d2b576e5a5fe840de575bddb13066a1f8a0459f4']],
 ['--account-flows-policy',['issuer-transport','account-flows-policy',installAccountFlowsPolicy,
   'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','9a772b42e5310a9d6c64f08434a14d2d932efa6fe2b61aff1d6b3ebd0c2f30ad']],
 ['--account-flows-session',['issuer-transport','account-flows-session',installAccountFlowsSession,
   'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','990129c22f749ca76ae696eaecd393e03467046524f688a6eaccfac92e00082d']],
 ['--edge-dispatch',['recovery-page','edge-dispatch',installEdgeDispatch,
   'f78d6e9fb7e77d43624a8252b45fbc95604b0452eef383f8a0f5983b03ba0e9e','0236dabf2bb9051482a4ba283433bbc1d90ddc1be7de3113205075f20d11d4f1']],
 ['--editor-flows',['issuer-transport','editor-flows',installEditorFlows,
   'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','e74f6a43b5b8954b63e5af6eb864df5ebc02ffbd7b242de21b82ea29eb54c451']],
 ['--editor-policy',['editor-flows','editor-policy',installEditorPolicy,
   'e74f6a43b5b8954b63e5af6eb864df5ebc02ffbd7b242de21b82ea29eb54c451','a930909e2d1f5788843c1a937ffa62e47a8dea45720d527adbdc8fc5e105f246']],
 ['--combined-editor',['combined-browser','combined-editor',installEditorPolicy,
   '72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800','6ac03e7025e4f0f271ccf3030e9ea71063a2ef21c1a4fde2ffc933766b90b1d1']],
 ['--unused-data',['drawer-order','unused-data',installUnusedData,
   'abf14aef22e6eaf77db281fe3ffb5e394ec03ab35bd0d7197e20baa97e140832','ed641a93456c5286920e74fc1592173aadc2f19239c74288f8e8b0980b4f713c']],
 ['--interaction-dispatch',['issuer-transport','interaction-dispatch',installInteractionDispatch,
   'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','bc231cc76dceaf6a84c3d0ce9962103de7544b70a3533fda628f0d3153128ede']],
 ['--ordered-readback',['latest-order','ordered-readback',installJourneyReadback,
   '0f1db844525f7511227ec4126d2afcd63ac8ea41847ed6488da2811d78318b90','c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67']],
 ['--journey-readback',['issuer-transport','journey-readback',installJourneyReadback,
   'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','15a11c4a67960ac1aac53370b2c70d5e242188c40bab9ddb74c69fc7d39edde0']],
 ['--account-transport',['combined-account-views','account-transport',installAccountTransport,'5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8','d9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d']],
 ['--combined-account-views',['browser-probes','combined-account-views',installAccountViews,'b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708','5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8']],
 ['--account-views',['combined-live','account-views',installAccountViews,'6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be','9657d6bb650d4e4c2d146d3eeb9618987a1699fbd9a6fa45b8863b597c9f9b9f']],
 ['--edge-response',['combined-live-preview','edge-response',installEdgeResponse,'6651655412c6415b005da2f266ac75170c4c3470b65d19834bb4c4038c14afce','51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e']],
 ['--combined-live-preview',['combined-paths','combined-live-preview',installCombinedPreview,
   '352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8','6651655412c6415b005da2f266ac75170c4c3470b65d19834bb4c4038c14afce']],
 ['--platform-view',['issuer-browser-checks','platform-view',installPlatformView,'5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757','3780ce3fddf01949da52b0421f7dfea365b0260e894184184cd4a9aea7c4550f']],
 ['--live-preview',['live-approval','live-preview',installLivePreview,'130ee59016490023b5e9368ba547b38716b8026cca93d2afc765a3b01183601a','b3b26e96cd3c2b9e2891da4d0884badab4801b357f88341d7a477e2915be7552']],
 ['--live-approval',['live-continuity','live-approval',installLiveApproval,'f56572cc5832b59025a2b8aa775ba4114bddc4f30558223336acc49a60ae38a6','130ee59016490023b5e9368ba547b38716b8026cca93d2afc765a3b01183601a']],
 ['--live-continuity',['live-readback','live-continuity',installLiveContinuity,'4550c7e6114eeabfa79b86367af5f1ea1d73f6f115a35b49e24f7734ebc0352c','f56572cc5832b59025a2b8aa775ba4114bddc4f30558223336acc49a60ae38a6']],
 ['--live-readback',['live-version','live-readback',installLiveReadback,'4381b08108de40760763a26e5b04432b5764419dddb11b37ee9278ce1cee71ba','4550c7e6114eeabfa79b86367af5f1ea1d73f6f115a35b49e24f7734ebc0352c']],
 ['--live-version',['issuer-browser-checks','live-version',installLiveVersion,'5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757','4381b08108de40760763a26e5b04432b5764419dddb11b37ee9278ce1cee71ba']],
 // The steps for buttons, identity and account setup on the combined image.
 ['--recovery-page',['issuer-transport','recovery-page',installRecoveryPage,
   'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','f78d6e9fb7e77d43624a8252b45fbc95604b0452eef383f8a0f5983b03ba0e9e']],
 ['--display-session',['browser-order','display-session',installDisplaySession,
   '8360bb8d0003a6077bcfe30b6b2901c479fe3194561f430f45f1e06cec25f4cc','1550aa33a687512589f4c3e5cf1600846d42d695957a93b08a03d13e09935754']],
 ['--browser-order',['stage-commit','browser-order',installDrawerOrder,
   'a5a8da0ef350708561adf847dd2cca285088e5ce4d1181b9a34de08fd208a364','8360bb8d0003a6077bcfe30b6b2901c479fe3194561f430f45f1e06cec25f4cc']],
 ['--drawer-order',['namespace-refresh','drawer-order',installDrawerOrder,
   'b0a69a79f0fc5998a3f37c23cb4cc299162c8c8ccca989fff1f8cc0a1c58c1fb','abf14aef22e6eaf77db281fe3ffb5e394ec03ab35bd0d7197e20baa97e140832']],
 ['--namespace-refresh',['shared-browser','namespace-refresh',installNamespaceRefresh,'51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb','b0a69a79f0fc5998a3f37c23cb4cc299162c8c8ccca989fff1f8cc0a1c58c1fb']],
 ['--stage-commit',['stream-collection','stage-commit',installStageCommit,
   '2a91b5dac45233af73586435b9cf8dd63fdcfe8ad3d86ad0cdb319d02ff3c903','a5a8da0ef350708561adf847dd2cca285088e5ce4d1181b9a34de08fd208a364']],
 ['--stream-collection',['shared-browser','stream-collection',installStreamCollection,
   '51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb','2a91b5dac45233af73586435b9cf8dd63fdcfe8ad3d86ad0cdb319d02ff3c903']],
 ['--shared-browser',['ordered-readback','shared-browser',installSharedBrowser,
   'c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67','51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb']],
 ['--drawer-collection',['ordered-readback','drawer-collection',installDrawerCollection,
   'c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67','207ce1816ffd020e7525606e9cde2b71f9ef29321e1c957c5b888336d940a69d']],
 ['--latest-navigation',['issuer-transport','latest-navigation',installLatestNavigation,
   'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','7e3d14de5b98caa6b5a0ef841c596f64a3b1b36d697355d25f33d44d6a2993b0']],
 ['--latest-order',['browsing-order','latest-order',installLatestNavigation,
   'aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4','0f1db844525f7511227ec4126d2afcd63ac8ea41847ed6488da2811d78318b90']],
 ['--browsing-order',['issuer-transport','browsing-order',installBrowsingOrder,
   'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4']],
 ['--issuer-transport',['account-transport','issuer-transport',installIssuerPages,
   'd9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536']],
 ['--issuer-pages',['combined-account-views','issuer-pages',installIssuerPages,
   '5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8','61f5683c7290e5af58f4be12f48349d27bf629a158e266df8c5ca254473c1fec']],
 ['--browser-probes',['combined-response','browser-probes',installBrowserProbes,
   '515d805dd84e15a9c847812a1dc30bbca80bd7c26a8c1a9afe200f41d53b0e7e','b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708']],
 ['--combined-response',['combined-live','combined-response',installEdgeResponse,
   '6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be','515d805dd84e15a9c847812a1dc30bbca80bd7c26a8c1a9afe200f41d53b0e7e']],
 ['--combined-live',['media-labels','combined-live',installCombinedPreview,
   'b991ffdf864f731d5317922542672bfc31b8ae55c8cc4e609effe42dfc503366','6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be']],
 ['--media-labels',['shared-plans','media-labels',installMediaLabels,
   '8c7abbdffd0fef0cfd49f37a7f9000f95d1e98ec7885947a65ed58a4769258e6','b991ffdf864f731d5317922542672bfc31b8ae55c8cc4e609effe42dfc503366']],
 ['--shared-plans',['platform-paths','shared-plans',installCompilerParts,
   '7e0bf5e73702427a93435aae4759fdd83b49107b39a1d122d6fa2bd3a6080608','8c7abbdffd0fef0cfd49f37a7f9000f95d1e98ec7885947a65ed58a4769258e6']],
 ['--platform-paths',['browsing-platform','platform-paths',installFlatPaths,
   'b60e1b3826fa26a4bcac1a6a3da2ebe81fd9acc41baf3757345732aa0b7d68cc','7e0bf5e73702427a93435aae4759fdd83b49107b39a1d122d6fa2bd3a6080608']],
 ['--browsing-platform',['browsing','browsing-platform',installPlatformView,
   'f94525acd581958deb4854d5f88c4fb0d3c200e821568ed94a3d88f024ac735f','b60e1b3826fa26a4bcac1a6a3da2ebe81fd9acc41baf3757345732aa0b7d68cc']],
 ['--browsing-paths',['browsing','browsing-paths',installFlatPaths,
   'f94525acd581958deb4854d5f88c4fb0d3c200e821568ed94a3d88f024ac735f','a31e6353237ac27ccd84557dc5b9f09c432d57f215bb8ca8fd305901b01459e7']],
 ['--browsing',['combined-setup','browsing',installBrowsing,
   '58ffec7b4d41aade444bf9dd53d9a34bbbeda4889bc69e5a7cd189be763e35ec','f94525acd581958deb4854d5f88c4fb0d3c200e821568ed94a3d88f024ac735f']],
 ['--combined-paths',['combined-setup','combined-paths',installFlatPaths,
   '58ffec7b4d41aade444bf9dd53d9a34bbbeda4889bc69e5a7cd189be763e35ec','352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8']],
 ['--combined-setup',['combined-identity','combined-setup',installAccountSetup,
   'dd5a7da11113b10f7fb1863f952471017bb55dcc7d68b790ca1dcb774309525c','58ffec7b4d41aade444bf9dd53d9a34bbbeda4889bc69e5a7cd189be763e35ec']],
 ['--combined-identity',['combined-interaction','combined-identity',installIdentityExchange,
   'e8293e7081bf1d2e41d661000a76eff69b0e547d97cf45b17f43039fedc16475','dd5a7da11113b10f7fb1863f952471017bb55dcc7d68b790ca1dcb774309525c']],
 ['--combined-interaction',['issuer-browser-checks','combined-interaction',installInteractionRules,
   '5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757','e8293e7081bf1d2e41d661000a76eff69b0e547d97cf45b17f43039fedc16475']],
 ['--account-setup',['identity-exchange','account-setup',installAccountSetup,
   '9346d9bab02795aac70b68abf4c93a63aa9b6e0543987d22e94d2cfbeb068260','7bf1ae95647b53c4bdf42d2bc0a90e73c237595b3c4025e9097b1f252942e591']],
 ['--identity-exchange',['transaction-editor','identity-exchange',installIdentityExchange,
   '263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e','9346d9bab02795aac70b68abf4c93a63aa9b6e0543987d22e94d2cfbeb068260']],
 ['--issuer-browser-checks',['issuer-registration','issuer-browser-checks',installBrowserChecks,'d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56','5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757']],
 ['--issuer-registration',['issuer-profile','issuer-registration',installAssistantRegistration,'ac6c127ea4507c9ebe36d180b63dba1d30d341dd33698fcf3c9fa35050c06224','d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56']],
 ['--issuer-profile',['issuer-requests','issuer-profile',installIssuerProfile,'493f4ccdb15df8adb865e6ff8ceef0baf6f517ef04a2ab473e2efef14062453e','ac6c127ea4507c9ebe36d180b63dba1d30d341dd33698fcf3c9fa35050c06224']],
 ['--issuer-requests',['transaction-editor','issuer-requests',installIssuerRequests,'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e','493f4ccdb15df8adb865e6ff8ceef0baf6f517ef04a2ab473e2efef14062453e']],
 ['--browser-checks',['assistant-registration','browser-checks',installBrowserChecks,'fa54bf64519aa05e8b8da02f3f96afeeff6dd18fb6952ad5df5052d95fe7c0dc','e57a85288b203d10ac9c9925b7ec60c2684595d33040efce5846fafdefc47009']],
 ['--flat-paths',['interaction-rules','flat-paths',installFlatPaths,
   '9ad31f1b0a415c702a71ad504f8ba3b960ed344885f83a72abcc8e5e3430e8d6','4ae6785b81b2345dc6b017bda750fadee0a1cea52ab205dac0e84af621ca8876']],
 ['--interaction-rules',['transaction-editor','interaction-rules',installInteractionRules,
   '263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e','9ad31f1b0a415c702a71ad504f8ba3b960ed344885f83a72abcc8e5e3430e8d6']],
 ['--assistant-registration',['transaction-editor','assistant-registration',installAssistantRegistration,'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e','fa54bf64519aa05e8b8da02f3f96afeeff6dd18fb6952ad5df5052d95fe7c0dc']],
 ['--transaction-editor',['directory-transaction','transaction-editor',installWorkspaceEditor,'36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de','263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e']],
 ['--observed-editor',['identity-observations','observed-editor',installWorkspaceEditor,
   '99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354','9bea3a7a8d4649511762bc1c4c8df4518e9d71463a8c33a17127897ba6fe9773']],
 ['--authority-editor',['authority-text','authority-editor',installWorkspaceEditor,
   'd96a42f5adce09312cc5270389e938c03bc409909e652c2dd8a6a31c022d3548','c20e4001a2564dc95305754b515f51a658783fd557ebec34c71387f37b4389ef']],
 ['--directory-decisions',['identity-observations','directory-decisions',installDirectoryDecisions,'99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354','ff4f333d34b21409935cb044a7e9d9a1e13d47e7aca072b83003346fd8dcc08c']],
 ['--directory-transaction',['directory-decisions','directory-transaction',installHandoffTransaction,
   'ff4f333d34b21409935cb044a7e9d9a1e13d47e7aca072b83003346fd8dcc08c','36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de']],
 ['--handoff-transaction',['identity-observations','handoff-transaction',installHandoffTransaction,
   '99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354','1b67562fdfb03ce257154b2e1ae71c517302b4833ea36176a16c2531d5a600b1']],
 ['--identity-observations',['authority-text','identity-observations',installIdentityObservations,'d96a42f5adce09312cc5270389e938c03bc409909e652c2dd8a6a31c022d3548','99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354']],
 ['--authority-text',['authority-parts','authority-text',installTextTest,'91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2','d96a42f5adce09312cc5270389e938c03bc409909e652c2dd8a6a31c022d3548']],
 ['--authority-parts',['successor-policy','authority-parts',installAuthorityParts,'9571739dda285a1985c42c70832f384add5c6ebef1f6a55ced67189d5953345a','91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2']],
 ['--successor-policy',['custody-commit','successor-policy',installSuccessorPolicy,
   'cc6c9f96b9987a6790b932ae95aa2777bd2d8461bf5466dd1c90a7b9ed77163e','9571739dda285a1985c42c70832f384add5c6ebef1f6a55ced67189d5953345a']],
 ['--custody-commit',['routed-headers','custody-commit',installCustodyCommit,
   '6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9','cc6c9f96b9987a6790b932ae95aa2777bd2d8461bf5466dd1c90a7b9ed77163e']],
 ['--text-present',['progress-browser','text-present',installTextTest,
   '70a6db96e7b252d434dce465c52b07983d093a59ab40f5d9f506389146cc8266','f7b8c7a815e5755e7757caba6cb668eba684f51225d7fa45ebc4b1f40a189995']],
 ['--peer-text',['peer-address','peer-text',installTextTest,
   '760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65','2fa6b5253f8d9c39a81b751850ebd2ab356a723bf357660ca2e9ea5703d92f2b']],
 ['--workspace-editor',['routed-text','workspace-editor',installWorkspaceEditor,
   'dad17f6fd7b7310f7b06d372998f246dc63bc9b552a41cc4a459b5c1dd2c818f','c20e4001a2564dc95305754b515f51a658783fd557ebec34c71387f37b4389ef']],
 ['--routed-text',['routed-headers','routed-text',installTextTest,
   '6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9','dad17f6fd7b7310f7b06d372998f246dc63bc9b552a41cc4a459b5c1dd2c818f']],
 ['--catalog-locals',['edge-response','catalog-locals',installCatalogLocals,'51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e','6f2683025ca6b823d6dea19ac5f009157bef5bf7d99f5da6b8961e2023389eb4']],
 ['--routed-headers',['effect-routes','routed-headers',factorHeaders,
   '34bf6d5663db1544fd6b5779ef0dc07166bf2b2baed0dae19b3800a8a034e31f','6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9']],
 ['--headers',['peer-address','json-headers',factorHeaders,
   '760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65','d0642aacef920c2a114235d15f6934acc8d3c6435942f8497bdeef6456c3d93a']],
 ['--effect-routes',['peer-address','effect-routes',installEffectRoutes,
   '760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65','34bf6d5663db1544fd6b5779ef0dc07166bf2b2baed0dae19b3800a8a034e31f']],
 ['--peer-address',['shared-span','peer-address',installPeerAddress,
   '79e31cf6fd1429e9ab4f91385c7fbea2695a8f424e1c5d64211274cd25af75b7','760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65']],
 ['--shared-span',['peer-rules','shared-span',factorSpan,
   'd238fe2fc521f3d003344a9834a91948c270e78a5a37d0f1a997200ce74fcffb','79e31cf6fd1429e9ab4f91385c7fbea2695a8f424e1c5d64211274cd25af75b7']],
 ['--peer-rules',['progress-browser','peer-rules',installPeerRules,
   '70a6db96e7b252d434dce465c52b07983d093a59ab40f5d9f506389146cc8266','d238fe2fc521f3d003344a9834a91948c270e78a5a37d0f1a997200ce74fcffb']],
 ['--progress-browser',['handle-browser','progress-browser',installProgressBrowser,
   'fcbc698585dca99b1952f0257a6666efd80722f675c971a809c5585b90d3cac6','70a6db96e7b252d434dce465c52b07983d093a59ab40f5d9f506389146cc8266']],
 [undefined,['served-directory','factored-directory',factorOperands,
   'dc66c91278a8b73747bb2e99b3f5dbe67f195b7d403fe447ed343c9619cfb1e2',factored]],
 ['--issuer-controls',['factored-directory','issuer-controls',installIssuerControls,factored,issuer]],
 ['--identity-browser',['issuer-controls','identity-browser',installIdentityBrowser,issuer,identity]],
 ['--handle-browser',['identity-browser','handle-browser',installHandleBrowser,identity,
   'fcbc698585dca99b1952f0257a6666efd80722f675c971a809c5585b90d3cac6']]
]);
assert.ok(process.argv.length<=3&&variants.has(process.argv[2]));
const [parent,name,install,parentPin,childPin]=variants.get(process.argv[2]);
const input='build/'+parent+'.json';
const out='build/'+name+'.json';
const pack=x=>Buffer.from(JSON.stringify(x));
const sha=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync(input);
assert.equal(sha(raw),parentPin);
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
const finish=install(source,lib,host);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
async function build(bytes,portable=false){
 const r=await (await boot(host,bytes,assets,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,280));
 assert.equal(r.structuredContent.releaseReady,false);
 return r.structuredContent.bundle;
}
let compiler=wasmBytes;
const bridge=install===installSelfTest||install===installRecoveryPolicy||install===installSharedEditor||install===installReadbackContext||install===installEditorChoices||install===installStreamIssuance||install===installProposalDecisions||install===installOperationReview||install===installGrantPolicy||install===installIssuerUi||install===installIssuerForms||install===installIssuerExchange||install===installInteractionPolicy||install===installGraphVersion||install===installSharedEnrollment||install===installStreamRetry||install===installStreamSession||install===installPrivateRows||install===installCombinedEnrollment||install===installRequestReview||install===installProjectionReview||install===installReadbackDefault||install===installWorkerReview||install===installEnrollment||install===installSetupFlows||install===installDrawerPolicy||install===installStageTransition||install===installCutover||install===installStagePlan||install===installNamespacePage||install===installReadbackFlows||install===installSigningFlows||install===installAccountFlowsPolicy||install===installAccountFlowsSession||install===installCombinedFlows||install===installReaderActions||install===installStagePorts||install===installReaderFlow||install===installEditorPolicy||install===installStreamRoute||install===installAccountFlows||install===installCombinedBrowser||install===installDrawerOrder||install===installStageCommit||install===installStreamCollection||install===installSharedBrowser||install===installEditorFlows||install===installInteractionDispatch||install===installDrawerCollection||install===installBrowsingOrder||install===installIssuerPages||install===installAccountTransport||install===installAccountViews||install===installIdentityExchange||install===installIssuerProfile||install===installIssuerRequests||install===installAssistantRegistration||install===installDirectoryDecisions||install===installIdentityObservations||install===installEffectRoutes||install===installPeerRules||install===installPeerAddress||install===installCompilerParts||install===installMediaLabels;
if(bridge){
 compiler=Buffer.from((await build(compiler)).wasmBase64,'base64');
 finish();
 assets.set(library,{body:pack(lib)});
 assets.set(sourcePath,{body:pack(source)});
}
const first=await build(compiler);
const kernel=Buffer.from(first.wasmBase64,'base64');
const bundle=await build(kernel);
assert.ok(first.wasmBase64===bundle.wasmBase64);
const child=pack(bundle);
assert.equal(sha(child),childPin);
const unchanged=install===installUnusedData?['/manager-app.js','/artifacts/edge-translator-shim.js']:(install===installGrantPolicy||install===installIssuerUi||install===installIssuerForms||install===installIssuerExchange||install===installRequestReview||install===installProjectionReview||install===installWorkerReview||install===installEdgeDispatch)?['/manager-app.js']:[installSharedBrowser,installRecoveryPage,installEdgeResponse,installCombinedPreview,installLivePreview,installLiveVersion].includes(install)||bridge&&![installSelfTest,installInteractionPolicy,installEditorChoices,installStreamIssuance,installStreamRetry,installStreamSession,installEnrollment,installSetupFlows,installCutover,installReadbackDefault,installReadbackFlows,installSigningFlows,installAccountFlowsPolicy,installAccountFlowsSession,installCombinedFlows,installReaderActions,installStagePorts,installReaderFlow,installEditorPolicy,installStreamRoute,installAccountFlows,installDrawerOrder,installStageCommit,installStreamCollection,installEditorFlows,installInteractionDispatch,installDrawerCollection,installBrowsingOrder,installAssistantRegistration,installAccountViews,installAccountTransport].includes(install)?[]:['/artifacts/edge-translator-shim.js'];
if([factorOperands,installTextTest,installFlatPaths,installCatalogLocals,installCompilerParts].includes(install))unchanged.push('/manager-app.js');
for(const path of unchanged)assert.equal(sha(bundle.assets[path].bodyText),sha(base.assets[path].bodyText));
// Naming the repeated steps changes nothing that is compiled.
if(install===installCompilerParts)assert.ok(compiler.equals(kernel));
// This pass changes how a rule is written, not what is compiled.
if(install===installFlatPaths||install===installCatalogLocals)assert.equal(sha(Buffer.from(bundle.wasmBase64,'base64')),sha(wasmBytes));
assert.ok(child.length<8388608);
console.log(sha(child),child.length,8388607-child.length);
assert.ok(pack(await build(kernel,true)).equals(child),'Portable rebuild drift');
writeFileSync(out,child,{flag:'wx'});
