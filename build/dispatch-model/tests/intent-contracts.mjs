// Intent contracts for every built-in action, checked against a candidate built here.
//   node tests/intent-contracts.mjs --static   build the candidate, check declarations and planted faults
//   node tests/intent-contracts.mjs [--write]  also build two faulty candidates, drive the real controls
//                                              in Chromium and run Testnet on all three
// Local fixture only: requests to the Prism origin are answered by the local kernel.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost,boot,fixtureDirectory} from './runtime.mjs';
import {installBrowserDecisions,uiPath} from '../bootstrap/browser-decisions.mjs';
import {installIntentContracts,readContracts} from '../bootstrap/intent-contracts.mjs';
import {reviewIntentContracts,journeyVerdicts,checkIntentDigests,compareObservation} from '../verifier/intent-contracts.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
const raw=fs.readFileSync('build/handoff-files-seed.json');
assert.equal(sha(raw),'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const seed=JSON.parse(raw);
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
const hash=text=>host.blake3Hex(Buffer.from(text));
const contracts=readContracts();
const base=await installBrowserDecisions(seed,host);
const candidate=await installIntentContracts(base,host);
fs.writeFileSync('build/intent-contracts-candidate.json',JSON.stringify(candidate));
const model=bundle=>JSON.parse(bundle.assets[uiPath].bodyText);
const ui=model(candidate);
const manifest=JSON.parse(candidate.assets['/mcp-manifest.json'].bodyText);
const review=(subject,declared=contracts)=>reviewIntentContracts(subject,manifest,declared);
const failing=findings=>journeyVerdicts(ui,findings).filter(row=>!row.pass);
const summary=findings=>findings.map(f=>[f.code,f.action,f.control,f.journey]);

// 1. Every action of every built-in has a complete contract bound to its controls,
//    and the candidate carries one digest per action under the built-in that owns it.
const clean=review(ui);
assert.deepEqual(clean.findings,[]);
assert.deepEqual(failing(clean.findings),[]);
assert.equal(clean.inventory.builtIns.length,ui.builtInPrisms.length);
for(const item of clean.inventory.builtIns)assert.ok(item.actions.length+item.rowActions.length>0,item.prism);
assert.equal(clean.inventory.actions+contracts.deferred.actions.length,Object.keys(ui.interactionFlows).length);
assert.equal(clean.inventory.rowActions+contracts.deferred.rowActions.length,Object.keys(ui.dynamicControls).length);
const sealed=checkIntentDigests(ui,contracts,hash);

// 2. A removed binding is reported by the journey that owns that control, naming the action.
const control='set-theme-dark',owner=ui.elementBindings[control].journey;
const faults={
 removedBinding:subject=>{subject.interactions=subject.interactions.filter(item=>item.target!==control)},
 substitutedEffect:subject=>{
  assert.equal(subject.interactionFlows.theme.steps[0].service,'preferences.theme');
  subject.interactionFlows.theme.steps[0].service='preferences.font';
 }
};
const removed=structuredClone(ui);faults.removedBinding(removed);
const missing=review(removed).findings;
assert.deepEqual(summary(missing),[['BINDING_MISSING','theme',control+'.click',owner]]);
assert.deepEqual(failing(missing),[{id:owner,pass:false,detail:'intent · theme · BINDING_MISSING · '+control+'.click'}]);

// 3. A substituted effect is reported by every journey that owns a control of that action, and by no other.
const substituted=structuredClone(ui);faults.substitutedEffect(substituted);
const wrong=review(substituted).findings;
const themeJourneys=[...new Set(ui.interactions.filter(item=>item.operation==='theme').map(item=>ui.elementBindings[item.target].journey))].sort();
assert.deepEqual(summary(wrong),themeJourneys.map(id=>['EFFECT_MISMATCH','theme',null,id]));
assert.deepEqual(wrong[0].detail,{declared:['invoke:preferences.theme'],observed:['invoke:preferences.font']});
assert.deepEqual(failing(wrong).map(row=>[row.id,row.detail]),themeJourneys.map(id=>[id,'intent · theme · EFFECT_MISMATCH']));

// 4. One passing and one deliberately failing declaration for each contract family.
const families=[];
for(const family of contracts.families){
 const [name]=Object.entries(contracts.actions).find(([,contract])=>contract.family===family);
 const altered=structuredClone(contracts);
 altered.actions[name].effect=[...altered.actions[name].effect,'notify'];
 const found=review(ui,altered).findings;
 assert.ok(found.length>0,family);
 assert.ok(found.every(f=>f.code==='EFFECT_MISMATCH'&&f.action===name),family);
 families.push({family,action:name,passing:!clean.findings.some(f=>f.action===name),failing:found.map(f=>f.journey)});
}

// 5. A missing contract, a dropped registry listing and an incomplete contract are each refused.
for(const [prism,name] of [['prism-user','checkInterop'],['prism-compiler','build'],['prism-testnet','testnet']]){
 const absent=structuredClone(contracts);delete absent.actions[name];
 assert.ok(review(ui,absent).findings.some(f=>f.code==='CONTRACT_MISSING'&&f.action===name),name);
 const unlisted=structuredClone(contracts);
 unlisted.builtIns[prism].actions=unlisted.builtIns[prism].actions.filter(item=>item!==name);
 assert.ok(review(ui,unlisted).findings.some(f=>f.code==='COVERAGE_MISMATCH'&&f.action===name),prism);
 for(const field of ['input','precondition','effect','expect','failure','graphical','machine']){
  const partial=structuredClone(contracts);delete partial.actions[name][field];
  assert.ok(review(ui,partial).findings.some(f=>f.code==='CONTRACT_INCOMPLETE'&&f.action===name),name+' '+field);
 }
}

// Every browser observation must name a declared control of its action.
for(const item of contracts.observations){
 const contract=contracts.actions[item.action];
 assert.ok(contract,item.action);
 assert.ok(contract.graphical.some(entry=>entry.startsWith(item.control+'.')),item.control);
 assert.ok(item.expect.every(entry=>contracts.observationChecks.includes(entry[0])),item.action);
}
const report={environment:'local fixture',node:process.version,seedSha256:sha(raw),
 candidate:{sha256:sha(JSON.stringify(candidate)),bytes:Buffer.byteLength(JSON.stringify(candidate)),uiModel:ui.modelKappa,sealedDigests:sealed},
 inventory:clean.inventory,gaps:clean.gaps,families,
 plantedFaults:{removedBinding:summary(missing),substitutedEffect:summary(wrong)}};
const write=()=>{
 fs.writeFileSync('build/intent-contracts.json',JSON.stringify(report,null,2)+'\n');
 if(process.argv.includes('--write'))fs.writeFileSync('../../docs/evidence/intent-contracts.json',JSON.stringify(report,null,2)+'\n');
};
if(process.argv.includes('--static')){
 write();
 console.log('Intent contracts cover '+clean.inventory.actions+' actions and '+clean.inventory.rowActions+' row actions on '+
  clean.inventory.bindings+' bindings; '+sealed+' digests sealed. A removed binding and a substituted effect were each attributed to the owning journey.');
 process.exit(0);
}

// 6. Machine control: the compile operation behind the build action, once accepted and once refused.
const decode=bundle=>host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
{
 const decoded=await decode(candidate);
 const compile=await boot(host,decoded.wasmBytes,decoded.assets);
 const current={action:'rebuild_workspace',context:{view:'bundle',expectedSource:candidate.manifest.sourceBlake3,
  edits:[{op:'submitForm',control:'setRoute/home-open-explorer-btn',value:{text:'testnet',selected:[],path:[],state:''}}]}};
 const accepted=await compile(current);
 const stale=await compile({...current,context:{...current.context,expectedSource:seed.manifest.sourceBlake3}});
 report.machine=[{action:'build',control:'prism_compile',
  passing:{generated:accepted.structuredContent?.generated===true,isError:Boolean(accepted.isError)},
  failing:{isError:Boolean(stale.isError),code:stale.structuredContent?.code??null}}];
 if(accepted.isError)report.machine[0].passing.code=accepted.structuredContent?.code??null;
}

// 7. Two faulty candidates: the sealed contracts stay, the installed controls contradict them.
const faulty={};
for(const [name,fault] of Object.entries(faults)){
 faulty[name]=await installIntentContracts(base,host,fault);
 globalThis.gc?.();
}

// 8. Drive the real controls and compare what the page shows with the declared postcondition.
const {chromium}=await import('playwright');
const {previewPolicy}=await import('./browser-draft.mjs');
await import('./fixtures.mjs');
const origin='https://prism.uor.foundation';
const read=expect=>Promise.all(expect.map(([kind,a,b])=>{
 const node=a==='@root'?document.documentElement:a==='@body'?document.body:document.getElementById(a);
 switch(kind){
  case 'route':return location.hash.slice(1);
  case 'text':case 'textIncludes':return node?node.textContent:null;
  case 'value':return node?node.value:null;
  case 'attribute':return node?node.getAttribute(b):null;
  case 'hidden':return node?node.hidden:null;
  case 'focus':return document.activeElement?document.activeElement.id:null;
  case 'stored':return localStorage.getItem(a);
  case 'clipboardEqualsText':return navigator.clipboard.readText().then(clipboard=>({clipboard,text:node?node.textContent:null}));
  default:return null;
 }
}));
// The same reading must be refused when the declaration states a different outcome.
const falsify=expect=>expect.map(([kind,a,b,c])=>kind==='route'||kind==='focus'?[kind,a+'-other']:
 kind==='hidden'?[kind,a,!b]:kind==='attribute'?[kind,a,b,c+'-other']:[kind,a,b+'-other']);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
async function open(decoded,permissions=[]){
 const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
 const context=await browser.newContext({serviceWorkers:'block',permissions});
 const page=await context.newPage();
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname==='/mcp'||url.pathname==='/graphql'){
   const forwarded=new Request(url,{method:request.method(),body:request.postData(),headers:request.headers()});
   const reply=await host.runKernelRequest(kernel,null,forwarded,url);
   return route.fulfill({status:reply.status,contentType:'application/json',body:await reply.text()});
  }
  const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
  if(!asset)return route.fulfill({status:404,body:'{}'});
  return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
 });
 page.setDefaultTimeout(10000);
 return {context,page,errors,kernel};
}
async function testnet(bundle){
 const {context,page,errors}=await open(await decode(bundle));
 await page.goto(origin+'/#testnet');
 await page.locator('#testnet-run-btn').click();
 await page.waitForFunction(()=>document.getElementById('testnet-output')?.textContent.includes('uor.testnet.attestation'),null,{timeout:180000});
 const suite=JSON.parse(await page.locator('#testnet-output').textContent());
 await context.close();
 assert.deepEqual(errors,[]);
 return suite;
}
const observations=[],runs={};
try{
 report.browser=browser.version();
 const decoded=await decode(candidate);
 for(const item of contracts.observations){
  const {context,page,errors,kernel}=await open(decoded,item.clipboard==='granted'?['clipboard-read','clipboard-write']:[]);
  let observed=[],rejected=item.expect,refused=false;
  try{
  if(item.identity==='maintainer')await previewPolicy(page,kernel,true);
  await page.goto(origin+'/#'+item.at);
  if(item.after)await page.locator('#'+item.after).click();
  const target=page.locator('#'+item.control);
  if(item.input==='pointer')await target.click({timeout:item.wait??10000});
  else if(item.input==='keyboard'){await target.focus();await page.keyboard.press('Enter')}
  else if(item.input==='select')await target.selectOption(item.value);
  else if(item.input==='type'){await target.focus();await page.keyboard.type(item.value)}
  else assert.fail('Unknown input '+item.input);
  const deadline=Date.now()+(item.wait??5000);
  do{
   observed=await page.evaluate(read,item.expect);
   rejected=compareObservation(item.expect,observed);
   if(rejected.length)await page.waitForTimeout(100);
  }while(rejected.length&&Date.now()<deadline);
  refused=compareObservation(falsify(item.expect),observed).length>0;
  }catch(error){errors.push('driver: '+error.message.split('\n')[0])}
  const clip=value=>typeof value==='string'&&value.length>160?value.slice(0,160)+'…':value;
  observations.push({action:item.action,family:contracts.actions[item.action].family,control:item.control,input:item.input,
   declared:item.expect,observed:observed.map(clip),pass:rejected.length===0,wrongDeclarationRefused:refused,pageErrors:errors});
  await context.close();
 }
 for(const [name,bundle] of Object.entries({candidate,...faulty}))
  runs[name]=await testnet(bundle).catch(error=>({error:error.message.split('\n')[0],results:[]}));
}finally{await browser.close()}

const observedFamilies=[...new Set(observations.map(row=>row.family))];
report.observations=observations;
report.familiesNotObserved=contracts.families.filter(family=>!observedFamilies.includes(family));
report.actionsNotObserved=Object.keys(contracts.actions).filter(name=>!observations.some(row=>row.action===name));

// 9. Testnet on the candidate reports no intent fault. On each faulty candidate the journey
//    that owns the altered control, and the journey that checks intent contracts, fail and
//    name the action. Every other journey keeps its verdict.
const keeper=ui.userJourneys.filter(j=>j.probe?.checks.some(check=>check[0]==='allIntents')).map(j=>j.id);
assert.equal(keeper.length,1);
const verdicts=suite=>Object.fromEntries(suite.results.map(row=>[row.id,row.pass]));
const intentRows=suite=>suite.results.filter(row=>row.intent).map(row=>({id:row.id,pass:row.pass,detail:row.detail}));
report.testnet={};
for(const [name,suite] of Object.entries(runs)){
 report.testnet[name]={sha256:sha(JSON.stringify(name==='candidate'?candidate:faulty[name])),passed:suite.passed,total:suite.total,
  executed:suite.results.length,error:suite.error,intentRows:intentRows(suite),
  nodeVerifier:name==='candidate'?[]:summary(review(model(faulty[name])).findings)};
}
report.testnet.candidate.keeper=runs.candidate.results.find(row=>row.id===keeper[0]);
write();
for(const row of observations){
 assert.ok(row.pass,row.action+' declared '+JSON.stringify(row.declared)+' observed '+JSON.stringify(row.observed));
 assert.ok(row.wrongDeclarationRefused,row.action);
 assert.deepEqual(row.pageErrors,[],row.action);
}
assert.ok(report.machine[0].passing.generated&&!report.machine[0].passing.isError);
assert.ok(report.machine[0].failing.isError,'A stale source revision must be refused');
assert.deepEqual(intentRows(runs.candidate),[]);
assert.equal(report.testnet.candidate.keeper?.pass,true,'The intent journey must pass on the candidate');
const baseline=verdicts(runs.candidate);
for(const name of Object.keys(faulty)){
 const rows=intentRows(runs[name]),ids=rows.map(row=>row.id);
 assert.ok(ids.includes(owner),name+' owner');
 assert.ok(ids.includes(keeper[0]),name+' keeper');
 for(const row of rows){
  assert.equal(row.pass,false);
  assert.equal(row.detail,'intent · theme · INTENT_MISMATCH',name);
  assert.ok(themeJourneys.includes(row.id)||row.id===keeper[0],name+' '+row.id);
 }
 for(const [id,pass] of Object.entries(verdicts(runs[name])))if(!ids.includes(id))assert.equal(pass,baseline[id],name+' '+id);
}
assert.deepEqual(report.testnet.removedBinding.nodeVerifier,summary(missing));
assert.deepEqual(report.testnet.substitutedEffect.nodeVerifier,summary(wrong));
assert.deepEqual(report.familiesNotObserved,[]);
console.log(observations.length+' operations matched their declared postconditions. Testnet named the theme action on both faulty candidates through '+
 [...new Set(Object.keys(faulty).flatMap(name=>intentRows(runs[name]).map(row=>row.id)))].join(', ')+'.');
