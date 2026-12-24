// Prism generates the decisions. This adapter loads the reviewed emission
// once and maps symbolic state and event names to its static Wasm ABI.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const check=ok=>{if(!ok)throw Error('Invalid Prism ledger transition')};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(item,digest)=>{
 const data=readFileSync(new URL('../models/ledger-transition-'+item+'.json',import.meta.url));
 check(hash(data)===digest);
 return JSON.parse(data);
};
const app=read('app','e7fe5c83cc99c403c30fc443c5e8845198e05b4fefda6c6a68e556e6c466aaad');
const emission=read('emission','57dcb21dc12529c4674a142ffb785dd4363cfa14f278a672f26f4014d5173f5a');
const {umlStateIndex,umlEventIndex,emissionReceipt}=emission;
const {states}=app.facets.uml;
const bytes=Buffer.from(emission.wasmBase64,'base64');
check(hash(bytes)===emission.sha256&&app.modelKappa===emission.modelKappa&&
 emissionReceipt.sourceModelKappa===app.modelKappa&&emissionReceipt.target===app.uri&&
 emissionReceipt.outputBlake3===emission.blake3&&emission.conforms===true);
const mod=new WebAssembly.Module(bytes);
check(WebAssembly.Module.imports(mod).length===0);
const machine=new WebAssembly.Instance(mod).exports;
check(machine.uml_state_count()===states.length&&machine.uml_initial_state()===0&&
 states.every((state,i)=>umlStateIndex[state]===i));
const index=(map,key)=>{
 check(typeof key==='string'&&Object.hasOwn(map,key));
 return map[key];
};
export function step(state,event){
 const next=machine.uml_step(index(umlStateIndex,state),index(umlEventIndex,event));
 check(next>=0&&next<states.length);
 return states[next];
}
export function accepted(state){
 return machine.kappa_eval(index(umlStateIndex,state),0)===1;
}
