import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const addresses={requestId:1462484,incoming:1462452,bearerClaims:1462232,bearerSig:1462264,bearerPayload:1462336,verifier:1462296,clientRequest:1462508,discoveryMethod:1462372,discoveryParams:1462376,handle:1462252,publicKey:1462164,statement:1462160,proposedAccount:1462284,namespaceBody:1462504,namespaceTarget:1462200,pendingIdentity:1462292,lookupUri:1462356,pendingRelease:1462184,namespaceEnvelope:1462472};
export function initialize(memory,store,state){
 new Uint8Array(memory.buffer,1462160,360).fill(0);
 const d=new DataView(memory.buffer);
 for(const [key,address]of Object.entries(addresses))d.setInt32(address,store(structuredClone(state[key])),true);
 d.setInt32(1462436,state.phase,true);
 d.setInt32(1462228,state.accountAction??0,true);
 d.setUint8(1462324,+!!state.authorized);
}
export function readExchange(memory,get){
 const d=new DataView(memory.buffer),read=a=>d.getInt32(a,true);
 return {mode:read(1462436),history:get(read(1462192)),pending:get(read(1462184)),proof:get(read(1462500)),grant:d.getUint8(1462288),authenticated:d.getUint8(1462236),subject:get(read(1462172))};
}
const groups={token:[8],bearer:[9],owner:[21],google:[23],grant:[24],list:[25],json:[40],revision:[48],candidate:[65],links:[66],history:[52,53],commit:[54],receipt:[55,60],enroll:[56,57,58,59]};
export const services=Object.keys(groups).map(k=>'response.'+k);
const parsed=r=>JSON.parse(r.body),rpc=r=>parsed(r).result,value=r=>rpc(r).structuredContent;
const doc=x=>({status:200,ok:true,bodyText:JSON.stringify(x)}),batch=(...results)=>({results});
const account={handle:'example',subject:'uor://example',publicKeyRaw:'key',role:'member'};
const requests=r=>r.ops.map(req=>JSON.parse(req.body).entryUUIDs);
const record=(id,index,handle='example',publicKeyRaw='other')=>{
 const statement={predicateType:'https://uor.foundation/predicates/user-account/v1',predicate:{type:'uor.user-account.v1',handle,publicKeyRaw}};
 return {[id]:{logIndex:index,attestation:{data:Buffer.from(JSON.stringify(statement)).toString('base64')}}};
};
export function examples(){
 const tests=[];
 function add(phase,reply,state,check,mode=0){
  const [name,ids]=Object.entries(groups).find(([,ids])=>ids.includes(phase));
  const context={exchangeFixture:true,phase,incoming:{method:'GET',pathname:'/fixture'},requestId:41,...state};
  tests.push({name:'response.'+name,context,args:ids.length===1?[reply]:[phase,reply],test(r,s){assert.equal(s.mode,mode);check(r,s)}});
 }
 const failure=pattern=>(r,s)=>{assert.match(parsed(r).error.message,pattern);assert.equal(s.authenticated,0);assert.equal(s.grant,0)};
 const hash={sha256:createHash('sha256').update('a'.repeat(43)).digest('hex')},claims={pkce_s256:Buffer.from(hash.sha256,'hex').toString('base64url'),client_id:'fixture',aud:'https://example.invalid'};
 const ctx={bearerClaims:claims,verifier:'a'.repeat(43),bearerPayload:'payload',bearerSig:'signature'};
 add(8,{},ctx,r=>assert.equal(parsed(r).error_description,'PKCE S256 code_verifier mismatch'));
 add(8,batch(hash,{}),ctx,r=>assert.match(parsed(r).error_description,/signature invalid/));
 for(const state of [ctx,{...ctx,verifier:'',clientRequest:{code_verifier:ctx.verifier}}]){
   add(8,batch(hash,{ok:true}),state,r=>{
    assert.equal(r.status,200);const t=parsed(r);assert.equal(t.access_token,'uor1.payload.signature.'+ctx.verifier);assert.equal(t.refresh_token,'uor_rt1.payload.signature.'+ctx.verifier);
    assert.equal(t.client_id,'fixture');assert.equal(t.expires_in,86400);
   });
 }
 add(9,{},ctx,failure(/PKCE S256/));
 add(9,batch(hash,{ok:false}),ctx,failure(/signature invalid/));
 add(21,{}, {},failure(/Invalid or unverified bearer/));
 const publicKeyRaw=createHash("sha256").update("response owner lookup").digest("base64url");
 const token=Buffer.from(JSON.stringify({publicKeyRaw})).toString("base64url");
 add(21,{}, {incoming:{method:"POST",pathname:"/mcp",headers:{authorization:"Bearer uor1."+token+".fixture"}}},(r,s)=>{assert.equal(r.ops[0].op,"ed25519_verify");assert.equal(s.authenticated,0)},61);
 add(23,{}, {},failure(/failed or expired/));
 add(23,batch(doc(null)),{},failure(/Invalid OIDC/));
 add(23,batch(doc({email_verified:false,email:'a@example.invalid'})),{},failure(/verified email/));
 add(23,batch(doc({email_verified:true,email:'a@example.invalid'})),{},failure(/not linked/));
 for(const verified of [true,'true'])add(23,batch(doc({email_verified:verified,email:'a@example.invalid',sub:'account-1'})),{},(r,s)=>{
   assert.equal(r.op,'batch');assert.equal(s.authenticated,0);assert.equal(s.subject,'account-1');
 },61);
 add(24,{}, {},failure(/invalid capability/));
 add(24,batch({ok:true},doc({})),{},failure(/does not own/));
 const catalog=doc({tools:[{name:'public',minRoleRank:0},{name:'editing',minRoleRank:4}],resources:['a'],resourceTemplates:['b'],prompts:[{name:'prompt',messages:[1],description:'description'}]});
 for(const authorized of [true,false])add(25,catalog,{authorized,discoveryMethod:'tools/list'},r=>assert.deepEqual(rpc(r).tools,authorized?[{name:'public'},{name:'editing'}]:[{name:'public'}]));
 for(const [method,data]of [['resources/list',{resources:['a']}],['resources/templates/list',{resourceTemplates:['b']}],['prompts/list',{prompts:[{name:'prompt',description:'description'}]}],['prompts/get',{messages:[1],description:'description'}]]){
   add(25,catalog,{discoveryMethod:method,discoveryParams:{name:'prompt'}},r=>assert.deepEqual(rpc(r),data));
 }
 add(25,catalog,{discoveryMethod:'prompts/get'},r=>{assert.equal(r.status,400);assert.equal(parsed(r).error.code,-32602)});
 add(40,{}, {},r=>assert.equal(parsed(r).error.message,'Bad stage'));
 add(48,{}, {},r=>assert.equal(r.op,'batch'),44);
 add(65,{}, {pendingRelease:{candidateUuid:'absent'}},(r,s)=>{assert.equal(value(r).verified,false);assert.equal(s.pending,null);assert.equal(s.proof,null)});
 for(const row of [{status:401},doc({})])add(66,batch(doc({}),row),{pendingIdentity:[{subject:'account-1'}]},r=>assert.equal(value(r).code,'IDENTITY_PROOF_REQUIRED'));
 const ids=Array.from({length:42},(_,i)=>'item'+i),history=[{version:2}];
 for(const phase of [52,53])add(phase,{}, {},r=>assert.equal(value(r).code,'PERSONAL_PRISM_NOT_FOUND'));
 for(const cache of [history,JSON.stringify(history)])add(52,batch(doc(ids),doc(['item4','next']),{hit:true,value:cache}),{},(r,s)=>{
   assert.deepEqual(requests(r).flat(),[...ids.slice(-40),'next']);assert.deepEqual(s.history,history);assert.deepEqual(requests(r).map(a=>a.length),[10,10,10,10,1]);
 },53);
 add(54,{}, {},r=>assert.equal(value(r).code,'INVALID_STEWARD_SIGNATURE'));
 add(54,batch({ok:true},doc({})),{namespaceTarget:account.subject,namespaceEnvelope:{publicKeyRaw:'fixture'}},failure(/custody key/));
 for(const phase of [55,60]){
  add(phase,batch({status:500}),{},r=>{assert.equal(value(r).status,500);assert.equal(value(r).code,phase===55?'REKOR_NAMESPACE_COMMIT_FAILED':'REKOR_ACCOUNT_ANCHOR_FAILED')});
  add(phase,batch(doc({id:{logIndex:4}})),{namespaceBody:{uri:'uor://example/fixture'},proposedAccount:account,accountAction:1},r=>{
    const t=value(r);assert.equal(t.rekorUuid,'id');assert.equal(t.rekorLogIndex,4);assert.equal(t[phase===55?'published':'enrolled'],true);
  });
 }
 add(60,batch(doc({id:{logIndex:0}})),{proposedAccount:account,accountAction:2},r=>{assert.equal(value(r).updated,true);assert.equal(value(r).rekorLogIndex,0)});
 const owner={handle:'example',publicKey:'key'};
 add(56,{},owner,r=>{assert.equal(value(r).available,true);assert.equal(value(r).canonicalUri,'uor://example')});
 add(56,batch(doc({}),doc(ids)),owner,r=>assert.deepEqual(requests(r),[ids.slice(-8)]),57);
 add(57,batch(doc([record('found',3)])),owner,r=>assert.equal(value(r).available,false));
 add(57,batch(doc([record('other',4294967301,'different'),record('found',3)])),owner,r=>assert.equal(value(r).available,true));
 add(58,{},owner,r=>assert.equal(value(r).code,'INVALID_CUSTODY_SIGNATURE'));
 add(58,batch({ok:true},doc({}),doc(ids)),owner,r=>assert.deepEqual(requests(r),[ids.slice(-8)]),59);
 add(59,batch(doc([record('claimed',4)])),owner,r=>assert.equal(value(r).code,'HANDLE_ALREADY_CLAIMED'));
 add(59,batch(doc([])),owner,r=>assert.equal(value(r).code,'ACCOUNT_PAYLOAD_TOO_LARGE'));
 return tests;
}
export function inspectExchange(memory,store,get,lookup){
 const segment=new Uint8Array(memory.buffer,1462160,360),prior=segment.slice();
 let n=0;
 try{
  for(const {args,name,test,context} of examples()){
   segment.fill(0);initialize(memory,store,context);
   const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(x=>store(x))));
   try{test(output,readExchange(memory,get));assert.deepEqual(inputs,args)}
   catch(e){assert.fail(name+' observation '+n+' '+e.message.slice(0,340))}
   n++;
  }
 }finally{segment.set(prior)}
 return n;
}
