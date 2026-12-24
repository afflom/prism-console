// Disposable cross-OS identity authority replay on a signed installation.
// Private keys, grants and endpoint ports stay in memory for this run only.
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {generateKeyPairSync,sign} from 'node:crypto';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha,writeReviewIndex} from '../verifier/browser-capture.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
import {browserTransport} from './installed-browser.mjs';
import {fixtureDirectory} from './runtime.mjs';
import {diagnostics} from './slot-diagnostics.mjs';

const endpointPath=fileURLToPath(new URL('./cross-os-identity-endpoint.mjs',import.meta.url));
const authorityUris={
 namespace:'uor://uor/prisms/namespace-identity',
 local:'uor://prism/prisms/user',
 peer:'uor://test-peer/prisms/user',
};

function resolveEndpoint(port,body){
 return new Promise((resolve,reject)=>{
   const payload=JSON.stringify(body);
   const req=http.request({
     host:'127.0.0.1',port,path:'/resolve',method:'POST',
     headers:{'content-type':'application/json','content-length':Buffer.byteLength(payload)},
   },res=>{
     const chunks=[];
     res.on('data',c=>chunks.push(c));
     res.on('end',()=>{
       if(res.statusCode!==200)return reject(Error('Authority HTTP '+res.statusCode));
       try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))}catch(err){reject(err)}
     });
   });
   req.on('error',reject);
   req.end(payload);
 });
}

function startAuthority(role,uri){
 return new Promise((resolve,reject)=>{
   const child=fork(endpointPath,[role,uri],{stdio:['ignore','ignore','inherit','ipc']});
   child.once('error',reject);
   child.once('message',({port,key})=>resolve({
     role,uri,port,key,child,
     tell:message=>new Promise((done,fail)=>{
       const onError=err=>{child.off('message',onMessage);fail(err)};
       const onMessage=reply=>{child.off('error',onError);done(reply)};
       child.once('error',onError);
       child.once('message',onMessage);
       child.send(message);
     }),
   }));
 });
}

export async function reviewPeer({bytes,installation,gateway,mountPeer}){
 const origin=installation.origin;
 const transport=browserTransport({origin,installation,gateway});
 const subject=captureSubject(installation);
 assert.equal(subject.imageSha256,sha(bytes));
 const source=JSON.parse(JSON.parse(bytes).assets['/artifacts/prism-workspace-source.json'].bodyText);
 const j14Spec=journeySpec(bytes,'J-14-cross-os-user-interop');
 const j13Spec=journeySpec(bytes,'J-13-in-prism-testnet-j01-j14');
 const holder=generateKeyPairSync('ed25519');
 const holderSubject='uor://fixture-holder';
 const holderKey=holder.publicKey.export({format:'jwk'}).x;
 const holderJwk=holder.privateKey.export({format:'jwk'});
 const ends={};
 try{
   for(const [role,uri] of Object.entries(authorityUris)){
     ends[role]=await startAuthority(role,uri);
     await ends[role].tell({grant:{subject:holderSubject,key:holderKey}});
   }
   const identityPeer={publisher:source.runtime.issuer.publisher};
   for(const [role,end] of Object.entries(ends))
     identityPeer[role]={uri:end.uri,key:end.key,resolve:body=>resolveEndpoint(end.port,body)};
   await mountPeer(fixtureDirectory({subject:holderSubject,publicKey:{raw:holderKey},role:'contributor'}),identityPeer);

   // Enroll the disposable fixture-holder account on the mounted ledger
   // (matching slot-peer.mjs) before running the interop browser checks.
   const gql=async(query,variables)=>{
     const r=await transport.send(new Request(origin+'/mcp',{
       method:'POST',headers:{'content-type':'application/json'},
       body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}}),
     }));
     assert.equal(r.status,200);
     const body=await r.json();
     assert.ok(!body.error&&!body.result?.isError,JSON.stringify(body.error??body.result));
     return body.result.structuredContent.data;
   };
   const {prepareAccountEnrollmentStatement:prep}=await gql(
     'query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',
     {h:'fixture-holder',pk:holderKey});
   const d={
     payloadType:prep.payloadType,payloadBase64:prep.payloadBase64,publicKeyRaw:holderKey,
     signatureBase64:sign(null,Buffer.from(prep.paeBase64,'base64'),holder.privateKey).toString('base64'),
   };
   const {registerUserAccount:account}=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d});
   assert.equal(account.enrolled,true);
   assert.equal(account.subject,holderSubject);

   const runSession=async()=>{
     const sessionRec=createSessionRecorder({bundleBytes:bytes,ledger:subject.ledger});
     const diagnosticRec=createSessionRecorder({bundleBytes:bytes,ledger:subject.ledger,captureBodies:false});
     const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
     try{
       const ctx=await browser.newContext({serviceWorkers:'block'});
       try{
         const errors=[];
         const page=await ctx.newPage();
         page.on('pageerror',e=>errors.push(e.message));
         await ctx.route('**/*',route=>transport.route(route));
         await sessionRec.attachPage(page,origin);
         await page.goto(origin+'/#home');
         await page.evaluate(async({jwk,holderSubject})=>{
           const publicKeyRaw=jwk.x;
           const keyPair={
             privateKey:await crypto.subtle.importKey('jwk',jwk,'Ed25519',false,['sign']),
             publicKey:await crypto.subtle.importKey('jwk',{kty:'OKP',crv:'Ed25519',x:jwk.x},'Ed25519',true,['verify']),
           };
           const db=await new Promise((resolve,reject)=>{
             const r=indexedDB.open('uor-identity-custody-v1',1);
             r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('keys'))r.result.createObjectStore('keys')};
             r.onsuccess=()=>resolve(r.result);
             r.onerror=reject;
           });
           try{
             const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
             keys.put({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
             keys.put([publicKeyRaw],'vault-index');
             keys.put({certificate:{subject:holderSubject,publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
             await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
           }finally{db.close()}
         },{jwk:holderJwk,holderSubject});
         await page.reload();
         await page.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('fixture-holder'));
         await page.locator('#noti-profile-btn').click();
         await page.locator('#pdrawer-nav-profile').click();
         const detail=page.locator('details:has(#prof-interop-btn)');
         if(!await detail.evaluate(n=>n.open))await detail.locator('summary').click();
         await page.locator('#prof-interop-btn').click();
         await page.waitForFunction(()=>document.getElementById('prof-interop-out').textContent.includes('samePrincipalInvariant'));
         const proof=JSON.parse(await page.locator('#prof-interop-out').textContent());
         assert.equal(proof.samePrincipalInvariant,true);
         assert.equal(proof.subject,holderSubject);
         assert.equal(proof.verdict,'verified');
         assert.equal(proof.signedPeer,authorityUris.peer);
         assert.deepEqual(errors,[]);
         await sessionRec.flush();
         for(const key of j14Spec.steps)assert.equal(sessionRec.evidenceForStep(key)?.event,'click');
         const {verdict,samePrincipalInvariant,signedPeer}=proof;

         const diagPage=await ctx.newPage();
         diagPage.on('pageerror',e=>errors.push(e.message));
         await diagnosticRec.attachPage(diagPage,origin);
         const diagnostic=await diagnostics(diagPage,origin);
         assert.deepEqual(errors,[]);
         await diagnosticRec.flush();
         return {
           engine:'Chromium '+browser.version(),
           observed:{verdict,samePrincipalInvariant,signedPeer},
           diagnostic,
           sessionRec,
           diagnosticRec,
         };
       }finally{await ctx.close()}
     }finally{await browser.close()}
   };

   const first=await runSession();
   const second=await runSession();
   assert.equal(first.engine,second.engine);
   assert.deepEqual(first.observed,second.observed);
   assert.deepEqual(first.diagnostic,second.diagnostic);

   const files=new Map();
   function writeCanonical(item){
     const encoded=Buffer.from(canonical(item)),hash=sha(encoded);
     files.set(hash,encoded);
     return {hash,bytes:encoded};
   }
   const store={writeCanonical,writeNamed:(_,item)=>writeCanonical(item)};
   const engine=first.engine;
   const checkJ14=value=>{
     const {row}=sealJourneyObservation({store,subject,spec:j14Spec,sessionRec:first.sessionRec,readbackRec:second.sessionRec,observed:value});
     const {bytes:indexBytes,reviewPin}=writeReviewIndex({store,subject,engine,rows:[row]});
     return {row,report:reviewHostedBrowser({bytes,installation,indexBytes,reviewPin,load:h=>files.get(h)})};
   };
   const acceptedJ14=checkJ14(first.observed);
   assert.deepEqual(acceptedJ14.report.observed,[j14Spec.id]);
   assert.equal(acceptedJ14.report.releaseReady,false);
   for(const patch of [
     {signedPeer:null},
     {signedPeer:'uor://prism/prisms/user'},
     {samePrincipalInvariant:false},
     {verdict:'failed'},
   ]){
     assert.deepEqual(checkJ14({...first.observed,...patch}).report.observed,[]);
   }

   const j13Row=sealJourneyObservation({
     store,subject,spec:j13Spec,sessionRec:first.diagnosticRec,readbackRec:second.diagnosticRec,observed:first.diagnostic,
   }).row;
   const rows=[acceptedJ14.row,j13Row];
   const {bytes:indexBytes,reviewPin}=writeReviewIndex({store,subject,engine,rows});
   const options={bytes,installation,indexBytes,reviewPin};
   const report=reviewHostedBrowser({...options,load:h=>files.get(h)});
   const expectedIds=[j13Spec.id,j14Spec.id].sort();
   assert.deepEqual(report.observed.toSorted(),expectedIds);
   assert.equal(report.observed.length,2);
   assert.equal(report.releaseReady,false);
   for(const row of rows){
     const tampered=reviewHostedBrowser({...options,load:id=>id===row.receipt?Buffer.from('{}'):files.get(id)});
     assert.deepEqual(tampered.observed.toSorted(),expectedIds.filter(id=>id!==row.id));
   }
   console.log('Signed J-13 diagnostics and J-14 cross-OS peer verified (4 altered outcomes and 2 tampered receipts refused)');
   return {indexBytes,reviewPin,load:h=>files.get(h)};
 }finally{
   try{await mountPeer(fixtureDirectory(),undefined)}catch{}
   for(const end of Object.values(ends))end.child.kill();
 }
}
