import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {marker,fixed} from '../verifier/account-control.mjs';
import {viewGuard} from '../verifier/account-views.mjs';
import {controllerProjection} from './controller-projection.mjs';
import {shortLocals} from './local-names.mjs';
const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
export function installAccountViews(source,lib,host){
 const old=source.runtime.accountControl;
 assert.equal(old.type,'prism.account.control.v2');
 const model={...old,type:'prism.account.control.v3',...JSON.parse(file('models/account-views.json'))};
 const hash=m=>host.blake3Hex(Buffer.from(canonical({...m,photoPixels:160})));
 const {change}=controllerProjection(source,lib,host);
 change('compiler.controller',output=>{
   const guards=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
   assert.deepEqual(guards.at(-2),fixed(hash(old)));
   guards.splice(-2,1,viewGuard(hash(model)));
 });
 const op='setProfileInitials',label='Profile initials (1–4 characters)';
 const item=source.graph.contextSchema.properties.edits.items;
 assert.ok(!source.graph.authoring.fields[op]);
 source.graph.authoring.fields[op]={label,type:'integer',edit:{op}};
 item.properties.op.enum.push(op);
 item.allOf.find(x=>x.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum.push(op);
 let menus=0,tables=0;
 (function visit(nodes){
   if(!Array.isArray(nodes))return;
   const i=nodes.findIndex(n=>n?.attributes?.value==='setProfilePhotoSize'&&n.element==='option');
   if(i>=0){menus++;nodes.splice(i+1,0,{element:'option',attributes:{value:op},children:[label]})}
   for(const n of nodes)visit(n.children);
 })(source.models['/artifacts/console-ui-model.json'].document);
 assert.equal(menus,1);
 change('compiler.editDecision',plan=>{
   (function visit(x){
     if(!x||typeof x!=='object')return;
     const data=x.$data;
     if(data&&Object.hasOwn(data,'setProfilePhotoSize')){
       const value=data.setProfilePhotoSize;
       data[op]=value==='photoPixels'?'initialsLength':Array.isArray(value)&&value.length?[1,4]:structuredClone(value);
       tables++;
     }
     Object.values(x).forEach(visit);
   })(plan);
 });
 assert.equal(tables,7);
 const parts=lib.drivers.controller,i=parts.indexOf(marker)+1;
 assert.ok(i>0);
 const prior=file('src/account-control.js'),compact=s=>shortLocals(s.replaceAll('\n','')).text;
 const block=compact(prior.slice(prior.indexOf('function setOnboardingStep('),prior.indexOf('async function loadConnectedAgents(')));
 assert.equal(parts[i].split(block).length,2,'Changed account views');
 parts[i]=parts[i].replace(block,()=>compact(file('src/account-views.js')));
 return ()=>{source.runtime.accountControl=model};
}
