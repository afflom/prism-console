// Offline, unsigned 1.52.1 recovery input. Run from dispatch-model:
// node publisher/ledger/account-bootstrap-package.mjs BUILD
// BUILD contains the independently admitted distribution. No signing,
// publishing, SCM writes, credentials or network access.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {membershipHost} from '../../tests/membership-image.mjs';
import {capturedPosts} from '../../tests/fixtures.mjs';
import {loadHost} from '../../tests/runtime.mjs';
import {canonical} from '../../verifier/canonical.mjs';
import {detachedArchive} from '../../verifier/stable-release.mjs';
import {activeStatement} from '../../verifier/detached-review.mjs';
import {stagePlan,stageLimit,bundlePath} from '../../verifier/release-handoff.mjs';
import {signingBytes,payloadType} from '../../verifier/evidence-review.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const b3=bytes=>'blake3:'+Buffer.from(blake3(bytes)).toString('hex');
const pinned=(data,digest)=>{assert.equal(sha(data),digest);return data};
const dir=process.argv[2];
assert.ok(dir&&process.argv.length===3,'Expected the admission build directory');
const raw=pinned(readFileSync(join(dir,'independent-review/final-bundle.json')),
 'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
assert.ok(raw.length===8307068&&raw.length<8388608);
const distributionSha256=sha(raw),version='1.52.1';
const base=stagePlan(raw);
assert.equal(base.parts.size,43);
const archive=pinned(detachedArchive(raw),'ec34cd3f029241c50db965d26bd3e364a092d639bd363a4b51c90dbfdef172df');
assert.equal(archive.length,2102209);
assert.equal(b3(archive),'blake3:42c608dddc362ff3ec860cb96248f5aa2d7815e0ce0852978a1b9e1a38de7e33');
const detached=stagePlan(archive);
const chunks=detached.bundle.chunkManifest;
assert.deepEqual(detached.bundle.assets,{});
assert.deepEqual(Object.keys(chunks),Object.keys(base.bundle.assets));
assert.deepEqual(detached.bundle.manifest,base.bundle.manifest);
assert.equal(detached.bundle.wasmBase64,base.bundle.wasmBase64);
const source=pinned(readFileSync(new URL('../cloudflare/worker/shim52.mjs',import.meta.url)),
 '0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const host=await loadHost(source.toString()+'\nexport {uorcEdgeDecode};');
const {releaseModel,edgeDisplay}=host.publisherHost(null);
const ipns='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa';
const edgeKernelLedgerTag=sha(ipns+releaseModel.tags.release);
assert.equal(edgeKernelLedgerTag,'31d858259f4d947fd1b42fa91bcdaca18bd8bfa5bdd2cad757a5fd0a707a2e6c');
assert.deepEqual(edgeDisplay.recovery.package.sequence,[{list:'chunkStatements'},
 {whenHead:'kernelBlobStatement',skipIf:'v2ChunkedOnly'},{headOrRoot:true}]);
const call=await membershipHost();
async function run(name,args){
 const {isError,structuredContent}=await call(args,name);
 assert.ok(!isError&&structuredContent,'Released guest refused '+name);
 return structuredContent;
}
const tags=new Set(),chunkStatements=[];
function activate(item,head=false){
 const payload=Buffer.from(item.payloadBase64,'base64'),staged=JSON.parse(payload);
 assert.equal(signingBytes(payload).toString('base64'),item.dssePaeBase64);
 const {tagSha256,path}=item,p=staged.predicate;
 assert.equal(p.emissionReceipt.specVersion,'1.52.0');
 assert.equal(p.emissionReceipt.admissionKernelVersion,'7.9.0');
 assert.equal(p.rtKappa,b3(Buffer.from('uor://uor/prisms/admission-controller@7.9.0')));
 assert.equal(p.admissionSealSha256,sha(['uor-admitted-stage-v1',path,item.blake3,
  tagSha256,p.emissionReceipt.emissionTagSha256,p.rtKappa].join(':')));
 assert.ok(!tags.has(tagSha256),'Repeated release tag');tags.add(tagSha256);
 const active=activeStatement(staged,{...item,kind:head?'kernel-head':'chunk'});
 const target='uor://uor/containers';
 const suffix=head?'/edge-kernel-head/'+p.kernelSha256:'/chunk/'+p.blake3;
 assert.equal(tagSha256,sha(ipns+(head?releaseModel.tags.head:'#uorc-chunk-v1:'+p.blake3)));
 assert.deepEqual(active,{_type:'https://in-toto.io/Statement/v1',
  predicateType:releaseModel.records[head?'head':'chunk'],predicate:p,
  subject:[{name:target,digest:{sha256:tagSha256}},
   {name:target+suffix,digest:{sha256:sha(canonical(p))}}]});
 const body=Buffer.from(canonical(active));
 assert.ok(body.length<87040);
 const label=head?'Prism '+version+' kernel head '+p.kernelSha256.slice(0,8):path+' '+(p.chunkIndex+1)+'/'+p.chunkCount;
 return {label,payloadType,payloadBase64:body.toString('base64'),
  paeBase64:signingBytes(body).toString('base64'),totalStatementBytes:body.length};
}
// The edge loads a detached kernel archive. Each asset is addressed by the
// ordered list of its own chunks rather than embedded a second time.
const files=base.parts;
files.set(bundlePath,detached.parts.get(bundlePath));
for(const [path,rows] of files){
 const bodies=[],references=[];
 for(const {part,...expected} of rows){
  const {contentType,chunkIndex,chunkCount}=expected;
  assert.ok(part.length>0&&part.length<=stageLimit);
  const encoded=await run('prism_encode_uorc_stage',{path,contentType,chunkIndex,chunkCount,
    contentBase64:part.toString('base64'),maxChunkBytes:stageLimit});
  assert.equal(encoded.encoded,true);
  assert.deepEqual(encoded.chunks,[expected],path+' '+chunkIndex);
  const [item]=encoded.chunks;
  const record=activate(item);
  const {predicate:p}=JSON.parse(Buffer.from(record.payloadBase64,'base64'));
  const body=Buffer.from(host.uorcEdgeDecode(new Uint8Array(Buffer.from(p.uorcChunkBase64,'base64'))));
  assert.ok(body.equals(part));assert.equal(b3(body),p.blake3);
  bodies.push(body);references.push({tagSha256:item.tagSha256,blake3:p.blake3});
  chunkStatements.push(record);
 }
 const rebuilt=Buffer.concat(bodies);
 if(path===bundlePath){
  assert.deepEqual(references,detached.head.predicate.kernelChunks);
  assert.ok(rebuilt.equals(archive));
 }else{
  const file=base.bundle.assets[path];
  assert.deepEqual(chunks[path],{contentType:file.contentType,blake3:b3(rebuilt),chunks:references});
  assert.ok(rebuilt.equals(typeof file.bodyText==='string'?Buffer.from(file.bodyText):Buffer.from(file.bodyBase64,'base64')));
 }
}
assert.equal(chunkStatements.length,233);
const p=detached.head.predicate;
const {kernelSha256,kernelBlake3,kernelBundleBlake3,bytes,kernelChunks,requiredChunkTags,
 blobTagSha256,modelKappa,compressionModelKappa}=p;
assert.equal(kernelSha256,'ed0aab03b8901612bc5f8ecda8d452bba1b6049e9d1e4ea01c01192736b3a357');
assert.equal(kernelBundleBlake3,b3(archive));
assert.equal(kernelChunks.length,56);
assert.deepEqual(requiredChunkTags,kernelChunks.map(c=>c.tagSha256));
const response=await run('prism_compile',{action:'assemble_kernel_bundle',kernelSha256,kernelBlake3,
 kernelBundleBlake3,bytes,kernelBytes:bytes,version,targetVersion:version,kernelChunks,requiredChunkTags,
 blobTagSha256,modelKappa,compressionModelKappa});
const head=response.kernelHead;
assert.ok(response.assembled&&head.prepared);
const expected={...detached.head,predicate:{...p,version}};
assert.deepEqual(head.statement,expected);
assert.deepEqual(JSON.parse(Buffer.from(head.payloadBase64,'base64')),expected);
const last=activate(head,true);
const pkg={edgeKernelLedgerTag,version,distributionSha256,...last,chunkStatements};
pkg.totalStatementBytes=chunkStatements.reduce((n,item)=>n+item.totalStatementBytes,last.totalStatementBytes);
assert.equal(capturedPosts.length,0);
const output=Buffer.from(JSON.stringify(pkg));
writeFileSync(join(dir,'edge-kernel-rekor-statement.json'),output,{flag:'wx',mode:0o600});
console.log(JSON.stringify({version,distributionSha256,kernelSha256,archiveSha256:sha(archive),kernelBundleBlake3,
 manifestSha256:sha(JSON.stringify(chunks)),headSha256:sha(Buffer.from(last.payloadBase64,'base64')),
 packageSha256:sha(output),packageBytes:output.length,chunks:chunkStatements.length,
 totalStatementBytes:pkg.totalStatementBytes,maxStatementBytes:Math.max(last.totalStatementBytes,...chunkStatements.map(c=>c.totalStatementBytes))}));
