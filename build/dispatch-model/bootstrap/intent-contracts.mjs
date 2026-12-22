// Seal the reviewed intent contracts into the interface model, and let Testnet
// compare each built-in's actions with the listeners and row controls the page
// installed. Applied to the bundle that browser-decisions.mjs returns, so the
// contracts sit beside the browser decision and display models.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boot,sourcePath} from '../tests/runtime.mjs';
import {library,uiPath} from './browser-decisions.mjs';
import {reviewIntentContracts,intentDigests} from '../verifier/intent-contracts.mjs';

const pack=value=>Buffer.from(JSON.stringify(value));
export const readContracts=()=>JSON.parse(readFileSync(new URL('../models/intent-contracts.json',import.meta.url)));

// A journey owns a fault when it owns an installed control of the action. The
// journey that checks intent contracts reports every fault.
const observer=`// Compare each built-in's sealed action digests with what this page installed.
function intentFaults(model){
const short=x=>releaseDigest(UOR_TE.encode(canonJsonStr(x))).slice(7,15),faults=[];
const installed=[...installedInteractions.values()];
for(const app of model.builtInPrisms){
const contract=app.intentContract||{};
for(const [action,want] of Object.entries(contract.actions||{})){
const own=installed.filter(e=>e.binding.operation===action);
if(short({bindings:own.map(e=>e.binding),flow:own.length?own[0].flow:null})===want)continue;
faults.push({action,prism:app.prism,code:own.length?'INTENT_MISMATCH':'INTENT_UNBOUND',
journeys:own.map(e=>model.elementBindings[e.binding.target]).filter(r=>r&&r.prism===app.uri).map(r=>r.journey)});
}
for(const [action,want] of Object.entries(contract.rowActions||{}))
if(!Object.hasOwn(rowControls,action)||short(rowControls[action])!==want)
faults.push({action,prism:app.prism,code:'INTENT_MISMATCH',journeys:[]});
}
return faults;
}
function applyIntentFaults(model,results){
const faults=intentFaults(model);
if(!faults.length)return;
const keepers=model.userJourneys.filter(j=>j.probe&&j.probe.checks.some(c=>c[0]==='allIntents')).map(j=>j.id);
for(const id of new Set([...keepers,...faults.flatMap(f=>f.journeys)])){
let row=results.find(r=>r.id===id);
if(!row)results.push(row={id});
const own=faults.filter(f=>keepers.includes(id)||f.journeys.includes(id));
row.pass=false;
row.detail=[...new Set(own.map(f=>'intent · '+f.action+' · '+f.code))].join('; ');
row.intent=own;
}
}
`;

// `fault` alters the interface model after the digests are sealed. It exists so
// a test can build a candidate whose installed controls contradict a contract.
// `settleOnly` builds a second kind of faulty candidate: the model, the sealed
// digests and every listener stay as they are, and the one action or row action
// the page names in `globalThis.settleOnly` runs none of its steps. Its listener
// still settles without an error, which is what a digest cannot tell apart.
export const settleOnlyFlag={action:name=>'action:'+name,row:name=>'row:'+name};
export async function installIntentContracts(parent,host,fault,settleOnly=false){
 const read=path=>JSON.parse(parent.assets[path].bodyText);
 const source=read(sourcePath),lib=read(library),manifest=read('/mcp-manifest.json');
 const ui=source.models[uiPath],contracts=readContracts();
 assert.deepEqual(reviewIntentContracts(ui,manifest,contracts).findings,[]);
 const digests=intentDigests(ui,contracts,text=>host.blake3Hex(Buffer.from(text)));
 for(const item of ui.builtInPrisms){
  assert.ok(!Object.hasOwn(item.intentContract,'actions')&&!Object.hasOwn(item.intentContract,'rowActions'));
  item.intentContract.actions=digests[item.prism].actions;
  item.intentContract.rowActions=digests[item.prism].rowActions;
 }
 const parts=lib.drivers.controller;
 function change(before,after){
  const matches=parts.filter(part=>typeof part==='string'&&part.includes(before));
  assert.equal(matches.length,1,before);
  assert.equal(matches[0].split(before).length,2,before);
  parts[parts.indexOf(matches[0])]=matches[0].replace(before,()=>after);
 }
 change('async function runInPrismTestnet(){',observer+'async function runInPrismTestnet(){');
 change('report=summarizeJourneys(model,results,run.compilation);',
  'applyIntentFaults(model,results);\nreport=summarizeJourneys(model,results,run.compilation);');
 change('allIntents:apps.every(p=>p.intentContract?.purpose&&p.intentContract?.nonStubGuarantee)',
  'allIntents:apps.every(p=>p.intentContract?.purpose&&p.intentContract?.nonStubGuarantee&&p.intentContract?.actions)');
 fault?.(ui);
 if(settleOnly){
  change('try{await execute(flow.steps)}',"try{if(globalThis.settleOnly!=='action:'+operation)await execute(flow.steps)}");
  change('for(const action of flow.steps){',"for(const action of globalThis.settleOnly==='row:'+port?[]:flow.steps){");
 }
 source.library='blake3:'+host.blake3Hex(pack(lib));
 const {assets}=await host.decodeKernelBundle(parent,null,parent.manifest.sha256,0,new Set(),'fixture');
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const compile=await boot(host,Buffer.from(parent.wasmBase64,'base64'),assets);
 const response=await compile({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!response.isError,response.structuredContent.code);
 assert.equal(response.structuredContent.releaseReady,false);
 const bundle=response.structuredContent.bundle;
 assert.ok(bundle.assets['/manager-app.js'].bodyText.includes('function intentFaults(model){'));
 return bundle;
}
