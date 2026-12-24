// Intercepted, isolated I/O. Exercise the recorder with a real Chromium page.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {chatgptClient,deriveJ28Facts} from '../verifier/j28-handoff.mjs';
import {assertRedacted,createSessionRecorder,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';
import {browserSteps} from '../verifier/browser-steps.mjs';
import {providerSelection} from '../verifier/combined-origin.mjs';
const args=process.argv.slice(2);
assert.ok(!args.length||args.length===2&&args[0]==='--candidate');
const review=providerSelection(args);
const bundleBytes=readFileSync(review?.projectionPath??'build/handoff-files-child.json'),bundle=JSON.parse(bundleBytes);
if(review)assert.equal(sha(bundleBytes),review.projected);
const graph=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).userJourneys;
const map=browserSteps(bundle,graph);
const ledger={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:sha('installation'),ledgerSha256:sha('ledger')};
const rec=createSessionRecorder({ledger,bundleBytes});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const origin='https://capture.test';
try{
 const page=await browser.newPage();
 await rec.attachPage(page,origin);
 await page.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname;
   const body=path==='/'?'<a href="#scm" id="skip-to-main">Skip</a><nav id="personal-subnav">View</nav><div hidden id="acct-vault-list">Hidden</div>':
     bundle.assets[path]?.bodyText??JSON.stringify({result:{structuredContent:{}}});
   return route.fulfill({body,contentType:path==='/'?'text/html':'application/json',headers:{'x-prism-ledger':ledger.ledgerSha256}});
 });
 await page.goto(origin);
 await page.locator('#skip-to-main').click();
 await rec.observeView(page,origin,'#scm');
 await rec.observeView(page,origin,'personal-subnav');
 await assert.rejects(rec.observeView(page,origin,'acct-vault-list'));
 await assert.rejects(rec.observeView(page,origin,'#account'));
 await page.evaluate(async()=>{
   for(const path of ['/artifacts/uorc-rule-table-v1.json','/.well-known/oauth-authorization-server','/oauth/client-metadata.json'])
     await (await fetch(path)).text();
   await (await fetch('/mcp',{method:'POST',body:JSON.stringify({method:'tools/call',params:{name:'prism_compile'}})})).text();
 });
 await rec.flush();
 for(const key of ['skip-to-main','#scm','personal-subnav','uorc-rule-table-v1','/.well-known/oauth-authorization-server','/oauth/client-metadata.json','/mcp#prism_compile']){
   const ev=rec.evidenceForStep(key);
   for(const [field,value] of Object.entries(map.get(key)))assert.equal(ev?.[field],value,key+' '+field);
 }
 assert.equal(rec.evidenceForStep('/mcp#prism_verify_testnet'),null);
 assert.equal(rec.responsesOffLedger,0);
 const ui=createSessionRecorder({ledger,bundleBytes,captureBodies:false});
 const diagnostic=await browser.newPage();
 await ui.attachPage(diagnostic,origin);
 await diagnostic.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname;
   return route.fulfill({contentType:'text/html',body:'<button id="testnet-run-btn">Run</button>',
     headers:{'x-prism-ledger':path==='/mcp'?sha('different'):ledger.ledgerSha256}});
 });
 await diagnostic.goto(origin);
 await diagnostic.locator('button').click();
 await diagnostic.evaluate(()=>fetch('/mcp',{method:'POST',body:JSON.stringify({params:{name:'prism_compile'}})}).then(r=>r.text()));
 await ui.flush();
 assert.equal(ui.evidenceForStep('testnet-run-btn').event,'click');
 assert.equal(ui.evidenceForStep('/mcp#prism_compile'),null);
 assert.equal(ui.responsesOffLedger,1);
 assert.ok(ui.ledgerError);
 const candidateUuid='b'.repeat(80),candidateRevision='c'.repeat(64);
 const previewPage=await browser.newPage();
 await rec.attachPage(previewPage,origin);
 await previewPage.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.searchParams.get('candidate')==='preview'){
     return route.fulfill({status:400,body:'',contentType:'text/plain',headers:{'x-prism-ledger':ledger.ledgerSha256}});
   }
   if(u.searchParams.get('candidate')===candidateUuid){
     return route.fulfill({status:200,body:'<html><body>preview</body></html>',contentType:'text/html',
       headers:{'x-prism-ledger':ledger.ledgerSha256,'x-uor-candidate-uuid':candidateUuid,'x-uor-candidate-revision':candidateRevision}});
   }
   return route.fulfill({status:200,body:'<html><body>ok</body></html>',contentType:'text/html',headers:{'x-prism-ledger':ledger.ledgerSha256}});
 });
 await previewPage.goto(origin+'/');
 await previewPage.evaluate(()=>fetch('/?candidate=preview').then(r=>r.status));
 await rec.flush();
 assert.equal(rec.evidenceForStep('/?candidate=preview'),null,'400 literal /?candidate=preview must not match');
 await previewPage.evaluate(id=>fetch('/?candidate='+id).then(r=>r.status),candidateUuid);
 await rec.flush();
 const previewEv=rec.evidenceForStep('/?candidate=preview');
 assert.equal(previewEv?.kind,'request');
 assert.equal(previewEv?.httpStatus,200);
 assert.equal(previewEv?.ok,true);
 await previewPage.close();
 // J-28 uses a button on the account route, a rendered authorization
 // selector and two bearer-authenticated tools. No provider is contacted.
 const account=await browser.newPage();
 await rec.attachPage(account,origin);
 const [link,selector,who,summaries]=graph.find(j=>j.id.startsWith('J-28-multi-')).steps;
 const snapshot=JSON.parse(bundle.assets['/mcp-snapshot.json'].bodyText).prismSummaries;
 let reply;
 const intercept=route=>{
   const path=new URL(route.request().url()).pathname;
   const body=path==='/mcp'?JSON.stringify(reply):path==='/'?'<button id="acct-oidc-link-btn">Link</button>':
     '<select name="key" id="ksel" hidden><option>Disposable</option></select>';
   return route.fulfill({body,contentType:path==='/mcp'?'application/json':'text/html',headers:{'x-prism-ledger':ledger.ledgerSha256}});
 };
 await account.route('**/*',intercept);
 await account.goto(origin+'/#scm');
 await account.locator('button').click();
 assert.equal(rec.evidenceForStep(link),null);
 await account.goto(origin+'/#account');
 await account.locator('button').click();
 assert.equal(rec.evidenceForStep(link)?.event,'click');
 await account.goto(origin+'/oauth/authorize?ksel=bogus');
 await rec.flush();
 assert.equal(rec.evidenceForStep(selector),null);
 await account.goto(origin+'/oauth/authorize?client_id=disposable#ksel');
 await assert.rejects(rec.observeView(account,origin,selector));
 await account.locator('#ksel').evaluate(el=>el.hidden=false);
 await rec.observeView(account,origin,selector);
 const caller=(tab,recorder)=>async(name,structuredContent,bearer='disposable',query='query { prismSummaries }')=>{
   reply={result:{structuredContent}};
   await tab.evaluate(async({name,bearer,query})=>{
     const headers=bearer?{authorization:'Bearer '+bearer}:{};
     const params={name,arguments:name==='execute_graphql'?{query}:{}};
     await (await fetch('/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params})})).text();
   },{name,bearer,query});
   await recorder.flush();
 };
 const call=caller(account,rec);
 const identity={authenticated:true,uri:'uor://disposable'},matching={data:{prismSummaries:snapshot}};
 await call('who_am_i',identity,false);
 await call('who_am_i',{authenticated:false});
 await call('prismSummaries',matching);
 await call('execute_graphql',matching,false);
 await call('execute_graphql',matching,'disposable','{ userAgents }');
 await call('execute_graphql',{...matching,errors:[{message:'denied'}]});
 await call('execute_graphql',{data:{prismSummaries:snapshot.slice(1)}});
 for(const key of [who,summaries])assert.equal(rec.evidenceForStep(key),null,key);
 await call('who_am_i',identity);
 await call('execute_graphql',matching,'another-disposable');
 assert.equal(rec.evidenceForStep(summaries),null);
 await call('execute_graphql',matching);
 for(const key of [who,summaries])assert.equal(rec.evidenceForStep(key),null);
 await call('who_am_i',identity,'another-disposable');
 await call('execute_graphql',matching,'another-disposable');
 for(const key of [who,summaries])assert.equal(rec.evidenceForStep(key),null);
 const second={authenticated:true,uri:'uor://other-disposable'};
 await call('who_am_i',second,'disposable');
 await call('execute_graphql',matching,'disposable');
 await call('execute_graphql',matching,'separate-disposable');
 assert.equal(rec.evidenceForStep(who),null);
 await call('who_am_i',second,'separate-disposable');
 assert.equal(rec.evidenceForStep(who),null);
 await call('execute_graphql',matching,'separate-disposable');
 const pairs=rec.evidenceForStep(who).pairs;
 assert.deepEqual(pairs.map(p=>p.subjectSha256),[sha(identity.uri),sha(second.uri)]);
 assert.deepEqual(pairs,rec.evidenceForStep(summaries).pairs);
 for(const key of [link,selector,who,summaries]){
   const ev=rec.evidenceForStep(key);
   for(const [field,value] of Object.entries(map.get(key)))assert.equal(ev?.[field],value,key+' '+field);
   assert.doesNotMatch(JSON.stringify(ev),/disposable/i);
 }
 assert.equal(rec.evidenceForStep(who).authenticated,true);
 assert.equal(rec.evidenceForStep(summaries).via,'execute_graphql');
 await account.close();
 const cold=await browser.newPage();
 const readbackRec=createSessionRecorder({ledger,bundleBytes});
 await readbackRec.attachPage(cold,origin);
 await cold.route('**/*',intercept);
 await cold.goto(origin+'/#account');
 const repeat=caller(cold,readbackRec);
 const traces=new Map();
 const store={writeCanonical(value){
   const hash=sha(canonical(value));
   traces.set(hash,value);
   return {hash};
 }};
 const spec=graph.find(j=>j.id.startsWith('J-28-multi-'));
 const facts={subjects:pairs.map(p=>p.subjectSha256)};
 const seal=()=>sealJourneyObservation({store,subject:{ledger},spec,sessionRec:rec,readbackRec,facts,observed:{facts}});
 await repeat('who_am_i',identity,'fresh-one');
 await repeat('execute_graphql',matching,'fresh-one');
 assert.throws(seal,/Missing required journey step evidence/);
 await repeat('who_am_i',second,'fresh-two');
 await repeat('execute_graphql',matching,'fresh-two');
 const record=traces.get(seal().recordHash);
 assert.deepEqual(record.readback.steps.map(s=>s.control),[who,summaries]);
 for(const step of record.readback.steps){
   const proof=traces.get(step.trace);
   assert.equal(proof.session,readbackRec.id);
   assert.deepEqual(traces.get(proof.evidence).pairs,pairs);
 }
 await cold.close();
 // Direct gateway exchange capture for remote MCP clients (observeExchange).
 const imageSha256=sha(bundleBytes);
 const makeEx=(url,method,tool,structuredContent,bearer='disposable',query='query { prismSummaries }',headers={})=>{
   const reqBody=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:tool,arguments:tool==='execute_graphql'?{query}:{}}});
   const reqHeaders={'content-type':'application/json',...(bearer?{authorization:'Bearer '+bearer}:{})};
   const resHeaders={'content-type':'application/json','x-prism-ledger':ledger.ledgerSha256,'x-prism-installation':imageSha256,...headers};
   return [
     {url,method,headers:reqHeaders,body:reqBody},
     new Response(JSON.stringify({result:{structuredContent}}),{status:200,headers:resHeaders}),
   ];
 };
 const gx=createSessionRecorder({ledger,bundleBytes});
 // Negative controls: wrong origin, wrong path, unauthenticated, bad query, drift.
 await gx.observeExchange(...makeEx('https://other.invalid/mcp','POST','who_am_i',identity),origin);
 await gx.observeExchange(...makeEx(origin+'/graphql','POST','who_am_i',identity),origin);
 await gx.observeExchange(...makeEx(origin+'/mcp','GET','who_am_i',identity),origin);
 await gx.observeExchange(...makeEx(origin+'/mcp','POST','who_am_i',identity,false),origin);
 await gx.observeExchange(...makeEx(origin+'/mcp','POST','execute_graphql',matching,'disposable','{ userAgents }'),origin);
 await gx.observeExchange(...makeEx(origin+'/mcp','POST','execute_graphql',{data:{prismSummaries:snapshot.slice(1)}},'disposable'),origin);
 // Single subject and same subject with second bearer cannot satisfy J-28.
 await gx.observeExchange(...makeEx(origin+'/mcp','POST','who_am_i',identity,'tok-a'),origin);
 await gx.observeExchange(...makeEx(origin+'/mcp','POST','execute_graphql',matching,'tok-a'),origin);
 assert.equal(gx.evidenceForStep(who),null);
 await gx.observeExchange(...makeEx(origin+'/mcp','POST','who_am_i',identity,'tok-b'),origin);
 await gx.observeExchange(...makeEx(origin+'/mcp','POST','execute_graphql',matching,'tok-b'),origin);
 assert.equal(gx.evidenceForStep(who),null);
 // Same bearer reused for second subject cannot satisfy J-28.
 await gx.observeExchange(...makeEx(origin+'/mcp','POST','who_am_i',second,'tok-a'),origin);
 await gx.observeExchange(...makeEx(origin+'/mcp','POST','execute_graphql',matching,'tok-a'),origin);
 assert.equal(gx.evidenceForStep(who),null);
 // Distinct second subject + distinct bearer completes the pair.
 await gx.observeExchange(...makeEx(origin+'/mcp','POST','who_am_i',second,'tok-c'),origin);
 await gx.observeExchange(...makeEx(origin+'/mcp','POST','execute_graphql',matching,'tok-c'),origin);
 const gxPairs=gx.evidenceForStep(who).pairs;
 assert.deepEqual(gxPairs.map(p=>p.subjectSha256),[sha(identity.uri),sha(second.uri)]);
 assert.deepEqual(gxPairs,gx.evidenceForStep(summaries).pairs);
 assert.equal(gx.ledgerError,null);
 assert.equal(gx.responsesOffLedger,0);
 assert.doesNotMatch(JSON.stringify(gx.evidenceForStep(who)),/tok-[abc]|uor:\/\/|disposable/i);
 // Tampered x-prism-installation and x-prism-ledger are refused.
 const badInst=createSessionRecorder({ledger,bundleBytes});
 await badInst.observeExchange(...makeEx(origin+'/mcp','POST','who_am_i',identity,'tok-x',undefined,{'x-prism-installation':sha('wrong')}),origin);
 assert.equal(badInst.responsesOffLedger,1);
 assert.ok(badInst.ledgerError);
 assert.equal(badInst.evidenceForStep(who),null);
 const badLedger=createSessionRecorder({ledger,bundleBytes});
 await badLedger.observeExchange(...makeEx(origin+'/mcp','POST','who_am_i',identity,'tok-y',undefined,{'x-prism-ledger':sha('wrong')}),origin);
 assert.equal(badLedger.responsesOffLedger,1);
 assert.ok(badLedger.ledgerError);
 assert.equal(badLedger.evidenceForStep(who),null);
 // assertRedacted allows only the exact pinned J-28 public postcondition field.
 const j28Spec=graph.find(j=>j.id==='J-28-multi-account-oidc-and-chatgpt-mcp-auth');
 assertRedacted(canonical({id:j28Spec.id,postcondition:j28Spec.postcondition,observed:{ok:true}}));
 assert.throws(()=>assertRedacted(canonical({id:j28Spec.id,postcondition:j28Spec.postcondition,observed:{note:'Bearer fake-secret'}})),/credential or token marker/);
 assert.throws(()=>assertRedacted(canonical({id:j28Spec.id,postcondition:j28Spec.postcondition+' extra',observed:{}})),/credential or token marker/);
 assert.throws(()=>assertRedacted(canonical({id:'J-01-cold-home-boot',postcondition:j28Spec.postcondition,observed:{}})),/credential or token marker/);
 // deriveJ28Facts binds client/provider strictly to observed PKCE, authorize selector,
 // verified Google linkedIdentities, fresh bearers, and non-intercepted confirmations.
 const mkPkceToken=(sub,jti,{client_id=chatgptClient.clientId,redirect_uri=chatgptClient.redirectUri,aud=origin+'/mcp',pkce_s256='A'.repeat(43),segments=pkce_s256?5:3,binding='B'.repeat(43)}={})=>{
   const payload=Buffer.from(JSON.stringify({sub,jti,client_id,redirect_uri,aud,...(pkce_s256?{pkce_s256}:{})})).toString('base64url');
   return segments===5?'uor1.'+payload+'.sig.payload.'+binding:'uor1.'+payload+'.sig';
 };
 const mkUserAcct=(subject,googleSub,verified=true)=>({
   data:{userAccount:{found:true,subject,account:{subject,linkedIdentities:[{
     issuer:'https://accounts.google.com',subject:googleSub,verified,assurance:'openid.oidc-core-1.0:id_token',
   }]}}},
 });
 const feedLivePair=async(rec,sub,tok,googleSub,opts={})=>{
   await rec.observeExchange(...makeEx(origin+'/mcp','POST','who_am_i',{authenticated:true,uri:sub},tok),origin);
   await rec.observeExchange(...makeEx(origin+'/mcp','POST','execute_graphql',matching,tok),origin);
   if(googleSub!==null){
     await rec.observeExchange(...makeEx(origin+'/mcp','POST','execute_graphql',mkUserAcct(sub,googleSub,opts.verified??true),tok,'query { userAccount }'),origin);
   }
 };
 const mkAuthPage=async(rec,clientId,redirectUri)=>{
   const p=await browser.newPage();
   await rec.attachPage(p,origin);
   await p.route('**/*',route=>route.fulfill({
     contentType:'text/html',
     body:'<select name="key" id="ksel"><option value="k1">k1</option></select>',
     headers:{'x-prism-ledger':ledger.ledgerSha256},
   }));
   await p.goto(origin+'/oauth/authorize?'+new URLSearchParams({client_id:clientId,redirect_uri:redirectUri}).toString());
   await rec.observeView(p,origin,'/oauth/authorize#ksel');
   await p.close();
 };
 const liveConf={actionConfirmed:true,readbackConfirmed:true,interceptedRedirect:false};
 const liveA=createSessionRecorder({ledger,bundleBytes}),liveB=createSessionRecorder({ledger,bundleBytes});
 await mkAuthPage(liveA,chatgptClient.clientId,chatgptClient.redirectUri);
 const lt1=mkPkceToken(identity.uri,'1'),lt2=mkPkceToken(second.uri,'2'),lt3=mkPkceToken(identity.uri,'3'),lt4=mkPkceToken(second.uri,'4');
 await feedLivePair(liveA,identity.uri,lt1,'google-sub-1');
 await feedLivePair(liveA,second.uri,lt2,'google-sub-2');
 await feedLivePair(liveB,identity.uri,lt3,null);
 await feedLivePair(liveB,second.uri,lt4,null);
 const derivedLive=deriveJ28Facts({origin,sessionRec:liveA,readbackRec:liveB,holderConfirmations:liveConf});
 assert.equal(derivedLive.facts.client,'ChatGPT');
 assert.equal(derivedLive.facts.provider,'live');
 assert.deepEqual(derivedLive.reasons,[]);
 assert.doesNotMatch(JSON.stringify(liveA.j28Observation()),/google-sub|uor1\.|uor:\/\//);
 // Negative 1: intercepted redirect cannot be labeled live ChatGPT.
 assert.equal(deriveJ28Facts({origin,sessionRec:liveA,readbackRec:liveB,holderConfirmations:{...liveConf,interceptedRedirect:true}}).facts.client,'disposable');
 // Negative 2: local package client_id on authorize selector.
 const locA=createSessionRecorder({ledger,bundleBytes});
 await mkAuthPage(locA,origin+'/oauth/client-metadata.json',origin+'/oauth/callback');
 await feedLivePair(locA,identity.uri,lt1,'google-sub-1');
 await feedLivePair(locA,second.uri,lt2,'google-sub-2');
 assert.equal(deriveJ28Facts({origin,sessionRec:locA,readbackRec:liveB,holderConfirmations:liveConf}).facts.client,'disposable');
 // Negative 3: direct uor1. token without pkce_s256.
 const dirA=createSessionRecorder({ledger,bundleBytes});
 await mkAuthPage(dirA,chatgptClient.clientId,chatgptClient.redirectUri);
 await feedLivePair(dirA,identity.uri,mkPkceToken(identity.uri,'d1',{pkce_s256:null}),'google-sub-1');
 await feedLivePair(dirA,second.uri,mkPkceToken(second.uri,'d2',{pkce_s256:null}),'google-sub-2');
 assert.equal(deriveJ28Facts({origin,sessionRec:dirA,readbackRec:liveB,holderConfirmations:liveConf}).facts.client,'disposable');
 // Negative 4: reused bearer token between action and readback.
 const reuseB=createSessionRecorder({ledger,bundleBytes});
 await feedLivePair(reuseB,identity.uri,lt1,null);
 await feedLivePair(reuseB,second.uri,lt4,null);
 assert.equal(deriveJ28Facts({origin,sessionRec:liveA,readbackRec:reuseB,holderConfirmations:liveConf}).facts.client,'disposable');
 // Negative 5: unlinked Google account.
 const unlinkA=createSessionRecorder({ledger,bundleBytes});
 await mkAuthPage(unlinkA,chatgptClient.clientId,chatgptClient.redirectUri);
 await feedLivePair(unlinkA,identity.uri,lt1,'google-sub-1',{verified:false});
 await feedLivePair(unlinkA,second.uri,lt2,'google-sub-2');
 assert.equal(deriveJ28Facts({origin,sessionRec:unlinkA,readbackRec:liveB,holderConfirmations:liveConf}).facts.provider,'disposable');
 // Negative 6: duplicate Google provider subject across both Prism accounts.
 const dupGA=createSessionRecorder({ledger,bundleBytes});
 await mkAuthPage(dupGA,chatgptClient.clientId,chatgptClient.redirectUri);
 await feedLivePair(dupGA,identity.uri,lt1,'same-google-sub');
 await feedLivePair(dupGA,second.uri,lt2,'same-google-sub');
 assert.equal(deriveJ28Facts({origin,sessionRec:dupGA,readbackRec:liveB,holderConfirmations:liveConf}).facts.provider,'disposable');
 // Negative 7: 3-segment direct bearer spoofing pkce_s256 + ChatGPT claims.
 const spoof3A=createSessionRecorder({ledger,bundleBytes});
 await mkAuthPage(spoof3A,chatgptClient.clientId,chatgptClient.redirectUri);
 await feedLivePair(spoof3A,identity.uri,mkPkceToken(identity.uri,'s1',{segments:3}),'google-sub-1');
 await feedLivePair(spoof3A,second.uri,mkPkceToken(second.uri,'s2',{segments:3}),'google-sub-2');
 assert.ok(spoof3A.j28Observation().pairs.every(p=>p.hasPkce===false));
 assert.equal(deriveJ28Facts({origin,sessionRec:spoof3A,readbackRec:liveB,holderConfirmations:liveConf}).facts.client,'disposable');
 // Negative 8: 5-segment token with malformed parts[4] binding.
 const bad5A=createSessionRecorder({ledger,bundleBytes});
 await mkAuthPage(bad5A,chatgptClient.clientId,chatgptClient.redirectUri);
 await feedLivePair(bad5A,identity.uri,mkPkceToken(identity.uri,'b1',{segments:5,binding:'short'}),'google-sub-1');
 await feedLivePair(bad5A,second.uri,mkPkceToken(second.uri,'b2',{segments:5,binding:'short'}),'google-sub-2');
 assert.ok(bad5A.j28Observation().pairs.every(p=>p.hasPkce===false));
 assert.equal(deriveJ28Facts({origin,sessionRec:bad5A,readbackRec:liveB,holderConfirmations:liveConf}).facts.client,'disposable');
 console.log('deriveJ28Facts bound client/provider to observed PKCE, authorize selector, Google linkedIdentities, and non-intercepted confirmations (8 negative controls refused)');
 console.log('Remote gateway observeExchange verified two-subject pairing, redaction, and installation/ledger refusals');
 console.log('Multi-account route, selector and bearer requests verified in intercepted Chromium');
 console.log('Seven observed steps, preview matching and four refusals on intercepted Chromium requests');
}finally{await browser.close()}
