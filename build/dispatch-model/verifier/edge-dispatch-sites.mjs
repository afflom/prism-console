// Independent review of the emitted worker on 0236dabf. The outer handler
// and each closure have distinct decisions. Bind every approval to its
// module group, emitted name, exact body and enclosing declaration.
// See tests/edge-dispatch-sites.mjs and docs/evidence/worker-dispatch.md.
export const reviewedDispatchSites=[
 ['serveGraphPreview','b','ad4c1ace53ecc51dc10b04dfdde12f447331b8326be95fcf84f4fe8bc5b6a49f','generic-transport',['serveGraphPreview']],
 ['serveGraphPreview','u','da7b87072466be272a0a52afb7190d38999504c30adf66d8f1a94d977b8c95c8','generic-encoding',['serveGraphPreview']],
 ['serveGraphPreview','(anonymous)','8d9a93294298e869fde5daa096d0ec8e94905e97daa3416ea381f7ee19710304','generic-display',['serveGraphPreview']],
 ['serveGraphPreview','spelledWith','d2f241ff3704758c7882a80ded958b86f3ced3780ddfb287b85aec5c7bced3b4','generic-interpreter',['spelledWith']],
 ['serveGraphPreview','(anonymous)','de9d03dce8c8a6241d1e733df68e6b94081cf6e23628abe8138efcb012275fd8','generic-interpreter',['spelledWith']],
 ['serveGraphPreview','dispatchFits','67d42c33e8bfd0d74e9e65f10d60142d95be67543258782b3bf0e07ba944db59','generic-interpreter',['dispatchFits']],
 ['serveGraphPreview','(anonymous)','263f6f26db256162974cd93b99be95a077a8c116d55d3f39b71bfd48206660c7','generic-interpreter',['dispatchFits']],
 ['serveGraphPreview','publicHost','551f909ad58d0810822f3b561ac80656b07c9271689f1bc727c27f22857d2980','generic-interpreter',['publicHost']],
 ['serveGraphPreview','(anonymous)','0608112dffc5ff258948e84ae276f42fdeaf9a4863b686c3304f71afa236d7e3','generic-interpreter',['publicHost']],
 ['serveGraphPreview','replayEffect','1076c9005a428374a359b115f245c892f103a409d66f855deed7f9c4f3ce1af2','generic-interpreter',['replayEffect']],
 ['serveGraphPreview','(anonymous)','bf2a1177cbca1c23e8b83112b5b05331b033d87d067d299fda93c29bf18b75f9','generic-interpreter',['replayEffect']],
 ['serveGraphPreview','(anonymous)','c4d2bcc3b7c0c6f2ed829e9fe8acdb219cae426f08728a127ac917a6028fdccc','generic-interpreter',['replayEffect']],
 ['serveGraphPreview','replayCall','36d611068901d2080b52968603953634332f004fb1b5588b4889462a4e10a7df','generic-transport',['replayCall']],
 ['serveGraphPreview','g','a67b4fc35161d3503a122a4ae50c860eba31ec968e757522c1fed71bf81ab55d','generic-host',['compareIsolated']],
 ['serveGraphPreview','A','2ebee18094cbec777e0475309f2a682a01870d3e817c5cf1270314a571428af4','generic-transport',['runWorkspaceFlow']],
 ['serveGraphPreview','a','875331c3e58b04871c4c228c83451d249ab1ddc37360bff6d38306309a50e340','generic-transport',['runWorkspaceFlow']],
 ['runKernelRequest','v','16e48558ec4b2c2fd9ae9b9d354eb7a1fe47f94c25b1f6d958ac687fc3c9293c','generic-host',['runKernelRequest']],
 ['runKernelRequest','F','fd5130cc927f654e568bf010a6b405596e7728c102a9aff93b76733518bff447','generic-host',['runKernelRequest']],
 ['runKernelRequest','z','89cf3bc95e52706244c77a06cd8e94bd50970890042d322fbceae705861661f3','generic-host',['runKernelRequest']],
 ['runKernelRequest','p','5f774123c54095f5fe795674da550c61110330a027dc7d02639ab38b861a28a4','generic-host',['runKernelRequest']],
 ['runKernelRequest','(anonymous)','98860a1a4ee13cf0c32252400444cf9822c378a4dd812a0f2445f5d6e0cc6db8','generic-transport',['runKernelRequest']],
 ['runKernelRequest','kernelAnswer','c02b3940424634dad89993c135c3393cf7e80273081de569ac2258570efe0593','generic-transport',['kernelAnswer']],
 ['runKernelRequest','f','8c529cc34746e68794aafeb958c847661f74e57e78b9f12e08981ae926693ef3','generic-transport',['kernelAnswer']],
 ['runKernelRequest','start','cb5dc6b5f3e379c760d5feb93434362bf3d197b4f2cf863363293fad0d04c16e','generic-transport',['kernelAnswer']],
 ['runKernelRequest','(anonymous)','77abb1148625752806a07a17cdbf68cb0e63100f75cd264aca64fe7395e2f7fa','generic-transport',['kernelAnswer']],
 ['runKernelRequest','(anonymous)','fb4e38388d91de853816c8ae141d37faea6b1c301f9e7a8cfa0a37d3df7ec3ab','generic-transport',['kernelAnswer']],
 ['runKernelRequest','cancel','2554e37d39bf47fabb9676d49689b3574e9e3bb444125202e9b73ea2adb2dd2c','generic-transport',['kernelAnswer']],
 ['renderBootstrapAnchorHtml','s','ba1a3b03f60ad8282e854a039535d1ac568b8f5eb5b4316c03d0d2a671fae44e','generic-host',['serveEntry']],
 ['renderBootstrapAnchorHtml','(anonymous)','efcfcaf736082644eb2db73a49199b5436ed438bffea97ffa9092f2a2fb9250b','generic-display',['serveEntry']],
 ['renderBootstrapAnchorHtml','t','2c1920db2519d7b9ef4bedb32a6b18ee244bf41fedff6e2c2f67e88e3bf2172a','generic-transport',['serveEntry']],
 ['renderBootstrapAnchorHtml','(anonymous)','dd809b00e4bea54a674ba673587c0baffa9b846a6539aa3a7d3afe93a0f7467a','generic-interpreter',['serveEntry']],
 ['renderBootstrapAnchorHtml','(anonymous)','03e6d07ee463195edda59589d7a62e70380fbc009c220293fe5b70d4b7ce62f9','generic-interpreter',['serveEntry']]
];
