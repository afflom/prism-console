// Check that account setup reads its decisions from the source model, and that
// only the listed code applies them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {compiled as deskCompiled,helpers as deskHelpers,rules as deskRules} from './setup-flows.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),input=$input=>({$input});
export const marker='@prism:accountSetup@';
const model={$get:[input('ui'),'accountSetup']};
export const field={$json:model},projection={$get:[input('root'),'runtime','accountSetup']};
export const branch=rest=>({$branch:[{$equal:[input('piece'),marker]},field,rest]});
export const fixed=digest=>({$equal:[{$blake3:{$canonical:model}},digest]});
// The rules as written, and their digest in the compiler.
export const rules='acfee67b44c77e6cf808331c8e20ae7b94fedd638aafa7b0e76b7ff33d2c7421',compiled='b9de087af2349b056edfae11dcdb70b6b1f59810f9e13a77e67d6033f43f7dcd';
// Exact bodies of the functions that read the rules. They stay counted until
// someone other than the author reviews them.
export const helpers=[
 ['setupIs','580f7d8dbff99b8bb97f20383abdbbf140bd85cd8d187dd33a52ea1a90c8fec0'],
 ['setupText','b2ae0fc16f66709f76442bfd2c6d81ebcb9413d2274845e3bb319d06b77d1281'],
 ['setupStep','d5e489a404a1929b0d06a0f8508cc38d9e398ed7322e0ca68445dadf1fa65604'],
 ['setupOwner','80a8356d61c7273ff867a7433fc48476606f6393d123c729945361f0ecbd8b20'],
 ['setupEnvelope','1f5945695f699fcee1715c916035e44e82833e968aa561dfd7fd45ef789c3ffd'],
 ['setupProviders','aed8523719d2c257c11f6b1314c8eb89eac4a064ff257884bdd0bd68e00e33c4'],
 ['normalizeHandleLocal','0474927f4b7c0c988f69f667547f0e9cd053cc3c023b3ccdb3a98b427b1dc46e'],
 ['isValidHandleLocal','a81124d96e012a15ffe6e376ff7f9ec7f4fe82f24da3e98b6b7465f633bcc2f4'],
 ['progressMatches','8f14004beba5cd4f6c48d38048d8b5c06ccebee05e6d047635ec0d48670d53fe'],
 ['renderAccountProgress','f22db02727088ac5a57976be90ffb5355c32ffdf6b2947fd3211911d488ca4b6'],
 ['accountProgressReceipt','900a31343041190e810cd6515c203eb62de917162b2220e1815e61a658765429'],
 ['checkHandleLive','8295f792958b6d61e37de9eed92b0890466368f6ccf05f2f754e6c86a869c92e'],
 ['hydrateUserAccountFromRekor','c28eae3783312af22391a2b6df2ddbe3c0bcd0325a0abf513c0c654997e9c711'],
 ['enrollNewUserAccount','341685d97b1abd43bdfafa36d9e9e67d9a41802682c6de69083761d35ddc1fb6'],
 ['copyTextWithFeedback','ce8665244eb6c1bf9c93bbef389ebbd9783fd6e68f3c2d03b72a5f594d37e335'],
 ['decodeJwtPayloadUnsafe','d23900b253513e7d33b31029c62a6e496f3c7407e570f4634a76959ca0868554'],
 ['getOidcLinkNonce','67d05ddfd910eb8b93ca228cb4673420fdfb1e10a58338554f580ceb3210b047'],
 ['commitAccountUpdate','807c95529bce0260919207edd7747e4411d51d2f4f58a55c31ff9a26b73e8c11'],
 ['linkOidcIdentity','ba655e5723de2ccd493fa8fd3a055bd5cef73514965becc08153b475c36c1f44'],
 ['toggleOnboardingSkip','25f7b9728bf9a7a856c62ef7dd87510efa70a252232ab5f9cf1f70aa125fce97']
];
export const flowRules='178be5ca3d8cb64a9d29d8fe6591b165affa3c293836a2f6565c4956e1b3def7',flowCompiled='0b379ba3bff8767d9659fdc2f466b79fcc2db2b541529f97444c67a543203397';
export const flowHelpers=[
 ['setupIs','580f7d8dbff99b8bb97f20383abdbbf140bd85cd8d187dd33a52ea1a90c8fec0'],
 ['setupText','b2ae0fc16f66709f76442bfd2c6d81ebcb9413d2274845e3bb319d06b77d1281'],
 ['setupStep','d5e489a404a1929b0d06a0f8508cc38d9e398ed7322e0ca68445dadf1fa65604'],
 ['setupOwner','80a8356d61c7273ff867a7433fc48476606f6393d123c729945361f0ecbd8b20'],
 ['setupEnvelope','1f5945695f699fcee1715c916035e44e82833e968aa561dfd7fd45ef789c3ffd'],
 ['setupProviders','aed8523719d2c257c11f6b1314c8eb89eac4a064ff257884bdd0bd68e00e33c4'],
 ['normalizeHandleLocal','0474927f4b7c0c988f69f667547f0e9cd053cc3c023b3ccdb3a98b427b1dc46e'],
 ['isValidHandleLocal','a81124d96e012a15ffe6e376ff7f9ec7f4fe82f24da3e98b6b7465f633bcc2f4'],
 ['progressMatches','8f14004beba5cd4f6c48d38048d8b5c06ccebee05e6d047635ec0d48670d53fe'],
 ['setupPut','f4fbaf1cd1cc95ece52ee3fe40b96e07458bd82e788646061ed08efe27c5179f'],
 ['setupVal','91c75e04c6ba9edb7204a1a03b01c37c2753a8228b1db9c94abefe618d4f3cb4'],
 ['setupAct','b5e5010d257035536be39e088de3ac27748bb2fb18b1c82906453a386c613e5c'],
 ['setupSync','532c1fe3ccf07cc77e0fed0cb4e238aa444e1df27e012c7167f6e392941b1172'],
 ['setupRun','6867c5773b860dc2d820f122f0f9358b438b20c6f37d10d2570c460ff87a9428'],
 ['renderAccountProgress','74e3db1a382202bcc553f112857413a6ee2bb756848330cce7de05914bc34b29'],
 ['accountProgressReceipt','c21dc5c003a890adf229ce8675e8c3bf635c886f784c31d900e04267bb098a9d'],
 ['checkHandleLive','be6850d2f2f76ebe3e2f84144c226208758cc5ec592caff7062ab23a1b591f08'],
 ['hydrateUserAccountFromRekor','f528b881873a6853a40cb03e35e89bce6657ab482e1f99e93fcce7cd5d84d7e9'],
 ['enrollNewUserAccount','1b512547af8fdd3c9d30949192fa2c303fd3db71b92cdbced1e7d19939cb37a0'],
 ['copyTextWithFeedback','ce8665244eb6c1bf9c93bbef389ebbd9783fd6e68f3c2d03b72a5f594d37e335'],
 ['decodeJwtPayloadUnsafe','d23900b253513e7d33b31029c62a6e496f3c7407e570f4634a76959ca0868554'],
 ['getOidcLinkNonce','6876c16c5f77040f49472d3bfdcc9f0811698190ad21cb1e76028d813ee35315'],
 ['commitAccountUpdate','e62802ac581c3db53b24d0699efd91423eb8d556a23aac3c114c505668e20933'],
 ['linkOidcIdentity','6cef3bde61c32a927da0dfd766702c14d4fb0ee69efe72affd7eed73f419f182'],
 ['toggleOnboardingSkip','c2a401c4d882337d93bccded570612c4ac5a2b239c1a93b08af2804a558ad828']
];
// Two builds hold the order of work. One runs it on the shared interpreter and
// lists its writes for the plan, the other for each flow.
const version=m=>{
 if(!Object.hasOwn(m,'flows'))return {rules,compiled,helpers};
 assert.ok(Object.hasOwn(m,'writes')!==Object.hasOwn(m,'flowWrites'),'Unknown setup flows');
 return Object.hasOwn(m,'writes')?{rules:deskRules,compiled:deskCompiled,helpers:deskHelpers}:{rules:flowRules,compiled:flowCompiled,helpers:flowHelpers};
};
export function accountSetupPart(source,drivers){
 const {accountSetup}=source.runtime,at=drivers.controller.indexOf(marker);
 if(!accountSetup&&at<0)return [];
 assert.equal(drivers.controller.filter(p=>p===marker).length,1,'Missing or repeated setup projection');
 const pins=version(accountSetup);
 assert.equal(sha(canonical(accountSetup)),pins.rules,'Unreviewed setup rules');
 const found=[];
 (function visit(x){
  if(!x||typeof x!=='object')return;
  if(Object.hasOwn(x,'accountSetup'))found.push(x.accountSetup);
  Object.values(x).forEach(visit);
 })(source.runtime.services['compiler.assetDocuments']);
 assert.deepEqual(found,[projection],'The setup rules do not come from the source model');
 const checks=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
 assert.deepEqual(checks.at(source.runtime.browsing?-5:-4),fixed(pins.compiled),'The compiler does not check the setup rules');
 assert.ok(drivers.controller[at-1].endsWith('const setup=')&&drivers.controller[at+1].startsWith(';function setupIs('));
 return [JSON.stringify(accountSetup)];
}
export function matchSetupHelpers(tree,text,setupModel){
 const expected=setupModel?version(setupModel).helpers:helpers;
 const found=tree.body.filter(n=>n.type==='FunctionDeclaration'&&expected.some(([name])=>name===n.id.name)).map(n=>[n.id.name,sha(text.slice(n.start,n.end))]);
 assert.deepEqual(found,expected,'Changed setup helper');
}
const helpersOf=text=>text.includes('function setupRun(')?flowHelpers:text.includes('function setupAct(')?deskHelpers:helpers;
// The pin of one function on a page that has the setup rules.
export const setupPin=(text,name)=>text.includes('const setup=')?helpersOf(text).find(([n])=>n===name)?.[1]:undefined;
