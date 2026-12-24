// Independent review #8 issuecomment-8012560055 on shared-enrollment (5c182ab6)
// and matching descendants. Keeps ()=>null (9717c130) and
// renderBootstrapAnchorHtml (4376ebaa) open.
export const reviewedRefreshSites=[
 ['ensureLocalCustodyKey','refreshPersonalNamespacePrisms','00a8eb8996607706b18f5c0b5a4a9f34123919b61592e5797d333146de12c333','generic-interpreter',['refreshPersonalNamespacePrisms']],
 ['ensureLocalCustodyKey','(anonymous)','5e045bec8b3f4553bda79744a5d1ca1493a761eb874f2f187f5e6347adb15fb4','generic-display',['refreshPersonalNamespacePrisms']],
 ['ensureLocalCustodyKey','(anonymous)','30343740f9564455ca465e3f81f844d500d78cf193558ff9b98a32da35fd14b7','generic-interpreter',['refreshPersonalNamespacePrisms']]
];
export const reviewedEntrySites=[
 ['renderBootstrapAnchorHtml','serveEntry','9e39e4c26b7814c3b43f39e90d1cb9b65b667320c6b16df39ab390f98bbcc155','generic-interpreter',['serveEntry']],
 ['renderBootstrapAnchorHtml','o','789a9b860008e756d09dca235f1e6df21880904ddb7059afff9d6f50f8b0ec42','generic-transport',['serveEntry']],
 ['renderBootstrapAnchorHtml','z','d13d3757886decdad46473659cff1c626d2f3b17a971d112e535f935af506f16','generic-crypto',['serveEntry']],
 ['renderBootstrapAnchorHtml','A','9cbe5b72e7a54de697c66d38e4ad5cf1d4b989007702ee95ac77ad6abdf3b7fd','generic-display',['serveEntry']],
 ['renderBootstrapAnchorHtml','l','04445c65f7224154ebfc72ee6f380c33ec11dd3a3513de878282f602fdada2ba','generic-display',['serveEntry']]
];

// Exact self-test image only. The catch reads signing.personal.noKey.
// tests/namespace-page.mjs --self-test compares it to the previous literal.
export const selfTestRefreshSites=[
 ...reviewedRefreshSites.filter(([,name])=>name!=='refreshPersonalNamespacePrisms'),
 ['ensureLocalCustodyKey','refreshPersonalNamespacePrisms','f2adc05b04e7ae431d9433cba23f6bd61c8f3b7b553ac83c4281ced59eefa458','generic-interpreter',['refreshPersonalNamespacePrisms']],
 ['ensureLocalCustodyKey','(anonymous)','cb9826d2791e545181eaf6ea25d178ee2e2d4edc3b320430f103b81310f88cac','generic-interpreter',['refreshPersonalNamespacePrisms']]
];
