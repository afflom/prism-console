// No real signer. Both independent principals are throwaway local test keys.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {authorityIndex} from '../verifier/authority-index.mjs';
import {membershipOperations} from '../verifier/membership-policy.mjs';
import {boot,loadHost} from './runtime.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const raw=readFileSync('build/handoff-files-child.json');
assert.equal(sha(raw),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const image=JSON.parse(raw),asset=path=>image.assets[path].bodyText;
const root=JSON.parse(asset('/uor-signature.json')).certificate;
const initialRevision=JSON.parse(asset('/artifacts/prism-workspace-source.json')).parentRevision;
const host=await loadHost(asset('/artifacts/edge-translator-shim.js'));
const decoded=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const namespace='uor://uor/containers',subject='uor://test-member';
const envelope=(signer,statement)=>{
 const payloadType='application/vnd.in-toto+json',body=Buffer.from(JSON.stringify(statement));
 const pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+body.length+' '),body]);
 return {payloadType,payloadBase64:body.toString('base64'),
   signatureBase64:sign(null,pae,signer.privateKey).toString('base64'),
   publicKeyRaw:signer.publicKey.export({format:'jwk'}).x};
};
const owner=generateKeyPairSync('ed25519'),maintainer=generateKeyPairSync('ed25519');
const publicKeyRaw=owner.publicKey.export({format:'jwk'}).x;
const steward=maintainer.publicKey.export({format:'jwk'}).x;
const name=(name,text)=>({name,digest:{sha256:sha(text)}});
const statement=(type,subject,predicate)=>({_type:'https://in-toto.io/Statement/v1',
 subject,predicateType:'https://uor.foundation/predicates/'+type+'/v1',predicate});
const account=envelope(owner,statement('user-account',[
 name(subject+'/key','uor-account-pubkey-v1:'+publicKeyRaw),
 name(subject,'uor-account-handle-v1:test-member')
],{type:'uor.user-account.v1',handle:'test-member',subject,publicKeyRaw,role:'member',
 linkedIdentities:[],agents:[]}));
const release=(kind,path,predicate)=>statement(kind,[name(namespace,namespace+'#pure-kappa-ledger-v1'),
 name(namespace+path,canonical(predicate))],predicate);
function publication(role,baseRevision){
 const operations=membershipOperations({role,subject,publicKeyRaw});
 const candidateRevision=sha(canonical({baseRevision,operations}));
 const targetVersion=role==='maintainer'?'1.53.0':'1.54.0';
 const core={type:'uor.graph.delta-candidate.v1',namespace,expectedRevision:baseRevision,targetVersion,
   summary:'Test Foundation membership',operations,candidateRevision};
 const releaseKappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical(core)))).toString('hex');
 const proposal=release('release-candidate','/release/'+releaseKappa,{...core,releaseKappa});
 const candidate=envelope(maintainer,proposal);
 const candidateUuid=sha(candidate.payloadBase64);
 const decision={candidateUuid,releaseKappa,targetVersion};
 const approval=envelope(maintainer,release('release-approval','/approval/'+candidateUuid,
   {type:'uor.release.approval.v1',...decision,candidateRevision,decision:'approved'}));
 const promotion=envelope(maintainer,release('channel-promotion','/promotion/'+candidateUuid,
   {type:'uor.channel.promotion.v1',...decision,channel:'stable',predecessorRevision:baseRevision,targetRevision:candidateRevision}));
 const records={account,candidate,approval,promotion};
 if(role!=='viewer')records.request=envelope(owner,proposal);
 return {records,head:{candidateUuid,logIndex:role==='viewer'?11:10,revision:candidateRevision,bindingHead:root.bindingHead,authorityKappa:root.authorityKappa}};
}
for(const portable of [false,true]){
 const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const appointment=publication('maintainer',initialRevision);
 const withdrawal=publication('viewer',appointment.head.revision);
 let head=appointment.head,otherActiveMaintainers=1,human=true,revoked=false;
 const principal={accountSha256:sha(Buffer.from(account.payloadBase64,'base64'))};
 const config={publisherCertificate:root,initialRevision,call,
   readHead:()=>head,readAccount:()=>({...principal,human,otherActiveMaintainers}),
   readIssuer:()=>({issuer:root.subject,role:'maintainer',subject:'uor://test-steward',human:true,
     publicKey:{raw:steward},revoked})};
 const index=authorityIndex(config),apply=()=>index.apply(appointment.records);
 const refuse=p=>assert.rejects(p,/Authority proof unavailable or invalid/);
 assert.throws(()=>authorityIndex({...config,publisherCertificate:{...root,subject:'uor://other'}}));
 for(const field of ['candidate','request','approval','promotion','account']){
   const invalid=structuredClone(appointment.records);
   invalid[field].signatureBase64=Buffer.alloc(64).toString('base64');
   await refuse(index.apply(invalid));
 }
 await refuse(index.apply({...appointment.records,request:undefined}));
 revoked=true;await refuse(apply());revoked=false;
 human=false;await refuse(apply());human=true;
 await refuse(authorityIndex({...config,initialRevision:sha('wrong parent')}).apply(appointment.records));
 await refuse(authorityIndex({...config,readHead:(()=>{let i=0;return ()=>i++?withdrawal.head:head})()}).apply(appointment.records));
 const wrongKey=structuredClone(appointment.records);
 wrongKey.approval=envelope(owner,JSON.parse(Buffer.from(wrongKey.approval.payloadBase64,'base64')));
 await refuse(index.apply(wrongKey));
 const active=await apply();
 assert.equal(active.role,'maintainer');
 assert.deepEqual(await index.byKey(publicKeyRaw),active);
 assert.deepEqual(await index.bySubject(subject),active);
 assert.equal(await index.bySubject(root.subject),null);
 await refuse(apply());
 head={...head,logIndex:11,bindingHead:'blake3:'+sha('stale')};
 await refuse(index.byKey(publicKeyRaw));
 head=appointment.head;
 await refuse(index.byKey(publicKeyRaw));
 head={...withdrawal.head,logIndex:12};
 otherActiveMaintainers=0;await refuse(index.apply(withdrawal.records));otherActiveMaintainers=1;
 assert.equal((await index.apply(withdrawal.records)).revoked,true);
 assert.equal(await index.byKey(publicKeyRaw),null);
 assert.equal(await index.bySubject(subject),null);
 head=appointment.head;
 await refuse(apply());
 await refuse(index.bySubject(subject));
 const regrant=publication('maintainer',withdrawal.head.revision);
 head={...regrant.head,logIndex:13};
 // Reusing old scope after removal is unsupported and stays denied.
 await refuse(index.apply(regrant.records));
 console.log(portable?'portable':'native','verified appointment, withdrawal and fail-closed authority checks');
}
