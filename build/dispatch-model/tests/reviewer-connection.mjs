// Check the reviewer's connection to a separate installation. A local HTTP
// server stands in for the publisher. --review also runs the reviewer process
// over the connection. --testnet --slot PACKAGE reviews an edit on the packaged
// Testnet worker, in a checkout that also has #35. --origin BASE MODEL
// reviews a package at the origin of that model.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {test} from 'node:test';
import {reviewerConnection} from '../verifier/reviewer-connection.mjs';
import {testnetImage} from '../verifier/testnet-image.mjs';
import {studioImage} from '../verifier/compact-image.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const network=globalThis.fetch;
const origin='https://review.test',identityFor=ledgerSha256=>({kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:sha('receipt'),ledgerSha256});
const identity=identityFor(sha('ledger')),other=sha('another ledger');
const secret={authorization:'Bearer secret-token','x-uor-draft-key':'secret-draft-key'};
const call={method:'POST',headers:{'content-type':'application/json',...secret},body:'{"jsonrpc":"2.0","id":2,"method":"tools/call"}'};

// Serve real HTTP responses, so that redirects and aborts behave as they do in
// a hosted run. Only the origin is mapped, from the reviewed one to this server.
async function served(respond,run,options){
 const seen=[];
 const server=createServer((request,response)=>{
   seen.push({path:request.url,authorization:request.headers.authorization,draftKey:request.headers['x-uor-draft-key']});
   const {status=200,ledger=identity.ledgerSha256,headers={},hang}=respond(seen.length,request)??{};
   if(hang)return;
   response.writeHead(status,{...ledger?{'x-prism-ledger':ledger}:{},...headers});response.end('{}');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const local='http://127.0.0.1:'+server.address().port;
 try{await run(reviewerConnection({origin,identity},(url,init)=>network(local+url.pathname,init),options),seen,local)}
 finally{server.closeAllConnections();server.close()}
}
const secrets=seen=>seen.filter(r=>r.authorization||r.draftKey).length;

test('identifies the ledger before it sends credentials',()=>served(()=>{},async(connection,seen)=>{
 assert.equal((await connection.transport(connection.url,call)).status,200);
 await connection.transport(connection.url,call);
 assert.deepEqual(seen,[{path:'/mcp',authorization:undefined,draftKey:undefined},
   ...Array(2).fill({path:'/mcp',authorization:secret.authorization,draftKey:secret['x-uor-draft-key']})]);
 assert.equal(connection.responses,3);
}));
for(const [name,first,reason] of [
 ['another ledger',{ledger:other},/Worker ledger differs from installation/],
 ['no ledger',{ledger:null},/Worker ledger differs from installation/],
 ['a redirect',{status:307,headers:{location:'/elsewhere'}},/redirected the reviewer/],
 ['a failed tool list',{status:503},/did not answer the reviewer/]
])test('sends no credentials after '+name,()=>served(()=>first,async(connection,seen)=>{
 for(let i=0;i<2;i++)await assert.rejects(connection.transport(connection.url,call),reason);
 assert.equal(seen.length,1);assert.equal(secrets(seen),0);
}));
for(const [name,later,reason] of [
 ['another ledger',{ledger:other},/Worker ledger differs from installation/],
 ['a redirect',{status:307,headers:{location:'/elsewhere'}},/redirected the reviewer/]
])test('stops when a later response has '+name,()=>served(n=>n===3?later:{},async(connection,seen)=>{
 await connection.transport(connection.url,call);
 for(let i=0;i<2;i++)await assert.rejects(connection.transport(connection.url,call),reason);
 assert.equal(seen.length,3);assert.ok(seen.every(r=>r.path==='/mcp'));
}));
test('does not follow a redirect to another host',()=>served(()=>{},async(_,elsewhere,target)=>
 served(n=>n===2?{status:302,headers:{location:target+'/mcp'}}:{},async connection=>{
   await assert.rejects(connection.transport(connection.url,call),/redirected the reviewer/);
   assert.equal(elsewhere.length,0);
 })));
test('refuses another address before any request',()=>served(()=>{},async(connection,seen)=>{
 for(const url of [origin+'/other',origin+'/mcp?next=1','https://prism.uor.foundation/mcp','https://review.test:444/mcp'])
   await assert.rejects(connection.transport(url,call),/called another address/);
 assert.equal(seen.length,0);
}));
test('stops waiting for a silent installation',()=>served(()=>({hang:true}),async(connection,seen)=>{
 await assert.rejects(connection.transport(connection.url,call),{name:'TimeoutError'});
 assert.equal(secrets(seen),0);
},50));
test('refuses unreviewed origins and identities',()=>{
 for(const [value,reason] of [['https://prism.uor.foundation',/not to stable/],['https://prism.uor.foundation.',/not to stable/],['http://review.test',/exact HTTPS origin/],
   ['https://review.test/',/exact HTTPS origin/],['https://review.test/mcp',/exact HTTPS origin/],['https://user@review.test',/exact HTTPS origin/]])
   assert.throws(()=>reviewerConnection({origin:value,identity},network),reason,value);
 for(const value of [undefined,{...identity,kind:'fixture'},{...identity,publisher:'uor://other'},{...identity,ledgerSha256:'0'},{...identity,note:'extra'}])
   assert.throws(()=>reviewerConnection({origin,identity:value},network),assert.AssertionError);
 assert.throws(()=>reviewerConnection({origin,identity}),/Provide the fetch function/);
});

// The author saves one private revision and the assembler, then the reviewer
// process recovers both. Every session opens a new connection.
async function rehearse({raw,edits,origin,ledgerSha256,open,writes,judge}){
 const {newKey,readerPackage,remote,reviewWith}=await import('./independent-review-session.mjs');
 const {fixtureDirectory}=await import('./runtime.mjs');
 const {storeWorkspaceAssembler}=await import('../verifier/install-assembler.mjs');
 const who={account:'uor://review-owner',key:newKey(),draftKey:randomBytes(32).toString('base64url')};
 const directory=fixtureDirectory({subject:who.account,role:'maintainer',publicKey:{raw:who.key.x}});
 const connected=async(expected,run)=>{
   const worker=await open(directory),seen={requests:0,authorized:0};
   const active=remote({origin,identity:identityFor(expected)},(url,{method,headers,body})=>{
     seen.requests++;if(headers.authorization)seen.authorized++;
     return worker.send(url,{method,headers,body});
   });
   try{return {result:await run(active),...seen}}finally{await worker.close?.()}
 };
 const installed=sha(raw),expectedSource=JSON.parse(raw).manifest.sourceBlake3,reader=readerPackage();
 try{
   const {result:saved}=await connected(ledgerSha256,active=>active.session(who,async(draft,compile)=>{
     const built=await compile({action:'rebuild_workspace',context:{view:'bundle',expectedSource,edits}});
     const revision=await draft({action:'save_revision',expectedSource,edits,expectedCheckpoint:built.checkpointBlake3});
     return {reference:revision.reference,bundle:sha(JSON.stringify(built.bundle)),assembler:(await storeWorkspaceAssembler(draft)).reference};
   }));
   const args=[installed,saved.reference,'--assembler',saved.assembler],reads=args.concat('--component');
   await judge({saved,installed,review:(args,options)=>connected(ledgerSha256,active=>reviewWith(reader,active,who,args,options)),reads});
   // The same reviewer, told to expect another installation, sends no credentials.
   const before=writes(),refused=await connected(other,active=>
     assert.rejects(reviewWith(reader,active,who,reads,{step:'reopen'}),/Worker ledger differs from installation/));
   assert.deepEqual([refused.requests,refused.authorized,writes()],[1,0,before]);
 }finally{reader.close()}
}
const slot=process.argv.includes('--slot')&&process.argv[process.argv.indexOf('--slot')+1];
if(process.argv.includes('--review'))test('completes a review over the connection',async()=>{
 const {installation,root,sha,url,worker}=await import('./independent-review-session.mjs'),{capturedPosts}=await import('./fixtures.mjs');
 const image=installation(root),ledgerSha256=sha('separate ledger'),{readFileSync}=await import('node:fs');
 const edits=['witness-catalog-authority','handoff-release-files'].flatMap(name=>JSON.parse(readFileSync('models/'+name+'.json')));
 await rehearse({edits,raw:Buffer.from(JSON.stringify(image)),origin,ledgerSha256,writes:()=>capturedPosts.length,
   // This image knows only the stable address, so the stand-in maps the origin.
   async open(directory){
     const {transport}=await worker(image,directory);
     return {async send(_,init){
       const {body,status,headers}=await transport(url,init),own=new Headers(headers);
       own.set('x-prism-ledger',ledgerSha256);return new Response(body,{status,headers:own});
     }};
   },
   async judge({saved,installed,review,reads}){
     const before=capturedPosts.length,{result,requests}=await review(reads.concat('--save-lineage'),{step:'lineage',writes:['origin-','lineage-']});
     assert.equal(installed,root);assert.equal(result.review.installation,root);
     assert.equal(result.review.bundleSha256,saved.bundle);assert.equal(result.review.releaseReady,false);
     assert.ok(result.ledgerWrites>0);assert.equal(result.ledgerWrites,capturedPosts.length-before,'The accepted writes differ from the ledger');
     assert.deepEqual(result.session,{step:'lineage',installation:root,ledgerSha256,responses:requests-1});
     console.log('Reviewed',result.review.bundleSha256,'over',result.session.responses,'checked responses with',result.ledgerWrites,'writes.');
   }});
});
if(slot)test('reviews an edit on the packaged Testnet worker',async()=>{
 const {mkdtempSync,readFileSync,rmSync,writeFileSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join,resolve}=await import('node:path');
 // Load the fixture network before the resolver replaces it.
 await import('./independent-review-session.mjs');
 const {publisherResolver,origin:bridge}=await import('./publisher-resolver.mjs'),{slotProbe}=await import('./slot-probe.mjs');
 const raw=readFileSync(join(slot,'publisher-testnet.json')),tmp=mkdtempSync(join(tmpdir(),'prism-reviewer-'));
 // #35 pins each package by name. The new ones are still proposals there.
 const at=process.argv.indexOf('--origin'),[baseFile,modelFile]=at<0?[]:process.argv.slice(at+1);
 const variant=modelFile?'alternate':sha(raw)===studioImage&&'review',accepted=[testnetImage,studioImage];
 let origin=bridge,named=[];
 if(modelFile){
   // Only the model, the request and a receipt together admit this package. The
   // receipt is made up here. The reviewer gets the same files and rebuilds it.
   const {checkOriginFiles}=await import('../verifier/origin-installation.mjs'),{canonical}=await import('../verifier/canonical.mjs');
   const model=readFileSync(modelFile),request=readFileSync(join(slot,'publisher-installation-request.json')),{publisher,scope,imageSha256,entryPointSha256}=JSON.parse(request);
   const receipt=Buffer.from(canonical({type:'prism.publisher.installation.v1',publisher,scope,status:'installed',requestSha256:sha(request),bundleSha256:imageSha256,entryPointSha256,
     ledgerSha256:sha('ledger'),slotSha256:sha('slot'),recoveryReportSha256:sha('recovery')}));
   const pins={modelSha256:sha(model),imageSha256:sha(raw),requestSha256:sha(request),receiptSha256:sha(receipt)};
   const checked=checkOriginFiles({image:raw,model,request,receipt},pins);
   const kept=(name,bytes)=>{writeFileSync(join(tmp,name),bytes,{mode:0o600});return join(tmp,name)};
   named=['--origin',resolve(baseFile),resolve(modelFile),kept('request',request),kept('receipt',receipt),kept('pins',JSON.stringify(pins))];
   origin=checked.request.authorization.origin;accepted.push(checked.request.imageSha256);
 }
 try{
   const resolver=await publisherResolver(raw,()=>{throw Error('Workspace binding bypassed')},undefined,undefined,false,undefined,variant),probe=await slotProbe(slot,tmp,origin,raw,variant);
   await rehearse({raw,edits:[...JSON.parse(readFileSync('models/compiler-release-lineage.json')),{op:'setPublisherTitle',value:'Independent review'}],origin,ledgerSha256:probe.ledgerSha256,writes:probe.writes,
     open(directory){const worker=probe.connection();return {send:(url,init)=>worker.send(url.pathname,init,{PRISM_DIRECTORY:directory}),close:worker.close}},
     async judge({saved,installed,review,reads}){
       const before=probe.writes(),{result,requests}=await review([...reads.slice(0,2),...named,...reads.slice(2)],{step:'reopen'});
       assert.ok(accepted.includes(installed),'Another package');assert.equal(result.review.installation,installed);
       assert.equal(result.review.bundleSha256,saved.bundle);assert.notEqual(saved.bundle,installed);
       assert.equal(result.review.operations,3);assert.equal(result.review.releaseReady,false);
       assert.deepEqual(result.session,{step:'reopen',installation:installed,ledgerSha256:probe.ledgerSha256,responses:requests-1});
       assert.equal(result.ledgerWrites,0);assert.equal(probe.writes(),before);
       console.log('Reviewed',result.review.bundleSha256,'on',installed,'over',result.session.responses,'checked responses. Release admission passed:',result.review.admission.allPassed);
     }});
   assert.deepEqual(resolver.unknown,[]);
   console.log('Reached package',probe.evidence.manifestSha256,'with',probe.evidence.ledgerHeaders,'checked responses and',probe.writes(),'private entries.');
 }finally{rmSync(tmp,{recursive:true,force:true})}
});
