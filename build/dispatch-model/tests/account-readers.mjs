// Exercise the exact account model adapters in the combined controller.
// Substitute only their dependencies to observe each call and propagated fault.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
const raw=readFileSync('build/combined-live.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),'6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be');
const {assets}=JSON.parse(raw),text=assets['/manager-app.js'].bodyText;
const {accountControl:accounts}=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
const nodes=tree.body.filter(n=>n.type==='FunctionDeclaration'&&['accountIs','accountStep','accountText','accountView','accountList'].includes(n.id.name));
assert.equal(nodes.length,5);
const code=nodes.map(n=>text.slice(n.start,n.end)).join('\n');
const calls=[],facts={active:'stale',limits:'stale',link:{id:42}},control={};
let verdict=true;
const context={
 accounts,privateIdentity:()=>'current',
 requireMatch(ok,why){if(!ok)throw Error(why)},
 journeyIs(r,f){calls.push([r,f]);return verdict},
 journeyText(t,f){calls.push([t,f]);return 'rendered'},
 journeyView(v,f,slots){slots.control=control;return [[v,f]]},
 bindButtonData(...args){calls.push(args)},bindRow(...args){calls.push(args)},
 el:id=>id==='missing'?null:{replaceChildren(...children){calls.push([id,children])}}
};
const api=Function(...Object.keys(context),code+'\nreturn {accountIs,accountStep,accountText,accountView,accountList}')(...Object.values(context));
for(const [key,rule] of Object.entries(accounts.rules)){
 for(verdict of [true,false]){
   assert.equal(api.accountIs(key,facts),verdict);
   assert.deepEqual(calls.splice(0),[[rule,facts]]);
 }
}
for(const [key,step] of Object.entries(accounts.steps)){
 const [message,...rules]=step.split('|');
 for(verdict of [true,false]){
   if(verdict)api.accountStep(key,facts);
   else assert.throws(()=>api.accountStep(key,facts),/^Error: rendered$/);
   assert.deepEqual(calls.splice(0),[[rules,{...facts,active:'current',limits:accounts.limits}],[message,facts]]);
 }
}
for(const [key,value] of Object.entries(accounts.texts)){
 assert.equal(api.accountText(key,facts),'rendered');
 assert.deepEqual(calls.splice(0),[[value,facts]]);
}
for(const [key,row] of Object.entries(accounts.rows)){
 const views=accounts.rows[row.like??key].views;
 assert.deepEqual(api.accountView(key,facts),views.map(v=>[v,facts]));
 const expected=[];
 if(row.control){
   const [a,b,c,d,...rest]=accounts.controls[row.control];
   expected.push([control,a,b,accounts.prisms+c,accounts.patterns+d,...rest]);
 }
 if(row.row){
   const [id,...fields]=row.row;
   expected.push([control,id,Object.fromEntries(fields.map(k=>[k,facts[k]]))]);
 }
 assert.deepEqual(calls.splice(0),expected);
}
// A new row and its empty case should require no JavaScript change.
accounts.rows.trial={views:['one','two']};
accounts.rows.trialEmpty={views:['none']};
api.accountList('slot','trial',[1,2],facts);
api.accountList('slot','trial',[],facts);
api.accountList('missing','unknown',[1],facts);
assert.deepEqual(calls.splice(0),[['slot',[['one',1],['two',1],['one',2],['two',2]]],['slot',[['none',facts]]]]);
accounts.steps.trial='Failure';
assert.throws(()=>api.accountStep('trial',facts),/^Error: rendered$/);
assert.deepEqual(calls,[['Failure',facts]]);
console.log('Account readers checked every rule, step, text and row, including substitutions and refusals');
