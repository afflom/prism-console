// Preserve an explicit audience choice across a late account read.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const library='/artifacts/prism-runtime-library.json';
export function installVisibility(lib){
 const parts=lib.drivers.controller;
 const old="if(el('onb-visibility-select'))el('onb-visibility-select').value=state.profile.visibility||'everyone';";
 const ids=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(old)?[i]:[]);
 assert.equal(ids.length,1);
 const i=ids[0];
 const insert='function renderOnboardingWizard(){';
 const change=`const pendingAudience=new WeakMap();
document.addEventListener('change',event=>{
 const control=event.target;
 if(control.id==='onb-visibility-select'||control.id==='prof-visibility-select')pendingAudience.set(control,privateIdentity());
});
function restoreAudience(control,value){
 const owner=privateIdentity();
 if(owner&&pendingAudience.get(control)===owner&&control.value!==value)return;
 pendingAudience.delete(control);
 control.value=value;
}
`;
 function replace(from,to){
   const idx=parts.findIndex(p=>typeof p==='string'&&p.includes(from));
   assert.ok(idx>=0);
   assert.equal(parts[idx].split(from).length,2);
   parts[idx]=parts[idx].replace(from,()=>to);
 }
 assert.ok(!parts[i].includes('pendingAudience'));
 replace(insert,change+insert);
 replace(old,"if(el('onb-visibility-select'))restoreAudience(el('onb-visibility-select'),state.profile.visibility||'everyone');");
 const controller=parts.join('');
 const fallback=controller.includes("state.profile[k]||fb);")?'fb':'g';
 const handle="if(n)n.value=(k==='handle'";
 assert.ok(controller.includes(handle+"&&state.profile.handle==='Guest')?'':(state.profile[k]||"+fallback+");"));
 replace(handle,"if(n&&k==='visibility')restoreAudience(n,state.profile[k]||"+fallback+");else "+handle);
 // A successful write consumes a draft, while a failed write leaves it intact.
 const receipt=controller.includes("recordAccountAction('profile',upd);")?'upd':'g';
 const action="recordAccountAction('profile',"+receipt+");";
 replace('if(b.profile)'+action,'if(b.profile){state.profile.visibility='+receipt+'.account.profile.visibility;'+action+'}');
}
if(import.meta.main){
 const raw=readFileSync(process.argv[2]);
 assert.equal(sha(raw),'b8160a9262c1143399ca4800c1548e92aeb99275c10914ac459c1198bc8150aa');
 const doc=JSON.parse(raw),host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(path=>JSON.parse(doc.assets[path].bodyText));
 installVisibility(lib);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const r=await (await boot(host,wasmBytes,assets))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent.code);
 const child=r.structuredContent.bundle;
 assert.ok(child.wasmBase64===doc.wasmBase64);
 const bytes=pack(child);
 assert.ok(bytes.length<8388608);
 console.log(sha(bytes),bytes.length);
 writeFileSync('build/profile-visibility.json',bytes);
}
