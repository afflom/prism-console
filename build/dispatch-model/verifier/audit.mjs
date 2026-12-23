import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {statement,trials} from './stage.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const submit=predicate=>({payloadBase64:b64({predicate})});
const incoming={method:'GET',pathname:'/fixture'};
const reply={ok:true,bodyText:'{}'},base={incoming,requestId:42,rules:{},auditFixture:true};
const part=i=>{
 const doc=statement('/fixture'+i,'data'+i),{blake3,path}=doc.predicate;
 return {...doc.predicate,path,kind:'chunk',artifactUuid:sha(path),blake3,tagSha256:sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uorc-chunk-v1:'+blake3)};
};
const op={op:'upsert_concern',prism:'console-ui',payload:{id:'abc',summary:'example',implemented:true}};
const artifact=part(0),body=b64({spec:{content:{envelope:{signatures:[{sig:'fixture'}]}}}});
const proof=i=>({body,attestation:{data:b64(statement('/fixture'+i,'data'+i))}});
const result=records=>({ok:true,status:200,bodyText:JSON.stringify(records)});
const anchor=i=>({[part(i).artifactUuid]:proof(i)});
const closure='OUT_OF_BAND_STAGING_FORBIDDEN';
const reject=(code,reason)=>(r,state)=>{
 assert.equal(state.mode,0);assert.equal(r.status,200);
 const packet=JSON.parse(r.body);assert.equal(packet.id,42);assert.equal(packet.result.isError,true);
 const {structuredContent,content}=packet.result;
 assert.deepEqual(JSON.parse(content[0].text),structuredContent);
 const message=structuredContent.errors[0].message;
 assert.ok(message.startsWith('ADMISSION_REJECTED ['+code+']: '),message);
 if(reason)assert.ok(message.includes(reason),message);
};
const accepted=(r,s)=>{assert.equal(s.mode,0);assert.equal(r.op,'fetch_cid');assert.equal(r.path,'/fixture')};
// The Testnet image judges operations in ledger.admit, after the signature
// check. There admission.proof continues; ledger.mjs checks each refusal.
export function examples(deferred=false){
 const rows=[],add=(name,args,test,ctx={})=>rows.push({name:'admission.'+name,args,context:{...base,...ctx},test});
 const route=(phase,proposal,test,extras={})=>add('proof',[phase,reply],test,{phase,proposal,...extras});
 const batch=(results,test,staged=[artifact],count=staged.length)=>add('anchors',[{results}],test,{staged,count,phase:41});
 add('failure',['Δ','拒否'],reject('Δ','拒否'));
 for(const n of [1,4])for(const proposal of [null,{}, {payloadBase64:'!'}])route(n,proposal,reject('INVALID_DSSE_PAYLOAD'));
 route(2,null,(r,s)=>{assert.equal(r.path,'/fixture');assert.equal(s.mode,3);assert.deepEqual(s.rules,{})});
 for(const [doc,code] of trials().slice(0,9))route(1,{payloadBase64:b64(doc)},code?reject(code):accepted);
 route(1,null,accepted,{variables:{dsseEnvelope:{payloadBase64:b64(statement())}}});
 const full={publicKeyRaw:'pk',signatureBase64:'signature',payloadBase64:'payload'};
 route(5,full,accepted);
 for(const key of Object.keys(full))route(5,{...full,[key]:''},reject('SILENT_MAINTAINER_CUSTODY_BYPASS_FORBIDDEN'));
 const early=(next,...refusal)=>deferred?next:reject(...refusal);
 const lookup=ids=>(r,s)=>{assert.equal(s.mode,41);assert.equal(r.op,'batch');assert.deepEqual(r.ops.map(x=>JSON.parse(x.body).entryUUIDs),[ids])};
 route(4,submit({operations:[]}),early(accepted,'EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN'));
 route(4,submit({operations:[{}]}),early(accepted,'UNKNOWN_OPERATION_FORBIDDEN'));
 route(4,submit({operations:[op]}),accepted);
 route(4,submit({operations:[op],stagedArtifacts:[{}]}),early(lookup([null]),'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE'));
 route(4,submit({operations:[op],stagedArtifacts:[artifact]}),early(lookup([artifact.artifactUuid]),'HOARE_TESTNET_WITNESS_REQUIRED'));
 for(const record of [null,{}, {body:'invalid'},{body},{body,attestation:{data:'!'}}])add('anchor',[artifact,record],reject(closure));
 add('anchor',[artifact,proof(0)],r=>assert.equal(r,null));
 for(const patch of [{path:'/other'},{blake3:'other'},{kind:'kernel-head'}])add('anchor',[{...artifact,...patch},proof(0)],reject(closure,'does not match'));
 batch([],reject(closure,'empty results'));
 for(const response of [{},{ok:true,status:404},{ok:false,status:200}])batch([response],reject(closure,'retrieve failed'));
 for(const value of [{},null,'bad'])batch([result(value)],reject(closure,'Malformed'));
 batch([result([])],reject(closure,'list mismatch'),[artifact],2);
 batch([result([])],reject(closure,'not anchored'));
 batch([result([anchor(0)])],accepted);
 batch([result([anchor(0)]),result([anchor(1)])],accepted,[artifact,part(1)]);
 batch([result([anchor(0)]),result([])],reject(closure,'not anchored'),[artifact,part(1)]);
 return rows;
}
export const services=[...new Set(examples().map(x=>x.name))];
const fields={requestId:1462484,proposal:1462444,incoming:1462452,staged:1462488,variables:1462464,rules:1462440};
export function initialize(memory,store,ctx){
 const d=new DataView(memory.buffer);
 for(const [key,off]of Object.entries(fields))d.setInt32(off,store(structuredClone(ctx[key])),true);
 d.setInt32(1462436,ctx.phase??0,true);d.setInt32(1462432,ctx.count??0,true);
}
export function readAudit(memory,get){
 const d=new DataView(memory.buffer),read=a=>d.getInt32(a,true);
 return {mode:read(1462436),count:read(1462432),rules:get(read(1462440)),staged:get(read(1462488))};
}
export function inspectAudit(memory,store,get,lookup,{deferred=false}={}){
 const segment=new Uint8Array(memory.buffer,1462160,360),prior=segment.slice();
 let n=0;
 try{
  for(const {args,name,test,context} of examples(deferred)){
   segment.fill(0);initialize(memory,store,context);
   const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(x=>store(x))));
   try{test(output,readAudit(memory,get));assert.deepEqual(inputs,args)}
   catch(e){assert.fail(name+' observation '+n+' '+e.message.slice(0,340))}
   n++;
  }
 }finally{segment.set(prior)}
 return n;
}

export function batches(memory,store,get,lookup,table){
 const run=(name,...args)=>get(lookup(name)(...args.map(x=>store(x))));
 const report=run('testnet.report',table,[]);
 assert.equal(report.allPassed,true);
 const claim={op:'record_otel_signal',prism:'otel',payload:{prism:'testnet',severity:'INFO',operationsKappa:run('testnet.operationDigest',[op]),
   ...Object.fromEntries(['specVersion','admissionKernelVersion','ruleTableKappa','userAdmissible','userContradictions','orphans','allPassed','plantedDefectsCaught','plantedDefectsTotal','ruleTableRankCount','closureGates','batteryRevision'].map(k=>[k,report[k]]))}};
 const route=(phase,proposal,test)=>{
   initialize(memory,store,{...base,phase,proposal});
   const [result]=run('edge.resume',phase,{ok:true,bodyText:JSON.stringify(table)});
   test(result,readAudit(memory,get));
 };
 for(const count of [1,5,6,11]){
  const stagedArtifacts=Array.from({length:count},(_,i)=>part(i));
  route(4,submit({operations:[op,claim],stagedArtifacts}),(r,s)=>{
    assert.equal(s.mode,41,JSON.stringify(r).slice(0,400));assert.equal(s.count,count);
    assert.deepEqual(s.staged,stagedArtifacts);assert.equal(r.op,'batch');assert.equal(r.ops.length,Math.ceil(count/5));
    assert.deepEqual(r.ops.flatMap(req=>{const a=JSON.parse(req.body).entryUUIDs;assert.ok(a.length<=5);return a}),stagedArtifacts.map(x=>x.artifactUuid));
  });
 }
}
