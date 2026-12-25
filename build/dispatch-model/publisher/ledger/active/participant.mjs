// Installed beside the measured participant modules. The issuer supplies
// current capabilities privately. This entry never provisions missing stores,
// admits devices, or accepts ports or storage through HTTP.
import {createParticipantHost} from './participant-host.mjs';
import {authorizeLayout,serveWriter} from './device-channel.mjs';
import {createSessionProject,publisherHost} from './translator.mjs';
import policy from './ledger-placement.json' with {type:'json'};
import transition from './ledger-transition.json' with {type:'json'};
export {commissionParticipant,openWriter,devicePort} from './participant-host.mjs';

// Adapt an existing commissioned transactional partition to the same channel
// as the browser writer. Store ownership and lifetime remain with the issuer.
export async function privateWriterPort({binding,storeId,storage,wasmBytes}){
 let live=true;
 const authorized=()=>{
  try{
   if(live&&binding.isCurrent()===true&&binding.isAuthorized()===true&&
      binding.isWriter(storeId)===true)return true;
  }catch{}
  live=false;
  return false;
 };
 const layout=await authorizeLayout({policy,transition,storeIds:binding.storeIds,pin:binding.pin,
   isCurrent:authorized,isAuthorized:authorized});
 const project=await createSessionProject(wasmBytes);
 const {applyDeviceGrant}=publisherHost(null);
 const {port1,port2}=new MessageChannel();
 try{
  const stop=serveWriter({layout,port:port1,device:{storeId,storage},
    apply:(tx,id,event)=>applyDeviceGrant(tx,project,id,event)});
  return Object.freeze({port:port2,close(){live=false;stop();port2.close()}});
 }catch(error){port1.close();port2.close();throw error}
}

// Bind the approved ports once. Reconnection requires a fresh admission.
// The request handler never receives commissioning or attachment authority.
export async function openParticipant({bindings,binding,ports}){
 const host=createParticipantHost(bindings);
 try{
  const disconnect=await host.attach(binding,ports);
  return Object.freeze({origin:host.origin,fetch:host.fetch,disconnect,close:host.close});
 }catch(error){host.close();throw error}
}
