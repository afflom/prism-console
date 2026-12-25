// Private issuer effect adapter. Every event, transition and certificate guard
// executes in Prism. No release, user preference or DNS record grants a role.
import {readFileSync} from 'node:fs';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {canonical} from './canonical.mjs';
const model=JSON.parse(readFileSync(new URL('../models/membership-runtime.json',import.meta.url)));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const check=ok=>{if(!ok)throw Error('Membership evidence mismatch')};
const digest=/^[a-f0-9]{64}$/,uri=/^uor:\/\/[a-z0-9][a-z0-9.-]*$/;
const validEpoch=n=>Number.isSafeInteger(n)&&n>=0;
const key=raw=>{
 check(typeof raw==='string'&&/^[\w-]{43}$/.test(raw));
 const pk=createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x:raw}});
 check(pk.export({format:'jwk'}).x===raw);
 return pk;
};
const eq=(path,value)=>({op:'eq',path,value});
const claim=predicate=>{
 const {payloadType,predicateType}=model;
 const statement={_type:'https://in-toto.io/Statement/v1',predicateType,predicate,
   subject:[{name:model.publisher,digest:{sha256:sha(model.publisher+'#pure-kappa-ledger-v1')}},
     {name:predicate.subject+'/membership',digest:{sha256:sha(canonical(predicate))}}]};
 const payload=Buffer.from(canonical(statement));
 const pae=Buffer.concat([Buffer.from('DSSEv1 '+payloadType.length+' '+payloadType+' '+payload.length+' '),payload]);
 return {payloadType,payloadBase64:payload.toString('base64'),paeBase64:pae.toString('base64')};
};
function unpack(envelope){
 const {payloadType,payloadBase64,signatureBase64,publicKeyRaw}=envelope;
 check(payloadType===model.payloadType&&typeof payloadBase64==='string'&&payloadBase64.length<=8192);
 check(Object.keys(envelope).length===4&&typeof signatureBase64==='string'&&signatureBase64.length===88);
 const {predicate}=JSON.parse(Buffer.from(payloadBase64,'base64'));
 const expected=claim(predicate),sig=Buffer.from(signatureBase64,'base64');
 check(expected.payloadBase64===payloadBase64&&signatureBase64===sig.toString('base64'));
 check(predicate.actorKey===publicKeyRaw&&verify(null,Buffer.from(expected.paeBase64,'base64'),key(publicKeyRaw),sig));
 return predicate;
}
export function membershipRuntime({call,storage,readCheckpoint}){
 // readCheckpoint is a publisher-controlled current snapshot, never supplied
 // by an applicant. Bind every read to its independently authenticated head.
 async function admits(steps,context){
   const result=await call({action:'eval_rule',ruleExpr:{op:'compose',steps},context});
   const out=result?.structuredContent;
   check(!result?.isError&&out?.compiled===true&&out.evaluatedBy===model.evaluator&&typeof out.admissible==='boolean');
   return out.admissible;
 }
 async function current(tx,subject,actorKey){
   check(typeof subject==='string'&&uri.test(subject));
   key(actorKey);
   const snapshot=structuredClone(await readCheckpoint(subject,actorKey));
   const {account,bindingHead,authorityKappa}=snapshot;
   check(typeof authorityKappa==='string'&&/^blake3:[0-9a-f]{64}$/.test(authorityKappa)&&account.subject===subject);
   const {publicKeyRaw}=account;
   key(publicKeyRaw);
   const facts={active:account.active===true,human:account.human===true,personal:!model.scope.includes(subject)};
   check(await admits([model.guards.subject],facts));
   const parent=tx.get('membership:head:'+subject)??null;
   check(bindingHead===parent);
   const bound=tx.get('membership:key:'+publicKeyRaw);
   let prior={epoch:0,state:model.initialState};
   if(parent===null)check(bound===undefined);
   else{
     check(bound===subject&&digest.test(parent));
     const encoded=tx.get('membership:event:'+parent);
     check(sha(encoded)===parent);
     prior=unpack(JSON.parse(encoded));
     check(prior.subject===subject&&prior.publicKeyRaw===publicKeyRaw&&prior.publisher===model.publisher);
     check(typeof prior.state==='string'&&Object.hasOwn(model.states,prior.state)&&validEpoch(prior.epoch));
     check(prior.modelSha256===sha(canonical(model))&&canonical(prior.scope)===canonical(model.scope));
     check(prior.role===model.states[prior.state]&&model.transitions.some(t=>t.to===prior.state&&t.event===prior.event));
   }
   return {snapshot,prior,parent,publicKeyRaw};
 }
 async function plan(tx,{subject,event,actorKey}){
   check(typeof event==='string'&&Object.hasOwn(model.events,event));
   const {snapshot,prior,parent,publicKeyRaw}=await current(tx,subject,actorKey);
   const {issuer,authorityKappa}=snapshot;
   const action=model.events[event],guard=model.guards[action.guard];
   const facts={event,state:prior.state,owner:publicKeyRaw===actorKey,
     independent:actorKey!==publicKeyRaw&&typeof issuer?.subject==='string'&&uri.test(issuer.subject)&&issuer.subject!==subject&&!model.scope.includes(issuer.subject),
     issuer:issuer?.issuer??'',issuerRole:issuer?.role??'',issuerRevoked:issuer?.revoked!==false,
     issuerKey:issuer?.publicKey?.raw===actorKey,issuerEpoch:validEpoch(issuer?.epoch),
     issuerHuman:issuer?.human===true,issuerScope:canonical(issuer?.scope)===canonical(model.scope),
     maintainerCount:Number.isSafeInteger(snapshot.maintainerCount)?snapshot.maintainerCount:0};
   let state;
   for(const row of model.transitions.filter(t=>t.from===prior.state&&t.event===event)){
     const steps=[eq('event',row.event),eq('state',row.from),guard];
     if(row.guard)steps.push(model.guards[row.guard]);
     if(await admits(steps,facts)){
       check(state===undefined);
       state=row.to;
     }
   }
   const epoch=prior.epoch+action.advance;
   check(state!==undefined&&validEpoch(epoch));
   const predicate={publisher:model.publisher,scope:model.scope,modelSha256:sha(canonical(model)),
     subject,publicKeyRaw,actorKey,actorEpoch:issuer?.epoch??null,authorityKappa,parent,event,state,epoch,role:model.states[state]};
   return {predicate,snapshot};
 }
 async function prepare(request){
   const copy=structuredClone(request);
   return storage.transaction(async tx=>claim((await plan(tx,copy)).predicate));
 }
 async function submit(envelope){
   const copy=structuredClone(envelope),signed=unpack(copy);
   return storage.transaction(async tx=>{
     const {predicate,snapshot}=await plan(tx,signed);
     check(canonical(signed)===canonical(predicate));
     const {subject,publicKeyRaw,parent,actorKey}=predicate;
     const encoded=canonical(copy),bindingHead=sha(encoded);
     // Compare again after the evaluator call, within the same exclusive
     // transaction. An unobserved new head cannot serve any certificate.
     check(canonical(snapshot)===canonical(await readCheckpoint(subject,actorKey)));
     tx.put('membership:event:'+bindingHead,encoded);
     if(parent===null)tx.put('membership:key:'+publicKeyRaw,subject);
     else tx.delete('membership:head:'+subject);
     tx.put('membership:head:'+subject,bindingHead);
     return structuredClone({...predicate,bindingHead});
   });
 }
 // epoch is an authenticated session or delegation attribute, never an
 // MCP request parameter. Missing epochs receive no authority.
 async function read({subject,publicKeyRaw,epoch}){
   return storage.transaction(async tx=>{
     const {prior,parent,snapshot,publicKeyRaw:expected}=await current(tx,subject,publicKeyRaw);
     check(expected===publicKeyRaw);
     const role=model.states[prior.state];
     const admitted=await admits([model.guards.certificate],{
       sameEpoch:validEpoch(epoch)&&prior.epoch===epoch,elevated:model.certificateRoles.includes(role)});
     check(canonical(snapshot)===canonical(await readCheckpoint(subject,publicKeyRaw)));
     return {subject,bindingHead:parent,epoch:prior.epoch,state:prior.state,certificate:admitted?
       {issuer:model.publisher,subject,publicKey:{raw:publicKeyRaw},role,revoked:false,epoch}:null};
   });
 }
 return {prepare,submit,read};
}
