// Browser/MCP participant entry point in the assembled delivery. Accept
// publisher-issued capabilities from the runtime only. There is no public
// RPC for commissioning, admitting another device or choosing an owner.
import {authorizeLayout,connectLedger,serveWriter} from './device-channel.mjs';
import {devicePort} from './device-link.mjs';
import {commissionDevice,openDevice} from './device-store.mjs';
import {publisherHost,createSessionProject} from './translator.mjs';
import policy from './ledger-placement.json' with {type:'json'};
import transition from './ledger-transition.json' with {type:'json'};

const spec=storeId=>({storeId,name:'prism-grants-'+storeId});
function check(ok){if(!ok)throw Error('Private Prism participant unavailable')}
function admitted(binding){
 const {storeIds,pin,isCurrent,isAuthorized}=binding;
 return authorizeLayout({policy,transition,storeIds,pin,isCurrent,isAuthorized});
}
function selected(binding,storeId){
 check(binding.storeIds.includes(storeId)&&binding.isCurrent()===true&&binding.isAuthorized()===true&&binding.isWriter(storeId)===true);
}

// First-use is separate from reconnect. It must be authorized for a fresh
// partition. A failed open never authorizes replacement of existing records.
export async function commissionParticipant(binding,storeId){
 await admitted(binding);
 selected(binding,storeId);
 check(binding.isFirstUse(storeId)===true);
 if(!await navigator.storage.persisted())check(await navigator.storage.persist());
 check(await navigator.storage.persisted());
 selected(binding,storeId);
 check(binding.isFirstUse(storeId)===true);
 return commissionDevice(spec(storeId));
}

export async function openWriter(binding,storeId,wasmBytes){
 const layout=await admitted({...binding,isAuthorized:()=>binding.isAuthorized()===true&&binding.isWriter(storeId)===true});
 selected(binding,storeId);
 check(await navigator.storage.persisted());
 const project=await createSessionProject(wasmBytes);
 const {applyDeviceGrant}=publisherHost(null);
 selected(binding,storeId);
 const device=await openDevice(spec(storeId));
 const sessions=new Set();
 let closed=false;
 function serve(port){
   selected(binding,storeId);
   check(!closed);
   const stop=serveWriter({layout,port,device,apply:(storage,id,event)=>applyDeviceGrant(storage,project,id,event)});
   sessions.add(stop);
   return ()=>{stop();sessions.delete(stop)};
 }
 return Object.freeze({
   serveLocal:serve,
   servePeer:channel=>{selected(binding,storeId);check(!closed);return serve(devicePort(channel))},
   close(){
     closed=true;
     for(const stop of sessions)stop();
     sessions.clear();
     device.close();
   }
 });
}

// The existing authorization flow receives this binding internally. A device
// alone cannot establish reviewer membership or mint an authenticated caller.
export async function connectParticipant(binding,privatePorts){
 const layout=await admitted(binding);
 const ledger=connectLedger({layout,ports:privatePorts});
 return Object.freeze({issuerBinding:Object.freeze({publisher:policy.publisher,ledger}),close:ledger.close});
}
export {devicePort};
