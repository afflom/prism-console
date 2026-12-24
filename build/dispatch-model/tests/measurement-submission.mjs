// Negative-only local review. Sign each changed distribution separately,
// so bad evidence cannot pass merely by presenting successful telemetry.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {authenticateReview,observationFiles,statementFor} from '../verifier/evidence-review.mjs';
import {releaseBinding,verifyReleaseSignature,verifySubmission} from '../verifier/release-evidence.mjs';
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
 async function check(name,change,reason,missing){
   const assets={...copy.assets};
   change(assets);
   const final=Buffer.from(JSON.stringify({...copy,assets}));
   // A real incomplete pair cannot be assembled by statementFor. Sign an
   // independently malformed statement that accurately describes the
   // remaining resources and the digest of the shorter distribution.
   const expected=statementFor(context,raw,files,missing?Buffer.from(JSON.stringify(copy)):final,binding);
   if(missing){
     assert.ok(!Object.hasOwn(assets,missing));
     assert.equal(expected.subject.filter(r=>r.name===missing).length,1);
     expected.subject=expected.subject.filter(r=>r.name!==missing);
     expected.subject.find(r=>r.name==='final-bundle.json').digest.sha256=createHash('sha256').update(final).digest('hex');
   }
   const payload=Buffer.from(canonical(expected)),payloadType='application/vnd.in-toto+json';
   const bytes=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+payload.length+' '),payload]);
   const envelope={payloadType,publicKeyRaw,payloadBase64:payload.toString('base64'),
     signatureBase64:sign(null,bytes,privateKey).toString('base64')};
   authenticateReview(envelope,expected,publicKey);
   if(name==='measured pair'&&['declared-runtime','declared-successor'].includes(image)){
     const submission={files,final,envelope};
     const checkSignature=(authority=trust,data=submission)=>verifyReleaseSignature(context,raw,authority,data);
     const fingerprint=createHash('sha256').update(publicKey.export({format:'der',type:'spki'})).digest('hex');
     assert.deepEqual(checkSignature(),{binding,statement:expected,signer:fingerprint});
     for(const directory of [fixtureDirectory(),fixtureDirectory(certificate,certificate),
       fixtureDirectory({...certificate,revoked:true}),fixtureDirectory({...certificate,role:'contributor'}),
       fixtureDirectory({...certificate,issuer:'uor://other'})]){
       assert.throws(()=>checkSignature({...trust,directory}),/unique in publisher directory|lacks active publisher authority/);
     }
     const invalid=Buffer.from(envelope.signatureBase64,'base64');
     invalid[0]^=1;
     assert.throws(()=>checkSignature(trust,{...submission,envelope:{...envelope,signatureBase64:invalid.toString('base64')}}),/Invalid review signature/);
     assert.throws(()=>checkSignature(trust,{...submission,final:Buffer.concat([final,Buffer.from(' ')])}),/Signed review differs/);
     console.log('Disposable directory recognized reviewer, seven substitutions refused');
   }
   await assert.rejects(verifySubmission(context,raw,trust,{files,final,envelope,telemetry:{allPassed:true}}),reason,name);
   results.push(name);
 }
 const edit=(path,change)=>assets=>{
   const item=assets[path];
   assets[path]={...item,bodyText:JSON.stringify({...JSON.parse(item.bodyText),...change})};
 };
 await check('measured pair',()=>{},['declared-runtime','declared-successor'].includes(image)?/Missing independent journey reviews/:/Capability transcript reports a failure/);
 for(const [path,label] of [[w,'witness'],[t,'transcript']]){
   if(['declared-runtime','declared-successor'].includes(image))await check(label+' missing',assets=>{delete assets[path]},/Missing evidence body/,path);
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
