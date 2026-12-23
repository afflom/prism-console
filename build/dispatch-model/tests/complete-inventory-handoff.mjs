// Verify both explicit outcomes of J-29 staging review on the 397-record
// signed control (head written last in the stage log, mirroring #34):
//   1. Complete outcome: inventoryReceipts() orders head first + chunks in
//      stageInputs order, satisfies #38 inventory(), passes expectComplete:true,
//      and fails expectComplete:false.
//   2. Incomplete outcome: dropping the three evidenceRefused paths causes
//      inventoryReceipts() to throw, passes expectComplete:false, and fails
//      expectComplete:true.
//   3. Valid-signer head mutations (missing/changed modelKappa,
//      compressionModelKappa, abi) fail both compareStaging and #38 inventory().
//
// Optional arg: path to PR #38 build/dispatch-model to invoke its real inventory().
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {canonical} from '../verifier/canonical.mjs';
import {
 compareRows,
 compareStaging,
 encodeInventoryReceipts,
 evidenceRefused,
 exportedRecords,
 headPath,
 inventoryReceipts,
 requireClosure,
 reviewNetworkHandoff,
 stagePlan
} from '../verifier/release-handoff.mjs';

const sha=v=>createHash('sha256').update(v).digest('hex');
const raw=fs.readFileSync('build/handoff-files-child.json');
assert.equal(sha(raw),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const plan=stagePlan(raw);
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const pubRaw=publicKey.export({format:'jwk'}).x;
const pem='-----BEGIN PUBLIC KEY-----\n'+Buffer.concat([Buffer.from('MCowBQYDK2VwAyEA','base64'),Buffer.from(pubRaw,'base64url')]).toString('base64')+'\n-----END PUBLIC KEY-----\n';
const b64=s=>Buffer.from(s).toString('base64');
const uuidFor=(tag,i)=>sha(tag+':'+i)+sha('u:'+i).slice(0,16);
const makeEntry=(stmtBytes,logIndex)=>{
 const payloadType='application/vnd.in-toto+json';
 const pae=Buffer.concat([Buffer.from('DSSEv1 '+payloadType.length+' '+payloadType+' '+stmtBytes.length+' '),stmtBytes]);
 const sig=sign(null,pae,privateKey);
 const bodyObj={apiVersion:'0.0.2',kind:'intoto',spec:{content:{envelope:{
   payloadType,
   payload:b64(stmtBytes.toString('base64')),
   signatures:[{sig:b64(sig.toString('base64')),publicKey:b64(pem)}]
 }}}};
 return {logIndex,body:Buffer.from(JSON.stringify(bodyObj)).toString('base64'),attestation:{data:stmtBytes.toString('base64')}};
};

// Stage log records every chunk first and the kernel head LAST.
const ledgerSha256=sha('control-ledger');
const installation={origin:'https://control.testnet.invalid',imageSha256:sha(raw),receiptSha256:sha('control-receipt'),ledgerSha256,slotSha256:sha('control-slot')};
const rows=[],entries=[],listed=[];
let index=100;
for(const [path,parts] of plan.parts){
 for(const [i,part] of parts.entries()){
   const stmtBytes=Buffer.from(part.payloadBase64,'base64');
   const artifactUuid=uuidFor(path,i);
   rows.push({path,chunkIndex:i,artifactUuid,logIndex:index,tag:part.tagSha256});
   entries.push({[artifactUuid]:makeEntry(stmtBytes,index)});
   listed.push({kind:'chunk',artifactUuid,label:path,path,blake3:part.blake3,tagSha256:part.tagSha256,emissionReceipt:part.emissionReceipt,
     admissionSealSha256:part.admissionSealSha256,predicateSha256:sha(canonical(JSON.parse(stmtBytes).predicate))});
   index++;
 }
}
const headBytes=Buffer.from(JSON.stringify(plan.head));
const headUuid=uuidFor(headPath,0);
const headTag=plan.head.subject[0].digest.sha256;
rows.push({path:headPath,chunkIndex:0,artifactUuid:headUuid,logIndex:index,tag:headTag});
entries.push({[headUuid]:makeEntry(headBytes,index)});
const listedHead={kind:'kernel-head',artifactUuid:headUuid,label:headPath,path:headPath,sha256:plan.head.predicate.kernelSha256,
 blake3:plan.head.predicate.kernelBlake3,tagSha256:headTag,emissionReceipt:plan.head.predicate.emissionReceipt,
 admissionSealSha256:plan.head.predicate.admissionSealSha256,predicateSha256:sha(canonical(plan.head.predicate))};

// 1. Complete 397-record outcome.
const completeExport={type:'prism.testnet.ledger-export.v1',ledgerSha256,entries};
const completeRecords=exportedRecords({ledgerSha256,rows},completeExport);
const completeCmp=compareStaging(plan,completeRecords,pubRaw);
requireClosure(completeCmp);
assert.equal(completeCmp.complete,true);
assert.equal(completeCmp.receipts,397);
assert.equal(completeCmp.parts,396);
assert.equal(completeCmp.heads,1);
assert.deepEqual(completeCmp.absent,[]);
const {rows:completeProposalRows}=compareRows(plan,listedHead,listed,completeRecords);
const ordered=inventoryReceipts(plan,completeRecords,pubRaw);
const encoded=encodeInventoryReceipts(ordered);
assert.equal(ordered.length,397);
assert.equal(ordered[0].artifactUuid,headUuid,'Ordered inventory must place kernel head first');
assert.notEqual(completeRecords[0].artifactUuid,headUuid,'Raw stage log keeps kernel head last');
const completeReport={
 type:'prism.release-handoff.network.v1',scope:'publisher-testnet',releaseReady:false,outcome:'complete',
 installation,candidate:{bundleSha256:sha(raw),bundleBytes:raw.length,kernelSha256:plan.head.predicate.kernelSha256},
 responses:397,recovery:{bundleSha256:sha(raw),hold:'Independent verification pending. No assets were staged.'},
 staging:{comparison:completeCmp,proposalRows:completeProposalRows,
   inventoryOrder:encoded.order,
   refusedEvidence:[]}
};
reviewNetworkHandoff(completeReport,installation,{expectComplete:true});
assert.throws(()=>reviewNetworkHandoff(completeReport,installation),'Incomplete reviewer must reject complete report');

const invDir=fs.mkdtempSync(join(tmpdir(),'complete-inv-'));
let stableChecked=false,onDiskBytes=0,onDiskDigest='';
try{
 const invFile=join(invDir,'inventory.json');
 fs.writeFileSync(invFile,encoded.bytes,{mode:0o600,flag:'wx'});
 const onDisk=fs.readFileSync(invFile);
 onDiskBytes=onDisk.length;
 onDiskDigest=sha(onDisk);
 assert.equal(onDiskDigest,completeReport.staging.inventoryOrder.digestSha256,'On-disk digest must match inventoryOrder.digestSha256');
 const parsedOnDisk=JSON.parse(onDisk);
 assert.ok(Buffer.from(canonical(parsedOnDisk)).equals(onDisk),'On-disk inventory must be exact canonical JSON');
 assert.equal(fs.statSync(invFile).mode&0o777,0o600,'Inventory file must have mode 0600');
 assert.throws(()=>fs.writeFileSync(invFile,encoded.bytes,{mode:0o600,flag:'wx'}),{code:'EEXIST'},'Existing inventory file must be refused');

 // Optional live cross-check against #38's real inventory().
 if(process.argv[2]){
   const stableDir=resolve(process.argv[2]);
   const {inventory,stageInputs}=await import(join(stableDir,'verifier/stable-release.mjs'));
   const directory={type:'prism.publisher.directory.v1',publisher:'uor://uor.foundation',
     issuedCertificates:[{certificate:{issuer:'uor://uor.foundation',role:'maintainer',revoked:false,subject:'uor://control-author',publicKey:{raw:pubRaw}}}]};
   const expectedPaths=[...stageInputs(raw)].map(p=>p.path);
   assert.equal(expectedPaths.length,396);
   const inv=inventory(raw,parsedOnDisk,directory);
   assert.equal(inv.length,397);
   assert.equal(inv[0].kind,'kernel-head');
   assert.deepEqual(inv.slice(1).map(r=>r.path),expectedPaths);
   // Raw head-last order must be rejected by #38 inventory().
   const headLast=[...parsedOnDisk.slice(1),parsedOnDisk[0]];
   assert.throws(()=>inventory(raw,headLast,directory));
   // Valid-signer missing/changed modelKappa, compressionModelKappa, and abi must fail #38 inventory().
   for(const [field,bad] of [['modelKappa','blake3:'+'0'.repeat(64)],['compressionModelKappa','blake3:'+'0'.repeat(64)],['abi','uor.wasm-host.abi.other']]){
     for(const mode of ['missing','changed']){
       const mutated=structuredClone(plan.head);
       if(mode==='missing')delete mutated.predicate[field];
       else mutated.predicate[field]=bad;
       const mBytes=Buffer.from(JSON.stringify(mutated));
       const pae=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+mBytes.length+' '),mBytes]);
       const env={payloadType:'application/vnd.in-toto+json',payloadBase64:mBytes.toString('base64'),publicKeyRaw:pubRaw,signatureBase64:sign(null,pae,privateKey).toString('base64')};
       assert.throws(()=>inventory(raw,[{artifactUuid:sha(mBytes)+sha('m').slice(0,16),envelope:env},...parsedOnDisk.slice(1)],directory),new RegExp(field));
     }
   }
   stableChecked=true;
 }
}finally{
 fs.rmSync(invDir,{recursive:true,force:true});
}

// Valid-signer missing/changed modelKappa, compressionModelKappa, and abi must also fail compareStaging().
let headRefusals=0;
for(const [field,bad] of [['modelKappa','blake3:'+'0'.repeat(64)],['compressionModelKappa','blake3:'+'0'.repeat(64)],['abi','uor.wasm-host.abi.other']]){
 for(const mode of ['missing','changed']){
   const mutated=structuredClone(plan.head);
   if(mode==='missing')delete mutated.predicate[field];
   else mutated.predicate[field]=bad;
   const mBytes=Buffer.from(JSON.stringify(mutated));
   const rec={path:headPath,chunkIndex:0,artifactUuid:headUuid,logIndex:index,tag:headTag,entry:makeEntry(mBytes,index)};
   const mutatedRecords=[...completeRecords.slice(0,-1),rec];
   assert.throws(()=>compareStaging(plan,mutatedRecords,pubRaw));
   headRefusals++;
 }
}

// 2. Incomplete negative outcome (dropping the three evidenceRefused paths).
const incRows=rows.filter(r=>!Object.hasOwn(evidenceRefused,r.path));
const incListed=listed.filter(r=>!Object.hasOwn(evidenceRefused,r.path));
const incRecords=exportedRecords({ledgerSha256,rows:incRows},completeExport);
const incCmp=compareStaging(plan,incRecords,pubRaw);
assert.equal(incCmp.complete,false);
assert.throws(()=>requireClosure(incCmp));
assert.throws(()=>inventoryReceipts(plan,incRecords,pubRaw));
const {rows:incProposalRows}=compareRows(plan,listedHead,incListed,incRecords);
const incReport={
 type:'prism.release-handoff.network.v1',scope:'publisher-testnet',releaseReady:false,outcome:'incomplete-evidence',
 installation,candidate:{bundleSha256:sha(raw),bundleBytes:raw.length,kernelSha256:plan.head.predicate.kernelSha256},
 responses:incRows.length,recovery:{bundleSha256:sha(raw),hold:'Independent verification pending. No assets were staged.'},
 staging:{comparison:incCmp,proposalRows:incProposalRows,closure:'Incomplete release staging',
   refusedEvidence:Object.entries(evidenceRefused).map(([path,code])=>({path,bytes:1,code,reason:code}))}
};
reviewNetworkHandoff(incReport,installation);
assert.throws(()=>reviewNetworkHandoff(incReport,installation,{expectComplete:true}),'Complete reviewer must reject incomplete report');

console.log(JSON.stringify({
 completeReceipts:ordered.length,
 onDiskBytes,
 onDiskDigest,
 headFirst:ordered[0].artifactUuid===headUuid,
 stageLogHeadLast:completeRecords[0].artifactUuid!==headUuid,
 stableInventoryChecked:stableChecked,
 headRefusals,
 incompleteReceipts:incCmp.receipts,
 incompleteRefusedSubmission:true
},null,2));
