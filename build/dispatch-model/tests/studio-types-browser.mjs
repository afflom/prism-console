// Typed Studio fields in Chromium, by keyboard and pointer, on the bundle that
// tests/studio-types.mjs rebuilt. Local fixture: the page's requests run in the
// generated kernel here, with a disposable key and a simulated ledger.
//   CHROMIUM=<browser executable> node tests/studio-types-browser.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {shortScopes,scopePath,scopePin} from './scope-image.mjs';
import {chromium} from 'playwright';
import {mixedBatch,reviewEdit,reviewStage,reviewStatement,semanticDiff} from '../verifier/studio-types.mjs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';

const here=path=>new URL(path,import.meta.url);
const expanded=process.argv.includes('--expanded');
const full=process.argv.includes('--full-paths');
const guarded=process.argv.includes('--guarded-expanded');
assert.ok([full,guarded,shortScopes,expanded].filter(Boolean).length<=1);
const input=fs.readFileSync(here(guarded?'../build/guarded-expanded.json':full?'../build/studio-paths-native.json':shortScopes?'../'+scopePath:expanded?'../build/runtime-expanded.json':'../build/studio-types-bundle.json'));
if(guarded)assert.equal(createHash('sha256').update(input).digest('hex'),'9d3405e869361a8d82c98dd6180fb48315689da94d64e5c681dde0c3ff7cf803');
if(full)assert.equal(createHash('sha256').update(input).digest('hex'),'daddd6bdceb5de91383c73feb0f909fdce777194e41f024821f8f92ebfdc2dcd');
if(shortScopes)assert.equal(createHash('sha256').update(input).digest('hex'),scopePin);
const bundle=JSON.parse(input);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
const origin='https://prism.uor.foundation',subject='uor://studio-types-browser';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const errors=[],calls=[];
let during=null,envelope=null;
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 page.setDefaultTimeout(15000);
 page.on('pageerror',error=>errors.push(error.message));
 const by=id=>page.locator('#'+id);
 await page.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin!==origin)return route.abort();
  if(u.pathname==='/mcp'||u.pathname==='/graphql'){
   const args=r.postDataJSON()?.params?.arguments,query=args?.query??'';
   const name=(query.match(/(evaluateGraphDelta|prepareGraphDeltaStatement|submitGraphDelta)\(/)||[])[1];
   const reply=await host.runKernelRequest(kernel,null,new Request(origin+u.pathname,{method:r.method(),headers:r.headers(),body:r.postData()}),u);
   const text=await reply.text();
   if(name)calls.push(name);
   if(name==='submitGraphDelta')envelope=args.variables.d;
   if(name&&during?.after===name){const edit=during.edit;during=null;await edit()}
   return route.fulfill({status:reply.status,contentType:'application/json',body:text});
  }
  const asset=decoded.assets.get(u.pathname==='/'?'/index.html':u.pathname);
  if(!asset)return route.fulfill({status:404,body:'{}'});
  return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
 });
 await page.goto(origin+'/#studio');
 // A disposable signer, placed where the page keeps its own key.
 const raw=await page.evaluate(async subject=>{
  const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
  const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
  const db=await new Promise((resolve,reject)=>{const open=indexedDB.open('uor-identity-custody-v1',1);open.onsuccess=()=>resolve(open.result);open.onerror=reject});
  const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
  keys.add({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
  keys.put([publicKeyRaw],'vault-index');
  keys.put({certificate:{subject,publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
  await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
  db.close();return publicKeyRaw;
 },subject);
 kernel.publisherDirectory=fixtureDirectory({subject,publicKey:{raw},role:'contributor'});
 await page.reload();
 await page.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('studio-types-browser'));
 await by('studio-op-select').locator('option').first().waitFor({state:'attached'});

 const sep=JSON.parse(fs.readFileSync(here('../models/studio-types.json'))).fields.separator;
 const seconds='limits'+sep+'window'+sep+'seconds';
 const form=by('studio-schema-fields'),box=by('studio-payload-input'),out=by('studio-output');
 const field=label=>form.getByLabel(full?'payload'+sep+label:label,{exact:true});
 const shown=async()=>JSON.parse(await box.inputValue());
 const keyIn=async(label,text)=>{
  const control=field(label);
  await control.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type(text);
 };
 const original=mixedBatch();
 // The operation list sits under a closed disclosure; open it by pointer.
 await page.locator('#studio-raw-details > summary').click();
 // Load the batch into the operation list, then open Studio again so the form reads it.
 async function load(batch){
  await box.fill(JSON.stringify(batch,null,2));
  await page.goto(origin+'/#home');
  await page.goto(origin+'/#studio');
  await form.getByRole('button',{name:'#2 '+batch[1].op}).click();
  await field(seconds).waitFor();
 }
 if(full||(!expanded&&!shortScopes)){
   const test=structuredClone(original);
   Object.assign(test[1].payload,{emptyObject:{},emptyArray:[]});
   await load(test);
   for(const [label,bad,good] of [['emptyObject','{"count":1e999}','{"count":7}'],
     ['emptyArray','[{"nested":[-1e999]}]','[{"nested":[0.25]}]']]){
     const before=await box.inputValue();
     await field(label).fill(bad);
     await page.waitForFunction(()=>document.getElementById('studio-output').textContent.startsWith('Field type error: Finite numeric value required'));
     assert.equal(await box.inputValue(),before);
     await field(label).fill(good);
     test[1].payload[label]=JSON.parse(good);
     assert.deepEqual(await shown(),test);
   }
 }
 await load(original);
 const labels=await form.locator('input').evaluateAll(items=>items.map(i=>i.getAttribute('aria-label')));
 assert.equal(labels.length,17);
 assert.deepEqual([await field(seconds).getAttribute('type'),await field('sampled').getAttribute('type')],['number','text']);

 // 1. One nested value in the middle operation, by pointer and keyboard.
 await keyIn(seconds,'45');
 const result=await shown();
 const change=reviewEdit(original,result,[1,'payload','limits','window','seconds'],45);
 // A refused entry shows its reason and leaves the list as it was.
 await keyIn('sampled','yes');
 await page.waitForFunction(()=>document.getElementById('studio-output').textContent.startsWith('Field type error: Boolean value required'));
 reviewStage(result,await shown(),'after refused boolean');
 await keyIn('sampled','true');
 await page.waitForFunction(()=>!document.getElementById('studio-output').textContent.startsWith('Field type error:'));
 await keyIn('parent','none');
 await page.waitForFunction(()=>document.getElementById('studio-output').textContent.startsWith('Field type error: This field is null'));
 reviewStage(result,await shown(),'after refused null');
 // Each keystroke is an entry. A refused one keeps the last accepted entry and names it.
 await keyIn(seconds,'46e');
 await page.waitForFunction(()=>document.getElementById('studio-output').textContent==='Field type error: Finite numeric value required. The list keeps 46.');
 const keptSeconds=(await shown())[1].payload.limits.window.seconds;
 assert.equal(keptSeconds,46);
 await keyIn(seconds,'45');
 await page.waitForFunction(()=>!document.getElementById('studio-output').textContent.startsWith('Field type error:'));
 reviewStage(result,await shown(),'after the kept entry was replaced');
 await keyIn('count','9007199254740993');
 await page.waitForFunction(()=>document.getElementById('studio-output').textContent.includes('fits without rounding. The list keeps 900719925474099.'));
 const keptCount=(await shown())[1].payload.count;
 assert.equal(keptCount,900719925474099);
 assert.equal(await field('count').inputValue(),'9007199254740993');
 await keyIn('count','3');
 reviewStage(result,await shown(),'after the count was typed again');

 // Choosing an operation type by keyboard adds one operation and keeps the three.
 await by('studio-op-select').focus();
 await by('studio-op-select').selectOption('archive_resource');
 await form.getByRole('button',{name:'#4 archive_resource'}).waitFor();
 const grown=await shown();
 assert.equal(grown.length,4);
 reviewStage(result,grown.slice(0,3),'after operation select');
 assert.deepEqual(grown[3],{op:'archive_resource',uri:''});
 await load(result);

 // 2. Preview with Enter on the button.
 await by('studio-eval-btn').focus();
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.getElementById('studio-output').textContent.includes('admissible'));
 assert.equal(JSON.parse(await out.textContent()).admissible,true);

 // 3. The server refuses a declared field sent as another type through the raw list.
 const mistyped=structuredClone(result);mistyped[1].payload.count='3';mistyped[1].payload.sampled='true';
 await box.fill(JSON.stringify(mistyped,null,2));
 await by('studio-eval-btn').click();
 await page.waitForFunction(()=>document.getElementById('studio-output').textContent.includes('OPERATION_FIELD_TYPE_FORBIDDEN'));
 const serverVerdict=JSON.parse(await out.textContent());
 assert.equal(serverVerdict.admissible,false);
 assert.deepEqual(serverVerdict.contradictions.map(c=>c.code),['OPERATION_FIELD_TYPE_FORBIDDEN']);
 await load(result);
 await by('studio-eval-btn').click();
 await page.waitForFunction(()=>!document.getElementById('studio-output').textContent.includes('OPERATION_FIELD_TYPE_FORBIDDEN')&&document.getElementById('studio-output').textContent.includes('admissible'));
 assert.equal(JSON.parse(await out.textContent()).admissible,true);

 // An edit after preparation: the prepared statement is not signed.
 const writes=capturedPosts.length;
 const submit=async()=>{
  const before=await out.textContent();
  await by('studio-submit-btn').click();
  await page.waitForFunction(before=>document.getElementById('studio-output').textContent!==before,before,{timeout:60000});
  return out.textContent();
 };
 calls.length=0;
 during={after:'prepareGraphDeltaStatement',edit:()=>field(seconds).fill('60')};
 assert.equal(await submit(),'Graph changed. Review it again.');
 assert.deepEqual([calls.includes('prepareGraphDeltaStatement'),calls.includes('submitGraphDelta'),capturedPosts.length-writes],[true,false,0]);
 const later=await shown();
 assert.deepEqual(semanticDiff(result,later),[{path:[1,'payload','limits','window','seconds'],before:45,after:60}]);

 // With no edit in between, the page signs and submits the list it shows.
 calls.length=0;
 const answer=JSON.parse(await submit());
 assert.ok(answer.candidateUuid,JSON.stringify(answer).slice(0,300));
 assert.equal(capturedPosts.length,writes+1);
 const statement=JSON.parse(Buffer.from(envelope.payloadBase64,'base64'));
 const signal=reviewStatement(later,statement.predicate);
 assert.equal(Buffer.from(capturedPosts.at(-1).spec.content.envelope.payload,'base64').toString(),envelope.payloadBase64);
 assert.deepEqual(errors,[]);
 const report={...(!expanded&&!shortScopes?{bundleSha256:createHash('sha256').update(input).digest('hex'),nestedOverflowsRefused:2}:shortScopes?{bundleSha256:scopePin}:{}),environment:'local fixture in Chromium '+browser.version()+', disposable Ed25519 key, simulated ledger',
  bundleSha256:(await import('node:crypto')).createHash('sha256').update(JSON.stringify(bundle)).digest('hex'),
  fields:labels,diff:[change],
  steps:['click Advanced Raw JSON','fill the operation list','click operation #2','click the field, select all, type 45','type yes into sampled (refused)','type none into parent (refused)',
   'type 46e into the field (refused, 46 kept), type 45','type 9007199254740993 into count (refused, 900719925474099 kept), type 3','Evaluate the raw list with count and sampled as text (server refuses)','choose archive_resource in the select','Enter on Evaluate','click Verify & Submit, field edited after preparation','click Verify & Submit'],
  lastAccepted:{seconds:keptSeconds,count:keptCount},serverTypeRefusal:serverVerdict.contradictions.map(c=>c.code),
  editAfterPreparation:'Graph changed. Review it again.',submittedWhileEdited:0,finalBatchDiff:semanticDiff(result,later),
  signedStatement:{operationsEqualShownList:true,appendedSignal:signal.payload.prism,candidate:answer.candidateUuid},pageErrors:errors.length};
 fs.writeFileSync(here(guarded?'../build/guarded-expanded-studio.json':full?'../build/studio-paths-journey.json':shortScopes?'../build/short-studio.json':expanded?'../build/expanded-studio.json':'../build/studio-types-browser.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
 console.log('typed Studio fields in Chromium: passed');
}finally{await browser.close()}
