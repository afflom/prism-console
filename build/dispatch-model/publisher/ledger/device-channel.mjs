// A private MessagePort is handed to both endpoints by the trusted runtime.
// A port is a capability. Never accept one from an anonymous window message.
// The publisher supplies the installed models, independently pinned layout,
// live authorization check and signed guest. This module delegates no roles.
const layouts=new WeakMap();
const unavailable=()=>Error('Private Prism participant unavailable');
function check(value){if(!value)throw unavailable()}
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const scalar={
 digest,seconds:v=>Number.isSafeInteger(v)&&v>=0&&v<1e12,true:v=>v===true
};
function exact(obj,keys){
 return obj&&Object.getPrototypeOf(obj)===Object.prototype&&Reflect.ownKeys(obj).length===keys.length&&
   keys.every(k=>Object.hasOwn(obj,k));
}
function current(layout){
 const state=layouts.get(layout);
 check(state&&state.isCurrent()===true&&state.isAuthorized()===true);
 return state;
}
export async function authorizeLayout({policy,transition,storeIds,pin,isCurrent,isAuthorized}){
 const [p,t,ids]=structuredClone([policy,transition,storeIds]);
 const {session,expiry,width}=p.storage;
 check(p.type==='uor.prism.ledger-placement.v1'&&p.primitive===t.type&&
   p.publisher===t.binding.publisher&&p.service===t.binding.service&&session===t.binding.keyPrefix&&
   p.scope===t.primitive.scope&&t.primitive.consistency==='linearizable'&&
   p.selection==='session-digest-u32be-mod-v1'&&p.authority==='approved-issuer-layout'&&
   p.delivery.mode==='private-capability'&&p.delivery.retry===false&&
   p.public.fields.length===0&&p.public.events.length===0);
 check(Number.isSafeInteger(p.delivery.timeoutMs)&&p.delivery.timeoutMs>0&&p.delivery.timeoutMs<=30000&&
   Number.isSafeInteger(p.delivery.maxInflight)&&p.delivery.maxInflight>0&&p.delivery.maxInflight<=256);
 check(Array.isArray(ids)&&ids.length>0&&ids.length===new Set(ids).size&&ids.every(digest)&&digest(pin));
 const bytes=new TextEncoder().encode(JSON.stringify([p.selection,p.publisher,session,expiry,width,ids]));
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 const matches=Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')===pin;
 // Only binding-derived facts are evaluated. The peer supplies none.
 const facts={visibility:p.visibility,writersPerRecord:p.writersPerRecord,offline:p.offline,
   reassignOnFailure:p.reassignOnFailure,layoutMatches:matches,current:isCurrent()===true,authorized:isAuthorized()===true};
 check(matches&&facts.current&&facts.authorized&&p.visibility==='private'&&p.writersPerRecord===1&&p.offline==='unavailable'&&
   p.reassignOnFailure===false&&p.admission.op==='compose'&&p.admission.steps.every(rule=>
     rule.op==='eq'&&Object.hasOwn(facts,rule.path)&&facts[rule.path]===rule.value));
 const layout=Object.freeze({});
 layouts.set(layout,{isCurrent,isAuthorized,pin,ids,session,delivery:p.delivery,binding:t.binding});
 return layout;
}

function route(state,id){
 check(typeof id==='string'&&id.startsWith(state.session));
 const suffix=id.slice(state.session.length);
 check(digest(suffix));
 return state.ids[parseInt(suffix.slice(0,8),16)%state.ids.length];
}
function eventFor(state,input){
 const event=structuredClone(input),{events,fields}=state.binding;
 check(typeof event?.use==='string'&&Object.hasOwn(events,event.use));
 const {required,optional=[]}=events[event.use];
 const keys=['use',...required,...optional.filter(k=>Object.hasOwn(event,k))];
 check(exact(event,keys)&&keys.slice(1).every(k=>scalar[fields[k]](event[k])));
 return event;
}
function decision(state,event,result){
 if(result===null)return null;
 const schema=state.binding.events[event.use].instruction==='retain'?state.binding.read:state.binding.record;
 const keys=Object.keys(schema);
 check(exact(result,keys)&&keys.every(k=>scalar[schema[k]](result[k])));
 if(Object.hasOwn(schema,'access'))check(result.access===event.access&&result.refresh===event.refresh);
 return result;
}

// A single writer executes the whole conditional operation. No callbacks,
// raw session handles, OAuth credentials or storage methods cross the port.
export function serveWriter({layout,port,device,apply}){
 const {delivery,pin,ids}=current(layout);
 check(ids.includes(device.storeId)&&typeof device.storage?.transaction==='function'&&typeof apply==='function');
 let closed=false,last=0,running=0;
 function stop(){closed=true;port.close()}
 port.onmessageerror=stop;
 port.onmessage=async({data})=>{
   if(closed)return;
   if(!exact(data,['protocol','seq','id','event','pin'])||data.protocol!==delivery.protocol||
     data.pin!==pin||!Number.isSafeInteger(data.seq)||data.seq!==last+1||running>=delivery.maxInflight)return stop();
   const seq=++last;
   running++;
   try{
     const state=current(layout);
     check(route(state,data.id)===device.storeId);
     const event=eventFor(state,data.event);
     const storage={transaction(work,hint){
       check(hint===data.id);
       current(layout);
       return device.storage.transaction(async tx=>{
         current(layout);
         const output=await work(tx);
         check(!closed);
         current(layout);
         return output;
       },hint);
     }};
     const result=decision(state,event,await apply(storage,data.id,event));
     current(layout);
     if(!closed)port.postMessage({seq,ok:true,result});
   }catch{if(!closed)port.postMessage({seq,ok:false})}
   finally{running--}
 };
 port.start();
 return stop;
}

export function connectLedger({layout,ports}){
 const {delivery,pin,ids}=current(layout);
 const channels=new Map(),seen=new Set();
 let closed=false;
 for(const [id,port] of ports){
   check(ids.includes(id)&&!channels.has(id)&&!seen.has(port));
   seen.add(port);
   const pending=new Map();
   const fail=()=>{
     for(const job of pending.values()){clearTimeout(job.timer);job.reject(unavailable())}
     pending.clear();
     port.close();
     channels.delete(id);
   };
   port.onmessageerror=fail;
   port.onmessage=({data})=>{
     const job=pending.get(data?.seq);
     if(!job)return fail();
     clearTimeout(job.timer);
     pending.delete(data.seq);
     try{
       check(!closed&&exact(data,['seq','ok','result'])&&data.ok===true);
       job.resolve(decision(current(layout),job.event,data.result));
     }catch{job.reject(unavailable())}
   };
   channels.set(id,{port,pending,fail,seq:0});
   port.start();
 }
 return Object.freeze({
   async transition(id,receipt){
     const state=current(layout),peer=channels.get(route(state,id));
     check(!closed&&peer&&peer.pending.size<delivery.maxInflight);
     const event=eventFor(state,receipt),seq=++peer.seq;
     return new Promise((resolve,reject)=>{
       const timer=setTimeout(peer.fail,delivery.timeoutMs);
       peer.pending.set(seq,{event,resolve,reject,timer});
       try{peer.port.postMessage({protocol:delivery.protocol,pin,seq,id,event})}
       catch{peer.fail()}
     });
   },
   close(){closed=true;for(const peer of channels.values())peer.fail()}
 });
}
