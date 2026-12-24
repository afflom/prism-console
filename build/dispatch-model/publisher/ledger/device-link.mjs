// Adapt an already authenticated, reliable peer channel. Ownership of a
// channel does not establish Prism membership, authority or writer selection.
// Never negotiate, accept signaling or choose a remote peer here.
const used=new WeakSet();
const unavailable=()=>Error('Private Prism channel unavailable');
export function devicePort(channel){
 if(!channel||used.has(channel)||channel.label!=='prism.ledger.v1'||
    channel.readyState!=='open'||channel.ordered!==true||
    channel.maxPacketLifeTime!==null||channel.maxRetransmits!==null)
   throw unavailable();
 used.add(channel);
 const encoder=new TextEncoder();
 const fits=text=>typeof text==='string'&&text.length<=2048&&encoder.encode(text).length<=2048;
 let active=false,closed=false;
 function close(){
   if(closed)return;
   closed=true;
   channel.removeEventListener('message',receive);
   channel.removeEventListener('close',fail);
   channel.removeEventListener('error',fail);
   channel.close();
 }
 function fail(){
   if(closed)return;
   close();
   port.onmessageerror?.();
 }
 function receive(event){
   if(closed)return;
   try{
     if(!active||!fits(event.data)||typeof port.onmessage!=='function')return fail();
     const data=JSON.parse(event.data);
     if(!data||Array.isArray(data)||typeof data!=='object')return fail();
     Promise.resolve(port.onmessage({data})).catch(fail);
   }catch{fail()}
 }
 const port={
   onmessage:null,onmessageerror:null,
   start(){
     if(closed||active||channel.readyState!=='open')throw unavailable();
     active=true;
   },
   postMessage(data){
     if(closed||!active||channel.readyState!=='open'||channel.bufferedAmount>65536)throw unavailable();
     const text=JSON.stringify(data);
     if(!fits(text))throw unavailable();
     channel.send(text);
   },close
 };
 channel.addEventListener('message',receive);
 channel.addEventListener('close',fail);
 channel.addEventListener('error',fail);
 return Object.seal(port);
}
