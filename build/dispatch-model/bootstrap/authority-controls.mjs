// Compose with the measured profile. The only alternative to stream-only
// wildcard grants is denial. Issuers, audiences and role sets stay pinned.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
const input=$input=>({$input});
const originalControls=[
 ['setStreamWildcard','Wildcard stream grants (0 off, 1 stream only)',[0,1]],
 ['setLegacyClaims','Legacy maintainer claims (0 ignore, 1 verify)',[0,1],'directory','legacyClaimsEnabled'],
 ['setIssuerCodeLifetime','Authorization code lifetime (10–90 seconds)',[10,90],'issuer','codeSeconds'],
 ['setPeerFreshness','Maximum projection age (1–30 seconds)',[1,30],'interop','maxAgeSeconds']
];
const issuerControls=[
 ['setIssuerRequestLifetime','Consent request lifetime (30–600 seconds)',[30,600],'issuer','requestSeconds'],
 ['setIssuerSessionLifetime','Identity session lifetime (30–900 seconds)',[30,900],'issuer','sessionSeconds']
];
export function installIssuerControls(source,lib,host){
 installControls(source,lib,host,issuerControls);
}
export function installAuthorityControls(source,lib,host){
 installControls(source,lib,host,originalControls);
}
function installControls(source,lib,host,controls){
 const ui=source.models['/artifacts/console-ui-model.json'];
 const item=source.graph.contextSchema.properties.edits.items;
 const contract=item.allOf.find(x=>x.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum;
 for(const [op,label] of controls){
   assert.ok(!source.graph.authoring.fields[op]);
   source.graph.authoring.fields[op]={label,type:'integer',edit:{op}};
   contract.push(op);
   item.properties.op.enum.push(op);
 }
 let inserted=0;
 function add(nodes){
   if(!Array.isArray(nodes))return;
   const at=nodes.findIndex(x=>x.element==='option'&&x.attributes?.value==='setDraftFrameLimit');
   if(at>=0){
     nodes.splice(at+1,0,...controls.map(([op,label])=>({element:'option',attributes:{value:op},children:[label]})));
     inserted++;
   }
   for(const node of nodes)add(node.children);
 }
 add(ui.document);
 assert.equal(inserted,1);
 function change(name,apply){
   const service=source.runtime.services[name];
   const fn=lib.kernel.functions.find(f=>f.service===name);
   const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
   assert.deepEqual(fn.layouts,[layout()]);
   apply(service.output);
   fn.layouts=[layout()];
 }
 change('compiler.editDecision',plan=>{
   let count=0;
   function visit(node){
     if(!node||typeof node!=='object')return;
     const map=node.$data;
     if(map&&Object.hasOwn(map,'setReleaseRefresh')){
       count++;
       const shape=map.setReleaseRefresh;
       for(const [op,,range,section,key] of controls){
         if(Array.isArray(shape))map[op]=shape.length?range:[];
         else if(shape===true)map[op]=true;
         else if(section)map[op]=shape==='releaseSelection'?section:key;
       }
     }
     for(const value of Object.values(node))visit(value);
   }
   visit(plan);
   assert.equal(count,7);
   if(controls===issuerControls)return;
   // Read the operation once for each membership check. The editor already
   // binds isReaderEdit and uses all 32 available binding slots.
   function compact(node){
     if(!node||typeof node!=='object'||node.$data)return node;
     if(node.$any?.length>=2&&node.$any.every(x=>x.$equal?.[0]?.$input==='input.op'&&typeof x.$equal[1]==='string')){
       const table=Object.fromEntries(node.$any.map(x=>[x.$equal[1],true]));
       return {$present:{$get:[{$data:table},input('input.op')]}};
     }
     if(node.$equal?.[0]?.$input==='input.op'&&node.$equal[1]==='setReaderLimit')return input('isReaderEdit');
     for(const key in node)node[key]=compact(node[key]);
     return node;
   }
   const decision=plan.value.$branch[1].$branch;
   decision[0].$any.push({$equal:[input('input.op'),controls[0][0]]});
   decision[1]={$branch:[{$equal:[input('input.op'),controls[0][0]]},
     {target:{$get:[input('root'),'runtime','directory','grants']},key:'wildcard',
       value:{$branch:[{$equal:[input('input.value'),1]},'stream','disabled']}},decision[1]]};
   compact(plan.value);
   compact(plan.checks);
   for(const [name,expr] of plan.bindings)if(name==='pageField')compact(expr);
 });
 if(controls===issuerControls)return;
 const policy=source.runtime.directory;
 Object.assign(policy,{legacyClaimRole:'maintainer',legacyClaimIssuer:'https://accounts.google.com',legacyClaimsEnabled:1});
 const pieces=lib.drivers.edgeHost;
 for(const [old,next] of [
   ["role==='maintainer'&&a.attestedClaims", "c.legacyClaimsEnabled===1&&role===c.legacyClaimRole&&a.attestedClaims"],
   ["d?.issuer==='https://accounts.google.com'","d?.issuer===c.legacyClaimIssuer"],
   ["!/^[A-Za-z0-9_-]{43}$/.test(a.publicKey?.raw)","!projectionBytes(a.publicKey?.raw,32)"]
 ]){
   assert.equal(pieces[1].split(old).length,2,old);
   pieces[1]=pieces[1].replace(old,next);
 }
 change('compiler.edgeHost',output=>{
   const directory=output.checks.find(c=>c.error==='INVALID_DIRECTORY_POLICY').unless.$all;
   const original=directory.pop();
   const allowed=[];
   for(const wildcard of ['stream','disabled'])for(const legacyClaimsEnabled of [0,1]){
     const check=structuredClone(original);
     check.$equal[1].$canonical.$data={...policy,legacyClaimsEnabled,grants:{...policy.grants,wildcard}};
     allowed.push(check);
   }
   directory.push({$any:allowed});
   const peer=output.checks.find(c=>c.error==='INVALID_INTEROP_POLICY');
   const age={$get:[input('peer'),'maxAgeSeconds']};
   const model=peer.unless.$equal[1].$canonical.$data;
   assert.equal(model.maxAgeSeconds,30);
   peer.unless={$all:[{$equal:[{$type:age},'integer']},{$equal:[age,{$integer:age}]},
     {$atLeast:[age,1]},{$atLeast:[30,age]},
     {$equal:[{$canonical:input('peer')},{$canonical:{...model,maxAgeSeconds:age}}]}]};
 });
}
