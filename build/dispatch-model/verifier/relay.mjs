// Expected wire documents constructed without using the projection evaluator.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
const target='uor://uor/containers',mime='application/json',op='prepareReleaseDelta';
const sha=x=>createHash('sha256').update(x).digest('hex');
const versions={admissionKernelVersion:'7.9.0',specVersion:'1.52.0'};
const operations=[{op:'upsert_concern',prism:'otel',payload:{id:'review',summary:'Check independent admission',pattern:'pat.independent-verifier-evidence-closure'}}];
const request={operations,stagedArtifacts:[],summary:'Review Ω',targetVersion:'1.53.0',parentRevision:'a'.repeat(64),wasmSha256:sha('wasm')};
const issue={prism:'example',message:'retained',code:'DENIED'};
export const missing={code:'VERIFIER_UNAVAILABLE',message:'Inner pattern-registry evaluator returned no verdict; failing closed (Rank 42 / Gate 22)',prism:'admission'};
export const refused=(problems=[])=>({prepared:false,admissionPassed:false,contradictions:problems,...versions});
export function expected(input){
 const {summary='UOR Foundation Release Candidate',targetVersion='1.52.0',parentRevision,wasmSha256,operations,stagedArtifacts=[]}=input;
 const candidate={type:'uor.release-candidate.v1',targetVersion,...(parentRevision?{parentRevision}:{}),summary,
   ...(wasmSha256?{wasmSha256}:{}),operations,stagedArtifacts};
 const kappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical(candidate)))).toString('hex');
 const emissionReceipt={type:'uor.emission-receipt.v1',origin:'graphql-api',emittedVia:'https://prism.uor.foundation/mcp#execute_graphql',
   ...versions,graphqlOp:op,mediaType:mime,sourceModelKappa:kappa,outputBlake3:kappa,target,
   emissionTagSha256:sha(['uor-emission-v1',kappa,mime,kappa,op].join(':'))};
 const statement={_type:'https://in-toto.io/Statement/v1',subject:[{name:target,digest:{sha256:wasmSha256||sha(kappa)}}],
   predicateType:'https://uor.foundation/predicates/release-candidate/v1',predicate:{...candidate,emissionReceipt}};
 const raw=Buffer.from(JSON.stringify(statement));
 const prefix=Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+raw.length+' ');
 return {prepared:true,admissionPassed:true,contradictions:[],...versions,emissionReceipt,statement,payloadBase64:raw.toString('base64'),dssePaeBase64:Buffer.concat([prefix,raw]).toString('base64')};
}
const invalid=refused([{code:'INVALID_KERNEL_DIGEST',message:'wasmSha256 must contain 64 hexadecimal digits',prism:'admission'}]);
export const prep=[
 [[request,[]],expected(request)],[[{operations},[]],expected({operations})],
 [[{},[]],refused()],[[{operations:[]},[]],refused()],[[request,[issue]],refused([issue])],
 [[{...request,stagedArtifacts:'bad'},[]],refused()],
 ...['123','G'.repeat(64),123].map(wasmSha256=>[[{...request,wasmSha256},[]],invalid]),
 [[{...request,summary:'雪'.repeat(33000)},[]],refused([{code:'RELEASE_STATEMENT_TOO_LARGE',message:'Release statement exceeds the complete payload limit',prism:'admission'}])]
];
const verdict={admissible:true,contradictions:[],patternVerdict:{scaleInvariant:true,monotonicImprovement:true}};
const packet=v=>({jsonrpc:'2.0',id:64,result:{structuredContent:{data:{evaluateGraphDelta:v}},content:[{type:'text',text:'before'},{text:'second'}]}});
const effect=(verdict,encoded)=>({op:'respond',status:200,...(encoded?{bodyBase64:Buffer.from(JSON.stringify(packet(verdict))).toString('base64')}:{body:JSON.stringify(packet(verdict))})});
const variants=[[verdict,[]],[{...verdict,admissible:false,contradictions:[issue]},[issue]],
 [{...verdict,admissible:false},[missing]],[{contradictions:[]},[missing]],
 [{...verdict,contradictions:'bad'},[missing]],[{},[missing]]];
export const reads=variants.flatMap(([v,problems])=>[false,true].map(enc=>[effect(v,enc),{rpc:packet(v),problems}]));
export const passthrough=[{op:'fetch_cid',cid:'fixture'},{op:'batch',ops:[]},{op:'respond',status:500,body:'invalid'}];
export function inspectRelay(memory,store,get,lookup){
 let n=0;
 const data=new DataView(memory.buffer),write=(at,v)=>data.setUint32(at,v,true);
 const call=(name,...args)=>get(lookup(name)(...args.map(store)));
 const check=(name,args,expected)=>assert.deepEqual(call(name,...args),expected,name+' observation '+n++);
 for(const [args,want] of prep)check('release.prepare',args,want);
 for(const [reply,want] of reads)check('admission.readVerdict',[reply],want);
 const saved=new Uint8Array(memory.buffer,1462144,416),initial=saved.slice();
 try{
  for(const name of ['admission.annotate','admission.resume']){
   for(const effect of passthrough.slice(0,2)){
     write(1462436,64);check(name,[effect],effect);
     assert.equal(data.getUint32(1462436,true),64);
   }
  }
  write(1462448,store(operations));write(1462488,store([]));
  for(const [reply,want] of reads){
    write(1462436,3);write(1462440,store({ranks:[{}]}));
    const original=structuredClone(reply),out=call('admission.annotate',reply);
    assert.equal(data.getUint32(1462436,true),0);assert.deepEqual(reply,original);
    assert.equal(out.bodyBase64,undefined);
    const {structuredContent:sc,content}=JSON.parse(out.body).result,v=sc.data.evaluateGraphDelta;
    assert.deepEqual(v.contradictions,want.problems);
    assert.equal(v.admissible,!want.problems.length);
    assert.equal(v.ruleTableDynamic,true);assert.equal(v.ruleTableRankCount,1);
    assert.equal(v.closureGates.length,22);assert.equal(new Set(v.closureGates).size,22);
    v.closureGates.forEach((g,i)=>assert.ok(g.startsWith((i+1)+'.')));
    assert.deepEqual(JSON.parse(content[0].text),sc);assert.deepEqual(content[1],{text:'second'});
    if(v.patternVerdict&&want.problems.length)assert.deepEqual(v.patternVerdict,{scaleInvariant:false,monotonicImprovement:false,antiPatternHits:1});
    n++;
  }
  write(1462468,3);write(1462492,store(request.operations));write(1462224,store([]));write(1462300,store(request));
  write(1462320,1);write(1462440,store({ranks:[]}));
  for(const [reply,want]of [...reads,[passthrough.at(-1),{problems:[missing]}]]){
    const direct=n%2===0;write(1462320,Number(direct));write(1462436,64);const result=call('admission.resume',reply);
    assert.equal(data.getUint32(1462436,true),0);
    const packet=JSON.parse(result.body),answer=direct?packet.data:packet.result.structuredContent;
    assert.deepEqual(answer,want.problems.length?refused(want.problems):expected(request),'release continuation '+n++);
  }
  for(const patch of [{operations:[{}]},{stagedArtifacts:[{}]}]){
    write(1462320,1);write(1462300,store({...request,...patch}));
    const reply=JSON.parse(call('admission.resume',reads[0][0]).body).data;
    assert.equal(reply.prepared,false);assert.equal(reply.payloadBase64,undefined);
    assert.equal(reply.contradictions[0].code,'ADMISSION_INPUT_MISMATCH');n++;
  }
  // Route 2 prepares a GraphQL statement. Route 4 resumes the mutation.
  // They can request the same assets while choosing different continuations.
  write(1462452,store({method:'POST',pathname:'/mcp',headers:{},bodyText:'{}'}));
  write(1462460,store('mutation {prepareGraphDeltaStatement}'));
  write(1462356,0);write(1462280,0);
  for(const direct of [false,true])for(const route of [2,4])for(const idx of [0,2,6]){
    write(1462468,route);write(1462436,64);write(1462320,+direct);write(1462516,+direct);
    const answer=call('admission.resume',reads[idx][0]);
    if(idx===0){
      assert.equal(answer.op,'fetch_cid_batch');
      assert.equal(data.getUint32(1462436,true),route===2&&direct?40:10);
    }else{
      assert.equal(answer.op,'respond');
      assert.equal(data.getUint32(1462436,true),0);
      const response=JSON.parse(answer.body);
      const value=route===2&&direct?response.errors[0].extensions:response.result.structuredContent;
      assert.deepEqual(value.contradictions,reads[idx][1].problems);
      assert.equal(value.admissible,false);
      assert.equal(value.code,route===2?'ADMISSION_REJECTED':undefined);
      assert.equal(value.admissionKernelVersion,route===2?undefined:'7.9.0');
    }
    n++;
  }
 }finally{saved.set(initial)}
 return n;
}
