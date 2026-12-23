// Execute the actual generated proposal checks with independently encoded
// statements. No publisher, maintainer or browser credentials are used.
import assert from 'node:assert/strict';
import {isDeepStrictEqual as sameRecord} from 'node:util';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const bytes=x=>Buffer.from(x),base64=x=>bytes(x).toString('base64');
// Pass another image and its digest to run the same checks there.
const [file='build/live-version.json',pin='4381b08108de40760763a26e5b04432b5764419dddb11b37ee9278ce1cee71ba']=process.argv.slice(2);
const raw=readFileSync(file);
assert.equal(sha(raw),pin);
const image=JSON.parse(raw),app=image.assets['/manager-app.js'].bodyText;
const tree=parse(app,{ecmaVersion:'latest',sourceType:'module'}).body;
function declaration(name){
 const rows=tree.filter(r=>r.id?.name===name||r.declarations?.some(d=>d.id.name===name));
 assert.equal(rows.length,1,name);
 return app.slice(rows[0].start,rows[0].end);
}
const {protocol,testnet,releaseReview}=Function(declaration('reviewProtocol')+declaration('testnetReview')+declaration('releaseReview')+
 'return {protocol:reviewProtocol,testnet:testnetReview,releaseReview}')();
const gate=releaseReview(protocol,testnet,{canonical,sha,digest,base64,bytes});
const {candidate,namespace,suffix,envelope,policy}=protocol;
const revision='e'.repeat(64);
const changes=[{op:'upsert_concern',prism:'otel',payload:{id:'graph-test'}}];
const {signal,telemetry}=testnet.contract,payload={...signal.payload};
for(const key of telemetry)payload[key]=key==='operationsKappa'?digest(canonical(changes)):testnet.expected[key];
const vars={expectedRevision:revision,summary:'Graph change',operations:[...changes,{...signal,payload}]};
function statement(targetVersion){
 const core={type:candidate.type,namespace,expectedRevision:revision,targetVersion,summary:vars.summary,operations:vars.operations,
   candidateRevision:sha(canonical({baseRevision:revision,operations:vars.operations}))};
 const releaseKappa=digest(canonical(core)),predicate={...core,releaseKappa},ledgerTag=sha(namespace+suffix);
 const subject=[{name:namespace,digest:{sha256:ledgerTag}},
   {name:namespace+candidate.path+releaseKappa,digest:{sha256:sha(canonical(predicate))}}];
 const text=JSON.stringify({_type:envelope,subject,predicateType:candidate.predicateType,predicate});
 const type=policy.payloadType;
 return {admissible:true,ledgerTag,releaseKappa,targetVersion,candidateRevision:core.candidateRevision,
   payloadType:type,payloadBase64:base64(text),paeBase64:base64('DSSEv1 '+bytes(type).length+' '+type+' '+bytes(text).length+' '+text)};
}
const signer='holder',state={custody:{publicKeyRaw:signer,keyPair:{privateKey:true}},sessionLocked:false};
let current,head;
const guard=Function('proposalHead','requireMatch','sameRecord','proposalReview','reviewedProposal','state','reviewProtocol',
 declaration('requireCurrentReview')+';return requireCurrentReview')(()=>head,assert.ok,sameRecord,()=>gate,()=>current,state,protocol);
for(const [version,target] of [['1.52.0','1.53.0'],['1.53.0','1.54.0'],['1.53.9','1.54.0'],['2.99.8','2.100.0']]){
 const review={route:'scm',kind:'graph',signer,version,vars};
 const parent={revision,version};
 head=parent;
 current={...Object.fromEntries(policy.approval.map(k=>[k,'value'])),expectedRevision:revision,targetVersion:target};
 let count=0;
 const run=(record,selection=review)=>gate.authorize(record,selection,()=>head,()=>selection,()=>++count);
 await run(statement(target));
 await guard(current,signer,parent);
 await assert.rejects(run(statement('9.9.9')));
 await assert.rejects(run(statement(target),{...review,vars:{...vars,targetVersion:target}}));
 await assert.rejects(run(statement(target),{...review,kind:'kernel',vars:{...vars,targetVersion:target}}));
 for(const update of [{revision:'a'.repeat(64)},{version:version.slice(0,-1)+'7'}]){
   head={...parent,...update};
   await assert.rejects(run(statement(target)),/Stale proposal parent/);
   await assert.rejects(guard(current,signer,parent));
 }
 head=parent;
 state.sessionLocked=true;
 await assert.rejects(guard(current,signer,parent));
 state.sessionLocked=false;
 assert.equal(count,1);
}
for(const invalid of ['1.51.99','1.52','1.053.0','1.53.0-alpha','1.9007199254740991.0',null])assert.throws(()=>gate.graphTarget(invalid));
assert.equal(declaration('signAndPromoteProposal').split('await requireCurrentReview(i,e,parent)').length,3);
console.log('Live parent, target, statement bytes, approval, promotion and custody checked');

const [,,parentFile='build/issuer-browser-checks.json',parentPin='5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757']=process.argv.slice(2);
const parentRaw=readFileSync(parentFile);
assert.equal(sha(parentRaw),parentPin);
const parentImage=JSON.parse(parentRaw);
const worker=d=>d.assets['/artifacts/edge-translator-shim.js'].bodyText;
const expected=worker(parentImage)
 .replace('MAX_EFFECT_STEPS=32;','MAX_EFFECT_STEPS=32,MAX_REQUEST_STEPS=48;')
 .replace('step<MAX_EFFECT_STEPS;step++){a.attach(e)','step<MAX_REQUEST_STEPS;step++){a.attach(e)');
assert.notEqual(sha(expected),sha(worker(parentImage)));
// The preview step also reads the workspace with the queue. bootstrap/live-preview.mjs
const preview=[["JSON.stringify({query:'{ releaseProposals }'})","JSON.stringify({query:'{ workspace { version revision } releaseProposals }'})"],
 ['const rows=(await response.json()).data?.releaseProposals;if(!Array.isArray(rows))','const rows=(await response.json()).data;if(!rows?.workspace||!Array.isArray(rows.releaseProposals))']];
const previewed=worker(image).includes(preview[0][1]);
assert.equal(sha(worker(image)),sha(previewed?preview.reduce((text,[from,to])=>text.replace(from,()=>to),expected):expected));
assert.equal(worker(image).split('step<MAX_EFFECT_STEPS;').length,2);
assert.equal(worker(image).split('step<MAX_REQUEST_STEPS;').length,2);
