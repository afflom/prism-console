// Two independent contributors, a disposable publisher directory and real
// slot writes. Neither the private keys nor the signed payloads enter reports.
import {browserTransport} from './installed-browser.mjs';
import assert from 'node:assert/strict';
import {createPublicKey,verify} from 'node:crypto';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';

async function fixtureKey(page,name){
 return page.evaluate(async name=>{
   const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
   const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
   const db=await new Promise((resolve,reject)=>{
     const open=indexedDB.open('uor-identity-custody-v1',1);
     open.onupgradeneeded=()=>open.result.createObjectStore('keys');
     open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
   });
   const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
   keys.add({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
   keys.put([publicKeyRaw],'vault-index');
   keys.put({certificate:{subject:'uor://'+name,publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
   await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
   db.close();return publicKeyRaw;
 },name);
}

export async function slotStudio({bundleBytes,origin,installation,files,engine,gateway,enroll,queue}){
 const transport=browserTransport({origin,installation,gateway});
 const subject=captureSubject(installation);
 assert.equal(subject.imageSha256,sha(bundleBytes));
 const spec=journeySpec(bundleBytes,'J-12-schema-generated-forms');
 const store={writeCanonical:value=>{
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);return {hash,bytes};
 }};
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   assert.equal(engine,'Chromium '+browser.version());
   const inspect=async n=>{
     const ctx=await browser.newContext({serviceWorkers:'block'});
     const rec=createSessionRecorder({bundleBytes,ledger:subject.ledger});
     try{
       const page=await ctx.newPage(),errors=[];
       page.on('pageerror',e=>errors.push(e.message));
       await page.route('**/*',route=>new URL(route.request().url()).origin===origin?transport.route(route):route.abort());
       await rec.attachPage(page,origin);
       await page.goto(origin+'/mcp-manifest.json');
       const name='studio-reviewer-'+n;
       const raw=await fixtureKey(page,name);
       await enroll(name,raw);
       const by=id=>page.locator('#'+id);
       const responseFor=field=>page.waitForResponse(r=>r.url()===origin+'/mcp'&&
         r.request().postDataJSON()?.params?.arguments?.query?.includes(field),{timeout:120000});
       const read=async r=>{
         assert.equal(r.status(),200);
         rec.observeHeaders(new Headers(r.headers()));
         return (await r.json()).result.structuredContent.data;
       };
       const schemaResponse=responseFor('consoleSchema');
       await page.goto(origin+'/#studio');
       const schema=(await read(await schemaResponse)).consoleSchema;
       await page.waitForFunction(name=>document.getElementById('noti-custody-text').textContent.includes(name),name);
       const vocabulary=schema.operationVocabulary.map(o=>o.op).filter(Boolean);
       await by('studio-op-select').selectOption('upsert_concern');
       assert.deepEqual(await by('studio-op-select').locator('option').evaluateAll(items=>items.map(i=>i.value)),vocabulary);
       const summary='Independent Studio submission '+n;
       await by('studio-schema-fields').getByLabel('summary',{exact:true}).fill(summary);
       await by('studio-raw-details').locator('summary').click();
       await by('studio-payload-input').click();
       const operations=JSON.parse(await by('studio-payload-input').inputValue());
       assert.equal(operations[0].payload.summary,summary);
       const evaluation=responseFor('evaluateGraphDelta(');
       await by('studio-eval-btn').click();
       const verdict=(await read(await evaluation)).evaluateGraphDelta;
       assert.equal(verdict.admissible,true);
       assert.equal(verdict.simdVerified,true);
       const submission=responseFor('submitGraphDelta(');
       await by('studio-submit-btn').click();
       const reply=await submission;
       const receipt=(await read(reply)).submitGraphDelta;
       const envelope=reply.request().postDataJSON().params.arguments.variables.d;
       assert.equal(envelope.publicKeyRaw,raw);
       assert.equal(envelope.payloadType,'application/vnd.in-toto+json');
       const payload=Buffer.from(envelope.payloadBase64,'base64');
       const framed=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' '),payload]);
       const key=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:raw},format:'jwk'});
       assert.ok(verify(null,framed,key,Buffer.from(envelope.signatureBase64,'base64')));
       assert.deepEqual(JSON.parse(payload).predicate.operations.slice(0,-1),operations);
       assert.equal(receipt.admitted,true);
       assert.equal(receipt.status,'ready_to_sign');
       assert.match(receipt.candidateUuid,/^[a-f0-9]{80}$/);
       await page.waitForFunction(id=>document.getElementById('studio-output').textContent.includes(id),receipt.candidateUuid);
       await rec.flush();
       assert.deepEqual(errors,[]);
       return {rec,observed:{kernel:verdict.kernelSha256,admissible:verdict.admissible,simd:verdict.simdVerified,
         op:operations[0].op,options:vocabulary.length,signed:true,admitted:receipt.admitted,status:receipt.status},
         id:receipt.candidateUuid,raw};
     }finally{await ctx.close()}
   };
   const first=await inspect(1),second=await inspect(2);
   assert.notEqual(first.raw,second.raw);
   assert.notEqual(first.id,second.id);
   assert.deepEqual(first.observed,second.observed);
   if(queue)await queue({browser,first:first.id,second:second.id,fixtureKey,store,subject});
   console.log('J-12 verified two distinct signed contributions');
   return sealJourneyObservation({store,subject,spec,sessionRec:first.rec,readbackRec:second.rec,observed:first.observed}).row;
 }finally{await browser.close()}
}
