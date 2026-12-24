import {displaySessionLayout,driverInstructionLayout,usesDisplaySession} from './driver-instructions.mjs';
import {composePins} from './compose.mjs';
import {policyPins} from './policy.mjs';
import {recoveryPins} from './recovery.mjs';
// The issuer, edge policies, printer, symbols and edit handler are sealed.
// Derive only the public grouping table from a reviewer's high-level edits.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export const installerPin='0cf3ebeec7a4775d76052c008123bb18e2e099fb01ca7c59369baf4aa45a7a1c';
const originalPin='69356ad094e98fc61a63a323b77dbd922af2a1dee23aa94a63e072b90807e323';
const printer='compiler.driverPredicate',describe='compiler.describeControl',driver='compiler.driverModule';
const defaults=[
 ...['home','browser','explorer','profile','account','settings'].map(n=>({match:'prism-'+n,result:'core'})),
 ...['prism-compiler','prism-studio','prism-testnet','uor-scm'].map(match=>({match,result:'tools'}))];
const cases=edits=>{
 let current=structuredClone(defaults);
 for(const edit of edits){
  const {control,value}=edit;
  assert.deepEqual(edit,{op:'defineProjection',value,control});
  assert.ok(['drawer.apps','drawer.tools','drawer.core'].includes(control));
  assert.ok(typeof value==='string'&&/^[a-z0-9][a-z0-9-]{0,47}$/.test(value));
  assert.ok(!['constructor','prototype','prism-settings','prism-profile'].includes(value));
  const result=control.slice(7);
  assert.notEqual(current.find(x=>x.match===value)?.result??'apps',result);
  current=current.filter(x=>x.match!==value);
  if(result!=='apps')current.push({match:value,result});
  assert.ok(current.length<=64);
 }
 return current;
};
export function installDecisions(lib,edits,history=[]){
 assert.deepEqual(lib.drivers.drawer,{cases:cases(history),fallback:'apps'});
 lib.drivers.drawer.cases=cases([...history,...edits]);
}
export function decisionPorts(ports,kernel,rules,receipts=false,reviewedController,recovery=false,policy=false,compose=false,describePin=composePins.describeControl,compactDrivers=false,reviewedDriver){
 const compactPin=reviewedDriver??(usesDisplaySession(rules[driver])?displaySessionLayout:driverInstructionLayout);
 const driverPin=compactDrivers?compactPin:policy?policyPins.driverModule:recovery?recoveryPins[driver]:receipts?'f826dc0373a4c1fa0c4782a7b28df6289da43fa90d5acab8e6b50e1ac7e02a8d':originalPin;
 assert.equal(digest(rules[driver]),driverPin);
 const controller=ports['compiler:compiler.controller'];
 const controllerPin=reviewedController??'d1a7445627cc38d89864fd138451641dbdad8358d5627a6447f4d88e6b677172';
 assert.equal(digest(rules[controller.service]),controllerPin);
 controller.layouts=[controllerPin];
 const port=ports['extension:'+driver];
 port.layouts=[driverPin];port.dependencies.push(printer);
 const install=ports['extension:compiler.installProjection'];
 assert.equal(install.dependencies.pop(),'compiler.describeMeasure');
 install.dependencies.push(describe);
 for(const [index,service,kinds,type,dependencies,pin] of [
  [814,printer,'vvvv',10,[],policy?policyPins.driverPredicate:receipts?'fe748e037aa97f04be7af53e82b978924931aa3c871b8a51b5d266ecf1ab04ac':'cf2faf26f88197790a8027ccd4608e1c954f1ecf77a12d18fd6eaa2c27a5481a'],
  [815,describe,'vvv',0,['compiler.validKey','compiler.byteSequence','compiler.member','compiler.describeMeasure',...(compose?['compiler.composeReceipt']:[])],compose?describePin:'ebb83fcaf86b3869edbe2b23fcaabb35e26f077b58b0bd883242d46eb15988b2']
 ]){
  assert.equal(digest(rules[service]),pin);
  const row={service,kinds,dependencies,action:'return',context:[],layouts:[pin]};
  assert.deepEqual(kernel.functions[index],{type,derive:'projection',...row});
  ports['extension:'+service]=row;
 }
}
export function priorInstaller(rules){
 const prev=structuredClone(rules['compiler.installProjection']);
 assert.equal(digest(prev),installerPin);
 const dispatch=prev.output.$branch[1].$let;
 dispatch[0][1]=rules[describe].output.$branch[2];
 dispatch[1].$branch[2]=dispatch[1].$branch[2].$branch[2];
 return {...rules,'compiler.installProjection':prev};
}
