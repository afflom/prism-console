// Check that the self-test reads its requests, inputs, page checks and texts
// from the source model, and that only the listed code applies them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {probes as tested,probeHelpers} from './self-test.mjs';
// Keep observation replay independent of the generated self-test rules.
export {reviewBrowserProbes} from './browser-probe-replay.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),input=$input=>({$input});
export const marker='@prism:browserProbes@';
const model={$get:[input('ui'),'browserProbes']};
export const field={$json:model},projection={$get:[input('root'),'runtime','browserProbes']};
export const branch=rest=>({$branch:[{$equal:[input('piece'),marker]},field,rest]});
export const fixed=digest=>({$equal:[{$blake3:{$canonical:model}},digest]});
// The rules as written, and their digest in the compiler.
export const rules='9282e23ae1fd2804a4b8f88db105c04bb2f608d9022318f1bb15cdd1b754052f',compiled='20e00c4d4ec272e1d2d800b84ccbfb76b2da4c48ffe69a522d6401219c51a378';
// Exact bodies of the functions that read the rules. They stay counted until
// someone other than the author reviews them.
export const helpers=[
 ['probePick','ba61095cb42b8672eb94289945b6434ecd57a4dd0f7bee1034d66f0b0073166f'],
 ['probeFetch','986acea3c73576608f22fc0ae9c2f0d7cfbc462b41a97e4f15ab3fa826c9a9e2'],
 ['probeGraph','8f987b550b3de69b866e80687eeb1bdc7fafe1550606dbda7211c3c5e4bb2a63'],
 ['probeSources','018af72655d042d75c91ef5a93a3fc06eba1c34a8eadf4fcbe3249685a50b711'],
 ['probePort','73e8c72c4df680ad627868ac1785abe302f79c39b84e5b707c0feea922ded304'],
 ['browserSamples','0d7d478b361654ec529fce32eb39efc34d9b0a237292ef990214bed995b485dc'],
 ['probeProject','01823771159acc8a930c223a76369f1e05aaddd5fc64d27dc038d21279470aea'],
 ['evaluateBrowserProbe','30169701cf09ceca62ffa251e8fc28b314beeb806301c70bb7891d804478f9fb'],
 ['intentFaults','4aa551e8d26638e3ea4f60560e33a8842dfd6883c9b7b8b45c1a80fa3e2954c3'],
 ['applyIntentFaults','595e1adcd9c76ae07a6726f95b375bcac14b9c06e5d9bf6d898a52dba3561f89'],
 ['runInPrismTestnet','0d4d58ebfe744653be70912ba064d336612fc4340d8b2c60c9336a1c2a0b135f']
];
export function probesPart(source,drivers){
 const {browserProbes}=source.runtime,at=drivers.controller.indexOf(marker);
 if(!browserProbes&&at<0)return [];
 assert.equal(drivers.controller.filter(p=>p===marker).length,1,'Missing or repeated probe projection');
 assert.equal(sha(canonical(browserProbes)),browserProbes.flows?tested.rules:rules,'Unreviewed probe rules');
 const found=[];
 (function visit(x){
  if(!x||typeof x!=='object')return;
  if(Object.hasOwn(x,'browserProbes'))found.push(x.browserProbes);
  Object.values(x).forEach(visit);
 })(source.runtime.services['compiler.assetDocuments']);
 assert.deepEqual(found,[projection],'The probe rules do not come from the source model');
 const checks=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
 assert.deepEqual(checks[2],fixed(browserProbes.flows?tested.compiled:compiled),'The compiler does not check the probe rules');
 assert.ok(drivers.controller[at-1].endsWith('const probes=')&&drivers.controller[at+1].startsWith(';function probePick('));
 return [JSON.stringify(browserProbes)];
}
export function matchProbeHelpers(tree,text){
 const start=tree.body.findIndex(n=>n.id?.name==='probePick');
 assert.ok(start>0);
 const expected=tree.body.some(n=>n.id?.name==='probeAct')?probeHelpers:helpers,found=tree.body.slice(start,start+expected.length).map(n=>[n.id?.name??n.declarations[0].id.name,sha(text.slice(n.start,n.end))]);
 assert.deepEqual(found,expected,'Changed probe helper');
 assert.deepEqual(tree.body[start-1].declarations.map(d=>d.id.name),['probes']);
}
