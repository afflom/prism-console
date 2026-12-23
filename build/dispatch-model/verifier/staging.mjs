import {partitionLengths,cutSeed} from './browser-release.mjs';
// Rebuild every frame and signing input independently. The recorded hash of
// each intercepted ledger envelope must match its exact reconstructed contents.
// The disposable fixture key has no authority outside this isolated check.
import {createHash,createPublicKey,verify} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from './canonical.mjs';
import {stagedBytes} from './uorc.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const outer=s=>Buffer.from(s).toString('base64');
export function inspectStaging(bundle,stage,witness){
 const bundleSha256=sha(JSON.stringify(bundle));
 assert.equal(stage.bundleSha256,bundleSha256);
 assert.equal(witness.bundleSha256,bundleSha256);
 assert.equal(stage.scope,'isolated fixture, signed non-evidence assets');
 assert.equal(stage.kernel,sha(Buffer.from(bundle.wasmBase64,'base64')));
 const {operatorPublicKey:keyid,envelope}=witness;
 const publicKey=envelope.signatures[0].publicKey;
 const key=createPublicKey(Buffer.from(publicKey,'base64'));
 assert.equal(key.asymmetricKeyType,'ed25519');
 assert.equal(key.export({format:'jwk'}).x,keyid);
 const paths=Object.keys(bundle.assets).filter(path=>!['/artifacts/standards-conformance-witness.json','/artifacts/capability-conformance-transcript.json'].includes(path));
 assert.equal(paths.length,Object.keys(bundle.assets).length-2);
 assert.equal(stage.attempted,paths.length);
 assert.deepEqual(stage.files.map(f=>f.path),paths);
 let signed=0,written=0,bytes=0;
 const failures=[];
 for(const {path,parts} of stage.files){
   const asset=bundle.assets[path];
   const raw=typeof asset.bodyText==='string'?Buffer.from(asset.bodyText):Buffer.from(asset.bodyBase64,'base64');
   let offset=0;
   assert.ok(parts.length&&parts.length<=Math.max(1,raw.length));
   // The signed count is part of every chunk. A truncated file would
   // otherwise misreport a valid first signature as the failure.
   assert.equal(parts.reduce((total,p)=>total+p.length,0),raw.length,'Incomplete asset '+path);
   if(bundleSha256===cutSeed)assert.deepEqual(parts.map(p=>p.length),partitionLengths(path,raw,38000,typeof asset.bodyText!=='string'));
   for(const [i,part] of parts.entries()){
     const {length,signature,posted,refusal}=part;
     assert.ok(Number.isInteger(length)&&length>=0&&length<=38000);
     assert.ok(length||(!raw.length&&parts.length===1));
     const fragment=raw.subarray(offset,offset+length);
     assert.equal(fragment.length,length);
     if(typeof asset.bodyText==='string')new TextDecoder('utf-8',{fatal:true}).decode(fragment);
     const [chunk]=stagedBytes(path,asset.contentType,fragment,38000,i,parts.length).chunks;
     const sig=Buffer.from(signature,'base64');
     assert.equal(sig.toString('base64'),signature);
     assert.ok(verify(null,Buffer.from(chunk.dssePaeBase64,'base64'),key,sig),'Unverified chunk '+path+' #'+i);
     signed++;bytes+=length;offset+=length;
     if(refusal!==null){
       assert.equal(typeof refusal,'string');
       assert.ok(refusal.startsWith('ADMISSION_REJECTED ['));
       assert.equal(posted,null);
       failures.push([path,i,refusal]);
     }else{
       const expected={payloadType:'application/vnd.in-toto+json',payload:outer(chunk.payloadBase64),
          signatures:[{keyid,sig:outer(signature),publicKey}]};
       assert.equal(posted,sha(canonical(expected)),'Posted envelope differs for '+path+' #'+i);
       if(written===0)assert.deepEqual(envelope,expected);
       written++;
     }
   }
   assert.equal(offset,raw.length,'Incomplete asset '+path);
 }
 assert.deepEqual(stage.failures,failures);
 assert.equal(stage.writes,written);
 assert.equal(signed,written+failures.length);
 return {scope:'isolated fixture',assets:paths.length,bytes,signed,written,refused:failures.length,bundleSha256};
}
