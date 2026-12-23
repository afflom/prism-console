// The worker groups serveGraphPreview, runKernelRequest and
// renderBootstrapAnchorHtml on worker d57cb58f. See worker-dispatch.md
// and tests/worker-dispatch-review.mjs.
// Shared adapters: every choice in them comes from a model or their caller.
export const reviewedDispatch=[
 ['serveGraphPreview','reject','02c3b9300c3a884a4a0229c456b0ae52f448d031f607af8692662299a7974136','generic-transport',['serveGraphPreview']],
 ['serveGraphPreview','(anonymous)','48aa1d41c36e1e795facb52c916995c9abc5c7f75e2dd05b89f257d93c30259d','generic-display',['serveGraphPreview']],
 ['serveGraphPreview','executeMachine','a5a516090a5708470ee8d8229bfccc89a4569dec50b2f4deccd20d8a26e20818','generic-interpreter',['executeMachine']],
 ['serveGraphPreview','runSavedMachine','451937c8e0826ab643c136ffc050ee54ec034a014fa10c23654a449e0474eefe','generic-interpreter',['runSavedMachine']],
 ['serveGraphPreview','(anonymous)','84c23a16c8530bf39a72aa272051abe8e173a606652c0ae5fdbd1ae72cef9976','generic-host',['compareIsolated']],
 ['serveGraphPreview','validKey','0a0f7e7a7af6666b8e46baa9faf400f8849359044a1a609a29ddadda9013b105','generic-encoding',['runWorkspaceFlow']],
 ['runKernelRequest','(anonymous)','98860a1a4ee13cf0c32252400444cf9822c378a4dd812a0f2445f5d6e0cc6db8','generic-transport',['runKernelRequest']],
 ['runKernelRequest','renderPublisherView','f8d22698ec7cfe22fc270dea96c07e1b0b7ec1d3cd460963bdea5edac203fdb4','generic-display',['renderPublisherView']],
 ['renderBootstrapAnchorHtml','esc','cc293fa9244218718646088fa82eb2d82afbd13701ff4a67ebafff04fd1d189f','generic-encoding',['renderBootstrapAnchorHtml']],
 ['renderBootstrapAnchorHtml','getCidPath','2cbf72035c7203f729314b4b3fba2747612f5ada665e525aff5b843937529cf5','generic-host',['default']],
 ['renderBootstrapAnchorHtml','(anonymous)','f20163d3ba90d169e66da71d25f77a1997d9c055c60ce1b6ef7d66946ed18524','generic-transport',['default']]
];
// Not cleared: each still decides something that no model holds.
export const openDispatch=[
 ['serveGraphPreview','serveGraphPreview','f6f6da5920c2c2e40e4abc6d988ccefbaef8db43e109cebbb57b28fdd0607ca9'],
 ['serveGraphPreview','compareIsolated','56dc9b9dc8937dfd245fb7c15c6ccbda4b975a16e2018fb265145e6f8ed199a9'],
 ['serveGraphPreview','inspect','b820f1d397148b7c17147c45483abaecbc88c39f78d57401e41327290a3dde6c'],
 ['serveGraphPreview','execute','b8aacc8f9a637e5d5d67282e25e1ecb0fe981749e0dd1d7fc10a429548ffc365'],
 ['serveGraphPreview','runWorkspaceFlow','be027add40a890d1967b0ebb5e419276194fc0424215e503f209cdffa4b590bc'],
 ['runKernelRequest','runKernelRequest','338ddef6486cbb2629cbe66c7e0e7db3a7b4b6b7b3a0a0d392f6da8dd8d86fce'],
 ['renderBootstrapAnchorHtml','renderBootstrapAnchorHtml','c37d65955e2ccffd6d13a019b02f356ee51d7757e51238d3bba4fc71cec52107'],
 ['renderBootstrapAnchorHtml','fetch','441e8d0a1b2b610a314bca3a94383396aeaa867760a44069d4204ef89c9ee16b']
];
