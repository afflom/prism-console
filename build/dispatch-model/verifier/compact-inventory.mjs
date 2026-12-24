// A compact submission signs twelve inline rows. The second is a staged document
// naming every record of the release in order. Check that the image reads those
// records back, rebuilds the full inventory from the ledger and accepts only the
// exact, ordered list. The distribution and expected inventory are made here.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {stagedBytes} from './uorc.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const b3=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const b64=x=>Buffer.from(typeof x==='string'?x:JSON.stringify(x)).toString('base64');
const documentPath='/artifacts/release-inventory.json',bundlePath='/kernel/uor-kernel-bundle.json';
const inlinePaths=['standards-catalog','standards-conformance-witness','runtime-capabilities','prism-media-projections','oauth-protocol-model',
 'capability-conformance-transcript','admission-observer-model','emission-policy','flow-control-model'].map(name=>'/artifacts/'+name+'.json');
const headTag='416d7a8d6e53f73ff59a9ca41b6c07f9d02ee2f4e9ed540467bd5dceea704857';
const body=b64({spec:{content:{envelope:{signatures:[{sig:'fixture'}]}}}});
const log=statement=>({body,attestation:{data:b64(statement)}});
const uuid=text=>(sha(text)+sha(text)).slice(0,80);
const row=(statement,kind)=>{
 const {predicate:p,subject}=statement,head=kind==='kernel-head',path=head?'kernel-head.json':p.path;
 return {kind,label:path,path,...(head?{sha256:p.kernelSha256}:{}),blake3:head?p.kernelBlake3:p.blake3,artifactUuid:uuid(JSON.stringify(statement)),
  tagSha256:subject[0].digest.sha256,emissionReceipt:p.emissionReceipt,admissionSealSha256:p.admissionSealSha256,predicateSha256:sha(canonical(p))};
};
const split=(path,text,parts=2)=>stagedBytes(path,'text/plain',Buffer.from(text),Math.ceil(Buffer.byteLength(text)/parts)).chunks
 .map(chunk=>JSON.parse(Buffer.from(chunk.payloadBase64,'base64')));

export function distribution(edit=x=>x){
 const wasm=Buffer.from('kernel'),kernelSha256=sha(wasm),kernelBlake3=b3(wasm);
 const texts=Object.fromEntries([...inlinePaths.map((path,i)=>[path,JSON.stringify({fixture:i,note:'x'.repeat(20)})]),['/media/one.txt','Prism text'],['/media/two.bin','binary data']]);
 const bundle=JSON.stringify({manifest:{sha256:kernelSha256,blake3:kernelBlake3},assets:Object.fromEntries(Object.entries(texts).map(([path,text])=>
  [path,path.endsWith('.bin')?{bodyBase64:b64(text)}:{bodyText:text}]))});
 const parts=split(bundlePath,bundle,3),assets=Object.entries(texts).flatMap(([path,text])=>split(path,text));
 const chunks=parts.map(({predicate,subject})=>({tagSha256:subject[0].digest.sha256,blake3:predicate.blake3}));
 // The receipt of a head names the kernel digest it was emitted for.
 const {emissionReceipt,rtKappa}=stagedBytes('kernel-head.json','application/wasm',wasm,1024).chunks[0];
 const predicate={kernelChunks:chunks,requiredChunkTags:chunks.map(chunk=>chunk.tagSha256),kernelSha256,kernelBlake3,kernelBundleBlake3:b3(bundle),emissionReceipt,
  admissionSealSha256:sha(['uor-admitted-stage-v1','kernel-head.json',kernelBlake3,headTag,emissionReceipt.emissionTagSha256,rtKappa].join(':'))};
 const head={subject:[{digest:{sha256:headTag}}],predicateType:'https://uor.foundation/predicates/staged-edge-kernel-head/v1',predicate};
 const statements=edit([head,...assets,...parts]);
 return {head,statements,rows:statements.map((statement,i)=>row(statement,i?'chunk':'kernel-head'))};
}
export function submission(release,change={}){
 const {rows,head}=release,ids=change.ids??rows.map(r=>r.artifactUuid);
 const doc={type:'uor.release.staged-inventory.v1',kernelSha256:head.predicate.kernelSha256,kernelBundleBlake3:head.predicate.kernelBundleBlake3,
  inventorySha256:change.digest??sha(canonical(change.rows??rows)),artifactUuids:ids,...change.fields};
 const statement=split(documentPath,(change.encode??canonical)(doc),1)[0];
 const first=path=>rows.find(r=>r.path===path);
 const inline=[rows[0],row(statement,'chunk'),...inlinePaths.map(first),first(bundlePath)];
 const ledger=new Map([...release.statements,...(change.extra??[]),statement].map(s=>[uuid(JSON.stringify(s)),log(s)]));
 return {inline:change.inline?.(inline)??inline,ledger,ids,inventory:doc.inventorySha256};
}
const slots={requestId:1462484,incoming:1462452,rules:1462440,staged:1462488,proof:1462500,release:1462184};
export function inspectInventory(memory,store,get,lookup){
 const segment=new Uint8Array(memory.buffer,1462160,360),prior=segment.slice(),d=new DataView(memory.buffer);
 const mode=1462436,count=1462432,read=slot=>get(d.getInt32(slot,true));
 let cases=0;
 const resume=reply=>{const phase=d.getInt32(mode,true),out=get(lookup('edge.resume')(store(phase),store(reply)));return Array.isArray(out)?out[0]:out};
 const answer=(ledger,effect)=>({results:effect.ops.map(op=>({ok:true,status:200,
  bodyText:JSON.stringify(JSON.parse(op.body).entryUUIDs.filter(id=>ledger.has(id)).map(id=>({[id]:ledger.get(id)})))}))});
 const idle=()=>{assert.equal(d.getInt32(mode,true),0);assert.equal(read(slots.proof)??null,null);assert.equal(read(slots.release)??null,null)};
 const refused=(result,reason)=>{
  idle();const [error]=JSON.parse(result.body).result.structuredContent.errors;
  assert.match(error.message,/^ADMISSION_REJECTED \[(INCOMPLETE_RELEASE_ARTIFACT_CLOSURE|OUT_OF_BAND_STAGING_FORBIDDEN)\]/);
  if(reason)assert.ok(error.message.includes(reason),error.message);
 };
 const start=rows=>{
  segment.fill(0);
  const put=(slot,value)=>d.setInt32(slot,store(structuredClone(value)),true);
  put(slots.requestId,42);put(slots.incoming,{method:'GET',pathname:'/fixture'});put(slots.rules,{});put(slots.staged,rows);
  d.setInt32(count,rows.length,true);d.setInt32(mode,41,true);
  return {ops:[{body:JSON.stringify({entryUUIDs:rows.map(r=>r.artifactUuid)})}]};
 };
 const accepted=result=>{idle();assert.equal(result.op,'fetch_cid');assert.equal(result.path,'/fixture')};
 // Follow a submission to its last effect: a refusal, or the inventory digest.
 const submit=({inline,ledger,ids})=>{
  const list=resume(answer(ledger,start(inline)));
  if(list.op!=='batch')return list;
  assert.equal(d.getInt32(mode,true),41);
  assert.deepEqual(list.ops.flatMap(op=>JSON.parse(op.body).entryUUIDs),ids);
  return resume(answer(ledger,list));
 };
 const attempt=(name,run)=>{try{run()}catch(e){assert.fail('compact inventory '+name+': '+e.message.slice(0,400))}cases++};
 try{
  const release=distribution(),{rows,statements}=release;
  attempt('accepted',()=>{
   const compact=submission(release),effect=submit(compact);
   assert.equal(effect.op,'sha256');assert.equal(effect.text,canonical(rows));
   assert.deepEqual(read(slots.proof).expanded,rows);
   // Admission keeps the verified list with the inline rows it stands for.
   // release.closure compares those rows; the next request clears both.
   const result=resume({sha256:sha(effect.text)}),kept=read(slots.proof);
   assert.equal(d.getInt32(mode,true),0);assert.equal(read(slots.release)??null,null);
   assert.equal(result.op,'fetch_cid');assert.equal(result.path,'/fixture');
   assert.deepEqual([kept.digest,kept.expanded,kept.inline,kept.proof??null],[compact.inventory,rows,compact.inline,null]);
  });
  for(const reply of [{sha256:sha('other')},{},{sha256:''}])attempt('digest reply',()=>{submit(submission(release));refused(resume(reply),'Invalid compact inventory')});
  attempt('missing ledger record',()=>{
   const compact=submission(release);compact.ledger.delete(rows.at(-1).artifactUuid);refused(submit(compact));
  });
  attempt('failed read',()=>{const {inline,ledger}=submission(release);resume(answer(ledger,start(inline)));refused(resume({results:[{ok:false}]}))});
  // Each altered document is signed again and commits to its own list.
  const list=(name,change)=>attempt(name,()=>{
   const changed=change(rows);refused(submit(submission(release,{rows:changed,ids:changed.map(r=>r.artifactUuid)})));
  });
  list('missing last',r=>r.slice(0,-1));list('missing asset',r=>r.toSpliced(-4,1));list('repeated',r=>[...r.slice(0,-1),r.at(-2)]);
  list('exchanged bundle parts',r=>r.with(-1,r.at(-2)).with(-2,r.at(-1)));
  list('exchanged asset parts',r=>r.with(1,r[2]).with(2,r[1]));
  list('exchanged assets',r=>[r[0],...r.slice(3,5),...r.slice(1,3),...r.slice(5)]);
  list('bundle first',r=>[r[0],...r.slice(-3),...r.slice(1,-3)]);
  list('head last',r=>[...r.slice(1),r[0]]);list('no head',r=>r.slice(1));list('head only',r=>r.slice(0,1));
  const older=split('/media/one.txt','Older text');
  attempt('substituted asset',()=>{
   const at=rows.findIndex(r=>r.path==='/media/one.txt'),other=older.map(s=>row(s,'chunk'));
   const changed=rows.toSpliced(at,2,...other);
   refused(submit(submission(release,{rows:changed,ids:changed.map(r=>r.artifactUuid),extra:older})),'Asset mismatch');
  });
  attempt('added asset',()=>{
   const extra=split('/media/extra.txt','Unlisted text');
   const changed=rows.toSpliced(-3,0,...extra.map(s=>row(s,'chunk')));
   refused(submit(submission(release,{rows:changed,ids:changed.map(r=>r.artifactUuid),extra})),'Asset mismatch');
  });
  attempt('inventory digest',()=>{
   const compact=submission(release,{digest:sha('other')}),effect=submit(compact);
   assert.equal(effect.op,'sha256');refused(resume({sha256:sha(effect.text)}),'Invalid compact inventory');
  });
  for(const fields of [{type:'other'},{kernelSha256:sha('other')},{kernelBundleBlake3:b3('other')},{note:1},{artifactUuids:'x'},{artifactUuids:rows.map(r=>r.artifactUuid.slice(1))},
    {artifactUuids:Array(513).fill(rows[1].artifactUuid)}])
   attempt('document '+Object.keys(fields),()=>refused(submit({...submission(release,{fields}),...(Array.isArray(fields.artifactUuids)?{ids:fields.artifactUuids}:{})}),'Invalid compact inventory'));
  attempt('document spacing',()=>refused(submit(submission(release,{encode:x=>JSON.stringify(x,null,1)})),'Invalid compact inventory'));
  // Every inline row has to equal its reconstructed record.
  for(let i=0;i<12;i++)for(const patch of [{predicateSha256:sha('other')},{admissionSealSha256:sha('other')},{tagSha256:sha('other')},{label:'other'}])
   attempt('inline '+i+' '+Object.keys(patch),()=>refused(submit(submission(release,{inline:r=>r.with(i,{...r[i],...patch})}))));
  for(const change of [r=>r.slice(0,-1),r=>[...r,r[2]],r=>r.with(2,r[3]).with(3,r[2])])attempt('inline list',()=>refused(submit(submission(release,{inline:change}))));

  // The complete inline list stays valid without a document.
  const full=changed=>resume(answer(submission(release,{extra:older}).ledger,start(changed)));
  attempt('full list',()=>accepted(full(rows)));
  for(const [reason,change] of [['Head required',r=>r.slice(1)],['Missing chunk',r=>r.slice(0,-1)],['Invalid anchor',r=>[...r,r[1]]],['Asset mismatch',r=>r.toSpliced(-5,2)]])
   attempt(reason,()=>refused(full(change(rows)),reason));
  attempt('full substituted asset',()=>{
   const at=rows.findIndex(r=>r.path==='/media/one.txt');refused(full(rows.toSpliced(at,2,...older.map(s=>row(s,'chunk')))),'Asset mismatch');
  });

  // A countersignature check expands the same document and reports every record.
  const closure=(compact,wanted,digest)=>{
   start([]);d.setInt32(mode,70,true);
   d.setInt32(slots.proof,store({ledger:structuredClone(compact.inline)}),true);
   d.setInt32(slots.release,store({candidateUuid:uuid('candidate')}),true);
   let result=resume(answer(compact.ledger,{ops:[{body:JSON.stringify({entryUUIDs:compact.inline.map(r=>r.artifactUuid)})}]}));
   if(result.op==='batch')result=resume(answer(compact.ledger,result));
   if(result.op==='sha256')result=resume({sha256:digest??sha(result.text)});
   idle();const report=JSON.parse(result.body).result.structuredContent;
   assert.deepEqual([report.verified,report.allClosed],[wanted,wanted]);
   if(wanted)assert.equal(report.totalArtifacts,rows.length);
  };
  attempt('closure',()=>closure(submission(release),true));
  attempt('closure digest',()=>closure(submission(release),false,sha('other')));
  attempt('closure order',()=>{const r=rows.with(-1,rows.at(-2)).with(-2,rows.at(-1));closure(submission(release,{rows:r,ids:r.map(x=>x.artifactUuid)}),false)});
  attempt('closure inline',()=>closure(submission(release,{inline:r=>r.with(5,{...r[5],predicateSha256:sha('other')})}),false));

  // Staging a head looks up each bundle part and compares the signed set with it.
  const {predicate}=statements[0],bundleParts=statements.slice(-3);
  const stage=(ids,records)=>{
   start([]);d.setInt32(slots.staged,store(structuredClone(predicate)),true);d.setInt32(mode,68,true);
   const effect=resume({results:ids.map(found=>({ok:true,status:200,bodyText:JSON.stringify(found)}))});
   if(effect.op!=='batch')return effect;
   assert.equal(d.getInt32(mode,true),69);
   assert.deepEqual(effect.ops.flatMap(op=>JSON.parse(op.body).entryUUIDs),ids.flat());
   return resume({results:[{ok:true,status:200,bodyText:JSON.stringify(records.map(s=>({[uuid(JSON.stringify(s))]:log(s)})))}]});
  };
  const ids=bundleParts.map(s=>[uuid(JSON.stringify(s))]);
  attempt('head',()=>accepted(stage(ids,bundleParts)));
  attempt('head index',()=>refused(stage(ids.slice(1),bundleParts),'Head index incomplete'));
  attempt('head reference',()=>refused(stage(ids.with(1,[]),bundleParts),'Head refs missing bundle part'));
  for(const records of [bundleParts.slice(1),bundleParts.with(1,older[0]),bundleParts.with(1,bundleParts[0])])
   attempt('head records',()=>refused(stage(ids,records),'Head refs incomplete/unordered'));
 }finally{segment.set(prior)}
 return cases;
}
