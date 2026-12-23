// Reviews apply to the exact shared enrollment image only. A later build
// must replay the controls before these sites can be carried forward.
export const sharedBrowserSites=[
 // v7 account model. The write sets, workflows and event are in the model.
 ['delegationResults','accountPut','33b72783ac69d12529111d58a534f422488568d6e8db8211574c733ce3b07ab6','generic-interpreter',['accountPut']],
 ['delegationResults','accountVal','8e2f67924129fdb4856fe89096487b0ccbee76e22653ae0b4772bac4ca209d46','generic-interpreter',['accountVal']],
 ['delegationResults','accountAct','0b6fd9466ed71e16e995813a6198b36975d794baf64724ca83fdb368a545e3f2','generic-interpreter',['accountAct']],
 ['delegationResults','accountSync','77fa2439b0fe2045afce5bf30eb0feb1e52f0199807444381af2a8016f092687','generic-interpreter',['accountSync']],
 ['delegationResults','accountRun','b4e19c1d5523f562607628040c7f428f2769d8853426e02d7578a1c967e24d87','generic-interpreter',['accountRun']],
 ['delegationResults','(anonymous)','3defd08a8368b3b6cf4de5fd4ac320e54c1f4f05162e363a773330ed34d8d2ab','generic-interpreter',['accounts.audienceEvent']],
 // #8, review 8011641985 and follow-up 8012078225. Neither subscribeSource
 // nor checkStream is covered by the review of the nested callbacks.
 ['APP_STREAM_TYPES','normalizeTypedItem','248b5ab14d3fbea58f27da3b33346b89dd8ca1d38bee70422f623cce2b54ea53','generic-interpreter',['normalizeTypedItem']],
 ['APP_STREAM_TYPES','(anonymous)','fc9b2ae2117a09483fcda21a4847e5342fcab96f67f3455d38965b29da5ccd06','generic-interpreter',['normalizeTypedItem']],
 ['APP_STREAM_TYPES','read','6a767cffbd7d50f7074e216a342b75fd360f7d5ded7d9f231c9ba1ec399cd883','generic-transport',['subscribeSource']],
 ['APP_STREAM_TYPES','check','adc134577342c9a772e86477b4a023efb85bbeb13c64ed227ad4762de34b8e84','generic-interpreter',['subscribeSource']],
 ['APP_STREAM_TYPES','keep','bcbe633c2411c57ec419d22673efe2238deecc25514dc17398b279fce8940701','generic-interpreter',['subscribeSource']],
 ['renderHome','enter','3f3d40c35785c545a0ec202e677a927e005cfadb843dabb540af1f14ece368f6','generic-interpreter',['drawerRequest']],
 ['renderHome','session','7610b055b7a672ae9ef4a6f4acb55032632b877476d9b8d64f847b27850a5b0c','generic-interpreter',['drawerRequest']]
];
export const sharedWorkerSites=[
 // #8, reviews 8011908261 and 8011998289.
 ['INTEROP','projectionActor','a24541f919c0e925593e8f84b68f23abfb0840a304576d3a14c4b336311f98a5','generic-interpreter',['projectionActor']],
 ['INTEROP','projectionRequest','b1b3776b550f75ea62653f225b44ee8e144e9d7dfea02e7ea8570051d7c386df','generic-interpreter',['projectionRequest']],
 ['INTEROP','n','7ed937e7871cc57cd8ecd5ff41a7e9858eb9f94e2c4e09f9d9d6eb0e08c68e4d','generic-display',['projectionRequest']],
 ['INTEROP','(anonymous)','5bb19e9c69b3a3cd0c6abeaebf3fea3a07dde3ce81dcf726acf51b8ec115a8d2','generic-interpreter',['projectionRequest']],
 ['runKernelRequest','runKernelRequest','da69c78ca4ad96b9942334c4ea3f18479b088921a0504d8a7c81f9a2515e4d10','generic-interpreter',['runKernelRequest']]
];
// Dispatch is selected by the pinned journeyReadback kinds and defaultKind.
export const readbackPortSites=[
 ['recordAccountAction','readbackAct','16aecb41867d886eb8c00972d19abe4721cc737b1855b4d22fac6cb3de4bf8fa','generic-interpreter',['readbackAct']]
];
// Reviewed separately from the original shared image. Both require
// the issuance model and the actual subscribeSource declaration.
export const issuanceSites=[
 ['APP_STREAM_TYPES','subscribeSource','967f94847ae7f5aaf242e128ada654fff50c98c352d5a86a0c480d83fc331e02','generic-interpreter',['subscribeSource']],
 ['APP_STREAM_TYPES','checkStream','c778815fb2b48526b86e37148028aac731ae6e15bade6bfbfbf854bf3bfe7ee5','generic-interpreter',['subscribeSource']]
];
