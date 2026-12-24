import {reviewedAs} from './unused-data.mjs';
import {projection as handleProjection} from './handle-browser.mjs';
import {identityBranch,projection as identityProjection} from './identity-browser.mjs';
import {successorHelpers} from './served-successor.mjs';
// Check that the compiler supplies the release review rules, and that only
// reviewed code applies them. A marker, a comment or a local copy of the rules
// does not qualify.
import {projection as accountProjection} from './account-control.mjs';
import {projection as editorProjection} from './workspace-editor.mjs';
import {projection as browsingProjection} from './browsing.mjs';
import {projection as probesProjection} from './browser-probes.mjs';
import {projection as readbackProjection} from './journey-readback.mjs';
import {projection as setupProjection} from './account-setup.mjs';
import {projection as interactionProjection} from './interaction-rules.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {branch as signingBranch,projection as signingProjection} from './signing-journey.mjs';
export const marker='@prism:handoffReview@';
// The relation tables that the compiler emits, and the code around each one.
export const tables={
 relations:["function checkPrivateRelations(r){\nfor(const rule of ",`){
const [a,b]=rule.split(' = ').map(id=>{const [record,field]=id.split('.');return r[record]?.[field]});
requireMatch(typeof a==='string'&&a.length>0&&a===b,"Private handoff mismatch · "+rule);
}
}
`],
 guards:["const workspaceGuards=(all=>{const read=(facts,path)=>[path].flat().reduce((v,k)=>v?.[k],facts);"+
   "return Object.fromEntries(Object.entries(all).map(([id,rows])=>[id,facts=>rows.every(([op,p,q])=>{const a=read(facts,p);"+
   "return op==='maximum'?a<=q:op==='greater'?a>q:op==='samePresent'?a!=null&&a===read(facts,q):a===(op==='same'?read(facts,q):q)})]))})(",");\n"],
 checks:["const releaseChecks=(({required,empty,collections,header,equal})=>({"+
   "needsBuild:d=>Boolean(d?.bundleRebuild||d?.kind===required.kind||collections.some(k=>d?.[k]!=null&&(!Array.isArray(d[k])||d[k].length))),"+
   "eligible:d=>Object.entries(required).every(([k,v])=>d?.[k]===v)&&empty.every(k=>d?.[k]===undefined||Array.isArray(d[k])&&d[k].length===0),"+
   "header:(d,h)=>header.every(k=>d?.[k]!=null&&sameRecord(d[k],h?.[k])),"+
   "...Object.fromEntries(Object.entries(equal).map(([id,rows])=>[id,r=>rows.every(([a,b,c,d])=>r[a]?.[b]!=null&&sameRecord(r[a][b],r[c]?.[d]))]))}))(",");\n"]
};
export const tableText=(name,rows)=>tables[name].join(JSON.stringify(rows));
const sha=x=>createHash('sha256').update(x).digest('hex');
// The rules as reviewed, with the one editable limit at its default.
const rules='5400c8931cee51279606aeb07a4c89cfc398eaa8cdf41133a3deed50e3602e32';
const input=$input=>({$input});
export const branch=runtime=>({$branch:[{$equal:[input('piece'),marker]},{$json:{$get:[input('ui'),'handoffReview']}},identityBranch(runtime,runtime.signingJourney?signingBranch:input('piece'))]});
const projection={$get:[input('root'),'runtime','handoffReview']};
// The asset service without its added fields, for the existing layout pins.
export function pinnedAssets(source){
 const service=source.runtime.services['compiler.assetDocuments'];
 if(!source.runtime.handoffReview)return service;
 return JSON.parse(JSON.stringify(service).replace(',"handlePolicy":'+JSON.stringify(handleProjection),'').replace(',"identityPolicy":'+JSON.stringify(identityProjection),'').replace(',"handoffReview":'+JSON.stringify(projection),'').replace(',"signingJourney":'+JSON.stringify(signingProjection),'').replace(',"accountControl":'+JSON.stringify(accountProjection),'').replace(',"workspaceEditor":'+JSON.stringify(editorProjection),'').replace(',"interactionRules":'+JSON.stringify(interactionProjection),'').replace(',"accountSetup":'+JSON.stringify(setupProjection),'').replace(',"browsing":'+JSON.stringify(browsingProjection),'').replace(',"browserProbes":'+JSON.stringify(probesProjection),'').replace(',"journeyReadback":'+JSON.stringify(readbackProjection),''));
}
export function handoffPart(source,drivers){
 const model=source.runtime.handoffReview,count=drivers.controller.filter(p=>p===marker).length;
 if(!model&&!count)return [];
 assert.equal(count,1,'Missing or repeated handoff projection');
 const {partBytes}=model.limits;
 assert.ok(Number.isSafeInteger(partBytes)&&partBytes>=1024&&partBytes<=38500,'Review part limit out of range');
 const {successor,...base}=model;
 const commit=Object.hasOwn(model.steps,'commit');
 if(commit){
   assert.ok(successor,'Missing successor model');
   const guard=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION');
   assert.deepEqual(guard.unless.$all[1],{$equal:[{$blake3:{$canonical:{$get:[input('ui'),'handoffReview','steps']}}},
     '129c53406fe74957bc8a08e9cfc4dfcc616de7d9b0006605eff9a61fcba11153']},'Changed transaction guard');
 }
 if(Object.hasOwn(model,'successor')){
   assert.equal(sha(canonical(successor)),'d2570c106d22f325072d3102536fd84caec703995268ed4652e5483ee76243da','Changed successor policy');
   const guard=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION');
   assert.deepEqual(guard.unless.$all[0],{$equal:[{$blake3:{$canonical:{$get:[input('ui'),'handoffReview','successor']}}},
     'dd0ce5a2b988256ea7237a81029bd38cc2f1da24fd5df851ba9a3d2e96626d04']},'Changed successor guard');
 }
 assert.equal(sha(canonical({...base,limits:{...model.limits,partBytes:38500}})),commit?
   'f519cc3a986d19153777d59e577e9dc556cc9e2373ac5e04521b19c23057ebc5':rules,'Unreviewed handoff rules');
 const found=[];
 (function visit(x){
   if(!x||typeof x!=='object')return;
   if(Object.hasOwn(x,'handoffReview'))found.push(x.handoffReview);
   Object.values(x).forEach(visit);
 })(source.runtime.services['compiler.assetDocuments']);
 assert.deepEqual(found,[projection],'The rules do not come from the source model');
 assert.ok(JSON.stringify(source.runtime.services['compiler.controller']).includes(JSON.stringify(branch(source.runtime))),'The controller does not project the rules');
 const at=drivers.controller.indexOf(marker);
 assert.ok(drivers.controller[at-1].endsWith('const handoffModel=')&&drivers.controller[at+1].startsWith(';function isReceipt('));
 return [JSON.stringify(model)];
}
// All images must match the ordered bodies, even outside the reviewed pair.
export const helpers=[
 ['requireMatch','cf222368417fe697e4e3850d9ab236d1a73112b59e95c6fa4d78d90077ac8f0a'],
 ['isReceipt','64c40a4e8620d4208916fba8ce758ed6faa14e51406602a8212c341a1fb3f407'],
 ['handoffRule','2a49dec1c84f930d2846ab37466716c370badce61dd853cd61e159cd9b588d55'],
 ['(anonymous)','32ac84522a7dcbe9c7af811d8106809d9675f2452bdee0e07da133a60f28c74a'],
 ['other','93a33a7dd8af16b49858d077a477d784b010bb3ae8d864324b73d73af11fc3c8'],
 ['(anonymous)','ee654be3545ebadd16c60068a778f046929fb2a3936743cbcb5fd181c05c75e1'],
 ['reviewStep','db75ef60238fe223a516f81d1807616600556f66fff807fc459c584c34bcac30'],
 ['(anonymous)','978b156f51f73898e5223eeee9cdb580028c5d245a0237007f938626a5e19053'],
 ['measured','74fd39ebf3759838768395f982ba6ed40d6ad2c8091af30fcdafae18e6cb7ecd'],
 ['checkPrivatePlan','37756a4e736a18579c9d49ab211b2a198bdc78e6c4b278e68b4d614cabe7e3df'],
 ['(anonymous)','3c239ee8e31eaf5837b7dd33a2f07d2159c83b7685a7e663241d42fcf7d6db88'],
 ['(anonymous)','70821af784f4d378565d7a3d2a688e8bb0c6d96c95772fc1175cd22ed1eaa73e'],
 ['(anonymous)','53c68e06849fde5d1bbcc156c759d7d0bd7aaf313451679dee1342422a54696b'],
 ['(anonymous)','4916ab175892c4cdcdf12af6fb826b3dbf09a2747a4509f0f3344fa246856a0c'],
 ['joinBytes','5e7c7a625a446bee5f61ec1c498242b5b5433103926468f116254b3ba7480f4c'],
 ['(anonymous)','e6e6e3bfdf765066af6ae375b2efa24843d1eabfd42e05a16f1404c8fc4f8f95'],
 ['resumePins','abf77b07a0e10c9c9f00b869dfc61e0845603b20bdcef9eb54a0818370124f50'],
 ['(anonymous)','2a2fde92cbb4590c71f512d4b2c45ca620f5913b817135a0fb644cdd7e911c11'],
 ['saveHandoff','a89242bf712e18d4c3d5d77e4e47f9744f4c19aadf37c10191ff5d1887803db8'],
 ['note','51cfb63839576446ca8ecdb9f0879226f04ba82e2ff3eb99fe0f0ae1fdd6eb96'],
 ['(anonymous)','4509381b46fbe8164452701334ba1240c2e279057c011634877ddc076fc81423'],
 ['(anonymous)','c993131b0eca2eb3476f76f209576f7506fdeab7d42732b55c37ff97e67e91bc'],
 ['loadHandoffFile','fc7fce6a0f797d1db5fd10f6f237bb22ec8fe2fadbd869fc3d730fd187b8be55'],
 ['reviewHandoff','a290c94cdd3af3ffab3cfadb62c3f7f509894221c7bed005567516dc49e7cd14'],
 ['(anonymous)','375c86d6e534469f1f7072c092372828afcb19bf40c07457738bc879f4dade0e'],
 ['(anonymous)','d6c1f447aa34e4651bfc7c7dd77bf52a3f9f861e7f20d4f3f95779986c919185'],
 ['sameBytes','8d232867179d43e16cb8c99a5b739b625e2b839e9045e54263d7f7368fb815d1'],
 ['(anonymous)','fab50a2cd158d43a197ab3d509c86f437055b5f1de26dafedeaced3b01cbeee4'],
 ['displayHandoff','91301e4214179d6b286a747998a460b07eee8a73a81053b5767c46e9b5ace2a4'],
 ['show','3ef84ff1a5312d962e76a423b256a82af7b0af97ad2850115625732379f06462'],
 ['(anonymous)','f4c6ce96e158792f8cff29f751f1378c44249f534f2c4594c934f645914dddfd'],
 ['(anonymous)','7704095e1ef1c207997ab4d64b3644158c99853ede2e21d40e8c1fcfb92c8f13'],
 ['(anonymous)','1362e6d46c9d44c162408e3bd8b877fa17e95ec4f1b6894b2b10412774131fdb'],
 ['coversStandards','9afe7e9f0b4287eedbf5affb3002f5f2123087149490df5e92bc320d47542d78'],
 ['(anonymous)','01f3a3d8f3ebefdd6c616c6b52effb8da21acabe92de69730e864bf2a3862970'],
 ['(anonymous)','1061d7a898d5372ca9fe1b05d672084594230b2746faa467033a388d03a891b7'],
 ['(anonymous)','6dd4275ca5c3588d662048e69584fde558244b500c5e790db9dd1a5dfdb27809'],
 ['(anonymous)','7f0e6617a68053778c36358f8c2c257e65c52cd87abf920a5089054e4d9765da'],
 ['(anonymous)','7a1ac99133009fd659ad4846c145e695bb71bdeb26a099760555bf99f933dcb8'],
 ['checkedGraphOperations','632a0d9bf868625f70ed6bea3ee6d00ee1a22c83ba82f940385f0f727452aec9'],
 ['project','44eeff4eb98671b962d34c65ff3903497c78817380e3ea72df9f4dcc8f4276d3'],
 ['(anonymous)','014a3190575bb03dab1afa89e18686c9b36f141ad9de98aebfd7a4a4fae9369d'],
 ['pick','0cf55ac57ef4aa166a2e1a616d8b5850e4b9cf74ab332d5f02023a93d780dd53'],
 ['(anonymous)','b764581959ac0d09e7e15948737cfb31eb8114822707088befcdccbf88a5c675'],
 ['digest','fbdbb6a501e967e1434344e6f1d5249b46d5ed1edcdebcef2de6e91ae6d45e29'],
 ['current','51edc3e9d0fc52fe21ee7a7d554039065bf4129653e0053c829ee616a52e78ac'],
 ['(anonymous)','1f7e560ed08b1257e3d1eabcace625783c976241a6738b5d959d767781cf9d50'],
 ['(anonymous)','dba187b3acf9fcc8542b8ad8000276d847dba517ee6787d95bac983602101c35'],
 ['preparedStatement','9e165a584e190b8e3799244806342ae826e64a723963f3b1c748a578f52e58e8'],
 ['checkedReviewStatement','959eddca817cd07b82ab9f8df3104ab2ef968a5c00b22a3163d5d361d86f63a6'],
 ['(anonymous)','e2312a203232c39440f67774a9dd68af1389204ff884d5191b697e7ca3ec3db8'],
 ['stageParts','6866f955f3e9618485449f94333f403d70b1f16edd605ec6f9c47c3e67ecd2d7'],
 ['(anonymous)','ad9707ab8ccb35f5d806114ab8e8da8b75e50b06b539333283c10ad8ea1a9afc']
];
// Independent review on #8, issuecomment-7983254588. The complete image
// also binds the callers, model projections and values outside these bodies.
const reviewedHandoffs=new Set([
 '1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef',
 '823780b8452775f748c4dd0cf7500484220cd2263b4860e4b4cc11025443c895',
 // The successor attachment, graph commit and partition changes, reviewed in
 // docs/evidence/handoff-transaction.md with tests/graph-operations-review.mjs.
 // The other 50 bodies are those of the review above. host-sites.mjs holds the
 // same review for the combined 263051a0, site by site.
 '1b67562fdfb03ce257154b2e1ae71c517302b4833ea36176a16c2531d5a600b1',
 '36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de'
]);
export function matchHandoffHelpers(row,bundle,served=false){
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const projected=source.runtime.handoffReview.successor;
 const paths=source.graph.authoring.partitions.files.filter(f=>f.path==='/manager-app.js');
 let selected=helpers;
 if(paths.length){
   assert.deepEqual(paths,[{path:'/manager-app.js',steps:[{op:'utf8'},
     {op:'token',prefix:'uor://',alphabet:'abcdefghijklmnopqrstuvwxyz0123456789._-'}]}]);
   selected=helpers.map(pair=>pair[0]==='stageParts'?[pair[0],'9899cb9f916b169a3aa65425762a383d598c659e0999cfa3df47c2a5e00aa5a4']:pair);
 }
 assert.deepEqual(row.callbacks.map(c=>[c.name,c.sha256]),served?successorHelpers(selected,projected,Boolean(source.runtime.handoffReview.steps.commit)):selected,'Changed handoff helper');
 assert.deepEqual([row.mixed,row.model],[0,0]);
 if(reviewedHandoffs.has(reviewedAs(sha(JSON.stringify(bundle))))){
   row.classification={category:'generic-interpreter',moveTo:null,
     note:'Reviewed handoff rule interpreter and protocol adapters'};
 }
}
