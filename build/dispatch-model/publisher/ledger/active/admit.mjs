// Private publisher capability. No identity, grant or placement is received
// from signaling, the HTTP request, or data channel messages.
import policy from './ledger-peer.json' with {type:'json'};
import placement from './ledger-placement.json' with {type:'json'};
import transition from './ledger-transition.json' with {type:'json'};
import {authorizeLayout} from './device-channel.mjs';

const approvals=new WeakMap(),used=new WeakSet();
const deny=()=>Error('Private Prism peer unavailable');
const check=ok=>{if(!ok)throw deny()};
const fields=(value,names)=>value&&Object.getPrototypeOf(value)===Object.prototype&&
 Reflect.ownKeys(value).length===names.length&&names.every(k=>Object.hasOwn(value,k));
const subject=new RegExp(policy.subjectPattern);
function fingerprint(value){
 check(typeof value==='string'&&/^([a-fA-F0-9]{2}:){31}[a-fA-F0-9]{2}$/.test(value));
 return value.toUpperCase();
}
function participant(row){
 check(fields(row,policy.participant)&&typeof row.subject==='string'&&subject.test(row.subject));
 return Object.freeze({subject:row.subject,fingerprint:fingerprint(row.fingerprint)});
}
function evaluate(facts){
 check(policy.admission.op==='compose'&&Object.keys(facts).every(path=>
   policy.admission.steps.some(rule=>rule.op==='eq'&&rule.path===path&&rule.value===facts[path])));
}
function observe(view){
 const {binding,storeId,role,pin,ids}=view;
 const decision=binding.currentPeer(storeId,role);
 check(fields(decision,policy.approval));
 const {publisher,endpoint,issuedAt,expiresAt}=decision;
 const client=participant(decision.client),writer=participant(decision.writer);
 const now=Math.floor(Date.now()/1000);
 evaluate({
   current:binding.isCurrent()===true,
   authorized:binding.isAuthorized()===true,
   publisherMatches:publisher===policy.publisher&&publisher===placement.publisher,
   endpointMatches:endpoint===policy.endpoint,
   placementMatches:decision.pin===pin&&binding.pin===pin&&decision.storeId===storeId&&ids.includes(storeId)&&
     Array.isArray(binding.storeIds)&&JSON.stringify(binding.storeIds)===JSON.stringify(ids),
   roleMatches:policy.roles.includes(role)&&(role!=='writer'||binding.isWriter(storeId)===true),
   distinctPeers:client.subject!==writer.subject&&client.fingerprint!==writer.fingerprint,
   withinTerm:Number.isSafeInteger(issuedAt)&&issuedAt>=0&&Number.isSafeInteger(expiresAt)&&issuedAt<=now&&now<expiresAt
 });
 return Object.freeze({publisher,endpoint,pin,storeId,issuedAt,expiresAt,client,writer});
}
function current(view){
 check(JSON.stringify(observe(view))===view.pinned);
}
export async function checkAdmission({binding,storeId,role}){
 try{
   check(policy.placement===placement.type&&policy.service===placement.service&&policy.roles.includes(role));
   const ids=Object.freeze([...binding.storeIds]),pin=binding.pin;
   const view={binding,storeId,role,ids,pin};
   const approved=observe(view);
   view.pinned=JSON.stringify(approved);
   await authorizeLayout({policy:placement,transition,storeIds:ids,pin,
     isCurrent:()=>binding.isCurrent(),isAuthorized:()=>binding.isAuthorized()});
   current(view);
   approvals.set(approved,view);
   return approved;
 }catch{throw deny()}
}

// The adapter creates the channel on this connection or receives it via its
// trusted datachannel event. Bind admission to the connected SCTP transport,
// not to the fingerprints merely advertised in a remote SDP description.
async function negotiated(connection,dtls){
 const certs=connection.getConfiguration().certificates;
 check(certs?.length===1);
 const local=certs[0].getFingerprints().filter(x=>x.algorithm.toLowerCase()===policy.fingerprint);
 check(local.length===1);
 const chain=dtls.getRemoteCertificates();
 check(chain?.length&&chain[0].byteLength>0);
 const hash=await crypto.subtle.digest('SHA-256',chain[0]);
 return {local:fingerprint(local[0].value),remote:Array.from(new Uint8Array(hash),
   x=>x.toString(16).padStart(2,'0')).join(':').toUpperCase(),expires:certs[0].expires};
}

export async function admitPeer({binding,storeId,role,connection,channel,approval}){
 try{
   const view=approvals.get(approval);
   approvals.delete(approval);
   check(view&&view.binding===binding&&view.storeId===storeId&&view.role===role);
   current(view);
   const sctp=connection.sctp,dtls=sctp.transport;
   check(!used.has(dtls)&&!used.has(channel));
   used.add(dtls);
   used.add(channel);
   const observed=await negotiated(connection,dtls);
   const other=role==='writer'?'client':'writer';
   let live=true;
   function valid(){
     if(!live)return false;
     try{
       current(view);
       evaluate({
         connected:connection.sctp===sctp&&sctp.transport===dtls&&dtls.state==='connected'&&sctp.state==='connected'&&
           connection.connectionState==='connected'&&channel.readyState==='open'&&channel.label===policy.channel.label&&
           channel.ordered===true&&channel.maxRetransmits===null&&channel.maxPacketLifeTime===null&&Date.now()<observed.expires,
         localMatches:observed.local===approval[role].fingerprint,
         remoteMatches:observed.remote===approval[other].fingerprint
       });
       return true;
     }catch{live=false;return false}
   }
   check(valid());
   return Object.freeze({pin:view.pin,storeIds:view.ids,isCurrent:valid,isAuthorized:valid,
     isWriter:id=>role==='writer'&&id===storeId&&valid()});
 }catch{throw deny()}
}
