import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digest} from './lowering.mjs';

export const partReadInstallation='fc853201a58c7bb93cccebf1570e842995705631a89b8723ccbdd634e0293e9a';
export const partIndexLayout='3e6243666acd1f5790806889656e1d9d1fff39a1a04f0bf2e21878f423c7e906';
export function releasePartGuards(){
 const flags=['found','durable','sealed'].map(field=>['equal',['row',field],true]);
 const bindings={draft:['draftId'],file:['path','contentType','chunkCount'],chunk:['chunkIndex','rawBytes','blake3']};
 return {
   releasePart:[...flags,['equal',['row','visibility'],'private'],
     ...Object.entries(bindings).flatMap(([source,fields])=>fields.map(field=>['samePresent',['row',field],[source,field]]))],
   pinnedReleasePart:[['samePresent',['row','rekorUuid'],['chunk','recordUuid']]]
 };
}
export function checkPartReadInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),lib=structuredClone(oldLibrary);
 Object.assign(expected.graph.authoring.browserGuards,releasePartGuards());
 const slot=lib.kernel.functions.find(f=>f.service==='response.drafts');
 const cache=lib.kernel.functions.find(f=>f.service==='response.cache');
 const rule=expected.runtime.services[slot.service];
 const absent=rule.output.$branch[2].$let.at(-1).$branch[2].$branch;
 const missing=absent[2];assert.equal(missing.$transition[1].$observe[1].code,'DRAFT_NOT_FOUND');
 const marker='pending-private-part-index',arg=key=>({$get:[{$context:'edge.appArgs'},key]});
 absent[2]={$branch:[{$all:[{$equal:[arg('action'),'get_artifact']},{$project:['syntax.revisionUuid',arg('recordUuid')]},
   {$not:{$equal:[{$context:'edge.draftRevision'},marker]}}]},{$transition:[{draftRevision:marker},{$observe:['index']}]},missing]};
 assert.equal(digest(rule),partIndexLayout);slot.layouts=[partIndexLayout];slot.observers.index=structuredClone(cache.observers.index);
 const driver=library.drivers.controller[4];
 assert.equal(createHash('sha256').update(driver).digest('hex'),'64512e8866dad6ba189b01903fa478263d5eb4ee64c0bc3568ccf49898e5b172');
 lib.drivers.controller[4]=driver;expected.library=source.library;
 assert.deepEqual(library,lib);assert.deepEqual(source,expected);
}
