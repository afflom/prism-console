import {drawerHelpers} from './drawer-policy.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {readerActions,mediaDigests,stagePlan,stageTransition,drawerPolicy} from '../verifier/browsing.mjs';
import {changer} from './handoff-review.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
export function installDrawerPolicy(source,lib,host){
 return installStagePlan(source,lib,host,drawerPolicy);
}
export function installStageTransition(source,lib,host){
 return installStagePlan(source,lib,host,stageTransition);
}
export function installStagePlan(source,lib,host,variant=stagePlan){
 const drawer=variant===drawerPolicy,transition=drawer||variant===stageTransition;
 const next=structuredClone(source.runtime.browsing),parts=lib.drivers.controller;
 assert.equal(sha(canonical(next)),readerActions.rules);
 next.stage.plan=JSON.parse(readFileSync(new URL('../models/stage-plan.json',import.meta.url)));
 if(transition)next.stage.commit.advance.transition=JSON.parse(readFileSync(new URL('../models/stage-transition.json',import.meta.url)));
 if(drawer)next.collection.policy=JSON.parse(readFileSync(new URL('../models/drawer-policy.json',import.meta.url)));
 const compiled=host.blake3Hex(Buffer.from(canonical(next)));
 const pins={compiled,rules:sha(canonical(next)),helpers:{}};
 function update(name,replace){
  const prefix='async function '+name+'(';
  const indexes=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(prefix)?[i]:[]);
  assert.equal(indexes.length,1);
  const [i]=indexes,text=parts[i],start=text.indexOf(prefix);
  const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
  let body=text.slice(start,end);
  assert.equal(sha(body),mediaDigests[name]);
  replace((from,to)=>{
   assert.equal(body.split(from).length,2,from);
   body=body.replace(from,()=>to.replaceAll(/\n */g,''));
  },body);
  pins.helpers[name]=sha(body);
  parts[i]=text.slice(0,start)+body+text.slice(end);
 }
 update('openPersonalAppStage',(edit,body)=>{
  edit('p=rules.ports,input=', 'p=rules.ports,plan=rules.plan,input=');
  edit(body.slice(body.indexOf('const [rendered,ran,found]'),body.indexOf('media=rendered')), `
   const pending=[],values={};
   for(const op of plan.parallel){
    let job=op.tool?call(rules[op.tool],p[op.args]):
     browseIs(p[op.reuse],{doc:page.doc,uri})?Promise.resolve({[p.resolved]:page.doc}):
     gql(queries[p[op.query]],browseRecord(p[op.args],{uri}),options);
    if(Object.hasOwn(op,'onError'))job=job.catch(()=>op.onError);
    pending.push(job);
   }
   const results=await Promise.all(pending);
   for(const [i,op] of plan.parallel.entries())values[op.output]=results[i];
   const {media:rendered,exec:ran,lookup:found}=values;`);
  edit('resolved=found?.[p.resolved];','requireMatch(journeyIs(plan.launchChecks,{rendered,ran,exec,uri}),plan.refusal);resolved=found?.[p.resolved];');
  edit('flows.launch','flows[plan.start]');
  edit('flows.check','flows[plan.verify]');
  edit("stage?.replaceChildren(browseMake('card',browseText(p.error,{error})))",
   'if(plan.failure)stage?.replaceChildren(browseMake(plan.failure.surface,browseText(p[plan.failure.message],{error})));else throw error;');
 });
 update('stepPersonalAppEvent',edit=>{
  edit('result=exec?.[p.result]||{};', 'requireMatch(journeyIs(rules.plan.eventChecks,{answer,exec,uri,before}),rules.plan.refusal);result=exec?.[p.result]||{};');
  if(transition)edit('result=exec?.[p.result]||{};',`
   result=exec?.[p.result]||{};
   const guard=rule.transition;
   if(guard){
    const target=result[rule.state];
    requireMatch(Number.isSafeInteger(target)&&target>=guard.minimum,journeyText(guard.message,{event,from}));
   }`);
  edit('reset!=null?rules.commit.reset:rules.commit.advance','rules.commit[journeyText(rules.plan.event,{reset,event})]');
 });
 if(drawer)drawerHelpers(parts,pins.helpers);
 assert.deepEqual(pins,variant);
 changer(source,lib,host)('compiler.controller',output=>{
  const guards=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.filter(g=>g.$equal?.[1]===readerActions.compiled);
  assert.equal(guards.length,1);
  guards[0].$equal[1]=compiled;
 });
 return ()=>{source.runtime.browsing=next};
}
