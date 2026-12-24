// Check that the worker takes its order of handlers, replay effects, refusals,
// preview and own answers from the source model, and that only the listed code
// applies them. See worker-dispatch.md.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
export const field={$get:[{$input:'runtime'},'edgeDispatch']};
export const guard=digest=>({$equal:[{$blake3:{$canonical:field}},digest]});
// The rules as written, and their digest in the compiler.
export const rules='98ba6ae40c45c7db52f3183f8d169a26397d76d302d5a9b8113de928473e5271',compiled='d3d7f66929f826be2582380ab41dc872bcec52481ae3230896b2bc35795bf94f';
// Pin the complete declarations. Only the independently reviewed subset in
// edge-dispatch-sites.mjs qualifies for a callback classification.
export const helpers=[
 ['serveGraphPreview','8d9f3c0c8c0b5e3ea84c2b4b84e18f613b3aa1b4addda89e3ee38788f9b417f3'],
 ['spelledWith','d2f241ff3704758c7882a80ded958b86f3ced3780ddfb287b85aec5c7bced3b4'],
 ['dispatchFits','67d42c33e8bfd0d74e9e65f10d60142d95be67543258782b3bf0e07ba944db59'],
 ['publicHost','551f909ad58d0810822f3b561ac80656b07c9271689f1bc727c27f22857d2980'],
 ['replayEffect','1076c9005a428374a359b115f245c892f103a409d66f855deed7f9c4f3ce1af2'],
 ['replayCall','36d611068901d2080b52968603953634332f004fb1b5588b4889462a4e10a7df'],
 ['compareIsolated','89577ce98967a72f6f78c7d3a9ec3b2b2fc87ab9ec8144a69df1b42b6b0c340d'],
 ['runWorkspaceFlow','9c6f83a0cb81b658ddaa1aa710587129a853c0f937cd6ce30b64fbc033124f40'],
 ['runKernelRequest','5f14aef721ef9051552dd29ff0a98f55b4ca4fbcb5ae457f28541eeb4a241ef1'],
 ['kernelAnswer','c02b3940424634dad89993c135c3393cf7e80273081de569ac2258570efe0593'],
 ['serveEntry','9e39e4c26b7814c3b43f39e90d1cb9b65b667320c6b16df39ab390f98bbcc155'],
 ['default','9bb6cd5c58f639f241eafb301dfc34b02b2cd633f5d5fa4f12d81f98b6a74ce4']
];
// The earlier check stands unchanged beside the new one.
export const workerReview={"rules":"e229192948257a1fd79abae8fdb1258161442da9819627d4fb360d1ec8ca9d2a","compiled":"e8c56a9f1b4fb029d899497fc9a08852d5eac9ad9272295ae1e6e7b564607b7b","helpers":{"serveGraphPreview":"b6ca085e25401ae7339d0c31e154179fef7fe219313545fc486cdc5c7c135f68","compareIsolated":"c0fd7664d53a7f0252a5b203b6818164c8b17138e39d00187c81bac05af8248b","runWorkspaceFlow":"8c322e882baf5cd2259a9456654797cae4254cd16d0535e65cb3a3a6b346a856"}};
export const projectionReview={"rules":"eecea17236773a5189ad126fdb21e9b0b0b7accc7ce9afb29f9d92b7b80d6348","compiled":"b83eb8bf6e3eb1cf2dabc0f38ada92baa8f8598d8c015b5e449b9f4189e343aa","helpers":{"serveGraphPreview":"b6ca085e25401ae7339d0c31e154179fef7fe219313545fc486cdc5c7c135f68","compareIsolated":"c0fd7664d53a7f0252a5b203b6818164c8b17138e39d00187c81bac05af8248b","runWorkspaceFlow":"8c322e882baf5cd2259a9456654797cae4254cd16d0535e65cb3a3a6b346a856","projectionActor":"a24541f919c0e925593e8f84b68f23abfb0840a304576d3a14c4b336311f98a5","projectionRequest":"b1b3776b550f75ea62653f225b44ee8e144e9d7dfea02e7ea8570051d7c386df"}};
export const requestReview={"rules":"bd2216f727a5cf4a21ca21b96758b5424280cf782b153eed24f084cacaf3b8ee","compiled":"cbab46e535fcdd53f5bb06310f22f06f05892e28352f25f5cddad615427aaf91","helpers":{"serveGraphPreview":"b6ca085e25401ae7339d0c31e154179fef7fe219313545fc486cdc5c7c135f68","compareIsolated":"c0fd7664d53a7f0252a5b203b6818164c8b17138e39d00187c81bac05af8248b","runWorkspaceFlow":"8c322e882baf5cd2259a9456654797cae4254cd16d0535e65cb3a3a6b346a856","projectionActor":"a24541f919c0e925593e8f84b68f23abfb0840a304576d3a14c4b336311f98a5","projectionRequest":"b1b3776b550f75ea62653f225b44ee8e144e9d7dfea02e7ea8570051d7c386df","runKernelRequest":"da69c78ca4ad96b9942334c4ea3f18479b088921a0504d8a7c81f9a2515e4d10"}};
export const replayReview={"rules":"af7da30b92caa4a4ec57a64d2cfee44c3237b114450d87f125124a2f9515674d","compiled":"2a162290644d3527bb5700a91850a1862e20b40854588e6d2c94af2785ff197e","helpers":requestReview.helpers};
function profile(runtime){
 if(runtime.edgeDispatch?.replay?.effects?.ed25519_verify)return replayReview;
 if(runtime.edgeDispatch?.review?.request)return requestReview;
 if(runtime.edgeDispatch?.review?.projection)return projectionReview;
 return runtime.edgeDispatch?.review?workerReview:{rules,compiled};
}
export function priorCheck(runtime,check){
 if(!Object.hasOwn(runtime,'edgeDispatch')){
   assert.ok(!JSON.stringify(check).includes('edgeDispatch'),'The dispatch rules are missing');
   return check;
 }
 const {$all}=check.unless;
 assert.deepEqual($all?.slice(1),[guard(profile(runtime).compiled)],'The compiler does not check the dispatch rules');
 return {...check,unless:$all[0]};
}
export function dispatchPart(runtime){
 if(!Object.hasOwn(runtime,'edgeDispatch'))return null;
 assert.ok(runtime.edgeCalls&&runtime.releaseSelection&&runtime.workspaceProtocol&&runtime.edgeDisplay?.preview,'Dispatch rules without the models they use');
 assert.equal(sha(canonical(runtime.edgeDispatch)),profile(runtime).rules,'Unreviewed dispatch rules');
 return {tail:[';const edgeDispatch=',{$json:field}],text:';const edgeDispatch='+JSON.stringify(runtime.edgeDispatch)};
}
export function matchDispatchHelpers(runtime,tree,text){
 const own=Object.hasOwn(runtime,'edgeDispatch'),reads=text.includes('edgeDispatch');
 assert.equal(own,reads,'Dispatch rules and their readers do not belong together');
 if(!own)return;
 const nodes=new Map(tree.body.map(n=>[n.type==='ExportDefaultDeclaration'?'default':n.id?.name,n]));
 const overrides=profile(runtime).helpers??{};
 const list=[...new Map([...helpers,...Object.entries(overrides)])];
 assert.deepEqual(list.map(([name])=>{const n=nodes.get(name);return [name,n&&sha(text.slice(n.start,n.end))]}),list,'Changed dispatch helper');
 const known=new Set(list.map(([name])=>name));
 for(const n of tree.body)if(!n.declarations&&text.slice(n.start,n.end).includes('edgeDispatch'))assert.ok(known.has(n.id?.name),'Unlisted reader of the dispatch rules');
}
