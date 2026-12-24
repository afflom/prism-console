// A provider identity may be linked to one account at a time. Before an account
// record is published, the image looks up every newly linked identity in the
// ledger, finds the latest record of the account that holds it, and refuses if
// that account still links it. The cases below state that rule on their own.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=x=>createHash('sha256').update(x).digest('hex');
const google='https://accounts.google.com',now=1700000000;
const start=1462160,size=360;
const words={incoming:1462452,requestId:1462484,publicKey:1462164,statement:1462160,handle:1462252,lookupUri:1462356,pendingIdentity:1462292,oidcSubject:1462172,accountAction:1462228,accountProof:1462248,phase:1462436};
const numbers=['accountAction','accountProof','phase'];
const applicant={subject:'uor://second',handle:'second',publicKeyRaw:createHash('sha256').update('second').digest('base64url'),role:'member'};
const holder={subject:'uor://first',handle:'first',publicKeyRaw:'first-key',role:'member'};
const link=(subject,change={})=>({issuer:google,subject,verified:true,...change});
const doc=value=>({ok:true,status:200,bodyText:JSON.stringify(value)}),batch=(...results)=>({results});
const entry=(account,index=1)=>({['record-'+index]:{logIndex:index,attestation:{data:Buffer.from(JSON.stringify({
 predicateType:'https://uor.foundation/predicates/user-account/v1',predicate:{type:'uor.user-account.v1',...account}})).toString('base64')}}});
const identityDigest=subject=>sha('uor-oidc-verified:v1:'+google+':'+subject);
const nonce=sha('uor.oidc-link.v1:'+applicant.subject+':'+applicant.publicKeyRaw);
const catalog=doc({externalIdentityProviders:[{issuer:google,clientIds:['client']}]});
const proof=(subject,change={})=>doc({iss:google,aud:'client',exp:String(now+60),sub:subject,nonce,email:'a@example.invalid',email_verified:'true',...change});
const state=change=>({incoming:{method:'POST',pathname:'/fixture'},requestId:41,publicKey:applicant.publicKeyRaw,lookupUri:applicant.subject,
 statement:{payloadBase64:Buffer.from('{"fixture":true}').toString('base64'),signatureBase64:'c2ln'},accountAction:6,...change});
const pending=(...subjects)=>subjects.map(subject=>({subject,email:'a@example.invalid'}));

const refused=pattern=>(reply,s)=>{
 const result=JSON.parse(reply.body).result.structuredContent;
 assert.equal(result.code,'IDENTITY_PROOF_REQUIRED');assert.match(result.error,pattern);assert.equal(s.phase,0);
};
const looksUp=(digest,phase,next)=>(reply,s)=>{
 assert.equal(reply.op,'batch');assert.equal(reply.ops.length,1);
 assert.equal(reply.ops[0].url,'https://rekor.sigstore.dev/api/v1/index/retrieve');
 assert.deepEqual(JSON.parse(reply.ops[0].body),{hash:'sha256:'+digest()});
 assert.equal(s.phase,61);assert.equal(s.accountAction,6);assert.equal(s.accountProof,phase);next?.(s);
};
const published=(reply,s)=>{
 assert.equal(reply.op,'batch');assert.equal(reply.ops.length,1);assert.equal(reply.ops[0].url,'https://rekor.sigstore.dev/api/v1/log/entries');
 assert.equal(JSON.parse(reply.ops[0].body).kind,'intoto');assert.equal(s.phase,60);
};
const nextSubject=(subject,left)=>looksUp(()=>identityDigest(subject),8,s=>{
 assert.equal(s.oidcSubject,subject);assert.deepEqual(s.pendingIdentity.map(row=>row.subject),left);});

export function examples(handleDigest){
 const cases=[],add=(name,service,reply,context,check)=>cases.push({name,service,reply,context:state(context),check});
 const one={pendingIdentity:pending('google-1')},two={pendingIdentity:pending('google-1','google-2')};
 // Provider proof first. A bad proof never starts a lookup or a publication.
 add('proof accepted','links',batch(catalog,proof('google-1')),one,nextSubject('google-1',['google-1']));
 add('two proofs accepted','links',batch(catalog,proof('google-1'),proof('google-2')),two,nextSubject('google-1',['google-1','google-2']));
 add('no identity to link','links',batch(catalog),{pendingIdentity:[]},published);
 for(const [name,change] of Object.entries({audience:{aud:'other'},issuer:{iss:'https://example.invalid'},expiry:{exp:String(now)},subject:{sub:'google-9'},nonce:{nonce:sha('other')},email:{email:'b@example.invalid'},unverified:{email_verified:'false'}}))
   add('proof '+name,'links',batch(catalog,proof('google-1',change)),one,refused(/./));
 add('second proof bad','links',batch(catalog,proof('google-1'),proof('google-2',{nonce:'x'})),two,refused(/nonce/i));
 add('provider error','links',batch(catalog,{status:400}),one,refused(/tokeninfo rejected/));
 // The ledger index must answer. No answer is not the same as no owner.
 const first={...one,accountProof:8,oidcSubject:'google-1'},latest={...first,accountProof:9,handle:'first'};
 for(const [name,context] of [['identity',first],['account',latest]]){
   for(const reply of [batch({ok:false,status:500}),batch({ok:true,status:503}),batch({}),{}])
     add(name+' lookup failed','accounts',reply,context,refused(/ownership lookup failed/));
   add(name+' found','accounts',batch(doc(Array.from({length:15},(_,i)=>'id'+i))),context,(reply,s)=>{
     assert.equal(reply.ops[0].url,'https://rekor.sigstore.dev/api/v1/log/entries/retrieve');
     assert.deepEqual(JSON.parse(reply.ops[0].body).entryUUIDs,Array.from({length:12},(_,i)=>'id'+(i+3)));assert.equal(s.phase,62);
   });
   add(name+' not in ledger','accounts',batch(doc([])),context,published);
   add(name+' not in ledger, one left','accounts',batch(doc([])),{...context,...two},nextSubject('google-2',['google-2']));
 }
 // The identity record names a holder. The holder's own latest record decides.
 add('holder found','account',batch(doc([entry({...holder,linkedIdentities:[link('google-1')]})])),first,
   looksUp(()=>handleDigest('first'),9,s=>assert.equal(s.handle,'first')));
 const other=(...links)=>entry({...holder,linkedIdentities:links},2);
 add('linked elsewhere','account',batch(doc([other(link('google-1'))])),latest,refused(/already linked to another account/));
 add('linked elsewhere, among others','account',batch(doc([other(link('google-3'),link('google-1'))])),{...latest,...two},refused(/already linked to another account/));
 const older=entry({...holder,linkedIdentities:[link('google-1')]},1);
 for(const rows of [[older,other()],[other(),older]])add('unlinked since','account',batch(doc(rows)),latest,published);
 add('linked again','account',batch(doc([entry({...holder,linkedIdentities:[]},1),other(link('google-1'))])),latest,refused(/already linked/));
 for(const [name,row] of Object.entries({subject:link('google-7'),issuer:link('google-1',{issuer:'https://example.invalid'}),unverified:link('google-1',{verified:false})}))
   add('other '+name,'account',batch(doc([other(row)])),latest,published);
 add('same account','account',batch(doc([entry({...applicant,linkedIdentities:[link('google-1')]},3)])),{...latest,handle:'second'},published);
 add('same account, one left','account',batch(doc([entry({...applicant,linkedIdentities:[link('google-1')]},3)])),{...latest,...two,handle:'second'},nextSubject('google-2',['google-2']));
 return cases;
}
export function failClosedExamples(){
 const cases=[],add=(name,service,reply,context,check)=>cases.push({name,service,reply,context:state(context),check});
 const one={pendingIdentity:pending('google-1')};
 const first={...one,accountProof:8,oidcSubject:'google-1'},latest={...first,accountProof:9,handle:'first'};
 const wrongPredicate={'record-1':{logIndex:1,attestation:{data:Buffer.from(JSON.stringify({
   predicateType:'https://uor.foundation/predicates/other/v1',
   predicate:{type:'uor.user-account.v1',...holder}})).toString('base64')}}};
 for(const [stage,context] of [['identity',first],['account',latest]]){
   for(const [label,reply] of [
     ['malformed json',batch({ok:true,status:200,bodyText:'{bad'})],
     ['non-array json',batch(doc({}))]
   ])
     add(stage+' index '+label,'accounts',reply,context,refused(/ownership lookup failed/));
   for(const [label,reply] of [
     ['http 500',batch({ok:false,status:500})],
     ['http 503',batch({ok:true,status:503})],
     ['empty result',batch({})],
     ['missing results',{}],
     ['malformed json',batch({ok:true,status:200,bodyText:'{bad'})],
     ['non-array json',batch(doc({}))],
     ['empty array',batch(doc([]))],
     ['empty record',batch(doc([{}]))],
     ['wrong predicateType',batch(doc([wrongPredicate]))],
     ['missing handle',batch(doc([entry({...holder,handle:''})]))],
     ['missing subject',batch(doc([entry({...holder,subject:''})]))]
   ])
     add(stage+' second-read '+label,'account',reply,context,refused(/ownership lookup failed/));
 }
 return cases;
}
// More replies that do not return the listed records, with two identities to link.
function incompleteReads(){
 const cases=[],two={pendingIdentity:pending('google-1','google-2')},fails=refused(/ownership lookup failed/);
 const {handle,...noHandle}=holder,{subject,...noSubject}=holder;
 const values=[null,'text',7],records=[[{id:{}}],[{id:{logIndex:1,attestation:{data:'e30='}}}],[entry(noHandle)],[entry(noSubject)],[entry({...holder,handle:7})]];
 for(const [stage,more] of [['identity',{accountProof:8}],['account',{accountProof:9,handle:'first'}]]){
   const context=state({...two,oidcSubject:'google-1',...more}),add=(service,reply)=>cases.push({name:stage+' '+service+' '+JSON.stringify(reply).slice(0,80),service,reply,context,check:fails});
   for(const value of values)add('accounts',batch(doc(value)));
   for(const reply of [batch(),batch({ok:true,status:200}),batch({ok:false,status:200,bodyText:JSON.stringify([entry(holder)])}),...[...values,...records].map(value=>batch(doc(value)))])add('account',reply);
 }
 return cases;
}
function runCases(cases,memory,store,get,lookup,collect=false){
 const segment=new Uint8Array(memory.buffer,start,size),prior=segment.slice(),view=new DataView(memory.buffer);
 const failures=[];
 let n=0;
 try{
   for(const {name,service,reply,context,check} of cases){
     segment.fill(0);
     for(const [key,address] of Object.entries(words))view.setInt32(address,numbers.includes(key)?context[key]??0:store(structuredClone(context[key])),true);
     const output=get(lookup('response.'+service)(store(structuredClone(reply))));
     const after=Object.fromEntries(Object.entries(words).map(([key,address])=>{const v=view.getInt32(address,true);return [key,numbers.includes(key)?v:get(v)]}));
     try{check(output,after)}catch(e){
       const error=e.message.slice(0,340);
       if(!collect)assert.fail('Provider ownership: '+name+' '+error);
       failures.push({name,service,error});
     }
     n++;
   }
 }finally{segment.set(prior)}
 return collect?{total:n,passed:n-failures.length,failed:failures.length,failures}:n;
}
// The corrected image must also refuse every incomplete read.
export function inspectOwnership(memory,store,get,lookup,handleDigest,complete=false){
 return runCases([...examples(handleDigest),...complete?[...failClosedExamples(),...incompleteReads()]:[]],memory,store,get,lookup,false);
}
export function inspectOwnershipFailClosed(memory,store,get,lookup,options={}){
 return runCases(failClosedExamples(),memory,store,get,lookup,Boolean(options.collect));
}
