// Negative-only local review. Sign each changed distribution separately,
// so bad evidence cannot pass merely by presenting successful telemetry.
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {authenticateReview,observationFiles,statementFor} from '../verifier/evidence-review.mjs';
import {releaseBinding,verifySubmission} from '../verifier/release-evidence.mjs';
import {fixtureDirectory} from './runtime.mjs';

export async function refuseMeasurement({context,raw,copy,image,capabilityReport}){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x;
 const reviewer='uor://measurement-reviewer';
 const certificate={subject:reviewer,role:'maintainer',publicKey:{raw:publicKeyRaw}};
 const trust={publicKey,reviewer,capabilityReport,directory:fixtureDirectory(certificate)};
 const binding=releaseBinding(context,trust);
 // This diagnostic has the capability replay report only. It cannot serve
 // as independent publisher vector evidence for a successful submission.
 const files=Object.fromEntries(Object.entries(observationFiles).map(([k,file])=>[k,
   k==='capabilities'?Buffer.from(canonical(capabilityReport)):readFileSync('build/'+image+'-probes/'+file)]));
 const [w,t]=binding.subject.evidence;
 const results=[];
 async function check(name,change,reason){
   const assets={...copy.assets};
   change(assets);
   const final=Buffer.from(JSON.stringify({...copy,assets}));
   const expected=statementFor(context,raw,files,final,binding);
   const payload=Buffer.from(canonical(expected)),payloadType='application/vnd.in-toto+json';
   const bytes=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+payload.length+' '),payload]);
   const envelope={payloadType,publicKeyRaw,payloadBase64:payload.toString('base64'),
     signatureBase64:sign(null,bytes,privateKey).toString('base64')};
   authenticateReview(envelope,expected,publicKey);
   await assert.rejects(verifySubmission(context,raw,trust,{files,final,envelope,telemetry:{allPassed:true}}),reason,name);
   results.push(name);
 }
 const edit=(path,change)=>assets=>{
   const item=assets[path];
   assets[path]={...item,bodyText:JSON.stringify({...JSON.parse(item.bodyText),...change})};
 };
 await check('measured pair',()=>{},/Capability transcript reports a failure/);
 for(const [path,label] of [[w,'witness'],[t,'transcript']]){
   await check(label+' empty',assets=>assets[path]={...assets[path],bodyText:'{}'},
     path===w?/failed or pending/:/Failed capability tests/);
   await check(label+' pending',assets=>assets[path]=context.candidate.assets[path],/failed or pending/);
   await check(label+' failed',edit(path,{allPassed:false}),/failed or pending/);
   await check(label+' stale',edit(path,{kernelSha256:'0'.repeat(64)}),/Stale kernel/);
   await check(label+' contradictory',edit(path,{contradictions:['unverified']}),/Contradictory evidence/);
 }
 await check('failed capability check',edit(t,{negativeTestsFailed:1}),/Failed capability tests/);
 return results;
}
