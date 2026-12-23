// Run the installed reader as #36 will: the author's process serves an isolated
// installation over HTTPS, and a separate process with the real network function
// reads it. Accounts, keys, receipt and certificate authority are disposable.
// No publisher is contacted.
// node tests/installed-reader-review.mjs [--slot PACKAGE --origin BASE MODEL CHANGES | --issuer JOURNEYS BASE CHANGES]
// The two options need a checkout that also has #35's package helpers. --issuer
// packages a new origin with its own issuer keys. JOURNEYS is a checkout of #27.
import assert from 'node:assert/strict';
import {execFileSync,fork} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const sha=x=>createHash('sha256').update(x).digest('hex'),self=fileURLToPath(import.meta.url),args=process.argv.slice(2);
const started=performance.now(),note=text=>console.log(Math.round((performance.now()-started)/1000)+'s',text);
const at=name=>args.indexOf('--'+name)+1;

if(args[0]==='serve')await serve(args[1]);
else if(args[0]==='read')await read();
else{
 const dir=mkdtempSync(join(tmpdir(),'prism-installed-')),cert=join(dir,'cert.pem');
 execFileSync('openssl',['req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost',
   '-keyout',join(dir,'key.pem'),'-out',cert],{stdio:'ignore'});
 const options={execArgv:['--expose-gc','--max-old-space-size=2600'],serialization:'advanced'};
 const server=fork(self,['serve',dir,...args],options),stopped=new Promise(done=>server.once('exit',done));
 const message=()=>new Promise((done,fail)=>{const exit=code=>fail(Error('The installation stopped with '+code));server.once('exit',exit);server.once('message',m=>{server.off('exit',exit);done(m)})});
 try{
   const run=await message();note('Authored two generations on '+run.inputs.root);
   const reader=fork(self,['read'],{...options,env:{...process.env,NODE_EXTRA_CA_CERTS:cert}});
   reader.send(run);
   assert.equal(await new Promise(done=>reader.once('exit',done)),0,'The reader failed');
   const counted=message();server.send('count');const {writes,requests}=await counted;
   assert.equal(writes,run.writes,'The installation recorded a write by the reader');
   note('The reader made '+requests+' HTTPS requests and no writes');
 }finally{server.kill();await stopped;rmSync(dir,{recursive:true,force:true})}
}

async function serve(dir){
 // Load the fixture ledger last. runtime.mjs refuses every request.
 const {fixtureDirectory,loadHost}=await import('./runtime.mjs'),{capturedPosts}=await import('./fixtures.mjs');
 const {newKey}=await import('./independent-review-session.mjs'),{remote,sha}=await import('./reader-session.mjs');
 const {storeWorkspaceAssembler}=await import('../verifier/install-assembler.mjs'),{replaceWidth,reviseWidth}=await import('./chunk-policy-inputs.mjs');
 const {canonical}=await import('../verifier/canonical.mjs'),https=await import('node:https');
 const built=at('issuer')?await(await import('./issuer-peer.mjs')).buildIssuerPeer(join(dir,'issuer'),args[at('issuer')],true,false,true,true):undefined;
 const slot=built?.root??(at('slot')?args[at('slot')]:undefined),records=JSON.parse(readFileSync('models/compiler-release-lineage.json'));
 const who={account:'uor://review-owner',key:newKey(),draftKey:randomBytes(32).toString('base64url')};
 const directory=fixtureDirectory({subject:who.account,role:'maintainer',publicKey:{raw:who.key.x}});
 const file=slot?join(slot,'publisher-testnet.json'):'build/handoff-files-seed.json',raw=readFileSync(file),bundle=JSON.parse(raw);
 let address='https://prism.uor.foundation',ledgerSha256=sha('separate ledger'),handle,writes=()=>capturedPosts.length,installation;
 let identity={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:sha('receipt'),ledgerSha256};
 if(slot){
   const {publisherResolver}=await import('./publisher-resolver.mjs'),{slotProbe}=await import('./slot-probe.mjs'),{checkOriginFiles}=await import('../verifier/origin-installation.mjs');
   const [base,modelFile,changes]=built?[args[at('issuer')+1],join(dir,'issuer','origin.json'),args[at('issuer')+2]]:args.slice(at('origin')),model=readFileSync(modelFile),request=readFileSync(join(slot,'publisher-installation-request.json'));
   const {publisher,scope,imageSha256,entryPointSha256}=JSON.parse(request);address=JSON.parse(model).origin;
   await publisherResolver(raw,()=>{throw Error('Workspace binding bypassed')},undefined,undefined,false,undefined,{fixtureIssuer:sha(raw)});
   // The resolver answers an unpinned package only under its own test name.
   const answer=globalThis.fetch,named=new URL(address).hostname;
   globalThis.fetch=(url,init)=>answer(String(url).replace(/(\?|&)(name=_(?:uor|dnslink)\.)([^&]+)/,(all,mark,name,host)=>host===named?mark+name+'review.test':all),init);
   const probe=await slotProbe(slot,mkdtempSync(join(dir,'slot-')),address,raw,{issuer:true,imageSha256:sha(raw),manifest:sha(readFileSync(join(slot,'SHA256SUMS'))),...built?{keys:built.keys}:{}});
   ledgerSha256=probe.ledgerSha256;writes=probe.writes;
   const receipt=Buffer.from(canonical({type:'prism.publisher.installation.v1',publisher,scope,status:'installed',requestSha256:sha(request),bundleSha256:imageSha256,entryPointSha256,
     ledgerSha256,slotSha256:sha('slot'),recoveryReportSha256:sha('recovery')}));
   const pins={modelSha256:sha(model),imageSha256:sha(raw),requestSha256:sha(request),receiptSha256:sha(receipt),...changes?{changes:changes.split(',')}:{}};
   identity=checkOriginFiles({image:raw,model,request,receipt},pins).ledger;
   const kept=(name,bytes)=>{writeFileSync(join(dir,name),bytes,{mode:0o600});return join(dir,name)};
   installation={base:resolve(base),model:resolve(modelFile),request:kept('request',request),receipt:kept('receipt',receipt),pins:kept('pins',JSON.stringify(pins))};
   const worker=probe.connection();handle=(url,init)=>worker.send(url.pathname,init,{PRISM_DIRECTORY:directory});
 }else{
   const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText),decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
   const kernel={...decoded,compiled:await host.compileKernel(decoded.wasmBytes),publisherDirectory:directory};
   handle=async(url,init)=>{const {body,status,headers}=await host.runKernelRequest(kernel,null,new Request(url,init),url);const own=new Headers(headers);own.set('x-prism-ledger',ledgerSha256);return new Response(body,{status,headers:own})};
 }
 let requests=0;
 // The worker knows its own address. TLS ends here, on the loopback interface.
 const server=https.createServer({key:readFileSync(join(dir,'key.pem')),cert:readFileSync(join(dir,'cert.pem'))},async(incoming,reply)=>{
   try{
     requests++;const chunks=[];for await(const chunk of incoming)chunks.push(chunk);
     const {host,connection,'content-length':_,'transfer-encoding':__,'accept-encoding':___,...headers}=incoming.headers,body=Buffer.concat(chunks);
     const response=await handle(new URL(incoming.url,address),{method:incoming.method,headers,...body.length?{body}:{}});
     reply.writeHead(response.status,Object.fromEntries([...response.headers].filter(([name])=>name!=='content-length')));reply.end(Buffer.from(await response.arrayBuffer()));
   }catch(error){reply.writeHead(500);reply.end();console.error(error.message)}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 // The author works in this process. Only the reader uses the listener.
 const active=remote({origin:address==='https://prism.uor.foundation'?'https://author.test':address,identity},async(url,{method,headers,body})=>handle(new URL(url.pathname,address),{method,headers,body}));
 const expectedSource=bundle.manifest.sourceBlake3,model=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const authored=await active.session(who,async(draft,compile)=>{
   const edits=[records[0],replaceWidth(model.runtime.services['compiler.chunks'])],next=[records[1],reviseWidth],name='two-generations';
   const built=await compile({action:'rebuild_workspace',context:{view:'bundle',expectedSource,edits}});
   const first=(await draft({action:'save_revision',expectedSource,edits,expectedCheckpoint:built.checkpointBlake3})).reference;
   const assembler=(await storeWorkspaceAssembler(draft)).reference;
   const event=async(expectedRevision,event,fields={})=>(await draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',draftId:name,expectedRevision,operations:[{event,...fields}]})).rekorUuid;
   const head=await event(await event('new','provision',{reference:first,instance:built.bundleBlake3}),'start');
   const {owner}=await draft({action:'list',kind:'testnet-instances'});
   const {successor}=await draft({action:'run_testnet',draftId:name,expectedSource,expectedRevision:head,draftState:{owner,head},edits:next});
   const second=(await draft({action:'save_revision',reference:first,expectedSource,edits:next})).reference;
   const upgraded=await event(head,'upgrade',{reference:second,instance:successor.bundleBlake3}),recovered=await event(upgraded,'rollback');
   return {assembler,firstReference:first,secondReference:second,testnet:{name,head:recovered,firstBundleBlake3:built.bundleBlake3},
     expectedFirstBundleSha256:sha(JSON.stringify(built.bundle)),expectedSecondBundleBlake3:successor.bundleBlake3,expectedSecondKernelSha256:successor.kernel.sha256};
 });
 const {assembler,...run}=authored;
 process.send({run,port:server.address().port,writes:writes(),address,
   inputs:{type:'prism.installed-reader.v1',origin:installation?address:'https://localhost:'+server.address().port,identity,root:sha(raw),directory,subject:who.account,
     reviewer:{key:who.key,draftKey:who.draftKey},assembler,...installation?{installation}:{}}});
 requests=0;
 process.on('message',()=>process.send({writes:writes(),requests}));
}

async function read(){
 const {run,port,inputs}=await new Promise(done=>process.once('message',done)),network=globalThis.fetch;
 // Another checkout calls this from its own directory.
 const elsewhere=mkdtempSync(join(tmpdir(),'prism-elsewhere-'));process.chdir(elsewhere);
 const {installedReader}=await import('./installed-reader.mjs'),{generateKeyPairSync}=await import('node:crypto');
 assert.equal(globalThis.fetch,network,'The reader replaced the network function');
 // A modeled address does not resolve here, so only that case names the port.
 const send=inputs.installation?(url,init)=>fetch('https://localhost:'+port+url.pathname,init):undefined,open=change=>installedReader({...inputs,...change},send);
 const other=generateKeyPairSync('ed25519').privateKey.export({format:'jwk'}),wrong='0123456789abcdef'.repeat(4);
 // Every missing or mismatched input fails before a request is sent.
 let refused=0;
 for(const name of ['origin','identity','root','directory','subject','reviewer','assembler']){assert.throws(()=>open({[name]:undefined}),name);refused++}
 for(const [change,reason] of [[{type:'other'},assert.AssertionError],[{note:1},/Unknown operator input/],[{origin:'https://prism.uor.foundation'},/stable|another address/],[{reviewer:{...inputs.reviewer,key:other}},/certified reviewer key/],
   [{subject:'uor://another'},/must name one reviewer/],[{image:wrong},/Name a lineage/],[{lineage:'lineage-'+wrong+'@'+wrong},/Name a lineage/],[{assembler:'assembler-'+wrong},/full assembler reference/],
   [{identity:{...inputs.identity,ledgerSha256:'0'}},assert.AssertionError],...inputs.installation?[[{root:wrong},/another root/],[{installation:{...inputs.installation,pins:undefined}},/full path/]]:[]]){assert.throws(()=>open(change),reason);refused++}
 // These need an answer from the installation, but still write nothing.
 for(const [change,reason] of [[{reviewer:{key:{x:inputs.reviewer.key.x},draftKey:inputs.reviewer.draftKey,token:'not-a-session'}},/refused the reviewer|did not sign/],
   [{reviewer:{...inputs.reviewer,draftKey:wrong.slice(0,43)}},Error],[{assembler:inputs.assembler.replace(/@.*/,'@'+wrong)},Error],
   ...inputs.installation?[]:[[{identity:{...inputs.identity,ledgerSha256:wrong}},/ledger differs/]]]){
   const reader=open(change);await assert.rejects(reader.check(),reason);reader.close();refused++;
 }
 const reader=open();
 try{
   const checked=await reader.check();
   assert.equal(checked.reviewerKey,'sha256:'+sha(inputs.reviewer.key.x));note('Signed in as '+checked.reviewerKey.slice(0,23)+'… with '+refused+' refusals before');
   await assert.rejects(reader.engines(),/Review both generations first/);
   const {reviews,sessions}=await generations(reader.driver(),run);
   assert.equal(reviews[0].bundleSha256,run.expectedFirstBundleSha256);
   assert.deepEqual(sessions.map(s=>[s.step,s.installation,s.ledgerSha256]),['first-review','second-review'].map(step=>[step,inputs.root,inputs.identity.ledgerSha256]));
   assert.ok(sessions.every(s=>s.responses>0));note('Reviewed '+reviews.map(r=>r.bundleSha256));
   const engines=await reader.engines(),used=engines[0].generations.map(g=>g.widths[0].used);
   assert.deepEqual(engines.map(e=>e.engine),['native','portable']);assert.deepEqual(used,[46000,32768,24576]);
   assert.deepEqual(engines[0].generations.map(g=>g.bundleSha256),[inputs.root,...reviews.map(r=>r.bundleSha256)]);
   note('Both engines rebuilt the chain and used widths '+used+', parent refusals '+engines[0].parentRefusals);
 }finally{reader.close();process.chdir('/');rmSync(elsewhere,{recursive:true,force:true})}
 process.disconnect();
}
// Use #36's own review step when this checkout has it.
async function generations(driver,run){
 const theirs=await import('../verifier/self-generation-session.mjs').catch(error=>{if(error.code!=='ERR_MODULE_NOT_FOUND')throw error});
 if(theirs){note('Using runIndependentReviews');return theirs.runIndependentReviews({...driver,...run});}
 const {reviewWith,reader,openActive,reviewer,trustedRoot,assemblerReference}=driver,{name,head}=run.testnet,results=[];
 for(const [step,args] of [['first-review',[run.firstReference]],['second-review',[run.secondReference,'--testnet',name,head]]])
   results.push(await reviewWith(reader,await openActive(),reviewer,[trustedRoot,...args,'--assembler',assemblerReference],{step}));
 const [one,two]=results.map(r=>r.review);
 assert.equal(two.testnet.compiler.sha256,one.bundleSha256);assert.equal(two.bundleBlake3,run.expectedSecondBundleBlake3);assert.equal(two.kernelSha256,run.expectedSecondKernelSha256);
 return {reviews:[one,two],sessions:results.map(r=>r.session)};
}
