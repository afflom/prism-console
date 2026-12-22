import {inspectQueue} from "./queue.mjs";
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {previewFixture} from './preview.mjs';
import {createHash,createPublicKey,verify} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)('playwright');
const proposalReview=process.argv.includes('--proposal-review');
const path=process.argv.includes("--collaborative-scm")?"build/collaborative-scm.json":proposalReview?'build/proposal-review-seed.json':'build/bundle.json';
const doc=JSON.parse(fs.readFileSync(path,'utf8'));
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'test');
const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM});
try {
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1400,height:900}});
 const errors=[],events=[];
 const preview=previewFixture();
 const signing=[];let queue,changeFilter=false;
 let schema,evaluated,prepared,proposal,witness,corrupt=false,envelope;
 page.setDefaultTimeout(14000);

 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))});
 await page.route('**/*',async route=>{
  const request=route.request();const url=new URL(request.url());
  if(url.origin!=='https://prism.uor.foundation')return route.abort();
  if(!['GET','HEAD'].includes(request.method())||(doc.manifest.previewParam&&url.searchParams.has(doc.manifest.previewParam))||doc.manifest.dynamicPaths.includes(url.pathname)||doc.manifest.dynamicPrefixes.some(p=>url.pathname.startsWith(p))){
   
   const req=new Request(url,{method:request.method(),body:request.postData()??undefined,headers:request.headers()});
   try{
    if(url.pathname==='/mcp'&&request.method()==='POST'){
      const params=request.postDataJSON().params;
      const q=params?.arguments?.query||'';
      const guard=preview.before(params);
      if(guard){
        signing.push('attempt');
        return route.fulfill({status:403,body:'{}'});
      }
      if(changeFilter&&q.includes('releaseProposals')){
        changeFilter=false;
        await page.locator('#scm-search').evaluate(input=>input.value='no matching release');
      }
    }
    const result=await host.runKernelRequest(kernel,null,req,url);
    let body=await result.text();
    if(url.pathname==='/mcp'&&request.method()==='POST'){
      const {name,arguments:args}=request.postDataJSON().params||{};
      const r=JSON.parse(body).result?.structuredContent;
      const q=args?.query||'';
      preview.after(q,r,JSON.parse(body).error);
      if(r?.data?.releaseProposals)queue=r.data.releaseProposals;
      if(q.includes('releaseSigningPayloads('))signing.push(args.variables.p);
      if(q.includes('consoleSchema'))schema=r?.data?.consoleSchema;
      if(q.includes('evaluateGraphDelta(')){evaluated=r?.data?.evaluateGraphDelta;events.push('evaluate')}
      if(name==='prism_verify_testnet'){
        witness=r;events.push('verify');
        if(corrupt==='inventory'){
          // Alter the definition and recompute the reported digest without changing the counts.
          const wrapper=JSON.parse(body),t=wrapper.result.structuredContent;
          t.plantedDefectInventory[0].caseKappa=t.plantedDefectInventory[1].caseKappa;
          const canonical=JSON.stringify(t.plantedDefectInventory,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?
            Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
          t.batteryRevision='blake3:'+host.blake3Hex(Buffer.from(canonical));
          t.cloudEvent.data.batteryRevision=t.batteryRevision;
          t.cloudEvent.id='uor-testnet-'+t.specVersion+'-'+t.batteryRevision.slice(7,23);
          wrapper.result.content=[{type:'text',text:JSON.stringify(t)}];
          body=JSON.stringify(wrapper);
        }
      }
      if(q.includes('prepareGraphDeltaStatement(')){
        const pg=r?.data?.prepareGraphDeltaStatement;
        events.push('prepare');
        if(pg){
          prepared=JSON.parse(Buffer.from(pg.payloadBase64,'base64')).predicate;
          if(corrupt==='pae')body=body.replaceAll(pg.paeBase64,'AAAA');
          if(corrupt==='edit')await page.locator('#studio-schema-fields').getByLabel('summary',{exact:true}).fill('Different operation');
        }
      }
      if(q.includes('submitGraphDelta(')){events.push('submit');envelope=args.variables.d;proposal=r?.data?.submitGraphDelta?.candidateUuid}
    }
    if(url.searchParams.has('candidate'))return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body});
    return route.fulfill({status:result.status,contentType:result.headers.get('content-type')||'application/json',body});
   }catch(e){console.log('transport failure',e.message.slice(0,90));return route.fulfill({status:503,body:'{}'})}
  }
  const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
  if(!asset)return route.fulfill({status:404,body:'{}'});
  return route.fulfill({status:200,contentType:asset.contentType,body:Buffer.from(asset.body)});
 });
 await page.goto('https://prism.uor.foundation/#studio');

 const raw=await page.evaluate(async()=>{
   const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
   const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
   const db=await new Promise((resolve,reject)=>{const open=indexedDB.open('uor-identity-custody-v1',1);open.onsuccess=()=>resolve(open.result);open.onerror=reject});
   const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
   keys.add({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
   keys.put([publicKeyRaw],'vault-index');
   keys.put({certificate:{subject:'uor://studio-reviewer',publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
   await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
   db.close();return publicKeyRaw;
 });
 kernel.publisherDirectory=fixtureDirectory({subject:'uor://studio-reviewer',publicKey:{raw},role:'contributor'});
 await page.reload();
 const by=id=>page.locator('#'+id);
 await page.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('studio-reviewer'));
 await by('studio-op-select').selectOption('upsert_concern');
 const summary='Independent studio submission';
 await by('studio-schema-fields').getByLabel('summary',{exact:true}).fill(summary);
 const operations=JSON.parse(await by('studio-payload-input').inputValue());
 assert.equal(operations[0].payload.summary,summary);
 const before=capturedPosts.length;
 await by('studio-eval-btn').click();
 await page.waitForFunction(()=>document.getElementById('studio-output').textContent.includes('admissible'));
 assert.deepEqual(schema.operationVocabulary.filter(o=>typeof o==='string'),['prepareKernelHead','prepareReleaseDelta']);
 const vocabulary=schema.operationVocabulary.map(o=>o.op).filter(Boolean);
 const options=await by('studio-op-select').locator('option').evaluateAll(items=>items.map(i=>i.value));
 assert.deepEqual(options,vocabulary);
 assert.equal(evaluated.admissible,true);
 assert.equal(capturedPosts.length,before);
 const run=async()=>{
  const prev=await by('studio-output').textContent();
  await by('studio-submit-btn').click();
  await page.waitForFunction(prev=>document.getElementById('studio-output').textContent!==prev,prev);
  return by('studio-output').textContent();
 };
 const refusals=[];
 for(const scenario of ['inventory','pae','edit']){
   corrupt=scenario;
   const problem=await run();
   assert.match(problem,scenario==='inventory'?/Testnet rejected/:scenario==='pae'?/^(Statement signing bytes changed|Prepared statement or signing bytes changed)/:/Graph changed/);
   assert.equal(capturedPosts.length,before);
   assert.equal(envelope,undefined);
   refusals.push(problem);
 }
 corrupt=false;
 await by('studio-schema-fields').getByLabel('summary',{exact:true}).fill(summary);
 const receipt=JSON.parse(await run());
 assert.equal(receipt.candidateUuid,proposal);
 assert.match(proposal,/^[a-f0-9]{80}$/);
 assert.equal(capturedPosts.length,before+1);
 assert.equal(receipt.admitted,true);
 assert.equal(receipt.status,'ready_to_sign');
 assert.equal(envelope.publicKeyRaw,raw);
 const key=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:raw},format:'jwk'});
 const payload=Buffer.from(envelope.payloadBase64,'base64');
 const framed=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' '),payload]);
 assert.ok(verify(null,framed,key,Buffer.from(envelope.signatureBase64,'base64')));
 assert.deepEqual(JSON.parse(payload).predicate,prepared);
 assert.deepEqual(prepared.operations.slice(0,-1),operations);
 assert.equal(prepared.operations.at(-1).payload.operationsKappa,witness.operationsKappa);
 assert.deepEqual(errors,[]);
 const report={
   id:'J-12-schema-generated-forms',scope:'Isolated Chromium, disposable contributor, simulated ledger',
   bundleSha256:createHash('sha256').update(fs.readFileSync(path)).digest('hex'),
   steps:['studio-op-select','studio-payload-input','studio-eval-btn','studio-submit-btn'],
   vocabulary,events,refusals,operations,admissible:evaluated.admissible,expectedRevision:prepared.expectedRevision,
   testnet:prepared.operations.at(-1),signature:'Ed25519',proposal,posts:capturedPosts.length-before,status:receipt.status
 };
 fs.writeFileSync(proposalReview?'build/proposal-review-studio.json':'build/studio-report.json',JSON.stringify(report,null,2)+'\n');
 const queueReport=await inspectQueue({page,doc,kernel,run,first:proposal,current:()=>queue,signing,change:()=>{changeFilter=true},bundleSha256:report.bundleSha256});
 fs.writeFileSync(proposalReview?'build/proposal-review-queue.json':'build/queue-report.json',JSON.stringify(queueReport,null,2));
 await preview.test({page,current:()=>queue,first:report.proposal,bundleSha256:report.bundleSha256,reportPath:proposalReview?'build/proposal-review-preview.json':undefined});
 assert.deepEqual(errors,[]);
 console.log('Studio evaluated a contributor change, refused a substituted Testnet case and two altered requests and submitted one signed fixture proposal.');
}finally{await browser.close()}
