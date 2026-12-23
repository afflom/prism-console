// Move what the reviews of the in-page self-test, the account setup and the
// custody key kept open into the source model: the order of a self-test run,
// what its sources ask, which intents fail and how, which failed requests count
// as no answer, where setup may write, and how a code is spelled. Install it
// after the editor's choices.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {marker as probeMarker,compiled as priorProbes} from '../verifier/browser-probes.mjs';
import {marker as setupMarker} from '../verifier/account-setup.mjs';
import {compiled as priorSetup} from '../verifier/setup-flows.mjs';
import {signing as priorSigning} from '../verifier/editor-choices.mjs';
import {removed} from '../verifier/self-test.mjs';
import {installEditorChoices} from './editor-choices.mjs';
import {flowText,replacements} from './editor-flows.mjs';
import {changer} from './handoff-review.mjs';
import {closedText} from './setup-flows.mjs';
const load=()=>JSON.parse(readFileSync(new URL('../models/self-test.json',import.meta.url),'utf8')),own=Object.hasOwn;
const add=(part,more)=>{for(const [key,value] of Object.entries(more)){assert.ok(!own(part,key),key);part[key]=value}};
export function probeRules(rules){
 const {moved,run,writes,flows}=load().probes,next=structuredClone(rules),[query,reply]=next.trial;
 delete next.trial;
 add(next.run,run);
 add(next,{queries:{trial:query},replies:{trial:reply},writes,flows});
 // A port names a source with its arguments, alone or in rows. In a row the
 // name of the result comes first.
 const change=(row,at)=>{
  if(!own(moved,row[at]))return;
  const [name,arg]=row.slice(at);
  row.splice(at,1,'flow',name==='trial'&&typeof arg==='string'?'template':moved[name]);
 };
 for(const port of Object.values(next.ports))
  if(typeof port[0]==='string')change(port,0);
  else for(const step of port)for(const row of typeof step[0]==='string'?[step]:step)change(row,1);
 return next;
}
export function setupRules(rules){
 const {gone,swaps,rules:added,...parts}=load().setup,next=structuredClone(rules);
 for(const key of gone){assert.ok(own(next,key),key);delete next[key]}
 let text=JSON.stringify(next.flows);
 for(const {key,from,to,times} of swaps){
  const name=key?JSON.stringify(key)+':':'',old=name+JSON.stringify(from),pieces=text.split(old);
  assert.equal(pieces.length-1,times,old);
  text=pieces.join(name+(own(to??{},'rows')?to.rows.map(row=>JSON.stringify(row)).join():JSON.stringify(to)));
 }
 next.flows=JSON.parse(text.replaceAll(/,(?=[,\]])/g,''));
 add(next.rules,added);
 add(next,parts);
 return next;
}
export function signingRules(rules){
 const next=structuredClone(rules);
 add(next.personal,load().signing.personal);
 return next;
}
export const testFunctions=()=>replacements('src/self-test.js');
const read={ecmaVersion:'latest',sourceType:'module'},spare='deriveDraftKey().catch(()=>null)';
export function testText(parts){
 const next=closedText(parts,closed=>flowText(closed,testFunctions(),removed)),swap=(old,make)=>{
  const at=next.flatMap((p,i)=>typeof p==='string'&&p.includes(old)?[i]:[]);
  assert.equal(at.length,1,old);assert.equal(next[at[0]].split(old).length,2,old);
  next[at[0]]=make(next[at[0]]);
 };
 // The sources that ask the application are flows. The others stay as they are.
 swap('const probeSources=',text=>{
  const from=text.indexOf('const probeSources='),{start,end,declarations}=parse(text.slice(from,text.indexOf('async function probePort(')),read).body[0],code=text.slice(from+start,from+end);
  const {moved}=load().probes,rows=declarations[0].init.properties,kept=rows.filter(n=>!own(moved,n.key.name));
  assert.equal(rows.length-kept.length,Object.keys(moved).length);
  const flow='flow:(context,name,...args)=>deskRun(name,{...context,args},probes)';
  return text.slice(0,from)+'const probeSources={'+[...kept.map(n=>code.slice(n.start,n.end)),flow].join()+'};'+text.slice(from+end);
 });
 swap(spare,text=>text.replace(spare,'deriveDraftKey().catch(()=>p.noKey)'));
 return next;
}
export function installSelfTest(source,lib,host){
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x))),{runtime}=source,{attempts}=runtime.signingJourney;
 const probes=probeRules(runtime.browserProbes),setup=setupRules(runtime.accountSetup),signing=signingRules(runtime.signingJourney);
 assert.deepEqual([runtime.browserProbes,runtime.accountSetup,{...runtime.signingJourney,attempts:6}].map(digest),[priorProbes,priorSetup,priorSigning.compiled]);
 for(const marker of [probeMarker,setupMarker])assert.equal(lib.drivers.controller.filter(p=>p===marker).length,1);
 lib.drivers.controller.splice(0,Infinity,...testText(lib.drivers.controller));
 changer(source,lib,host)('compiler.controller',output=>{
  const guards=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  for(const [was,now] of [[priorProbes,probes],[priorSetup,setup],[priorSigning.compiled,{...signing,attempts:6}]])guards.find(c=>c.$equal?.[1]===was).$equal[1]=digest(now);
 });
 assert.equal(attempts,signing.attempts);
 // The compiler that knows the new rules is built first.
 return ()=>{Object.assign(runtime,{browserProbes:probes,accountSetup:setup,signingJourney:signing})};
}
// Both steps in one image. The compiler with all five guards is built before
// any of the rules change.
export function installReviewedChoices(source,lib,host){
 const {runtime}=source,{workspaceEditor,signingJourney}=runtime,choices=installEditorChoices(source,lib,host);
 choices();
 const test=installSelfTest(source,lib,host);
 Object.assign(runtime,{workspaceEditor,signingJourney});
 return ()=>{choices();test()};
}
