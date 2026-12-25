// Browser participant package. The installed publisher supplies a private,
// authenticated one-use exchange and the independent current approval.
// Neither an SDP nor a connected channel is evidence of publisher authority.
import {admitPeer,checkAdmission} from './admit.mjs';
import {devicePort} from './device-link.mjs';
import policy from './ledger-peer.json' with {type:'json'};

const unavailable=()=>Error('Private Prism peer unavailable');
function check(ok){if(!ok)throw unavailable()}
const used=new WeakSet();
function description(value,type,fingerprint){
 const sdp=value?.sdp;
 check(value?.type===type&&typeof sdp==='string'&&sdp.length<=65536);
 const lines=sdp.split(/\r?\n/);
 const media=lines.filter(line=>/^m=/i.test(line));
 const prints=lines.filter(line=>/^a=fingerprint:/i.test(line));
 check(media.length===1&&/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(media[0]));
 check(prints.length===1&&prints[0]==='a=fingerprint:'+policy.fingerprint+' '+fingerprint);
 return {type,sdp};
}

async function link(role,{binding,storeId,transport,writer}){
 const client=role==='client',peer=client?'writer':'client';
 const controller=new AbortController(),{signal}=controller;
 let connection,channel,port,device,stop,timer,expiry;
 const opened=Promise.withResolvers(),ready=Promise.withResolvers();
 function close(){
  if(signal.aborted)return;
  controller.abort();
  clearTimeout(timer);
  clearTimeout(expiry);
  try{port?.onmessageerror?.()}catch{}
  try{port?.close()}catch{}
  try{stop?.()}catch{}
  try{device?.close()}catch{}
  try{channel?.close()}catch{}
  connection?.close();
 }
 function active(){
  try{
   if(!signal.aborted&&transport.isCurrent()===true&&binding.isCurrent()===true&&binding.isAuthorized()===true)return true;
  }catch{}
  close();
  return false;
 }
 function capture(candidate){
  if(channel||!active()||candidate.label!==policy.channel.label||
     candidate.ordered!==true||candidate.maxPacketLifeTime!==null||candidate.maxRetransmits!==null){
   candidate.close();close();return;
  }
  channel=candidate;
  channel.addEventListener('error',close);
  channel.addEventListener('close',close);
  channel.addEventListener('message',early);
  if(channel.readyState==='open')opened.resolve();
  else channel.addEventListener('open',()=>opened.resolve(),{once:true});
 }
 let announced=false;
 function early(event){
  if(!client||announced||!event.isTrusted||event.data!==policy.channel.ready||!active())return close();
  announced=true;
  ready.resolve();
 }
 async function setup(){
  check(active()&&!used.has(transport)&&typeof transport.exchange==='function');
  used.add(transport);
  const approval=await checkAdmission({binding,storeId,role});
  const cert=transport.certificate;
  check(active()&&cert.getFingerprints().some(f=>f.algorithm===policy.fingerprint&&
   f.value.toUpperCase()===approval[role].fingerprint));
  connection=new RTCPeerConnection({iceServers:[],certificates:[cert]});
  connection.onconnectionstatechange=()=>{
   if(['failed','disconnected','closed'].includes(connection.connectionState))close();
  };
  connection.ondatachannel=event=>{
   if(client||!event.isTrusted||event.target!==connection)return close();
   capture(event.channel);
  };
  async function local(type){
   check(active());
   await connection.setLocalDescription();
   if(connection.iceGatheringState!=='complete')await new Promise(resolve=>{
    connection.onicegatheringstatechange=()=>{
     if(connection.iceGatheringState==='complete')resolve();
    };
   });
   check(active());
   return description(connection.localDescription,type,approval[role].fingerprint);
  }
  async function remote(desc,type){
   check(active());
   await connection.setRemoteDescription(description(desc,type,approval[peer].fingerprint));
  }
  if(client){
   capture(connection.createDataChannel(policy.channel.label,{ordered:true}));
   await remote(await transport.exchange(await local('offer'),signal),'answer');
  }else{
   await remote(await transport.exchange(null,signal),'offer');
   check(await transport.exchange(await local('answer'),signal)===null);
  }
  await opened.promise;
  check(active());
  const admitted=await admitPeer({binding,storeId,role,channel,connection,approval});
  const narrowed=Object.freeze({...admitted,isCurrent:()=>active()&&admitted.isCurrent()===true});
  function current(){
   check(narrowed.isCurrent()&&narrowed.isAuthorized()===true&&channel.readyState==='open');
  }
  current();
  function deadline(){
   const left=approval.expiresAt*1000-Date.now();
   if(left<=0)return close();
   expiry=setTimeout(deadline,Math.min(left,2147483647));
  }
  deadline();
  if(client){
   await ready.promise;
   current();
   channel.removeEventListener('message',early);
   port=devicePort(channel);
   return Object.freeze({binding:narrowed,port,close});
  }
  device=await writer(narrowed);
  if(signal.aborted){device.close();throw unavailable()}
  current();
  channel.removeEventListener('message',early);
  stop=device.servePeer(channel);
  current();
  channel.send(policy.channel.ready);
  return Object.freeze({close});
 }
 timer=setTimeout(close,policy.channel.timeoutMs);
 try{
  const aborted=new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(unavailable()),{once:true}));
  return await Promise.race([setup(),aborted]);
 }catch{close();throw unavailable()}
 finally{clearTimeout(timer)}
}

export const openPeerWriter=options=>link('writer',options);
export const connectPeer=options=>link('client',options);
