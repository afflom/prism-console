import {stagedBytes,unsignedLength as size} from './uorc.mjs';
import {blake3} from '@noble/hashes/blake3';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const sha=x=>createHash('sha256').update(x).digest('hex');
const b3=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const magic=[85,79,82,67,3], seal=bytes=>Buffer.concat([bytes,blake3(bytes)]);
function wire(header){return seal(Buffer.from([...magic,...header]))}
function frame(flags,count,data,extra=[]){return wire([flags,...size(count),...size(data.length),...extra,...data])}
const raw=Buffer.from('abc'),packed=frame(0,3,raw),corrupt=Buffer.from(packed);corrupt[9]^=1;
const bytes=n=>Buffer.alloc(n,65);
export const frames=[
 [null,'base64'],[Buffer.alloc(39),'short'],[Buffer.alloc(40),'header'],[corrupt,'checksum'],
 [packed,raw],[frame(0,0,[]),Buffer.alloc(0)],[frame(4,4,[255,2,3,254]),Buffer.from([255,1,4,2])],
 [frame(24,3,raw,Buffer.alloc(64)),raw],[frame(1,6,[0x12,65,0]),bytes(6)],
 [frame(1,9,[0x33,97,98,99,2]),Buffer.from('abcabcabc')],
 [frame(1,20,[0x1f,65,1,0]),bytes(20)],[frame(1,16,[0xf0,1,...bytes(16)]),bytes(16)],
 [frame(5,4,[0x10,1,0]),Buffer.from([1,2,3,4])],[wire([0,128,128]),'truncated'],
 [wire([0,128,128,128,128,16,0]),'overflow'],[wire([0,0,128,128,128,128,128,0]),'overflow'],
 [wire([0,...size(98305),0]),'outputLimit'],[frame(8,0,[]),'basis'],[frame(16,0,[]),'reference'],
 [wire([0,0,1]),'length'],[frame(0,0,[1]),'raw'],[frame(2,1,[1]),'codec'],
 [frame(1,4,[0x20,1]),'literal'],[frame(1,0,[0x10,1]),'literal'],
 [frame(1,3,[0,0]),'match'],[frame(1,4,[0x10,65,1]),'match'],[frame(1,6,[0x10,65,128]),'truncated'],
 [frame(1,7,[0x10,65,0]),'incomplete'],[frame(1,7,[0xf0,...size(4294967295)]),'literal'],
 [frame(1,98304,[0x1f,65,...size(98304-19),0]),bytes(98304)],
 [frame(0,98260,bytes(98260)),bytes(98260)],[Buffer.alloc(98305),'frameLimit']
];
const headTag='416d7a8d6e53f73ff59a9ca41b6c07f9d02ee2f4e9ed540467bd5dceea704857';
const chunk=stagedBytes('kernel-head.json','application/wasm',raw,1024).chunks[0];
const {tagSha256,blake3:digest,emissionReceipt,rtKappa}=chunk;
const pred={kernelChunks:[{tagSha256,blake3:digest}],requiredChunkTags:[tagSha256],
 kernelSha256:sha(raw),kernelBlake3:digest,kernelBundleBlake3:b3('bundle'),emissionReceipt,
 admissionSealSha256:sha(['uor-admitted-stage-v1','kernel-head.json',digest,headTag,emissionReceipt.emissionTagSha256,rtKappa].join(':'))};
export const heads=[
 [pred,headTag,'accepted'],[{},headTag,'sha'],[{...pred,kernelBlake3:''},headTag,'kernel'],
 [{...pred,kernelBundleBlake3:''},headTag,'bundle'],[pred,tagSha256,'subject'],
 [{...pred,requiredChunkTags:[]},headTag,'chunks'],[{...pred,requiredChunkTags:['wrong']},headTag,'required'],
 [{...pred,kernelChunks:[{}]},headTag,'tag'],[{...pred,requiredChunkTags:[headTag]},headTag,'unlisted']
];
const stale='EXTERNAL_SYNTHESIS_DEPENDENCY_FORBIDDEN',ns='CROSS_NAMESPACE_CONFLATION_FORBIDDEN';
const runtime={hostToolchainRequired:false,supportedMediaTypes:['application/wasm'],namespaceSovereigntyEnforced:true,crossNamespaceConflationBlocked:true,inPrismPersonalNamespaceLedger:true};
const rt='/artifacts/runtime-capabilities.json',ui='/artifacts/console-ui-model.json',catalog='/catalog/fixture.json',ranks='/artifacts/uorc-rule-table-v1.json';
export const documents=[
 [rt,JSON.stringify(runtime),'accepted'],[rt,'{}',stale],[rt,JSON.stringify({...runtime,namespaceSovereigntyEnforced:false}),ns],
 [rt,JSON.stringify({...runtime,obsolete:'Verdant-STUDIO'}),stale],[ui,'{"builtInPrisms":[{"uri":"uor://prism/prisms/profile","pinnedByDefault":true}]}','REDUNDANT_CHROME_NAVIGATION_FORBIDDEN'],
 [ui,'reGex','closure',false],[catalog,'{','invalidJson'],[catalog,'{','accepted',false],[catalog,'{"regex":"x"}','BRITTLE_ADMISSION_PATTERN_FORBIDDEN'],
 [ranks,'{}','ADMISSION_UPGRADE_REQUIRED'],['/example.txt','{','accepted'],
 ['/oauth-authorization-server.json','{"registration_endpoint":"x"}','DEPRECATED_OAUTH_DCR_FORBIDDEN'],
 ['/oauth/client-metadata.json','{}','DEPRECATED_OAUTH_DCR_FORBIDDEN']
];
export function statement(path='/fixture.txt',source=raw,mime='text/plain',version='7.9.0'){
 const c=stagedBytes(path,mime,Buffer.from(source),1024,0,0,version).chunks[0];
 return JSON.parse(Buffer.from(c.payloadBase64,'base64'));
}
export function trials(version='7.9.0'){
 const p=statement('/fixture.txt',raw,'text/plain',version),edit=fields=>({...p,predicate:{...p.predicate,...fields}});
 const unclosed='SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN',binding='INCOMPLETE_RELEASE_ARTIFACT_CLOSURE',out='OUT_OF_BAND_STAGING_FORBIDDEN',model='UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN';
 const marker='// Source Model Kappa: '+b3('model')+'\n';
 const rows=[[{},'INVALID_STAGED_STATEMENT'],[{...p,predicateType:'other'},'UNRECOGNIZED_STAGE_PREDICATE'],
  [p,null],[edit({uorcChunkBase64:corrupt.toString('base64')}),'UORC_DECODE_FAILED'],
  [edit({blake3:b3('other')}),unclosed],[{...p,subject:[]},binding],[edit({emissionReceipt:null}),out],
  [edit({admissionSealSha256:'bad'}),out],[edit({uorcChunkBase64:frame(1,3,[0x30,...raw]).toString('base64')}),null]];
 for(const [path,body,code] of [['/sw.js',marker,model],['/manager-app.js',marker+'providers.push(', 'BROKEN_PROTOCOL_MORPHISM_FORBIDDEN'],
    ['/index.html','<html>',model],['/brand-theme.css',marker,null],['/foo.wasm','invalid',stale],[rt,'{}',stale],[catalog,'{"regex":"test"}','BRITTLE_ADMISSION_PATTERN_FORBIDDEN']])
    rows.push([statement(path,body,'text/plain',version),code]);
 for(const [predicate,tag,id]of heads){
   const seal=sha(['uor-admitted-stage-v1','kernel-head.json',digest,headTag,emissionReceipt.emissionTagSha256,b3('uor://uor/prisms/admission-controller@'+version)].join(':'));
   rows.push([{predicate:{...predicate,admissionSealSha256:seal},predicateType:'https://uor.foundation/predicates/staged-edge-kernel-head/v1',
       subject:[{digest:{sha256:tag}}]},id==='accepted'?null:['sha','kernel','bundle'].includes(id)?unclosed:binding]);
 }
 return rows;
}
export function inspectStage(memory,store,get,lookup){
 let n=0;
 const observe=(name,args,want)=>{
   let value=get(lookup(name)(...args.map(store)));
   if(Buffer.isBuffer(want)&&value instanceof Uint8Array)value=Buffer.from(value);
   assert.deepEqual(value,want,name+' observation '+n++);
 };
 for(const [input,out]of frames)observe('codec.unpack',[input],out);
 for(const [head,tag,want]of heads)observe('stage.head',[head,tag],want);
 for(const [file,text,want,whole=true] of documents)observe('stage.document',[file,{text,whole},{}],want);
 const base=800000;
 const check=(pl,want)=>{
   const data=new DataView(memory.buffer);data.setUint32(base,0xffffffff,true);
   lookup('admission.stage')(base,store(pl),store({}));
   const ptr=data.getUint32(base,true),length=data.getUint32(base+4,true);
   assert.ok(!ptr||ptr+length<=data.byteLength,'admission.stage observation '+n);
   const code=ptr?Buffer.from(memory.buffer,ptr,length).toString():null;
   assert.equal(code,want,'admission.stage observation '+n++);
 };
 for(const pair of trials())check(...pair);
 for(const patch of [{chunkIndex:-1},{chunkIndex:1},{chunkCount:0},{rawBytes:1},{path:''}]){
   const doc=statement();Object.assign(doc.predicate,patch);check(doc,'INVALID_STAGED_STATEMENT');
 }
 check(statement(catalog,'{'),'INVALID_STAGED_STATEMENT');
 check(statement('/binary','broken','application/wasm'),stale);
 return n;
}
