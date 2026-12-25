// Build only. A separate participant candidate with a private capability,
// not a new route or a change to the base translator.
import {createHash} from 'node:crypto';
import {assemble} from './assemble.mjs';

function once(text,needle,replacement){
 const index=text.indexOf(needle);
 if(index<0||index!==text.lastIndexOf(needle))throw Error('Unexpected device emission layout');
 return text.replace(needle,()=>replacement);
}

const entry=`async function transactGrant(kernel,project,key,receipt){
 const source=kernel.issuerBinding,store=ISSUER.grants.session.storage;
 if(source?.publisher!==ISSUER.publisher)throw Error(store.missing);
 const id=store.session+await sha256Hex(key);
 if('ledger' in source){
   if(!Object.hasOwn(source,'ledger'))throw Error(store.missing);
   return deviceTransition(source.ledger,true,null,id,receipt);
 }
 return applyDeviceGrant(source.storage,project,id,receipt);
}
async function applyDeviceGrant(storage,project,id,receipt){
 return deviceTransition(storage,false,project,id,receipt);
}
async function deviceTransition(capability,relay,project,id,receipt){
 const store=ISSUER.grants.session.storage;
 if(!relay&&typeof capability?.transaction!=='function')throw Error(store.missing);`;

// Branch only after the emitted transition has checked the exact binding,
// session digest, event and fields. The participant evaluates the original
// machine against its own durable state and its own measured guest.
const dispatch=`     if(relay){
       const result=await ledger[primitive.operation](key,input);
       if(result===null)return null;
       const replace=event.instruction==='replace';
       const value=record(result,replace?binding.record:binding.read);
       if(replace)check(value.access===input.access&&value.refresh===input.refresh&&value.expires<=value.ends);
       return value;
     }
`;

// The compiled instance is reused. Unwind request-local handles from the
// private host table on every synchronous return, including guest exceptions.
const frame=`return{alloc,get,attach,imports,frame(work){
 const mark=tbl.length;
 try{return work()}finally{tbl.length=mark}
}};`;
const projector=`
export async function createSessionProject(wasmBytes){
 if(!(wasmBytes instanceof Uint8Array)||wasmBytes.byteLength!==1547417)
   throw Error('Unexpected Prism session guest');
 const bytes=new Uint8Array(wasmBytes);
 if(await sha256Hex(bytes)!=='41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730')
   throw Error('Unexpected Prism session guest');
 const env=createHostEnv();
 const wasm=await instantiateKernel(await compileKernel(bytes),env.imports);
 env.attach(wasm);
 const session=wasm.exports[edgeCalls.exports.session];
 if(edgeCalls.exports.session!=='oauth_session'||typeof session!=='function')
   throw Error('Missing Prism session guest');
 return (event,prior)=>env.frame(()=>env.get(session(env.alloc(event),env.alloc(prior))));
}
`;

export function assembleDevice(){
 const source=assemble();
 if(createHash('sha256').update(source).digest('hex')!=='cc2524fcc6f5d5c5851fff4303ea984f605db2f595b55134a065da7adf2caa67')
   throw Error('Unreviewed ledger translator');
 const start=source.indexOf('async function transactGrant('),end=source.indexOf('async function openGrant(');
 let grant=source.slice(start,end);
 grant=once(grant,`async function transactGrant(kernel,project,key,receipt){
 const source=kernel.issuerBinding,store=ISSUER.grants.session.storage;
 if(source?.publisher!==ISSUER.publisher||typeof source.storage?.transaction!=='function')throw Error(store.missing);`,entry);
 grant=once(grant,"typeof session==='function'","(relay||typeof session==='function')");
 const evaluate="     let calls=0,instruction,decision,state=step('ready',input.use);";
 grant=once(grant,evaluate,dispatch+evaluate);
 grant=once(grant,` const id=store.session+await sha256Hex(key);
 return ledgerTransition({ledger:ledgerRecord(source.storage),issuer:ISSUER,session:project})(id,receipt);`,
 ` const ledger=relay?capability:ledgerRecord(capability);
 return ledgerTransition({ledger,issuer:ISSUER,session:project})(id,receipt);`);
 const module=once(source.slice(0,start)+grant+source.slice(end),
   'renderBootstrapAnchorHtml,serveEntry};}', 'renderBootstrapAnchorHtml,serveEntry,applyDeviceGrant};}');
 return once(module,'return{alloc,get,attach,imports};',frame)+projector;
}
