import assert from 'node:assert/strict';
import {canonical} from './canonical.mjs';

// Compare the declared intent contracts with a sealed interface model without
// running any browser code. A finding names the action, the control and the
// journey that owns that control, so a journey can report the exact failure.
const tail=uri=>String(uri).split('/').pop();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sorted=values=>[...new Set(values)].sort();

export function effectSignature(steps){
 return steps.map(step=>step.effect+(step.service?':'+step.service:'')+(step.kind?':'+step.kind:'')+
  (step.effect==='branch'?'{'+effectSignature(step.yes).join(',')+'|'+effectSignature(step.no).join(',')+'}':'')+
  (step.effect==='render'?'('+step.views.join(' ')+')':''));
}

export function reviewIntentContracts(ui,manifest,contracts){
 const findings=[];
 const report=(code,action,control,journey,detail)=>findings.push({code,action,control:control??null,journey:journey??null,detail:detail??null});
 const records=ui.elementBindings,flows=ui.interactionFlows;
 const tools=new Set(manifest.tools.map(tool=>tool.name)),schema=JSON.stringify(manifest.graphqlSchema);
 const registry=new Map(ui.builtInPrisms.map(item=>[item.uri,item.prism]));
 // Owners outside the built-in registry. Their own actions wait for a ruling and carry no contract yet.
 const deferred=contracts.deferred,pending=new Set(deferred.owners);
 const bound=name=>ui.interactions.filter(item=>item.operation===name);
 const key=item=>item.target+'.'+item.event;
 const owned=name=>bound(name).map(item=>records[item.target]).filter(Boolean);
 // Every journey that owns a control of the action reports a fault in its flow.
 const owners=name=>{const ids=sorted(owned(name).map(record=>record.journey));return ids.length?ids:[null]};
 const text=value=>typeof value==='string'&&value.length>0;
 const list=value=>Array.isArray(value)&&value.every(text);
 const machineDeclared=contract=>(list(contract.machine)&&contract.machine.length>0)!==
  Object.hasOwn(contracts.machineReasons,contract.machineReason??'');
 const gaps={unrecordedControls:[],unknownMachineControls:[],rowActionsWithoutJourney:[],controlsOutsideJourneySteps:0};

 if(contracts.type!=='prism.intent-contracts.v1')report('CONTRACT_TYPE',null);
 const postconditions=expect=>Array.isArray(expect)&&expect.length>0&&expect.every(entry=>
   Array.isArray(entry)&&entry.length>=2&&text(entry[1])&&entry[0]!=='settled'&&contracts.expectations.includes(entry[0]));
 const declared=Object.keys(contracts.builtIns).sort(),expected=[...registry.values()].sort();
 if(!same(declared,expected))report('REGISTRY_MISMATCH',null,null,null,{declared,expected});
 for(const [prism,entry] of Object.entries(contracts.builtIns))
  if(registry.get(entry.uri)!==prism)report('REGISTRY_MISMATCH',null,null,null,{prism});

 const waits=name=>deferred.actions.includes(name)&&owned(name).length>0&&owned(name).every(record=>pending.has(record.prism));
 for(const name of Object.keys(flows))
  if(!Object.hasOwn(contracts.actions,name)&&!waits(name))for(const journey of owners(name))report('CONTRACT_MISSING',name,null,journey);
 for(const name of deferred.actions)
  if(Object.hasOwn(contracts.actions,name)||!Object.hasOwn(flows,name)||!waits(name))report('DEFERRED_INVALID',name);

 for(const [name,contract] of Object.entries(contracts.actions)){
  if(!Object.hasOwn(flows,name)){report('ACTION_UNKNOWN',name);continue}
  const complete=contracts.families.includes(contract.family)&&list(contract.input)&&list(contract.precondition)&&
   list(contract.effect)&&contract.effect.length>0&&list(contract.failure)&&contract.failure.length>0&&
   list(contract.graphical)&&contract.graphical.length>0&&postconditions(contract.expect)&&machineDeclared(contract);
  if(!complete)for(const journey of owners(name))report('CONTRACT_INCOMPLETE',name,null,journey);

  const actual=bound(name).map(key);
  for(const control of contract.graphical??[])if(!actual.includes(control)){
   const record=records[control.slice(0,control.lastIndexOf('.'))];
   for(const journey of record?[record.journey]:contract.journeys?.length?contract.journeys:[null])
    report('BINDING_MISSING',name,control,journey);
  }
  for(const item of bound(name))if(!(contract.graphical??[]).includes(key(item)))
   report('BINDING_UNDECLARED',name,key(item),records[item.target]?.journey);

  const flow=flows[name];
  for(const [code,observed,stated] of [['EFFECT_MISMATCH',effectSignature(flow.steps),contract.effect],
    ['FAILURE_MISMATCH',effectSignature(flow.onFailure),contract.failure]])
   if(!same(observed,stated))for(const journey of owners(name))report(code,name,null,journey,{declared:stated,observed});

  const machine=sorted(owned(name).flatMap(record=>record.mcp.split('|')).filter(item=>item!=='none'));
  for(const [code,observed,stated] of [['OWNER_MISMATCH',sorted(owned(name).map(record=>tail(record.prism))),contract.owners],
    ['JOURNEY_MISMATCH',sorted(owned(name).map(record=>record.journey)),contract.journeys],
    ['MACHINE_MISMATCH',machine,contract.machine??[]]])
   if(!same(observed,stated))for(const journey of owners(name))report(code,name,null,journey,{declared:stated,observed});

  for(const item of machine)if(!tools.has(item)&&!schema.includes(item))gaps.unknownMachineControls.push(name+':'+item);
  const unrecorded=bound(name).filter(item=>!records[item.target]).map(item=>item.target);
  if(!same(unrecorded,contract.unrecorded??[]))report('UNRECORDED_MISMATCH',name,null,null,{declared:contract.unrecorded??[],observed:unrecorded});
  gaps.unrecordedControls.push(...unrecorded.map(target=>name+':'+target));

  // The registry decides coverage. An owner is a built-in that lists the action, or an owner awaiting a ruling.
  for(const record of owned(name)){
   const prism=registry.get(record.prism);
   if(prism?!contracts.builtIns[prism]?.actions.includes(name):!pending.has(record.prism))
    report('COVERAGE_MISMATCH',name,null,record.journey,{owner:record.prism});
  }
 }
 for(const entry of Object.values(contracts.builtIns)){
  for(const name of entry.actions)
   if(!owned(name).some(record=>record.prism===entry.uri))report('COVERAGE_MISMATCH',name,null,null,{owner:entry.uri});
  for(const name of entry.rowActions)
   if(contracts.rowActions[name]?.owner!==tail(entry.uri))report('COVERAGE_MISMATCH',name,null,null,{owner:entry.uri});
 }
 const journeys=new Map(ui.userJourneys.map(journey=>[journey.id,journey]));
 for(const item of ui.interactions){
  const record=records[item.target];
  if(record&&!journeys.get(record.journey)?.steps.includes(item.target))gaps.controlsOutsideJourneySteps++;
 }

 const rows=ui.dynamicControls;
 if(!same(Object.keys(rows).sort(),[...Object.keys(contracts.rowActions),...deferred.rowActions].sort()))report('ROW_INVENTORY_MISMATCH',null);
 for(const [name,contract] of Object.entries(contracts.rowActions)){
  const row=rows[name];
  if(!row)continue;
  const guards=[...(row.consent?['trusted','enabled']:[]),...(row.exclusive?['notPending']:[])];
  const complete=contracts.families.includes(contract.family)&&text(contract.owner)&&postconditions(contract.expect)&&machineDeclared(contract);
  if(!complete)report('CONTRACT_INCOMPLETE',name,null,contract.journey);
  if(contract.event!==row.event||!same(contract.precondition,guards))report('ROW_GUARD_MISMATCH',name,null,contract.journey);
  if(!same(contract.effect,row.steps))report('EFFECT_MISMATCH',name,null,contract.journey,{declared:contract.effect,observed:row.steps});
  if(contract.failure!==row.failure)report('FAILURE_MISMATCH',name,null,contract.journey,{declared:contract.failure,observed:row.failure});
  if(contract.journey===null)gaps.rowActionsWithoutJourney.push(name);
  else if(!journeys.has(contract.journey))report('JOURNEY_MISMATCH',name,null,null,{declared:contract.journey});
  const builtIn=Object.values(contracts.builtIns).find(entry=>tail(entry.uri)===contract.owner);
  if(!builtIn?.rowActions.includes(name))report('COVERAGE_MISMATCH',name,null,contract.journey,{owner:contract.owner});
 }

 const families=Object.fromEntries(contracts.families.map(family=>[family,
  [...Object.values(contracts.actions),...Object.values(contracts.rowActions)].filter(item=>item.family===family).length]));
 const inventory={uiModel:ui.modelKappa,declaredAfter:contracts.base.after,
  builtIns:ui.builtInPrisms.map(item=>({prism:item.prism,uri:item.uri,
   controls:Object.values(records).filter(record=>record.prism===item.uri).length,
   actions:contracts.builtIns[item.prism]?.actions??[],rowActions:contracts.builtIns[item.prism]?.rowActions??[]})),
  actions:Object.keys(contracts.actions).length,rowActions:Object.keys(contracts.rowActions).length,
  bindings:ui.interactions.length,families,deferred,
  graphicalOnly:Object.keys(contracts.actions).filter(name=>!contracts.actions[name].machine).length};
 return {findings,gaps,inventory};
}

// One row per journey. A journey fails exactly when one of its actions has a finding.
export function journeyVerdicts(ui,findings){
 return ui.userJourneys.map(({id})=>{
  const own=findings.filter(finding=>finding.journey===id);
  return {id,pass:own.length===0,
   detail:own.map(f=>'intent · '+f.action+' · '+f.code+(f.control?' · '+f.control:'')).join('; ')};
 });
}

// The sealed model carries one short digest per action under each built-in that
// owns it. Testnet recomputes the same digest from the listeners it installed.
// `hash` maps canonical text to a BLAKE3 hex string.
export function intentDigests(ui,contracts,hash){
 const short=value=>hash(canonical(value)).slice(0,8);
 return Object.fromEntries(Object.entries(contracts.builtIns).map(([prism,entry])=>[prism,{
  actions:Object.fromEntries(entry.actions.map(name=>[name,
   short({bindings:ui.interactions.filter(item=>item.operation===name),flow:ui.interactionFlows[name]})])),
  rowActions:Object.fromEntries(entry.rowActions.map(name=>[name,short(ui.dynamicControls[name])]))}]));
}

export function checkIntentDigests(ui,contracts,hash){
 const expected=intentDigests(ui,contracts,hash);
 for(const item of ui.builtInPrisms){
  assert.deepEqual(item.intentContract.actions,expected[item.prism].actions,item.prism);
  assert.deepEqual(item.intentContract.rowActions,expected[item.prism].rowActions,item.prism);
 }
 return Object.values(expected).reduce((count,entry)=>count+Object.keys(entry.actions).length+Object.keys(entry.rowActions).length,0);
}

export function verifyIntentContracts(ui,manifest,contracts){
 const {findings,gaps,inventory}=reviewIntentContracts(ui,manifest,contracts);
 assert.deepEqual(findings,[]);
 return {...inventory,gaps};
}

// Compare what a browser read after an operation with the declared postcondition.
export function compareObservation(expect,observed){
 const rejected=[];
 expect.forEach((entry,index)=>{
  const [kind,a,b,c]=entry,got=observed[index];
  let ok=false;
  switch(kind){
   case 'route':case 'focus':case 'chooser':ok=got===a;break;
   case 'text':case 'value':case 'hidden':case 'stored':case 'count':ok=got===b;break;
   case 'textIncludes':case 'valueIncludes':case 'storedIncludes':ok=typeof got==='string'&&got.includes(b);break;
   case 'attribute':ok=got===c;break;
   case 'attributeIncludes':ok=typeof got==='string'&&got.includes(c);break;
   case 'clipboardEqualsText':ok=Boolean(got)&&typeof got.clipboard==='string'&&got.clipboard.length>0&&got.text===b+got.clipboard;break;
  }
  if(!ok)rejected.push(entry);
 });
 return rejected;
}

// Which declared expectations a set of browser checks reads. A reading covers a
// declared entry only when it is of a matching kind and reads the same target, and
// for an attribute the same attribute. The route, the focused control, the opened
// file chooser and the clipboard each have one target in a page, so the kind alone
// decides. Where a declaration names its target by a placeholder such as {control},
// the observation maps that declared target to the target it read in `covers`.
// State, notification, receipt and download entries have no page reading here.
const reads={route:['route'],text:['text'],textIncludes:['text'],count:['text'],value:['value'],valueIncludes:['value'],
 attribute:['attribute'],attributeIncludes:['attribute'],hidden:['hidden'],focus:['focus'],stored:['stored'],storedIncludes:['stored'],
 chooser:['chooser'],clipboardEqualsText:['clipboard','text']};
const single=['route','focus','chooser','clipboard'];
export function readingCovers(reading,entry,covers={}){
 if(!(reads[reading[0]]??[]).includes(entry[0]))return false;
 if(single.includes(entry[0]))return true;
 if(reading[1]!==entry[1]&&covers[entry[1]]!==reading[1])return false;
 return entry[0]!=='attribute'||reading[2]===entry[2];
}
export function intentCoverage(contracts,observations){
 const row=(kind,name,contract)=>{
  const own=observations.filter(item=>(kind==='action'?item.action:item.row)===name);
  const read=entry=>own.some(item=>item.declared.some(reading=>readingCovers(reading,entry,item.covers)));
  return {kind,name,family:contract.family,driven:own.length>0,declared:contract.expect,
   missing:contract.expect.filter(entry=>!read(entry)),
   settleOnlyRefused:own.some(item=>item.settleOnly)?own.every(item=>!item.settleOnly||item.settleOnly.refused):null,
   reason:own.length?null:contracts.notDriven[name]??null};
 };
 return [...Object.entries(contracts.actions).map(([name,contract])=>row('action',name,contract)),
  ...Object.entries(contracts.rowActions).map(([name,contract])=>row('row',name,contract))];
}
