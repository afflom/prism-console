// Build only. Materialize the reviewed private ledger adapters and the finite
// state machine of the signed guest's proposed transaction boundary.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {step,accepted} from '../../verifier/transition-machine.mjs';
import {grantPolicy} from '../../verifier/grant-policy.mjs';

const sha=s=>createHash('sha256').update(s).digest('hex');
const pinned=(name,digest)=>{
 const text=readFileSync(new URL('../../'+name,import.meta.url),'utf8');
 assert.equal(sha(text),digest,name);
 return text;
};
function once(text,part){
 const at=text.indexOf(part);
 assert.ok(at>=0&&at===text.lastIndexOf(part),'Expected exactly one reviewed source fragment');
 return at;
}
function machine(){
 const app=JSON.parse(pinned('models/ledger-transition-app.json','e7fe5c83cc99c403c30fc443c5e8845198e05b4fefda6c6a68e556e6c466aaad'));
 const emission=JSON.parse(pinned('models/ledger-transition-emission.json','57dcb21dc12529c4674a142ffb785dd4363cfa14f278a672f26f4014d5173f5a'));
 const {states,transitions}=app.facets.uml;
 const table=Object.fromEntries(states.map(s=>[s,{}]));
 for(const {from,event,to} of transitions){
   assert.ok(!Object.hasOwn(table[from],event));
   table[from][event]=step(from,event);
   assert.equal(table[from][event],to);
 }
 for(const state of states)for(const event of Object.keys(emission.umlEventIndex))
   if(!Object.hasOwn(table[state],event))assert.throws(()=>step(state,event));
 return {table,permitted:states.filter(accepted)};
}

// Preserve the 1.52 expiry index and bounded sweep under the same lock as
// the replacement. Reject any index row outside the declared key space.
const sweep=`
         const prefix=store.expiry,limit=ISSUER.grants.sweep;
         const end=prefix+String(issuerTime()+1).padStart(store.width,'0');
         const rows=await tx.list({prefix,end,limit});
         let count=0;
         for(const [id,owner] of rows){
           check(++count<=limit&&typeof owner==='string'&&owner.startsWith(binding.keyPrefix)&&
             valid.digest(owner.slice(binding.keyPrefix.length))&&owner!==key);
           const stamp=id.slice(prefix.length,prefix.length+store.width);
           check(stamp.length===store.width&&/^[0-9]+$/.test(stamp)&&
             id===prefix+stamp+':'+owner&&id<end);
           await tx.delete(id);
           await tx.delete(owner);
         }
         if(text===undefined)await tx.put(prefix+String(value[horizon]).padStart(store.width,'0')+':'+key,key);`;

function helper(){
 const model=JSON.parse(pinned('models/ledger-transition.json','421dc9293fc5d839c75970bcf6d24e412455a3e8ea8a3abe7684fa2f74f43f4c'));
 assert.equal(model.binding.keyPattern,'^[a-f0-9]{64}$');
 const {table,permitted}=machine();
 const adapter=(file,hash,name)=>{
   const text=pinned('verifier/'+file+'.mjs',hash);
   const body=text.slice(once(text,'const digest=new RegExp(binding.keyPattern);'))
     .replace('new RegExp(binding.keyPattern)','/'+model.binding.keyPattern+'/')
     .replace('export function '+name,'function '+name);
   return 'const '+name+'=(()=>{\n'+body+'return '+name+';\n})();';
 };
 const transition=adapter('ledger-transition','40040248fc3e70710810174ebbb66ab52cfae47da1e8354622826d55c47c463e','ledgerTransition');
 const record=adapter('ledger-record','87c0e016f58ab246def0d1091678952f3238c6c1f45856370342439d2d9c83ab','ledgerRecord');
 const anchor='check(await tx.get(key)===encoded);';
 once(record,anchor);
 const generated=`async function transactGrant(kernel,project,key,receipt){
 const source=kernel.issuerBinding,store=ISSUER.grants.session.storage;
 if(source?.publisher!==ISSUER.publisher||typeof source.storage?.transaction!=='function')throw Error(store.missing);
 const {binding,primitive}=${JSON.stringify(model)};
 const table=${JSON.stringify(table)},permitted=${JSON.stringify(permitted)};
 function step(state,event){
   if(!Object.hasOwn(table,state)||!Object.hasOwn(table[state],event))throw Error('Invalid Prism ledger transition');
   return table[state][event];
 }
 function accepted(state){return permitted.includes(state)}
 ${record.replace(anchor,anchor+sweep)}
 ${transition}
 const id=store.session+await sha256Hex(key);
 return ledgerTransition({ledger:ledgerRecord(source.storage),issuer:ISSUER,session:project})(id,receipt);
}`;
 assert.doesNotMatch(generated,/\b(?:export\s+|import|require|process|Buffer|eval|Function|WebAssembly|readFileSync)\b/);
 return generated;
}

export function installGrants(source){
 assert.equal(typeof source,'string');
 const start=once(source,'async function transactGrant(');
 const end=once(source,'async function openGrant(');
 assert.ok(start>once(source,'function publisherHost(')&&end>start);
 assert.equal(sha(source.slice(start,end)),grantPolicy.helpers.transactGrant,'Wrong released transaction helper');
 return source.slice(0,start)+helper()+source.slice(end);
}
