// Generate SCM's private part acceptance checks from workspace model relations.
// The Prism draft service resolves either an immutable receipt or a legacy index.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {onboardingInstallation} from '../verifier/onboarding-receipts.mjs';
import {recordingPath} from '../verifier/recording-input.mjs';

const slot=759;
const {source,controller,rules,links,change,finish}=await installation('onboarding-receipts','handoff-part-read',onboardingInstallation,[slot]);
const reader=links[slot];
assert.equal(reader.service,'response.drafts');
const scan=rules[reader.service].output.$branch[2].$let.at(-1).$branch;
const missing=scan[2].$branch;
assert.equal(missing[2].$transition[1].$observe[1].code,'DRAFT_NOT_FOUND');
// A private receipt may precede its index. Repeat the ordinary scoped lookup
// once before returning its normal absence response. Keep retries request-local.
const args={$context:'edge.appArgs'},receipt={$get:[args,'recordUuid']};
reader.observers.index=structuredClone(links.find(row=>row.service==='response.cache').observers.index);
const mark='pending-private-part-index';
missing[2]={$branch:[{$all:[{$equal:[{$get:[args,'action']},'get_artifact']},
 {$project:['syntax.revisionUuid',receipt]},{$not:{$equal:[{$context:'edge.draftRevision'},mark]}}]},
 {$transition:[{draftRevision:mark},{$observe:['index']}]},missing[2]]};
const guards=source.graph.authoring.browserGuards;
const match=(reply,record,field=reply)=>['samePresent',['row',reply],[record,field]];
guards.releasePart=[
 ...Object.entries({found:true,durable:true,sealed:true,visibility:'private'}).map(([key,value])=>['equal',['row',key],value]),
 match('draftId','draft'),match('path','file'),match('contentType','file'),match('chunkCount','file'),
 match('chunkIndex','chunk'),match('rawBytes','chunk'),match('blake3','chunk')
];
guards.pinnedReleasePart=[match('rekorUuid','chunk','recordUuid')];
const driver=controller[4],start=driver.indexOf('const pinned=chunk.recordUuid;',driver.indexOf('async function loadHandoffFile'));
const end=driver.indexOf('const part=b64d(row.contentBase64);',start);
assert.ok(start>=0&&end>start);
change(driver.slice(start,end),`const pinned=Object.hasOwn(chunk,'recordUuid');
const args={action:'get_artifact',draftId:draft.draftId,path,chunkIndex:ci};
if(pinned){
requireMatch(typeof chunk.recordUuid==='string'&&/^[a-f0-9]{64,128}$/.test(chunk.recordUuid),'Invalid private part receipt.');
args.recordUuid=chunk.recordUuid;
}
const row=await draftRequest({name:'prism_workspace_draft',arguments:args});
const facts={row,draft,file,chunk};
requireMatch(workspaceGuards.releasePart(facts)&&(!pinned||workspaceGuards.pinnedReleasePart(facts))&&
typeof row.rekorUuid==='string'&&/^[a-f0-9]{64,128}$/.test(row.rekorUuid)&&
typeof row.contentBase64==='string'&&row.contentBase64.length===4*Math.ceil(chunk.rawBytes/3),'Missing or changed part '+path+' #'+ci);
`);
change('async function loadHandoffFile(draft,file,key){','async function loadHandoffFile(draft,file){');
change('loadHandoffFile(draft,revision,key)','loadHandoffFile(draft,revision)');
change('loadHandoffFile(draft,file,key)','loadHandoffFile(draft,file)');
await finish('workspaceGuards.releasePart(facts)',undefined,[recordingPath]);
