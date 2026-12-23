// Move the account, assistant and profile decisions of the console into the
// source model under runtime.accountControl. It holds every check, request,
// message, field, row and evidence record. The functions that stay apply them.
// Install it after signing-journey.mjs, whose rule and row readers it uses.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
import {shape} from '../verifier/name-uses.mjs';
import {marker,field,projection,fixed,limits,op} from '../verifier/account-control.mjs';
import {shortLocals} from './local-names.mjs';
import {changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8'),sha=x=>createHash('sha256').update(x).digest('hex');
const input=$input=>({$input}),name=input('input.op'),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),[min,max]=limits;
// The code that this step replaces, as compared by tests/account-control.mjs.
export const replaced='b66b072d8414d1ca3b5d8a9bd38b5e9a4f7a31d5331cb65acbd32e1d56c0a421';
export const bounds=['const delegationResults=new Map();','function measureContrast('];
export function installAccountControl(source,lib,host){
 assert.ok(source.runtime.signingJourney&&!source.runtime.accountControl);
 const model=JSON.parse(local('models/account-control.json'));
 source.runtime.accountControl=model;
 const parts=lib.drivers.controller,[from,to]=bounds,at=parts.findIndex(p=>typeof p==='string'&&p.includes(from)),text=parts[at],start=text.indexOf(from),end=text.indexOf(to);
 assert.ok(end>start&&text.split(from).length===2);
 assert.equal(sha(shape(text.slice(start,end))),replaced,'The console code here is not the code that was compared');
 const slot='987654321',code=local('src/account-control.js').replace(marker,slot),dense=code.replaceAll('\n','');assert.equal(shape(dense),shape(code));
 const [head,tail,...more]=shortLocals(dense).text.split(slot);assert.ok(tail&&!more.length);
 parts.splice(at,1,text.slice(0,start)+head,marker,tail+text.slice(end));

 // One open number, in the editor's menu, the schema and the edit plan.
 const label=`Profile photo size in pixels (${min}–${max})`,item=source.graph.contextSchema.properties.edits.items;
 source.graph.authoring.fields[op]={label,type:'integer',edit:{op}};
 item.properties.op.enum.push(op);
 item.allOf.find(x=>x.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum.push(op);
 let inserted=0,tables=0,passed=0;
 (function visit(nodes){
  if(!Array.isArray(nodes))return;
  const i=nodes.findIndex(n=>n?.element==='option'&&n.attributes?.value==='setAccountGuestLabel');
  if(i>=0){nodes.splice(i+1,0,{element:'option',attributes:{value:op},children:[label]});inserted++}
  for(const n of nodes)visit(n?.children);
 })(source.models['/artifacts/console-ui-model.json'].document);
 assert.equal(inserted,1);
 const change=changer(source,lib,host);
 // The plan is at its size limit. Its tables take one more row each.
 change('compiler.editDecision',plan=>{
  const rows={'[]':[],'[1,6]':[min,max],true:true,'"signingJourney"':'accountControl','"attempts"':'photoPixels'};
  (function visit(x){
   if(!x||typeof x!=='object')return;
   if(x.$data&&Object.hasOwn(x.$data,'setWriteAttempts')){x.$data[op]=rows[JSON.stringify(x.$data.setWriteAttempts)];assert.notEqual(x.$data[op],undefined);tables++}
   Object.values(x).forEach(visit);
  })(plan);
 });
 assert.equal(tables,7);
 change('compiler.assetDocuments',output=>(function visit(x){
  if(!x||typeof x!=='object')return;
  if(x.signingJourney&&x.partitionPlan){x.accountControl=projection;passed++;return}
  Object.values(x).forEach(visit);
 })(output));
 assert.equal(passed,1);
 change('compiler.controller',output=>{
  let branch=output.value.$map.select.$branch;
  while(branch[0].$equal?.[1]!=='@prism:surfaceBindings@')branch=(branch[0].$equal?.[0]?.$type?branch[1]:branch[2]).$branch;
  branch[2]={$branch:[{$equal:[input('piece'),marker]},field,branch[2]]};
  // The compiler refuses any other rule set before it emits the console.
  output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.splice(-1,0,fixed(host.blake3Hex(Buffer.from(canonical(model)))));
 });
}
