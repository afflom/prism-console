import {openParticipant,openWriter} from './participant.mjs';

const UNAVAILABLE=Symbol('unavailable');
const fail=()=>{throw Error('Private Prism participant unavailable')};
const unavailableResponse=()=>Response.json(
 {error:'PUBLISHER_OFFLINE'},
 {status:503,headers:{'cache-control':'no-store'}}
);

export async function openIssuerDevice({binding,bindings,wasmBytes}={}){
 if(!binding||typeof binding!=='object')fail();
 let storeIds;
 try{storeIds=Array.from(binding.storeIds)}catch{fail()}
 const storeIdSet=new Set(storeIds);
 if(!storeIds.length||storeIdSet.size!==storeIds.length||
   storeIds.some(id=>typeof id!=='string'||!id))fail();
 const pin=binding.pin;
 if(pin===undefined||pin===null)fail();

 let unavailable=false,participant;
 const writers=[],stops=[],portsToClose=[];
 const unavailableResolvers=new Set();

 function teardown(){
  unavailable=true;
  for(const resolve of unavailableResolvers)resolve(UNAVAILABLE);
  unavailableResolvers.clear();
  if(participant){
   const currentParticipant=participant;
   participant=undefined;
   try{currentParticipant.disconnect()}catch{}
   try{currentParticipant.close()}catch{}
  }
  while(stops.length)try{stops.pop()()}catch{}
  while(writers.length)try{writers.pop().close()}catch{}
  while(portsToClose.length)try{portsToClose.pop().close()}catch{}
 }

 function verify(){
  if(unavailable)return false;
  try{
   if(binding.isCurrent()!==true||binding.isAuthorized()!==true)throw 0;
   if(!Object.is(binding.pin,pin))throw 0;
   const currentIds=Array.from(binding.storeIds);
   if(currentIds.length!==storeIds.length||
     currentIds.some((id,i)=>id!==storeIds[i]))throw 0;
   for(const id of storeIds)if(binding.isWriter(id)!==true)throw 0;
   return true;
  }catch{
   teardown();
   return false;
  }
 }

 const guardedBinding=Object.freeze({
  storeIds:Object.freeze([...storeIds]),
  pin,
  isCurrent:()=>verify(),
  isAuthorized:()=>verify(),
  isWriter:id=>storeIdSet.has(id)&&verify()
 });

 const ports=new Map();
 try{
  if(!verify())fail();
  for(const storeId of storeIds){
   const writer=await openWriter(guardedBinding,storeId,wasmBytes);
   writers.push(writer);
   if(!verify())fail();
   const {port1,port2}=new MessageChannel();
   portsToClose.push(port1,port2);
   stops.push(writer.serveLocal(port1));
   ports.set(storeId,port2);
   if(!verify())fail();
  }
  participant=await openParticipant({bindings,binding:guardedBinding,ports});
  if(!verify())fail();
 }catch(error){
  teardown();
  throw error;
 }

 async function fetch(request){
  if(!(request instanceof Request))throw TypeError('Expected a Request');
  if(!verify())return unavailableResponse();
  const pending=participant.fetch(request);
  pending.catch(()=>{});
  let resolveUnavailable;
  const unavailablePromise=new Promise(resolve=>{
   resolveUnavailable=resolve;
   if(unavailable)resolve(UNAVAILABLE);
   else unavailableResolvers.add(resolve);
  });
  try{
   const response=await Promise.race([pending,unavailablePromise]);
   if(response===UNAVAILABLE||!verify())return unavailableResponse();
   return response;
  }catch(error){
   if(!verify())return unavailableResponse();
   throw error;
  }finally{
   unavailableResolvers.delete(resolveUnavailable);
  }
 }

 return Object.freeze({
  origin:participant.origin,
  fetch,
  disconnect:teardown,
  close:teardown
 });
}
