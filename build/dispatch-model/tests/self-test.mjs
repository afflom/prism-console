import {selfTestSetupSites} from '../verifier/self-test-setup.mjs';
import {selfTestRefreshSites} from '../verifier/entry-refresh-sites.mjs';
import {selfTestProbeSites} from '../verifier/self-test-probe-sites.mjs';
// The build with the order of a self-test run, the sources that ask the
// application, the intent check, and what the reviews of account setup and the
// custody key kept open in the model, against the build before.
//   node tests/self-test.mjs
// The behavior is compared by tests/browser-probes.mjs, tests/account-setup.mjs
// --flows and tests/identity-exchange-review.mjs --parent.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {sharedInteractionsImage} from '../verifier/proposal-decisions.mjs';
import {compiled as priorProbes} from '../verifier/browser-probes.mjs';
import {compiled as priorSetup} from '../verifier/setup-flows.mjs';
import {signing as priorSigning} from '../verifier/editor-choices.mjs';
import {probes as tested,removed,rewritten,selfTestImage,setup as placed,signing as signed} from '../verifier/self-test.mjs';
import {probeRules,setupRules,signingRules,testFunctions} from '../bootstrap/self-test.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),page='/manager-app.js',edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
const load=(name,digest)=>{const raw=readFileSync('build/'+name+'.json');assert.equal(sha(raw),digest);return JSON.parse(raw)};
const image=load('self-test',selfTestImage),parent=load('shared-interactions',sharedInteractionsImage),source=b=>JSON.parse(b.assets[sourcePath].bodyText);
// The source differs in the three rule sets, their digests in the compiler, and
// the digest of the library.
{
 const want=source(parent),got=source(image),{runtime}=want;
 Object.assign(runtime,{browserProbes:probeRules(runtime.browserProbes),accountSetup:setupRules(runtime.accountSetup),signingJourney:signingRules(runtime.signingJourney)});
 const guards=runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
 for(const [was,now] of [[priorProbes,tested.compiled],[priorSetup,placed.compiled],[priorSigning.compiled,signed.compiled]]){const hits=guards.filter(c=>c.$equal?.[1]===was);assert.equal(hits.length,1);hits[0].$equal[1]=now}
 assert.notEqual(want.library,got.library);want.library=got.library;
 assert.deepEqual(got,want);
}
// Only the listed functions and the rules differ in the console.
assert.ok(image.assets[edge].bodyText===parent.assets[edge].bodyText);
const statement=/^[A-Z]\w+Statement\d+$/,read={ecmaVersion:'latest',sourceType:'module'};
const body=b=>new Map(parse(b.assets[page].bodyText,read).body.map(n=>{const d=n.declaration??n;return [d.id?.name??d.declarations?.[0].id.name??n.type+n.start,b.assets[page].bodyText.slice(n.start,n.end)]}));
const before=body(parent),after=body(image),made=testFunctions(),names=map=>[...map.keys()].filter(name=>!statement.test(name)),loose=map=>[...map].filter(([name])=>statement.test(name)).map(([,text])=>text);
assert.deepEqual([...made.keys()].sort(),['setupValue','setupPlace','probeValue','probeAct',...rewritten].sort());
assert.deepEqual(loose(after),loose(before));
assert.deepEqual(names(before).filter(name=>!after.has(name)).sort(),[...removed].sort());
assert.deepEqual(names(after).filter(name=>before.get(name)!==after.get(name)).sort(),['probes','setup','signing','setupValue','setupPlace','probeValue','probeAct','probeSources','refreshPersonalNamespacePrisms',...rewritten].filter((name,i,all)=>all.indexOf(name)===i).sort());
for(const [name,text] of made)assert.equal(after.get(name).replace(/^export /,''),text,name);
// Each name in the self-test and setup plans is a known flow, act or value.
const {workspaceEditor:editor,signingJourney:signing,accountSetup:setup,browserProbes:probes}=source(image).runtime;
const cases=(...from)=>new Set(from.flatMap(name=>[...after.get(name).matchAll(/case"?'?(\w+)'?"?:/g)].map(([,key])=>key))),acts=cases('deskAct','setupAct','probeAct'),operators=cases('deskValue','setupValue','probeValue');
assert.equal(acts.size,cases('deskAct').size+cases('setupAct').size+cases('probeAct').size);assert.equal(operators.size,cases('deskValue').size+cases('setupValue').size+cases('probeValue').size);
for(const [,name] of after.get('deskValue').matchAll(/if\(\w+===["'](\w+)["']\)/g))operators.add(name);
const used=new Set(),values=x=>{
 if(Array.isArray(x)){assert.ok(operators.has(x[0]),'Unknown value '+x[0]);used.add(x[0]);if(x[0]!=='these')x.slice(1).forEach(values)}
 else if(x&&typeof x==='object')Object.values(x).forEach(values);
};
for(const plan of [editor,signing,setup,probes]){
 const flows=new Set(Object.keys(plan.flows)),writes=new Set(),reached=new Set();
 assert.deepEqual([...flows].filter(name=>acts.has(name)).sort(),plan===editor?['ask','handoff']:[]);
 for(const row of Object.values(plan.flows).flat()){
  const [act,...given]=row.do?[row.do].flat():[];
  if(act){assert.ok(flows.has(act)||acts.has(act),'Unknown act '+act);used.add(act);reached.add(act);given.forEach(values)}
  for(const name of [row.after,row.caught,row.failed,...row.of??[]].filter(Boolean)){assert.ok(flows.has(name),name);reached.add(name)}
  for(const path of [...Object.keys(row.let??{}),...row.as?[row.as]:[]])if(path.includes('.'))writes.add(path);
  for(const x of [row.each,row.at,row.return,...Object.values(row.let??{})])if(x!==undefined)values(x);
  if(Array.isArray(row.check))row.check.slice(1).forEach(values);
 }
 for(const value of [...Object.values(plan===editor?{}:plan.values??{}),...Object.values(plan.callbacks??{})]){values(value);JSON.stringify(value,(k,v)=>{if(/^state\.\w+$/.test(k))writes.add(k);return v})}
 assert.deepEqual([...writes].sort(),[...plan.writes].sort());
 // A port or the page starts each flow of the self-test that no other flow does.
 if(plan===probes){
  const asked=new Set();JSON.stringify(plan.ports,(k,v)=>{if(Array.isArray(v)){const at=v.indexOf('flow');if(at>=0)asked.add(v[at+1])}return v});
  for(const name of asked)assert.ok(flows.has(name),name);
  assert.deepEqual([...flows].filter(name=>!reached.has(name)&&!asked.has(name)),['run']);
 }
}
assert.deepEqual([...acts,...operators].filter(name=>!used.has(name)),[],'Unused act or operator');
// Setup writes only to a place that the model lists.
{
 const run=new Function('requireMatch','journeyText',after.get('setupPlace')+'return setupPlace')((ok,why)=>{if(!ok)throw Error(why)},(text,facts)=>text.replace('{key}',facts.key)),facts={desk:setup,key:'k'};
 assert.deepEqual(setup.stores.map(name=>run(name,facts)),['uor-issuance','active-key-id','vault-issuance:k','uor.activeCustodyPub.v1']);
 for(const name of ['algorithm','uses','other','constructor','__proto__',undefined])assert.throws(()=>run(name,facts),/Unknown place/);
}
// A code is spelled as the round trip through its bytes would spell it.
let codes=0;
{
 const old=(a,b)=>typeof a==='string'&&a.length===Math.ceil(b*4/3)&&Buffer.from(a,'base64url').toString('base64url')===a,letters=setup.codes.letters;
 const now=(a,b,ends)=>typeof a==='string'&&a.length===Math.ceil(b*4/3)&&[...a].every(x=>letters.includes(x))&&setup.codes[ends].includes(String(a).slice(-1));
 for(const [size,ends] of [[32,'keyEnds'],[64,'signatureEnds']]){
  const good=()=>randomBytes(size).toString('base64url');
  for(let n=0;n<4000;n++){
   const x=good(),i=n*7%x.length;
   for(const y of [x,x.slice(1),x+'A',x.slice(0,-1)+letters[n%64],x.slice(0,i)+'+/= .é%'[n%7]+x.slice(i+1)]){assert.equal(now(y,size,ends),old(y,size),y);codes++}
  }
  for(const y of [undefined,null,'',5,[],{}])assert.equal(now(y,size,ends),old(y,size));
 }
 assert.deepEqual(setup.rules.coded,['is spelled true','is ended true']);
}
// A key that can't be derived counts as what the model says.
for(const [build,noKey] of [[parent,null],[image,null],[image,'none']]){
 const text=body(build).get('refreshPersonalNamespacePrisms').replace(/^export /,''),asked=[],rules=structuredClone(source(build).runtime.signingJourney);if(noKey)rules.personal.noKey=noKey;
 const list={replaceChildren(){}},facts={signing:rules,browse:source(build).runtime.browsing,el:()=>list,journeyStatus:()=>()=>{},drawerRequest:{enter:()=>1},journeyIs:()=>true,state:{custody:{}},browseSigner:()=>null,journeyOwner:()=>'uor://ann',sameRecord:()=>true,draftOptions:key=>({key}),mergePersonalPrisms:()=>{},deriveDraftKey:()=>Promise.reject(Error('locked')),journeyAsk:async(...x)=>{asked.push(x);return {}}};
 await new Function(...Object.keys(facts),text+'return refreshPersonalNamespacePrisms')(...Object.values(facts))();
 assert.deepEqual(asked,[[rules.personal.request,{ns:'uor://ann',dk:noKey},{key:noKey}]]);
}
// Reviews stay where the callback and its function's name are unchanged. The
// others belong to the listed functions.
const all=b=>runtimeReview(b).callbacks.modules.flatMap(m=>m.rows.map(row=>[m.path,row])),reviews=b=>all(b).flatMap(([path,row])=>row.callbacks.filter(c=>c.reviewed).map(c=>[path,row.entry,c.name,c.sha256,c.reviewed.category,c.reviewed.owner].join(' ')));
const open=b=>runtimeReview(b).decisions.counts.modelTargetCallbacks,now=reviews(image),old=reviews(parent),lost=old.filter(line=>!now.includes(line));
const reviewed=[...selfTestRefreshSites,...selfTestSetupSites,...selfTestProbeSites].flatMap(([entry,name,pin,category,owners])=>
 owners.map(owner=>[page,entry,name,pin,category,owner].join(' ')));
assert.deepEqual(now.filter(line=>!old.includes(line)).sort(),reviewed.filter(line=>!old.includes(line)).sort());
assert.deepEqual([...new Set(lost.map(line=>line.split(' ').at(-1)))].filter(owner=>![...removed,...rewritten,'refreshPersonalNamespacePrisms'].includes(owner)),[]);
// A changed function is refused, also when library and console agree.
const text=image.assets[page].bodyText;let refused=0;
for(const name of made.keys()){
 const n=parse(text,read).body.map(n=>n.declaration??n).find(n=>n.id?.name===name),head=text.slice(n.start,n.body.start+1),lib=JSON.parse(image.assets[library].bodyText),i=lib.drivers.controller.findIndex(p=>typeof p==='string'&&p.includes(head));
 assert.ok(i>=0,name);lib.drivers.controller[i]=lib.drivers.controller[i].replace(head,()=>head+'void 7;');
 assert.throws(()=>runtimeReview({...image,assets:{...image.assets,[page]:{...image.assets[page],bodyText:text.replace(head,()=>head+'void 7;')},[library]:{...image.assets[library],bodyText:JSON.stringify(lib)}}}),undefined,name);refused++;
}
// The compiler refuses other rules, on both engines.
const host=await loadHost(image.assets[edge].bodyText),{assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture'),refusals=[];
for(const portable of [false,true])for(const change of [
 r=>{r.signingJourney.personal.noKey='x'},r=>r.accountSetup.stores.push('algorithm'),r=>r.browserProbes.flows.intents.pop(),r=>{r.accountSetup.codes.letters+='+'},r=>r.browserProbes.writes.push('state.sessionId'),r=>{r.browserProbes.ports.build[2]='source'}
].slice(0,portable?3:6)){
 const other=source(image);change(other.runtime);
 const r=await (await boot(host,wasmBytes,new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(other))}),portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.equal(r.structuredContent.code,'BAD_CONTROLLER_PROJECTION');refusals.push(r.structuredContent.code);
}
console.log(JSON.stringify({gone:removed.length,changed:made.size,flows:Object.keys(probes.flows).length,acts:acts.size,operators:operators.size,codes,reviewsKept:now.length,reviewsBefore:old.length,alteredFunctionsRefused:refused,otherRulesRefused:refusals.length,openBefore:open(parent),openNow:open(image)}));
