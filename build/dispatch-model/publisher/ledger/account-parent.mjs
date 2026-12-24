// Restore only the immutable public 1.52.0 build inputs. No latest-version
// request or external module dependency is needed before npm install.
import assert from 'node:assert/strict';
import {createHash,createPublicKey} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync,writeFileSync,mkdirSync} from 'node:fs';
import {basename,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const file=path=>fileURLToPath(new URL(path,import.meta.url));
const sha=data=>createHash('sha256').update(data).digest('hex');
const pinned=(bytes,digest,label)=>{
 assert.equal(sha(bytes),digest,'Unexpected 1.52.0 bytes for '+label);
 return bytes;
};
const json=(path,digest)=>JSON.parse(pinned(readFileSync(path),digest,basename(path)));
const shim='/artifacts/edge-translator-shim.js';
const expected={
 [shim]:'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e',
 '/index.html':'10b62febe413659db823b5848abaaa3c7535d24f670d4cb11fa3a23022cd321f',
 '/manager-app.js':'f09d55cf976dfba2322d714a327d56bbfd7f52d12f6e6ee7a9c31cd544095a8f',
 '/brand-theme.css':'4c44ad40d1bcd55f27be6c0f493cc79ba842d1ae916f021cc039e69eef368488',
 '/artifacts/prism-workspace-source.json':'4eb42a756973ae33d9066f95c96fbb4e713203b65350e0669746f03ff1d462ad',
 '/artifacts/prism-runtime-library.json':'993191681ec3e02e63713ebef0d8eb033e28d084800d826d2dd2ee5568709695'
};
// IDs were resolved once, in signed chunkManifest order, by looking up
// sha256:<tagSha256> in the public Rekor index. No content is mirrored.
const ids=json(file('./account-parent-records.json'),'81d42a61ae14d2810621c7730adb7300bb0679a1a8c5e763ec718175149ef373');
assert.deepEqual(Object.keys(ids),Object.keys(expected));
const retrieve=entryUUIDs=>JSON.parse(execFileSync('curl',['--disable','--max-time','40','--retry','1','--compressed','-fsS',
 '-H','content-type: application/json','--data-binary',JSON.stringify({entryUUIDs}),
 'https://rekor.sigstore.dev/api/v1/log/entries/retrieve'],{maxBuffer:6*1024*1024}));
const decode=x=>Buffer.from(x,'base64');
async function load(list,transport){
 const records=new Map();
 for(let i=0;i<list.length;i+=10){
  const batch=list.slice(i,i+10);
  for(const item of await transport(batch)){
   const keys=Object.keys(item);
   assert.equal(keys.length,1);
   const [id]=keys;
   assert.ok(batch.includes(id)&&!records.has(id),'Unexpected release record');
   records.set(id,item[id]);
  }
 }
 assert.equal(records.size,list.length,'Missing release record');
 return list.map(id=>records.get(id));
}
export async function readParent({directory,shimPath=file('../cloudflare/worker/shim52.mjs'),transport=retrieve}={}){
 const log=json(file('../cloudflare/verification/public-log.json'),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
 const records=Object.values(log);
 const cached=existsSync(shimPath);
 const data=cached?[]:await load(ids[shim],transport);
 // Untrusted raw-frame extraction only bootstraps the pinned decoder. Check
 // the whole file before importing and reverify each signed frame below.
 const bytes=cached?readFileSync(shimPath):Buffer.concat(data.map(row=>{
  const p=JSON.parse(decode(row.attestation.data)).predicate;
  assert.ok(p.path===shim&&Number.isInteger(p.rawBytes)&&p.rawBytes>0&&p.rawBytes<=38000,'Unexpected shim frame');
  return decode(p.uorcChunkBase64).subarray(-32-p.rawBytes,-32);
 }));
 pinned(bytes,expected[shim],shim);
 const host=await import('data:text/javascript;base64,'+Buffer.from(bytes+'\nexport {verifyRekorEnvelope,uorcEdgeDecode,blake3Hex};').toString('base64'));
 const b3=bytes=>'blake3:'+host.blake3Hex(bytes);
 // Trust derives solely from the pre-pinned public log, never a retrieved key.
 const {publicKey}=JSON.parse(decode(records[0].body)).spec.content.envelope.signatures[0];
 const keys=new Set([createPublicKey(decode(publicKey)).export({format:'jwk'}).x]);
 const verify=async row=>{
  const statement=await host.verifyRekorEnvelope(row,keys,true);
  assert.ok(statement,'Unverified 1.52.0 record');
  return statement;
 };
 const entries=[];
 for(const row of records)entries.push(await verify(row));
 const heads=entries.filter(s=>s.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&s.predicate.version==='1.52.0');
 assert.equal(heads.length,1);
 const head=heads[0].predicate;
 const parts=new Map(entries.map(s=>[s.subject[0].digest.sha256,s]));
 function unpack(path,refs,statements){
  assert.equal(refs.length,statements.length,path);
  return Buffer.concat(refs.map(({blake3,tagSha256},i)=>{
   const s=statements[i],p=s.predicate;
   assert.equal(s.predicateType,'https://uor.foundation/predicates/uorc-chunk/v1');
   assert.equal(s.subject[0].digest.sha256,tagSha256,path);
   assert.deepEqual([p.path,p.chunkIndex,p.chunkCount,p.blake3],[path,i,refs.length,blake3]);
   const raw=Buffer.from(host.uorcEdgeDecode(decode(p.uorcChunkBase64)));
   assert.equal(b3(raw),blake3,path);
   return raw;
  }));
 }
 const archive=unpack('/kernel/uor-kernel-bundle.json',head.kernelChunks,head.kernelChunks.map(c=>parts.get(c.tagSha256)));
 assert.equal(b3(archive),head.kernelBundleBlake3);
 const {chunkManifest}=JSON.parse(pinned(archive,'2adca4cbfa4468b086fe68eadcfe973a20bca516c514687dc14959e7f9390200','archive'));
 const paths=directory?Object.keys(expected):[shim];
 const target=path=>path===shim?shimPath:join(directory,basename(path));
 const missing=paths.filter(path=>path!==shim&&!existsSync(target(path)));
 const fetched=await load(missing.flatMap(path=>ids[path]),transport);
 const writes=[];
 for(const path of paths){
  const {blake3,chunks}=chunkManifest[path];
  assert.equal(chunks.length,ids[path].length);
  const rows=path===shim?data:missing.includes(path)?fetched.splice(0,chunks.length):[];
  const body=rows.length?unpack(path,chunks,await Promise.all(rows.map(verify))):readFileSync(target(path));
  pinned(body,expected[path],path);assert.equal(b3(body),blake3,path);
  if(rows.length)writes.push([target(path),body]);
 }
 if(directory)mkdirSync(directory,{recursive:true});
 for(const [path,body] of writes)writeFileSync(path,body,{flag:'wx'});
 return {version:'1.52.0',files:paths.length,restored:writes.length};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
 console.log(await readParent({directory:process.argv[2]}));
