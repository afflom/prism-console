// The upload, cold review and staging steps of release-handoff.mjs against an
// installation over HTTP. It never submits, approves or promotes a release.
//
//   node tests/release-handoff-network.mjs --config <config.json> --dry-run
//   node tests/release-handoff-network.mjs --config <config.json> --stage <staged.json>
//   node tests/release-handoff-network.mjs --config <config.json> --compare <staged.json> --records <export.json>
//   node tests/release-handoff-network.mjs --rehearse [--replacement]
//
// --rehearse serves the same worker on 127.0.0.1 with a private SQLite ledger.
// It proves this runner. It is not an observation of a hosted installation.
const network=globalThis.fetch; // The fixtures replace fetch when they load.
const {default:assert}=await import('node:assert/strict');
const {createHash,createPrivateKey}=await import('node:crypto');
const {default:fs}=await import('node:fs');
const {default:http}=await import('node:http');
const {tmpdir}=await import('node:os');
const {join}=await import('node:path');
const {blake3}=await import('@noble/hashes/blake3');
const {modeled,installation:image,activate,client,coldWorker,edits,endpoint,identity,installed,installedRaw,ledger,operations,publishedConsole,stageRelease,summary}=await import('./release-handoff.mjs');
const {canonical}=await import('../verifier/canonical.mjs');
const {readPrivatePart}=await import('../verifier/private-part-read.mjs');
const {bundlePath,compareRows,compareStaging,encodeInventoryReceipts,evidenceRefused,exportedRecords,hostedInstallation,installationRequest,installations,inventoryReceipts,isolatedImages,replacementRequest,networkFields,partLimit,requireClosure,requireLedger,
 reviewNetworkHandoff,stagePlan}=await import('../verifier/release-handoff.mjs');
const sha=v=>createHash('sha256').update(v).digest('hex'),digest=v=>'blake3:'+Buffer.from(blake3(v)).toString('hex');
const replacement=image!=='publisher-testnet',packageRequests=[installationRequest,replacementRequest];if(replacement)packageRequests.reverse();
const candidateFile='build/release-handoff-candidate-'+(replacement?'replacement':'testnet')+'.json';
const assets=new Map(Object.entries(installed.assets).map(([path,a])=>[path,{body:typeof a.bodyText==='string'?Buffer.from(a.bodyText):Buffer.from(a.bodyBase64,'base64')}]));
const readJson=file=>JSON.parse(fs.readFileSync(file));

// Everything here is checked before the first request.
function prepare(config,rehearsal=false){
 if(!modeled)for(const field of networkFields)assert.ok(config?.[field],'Missing '+field);
 const installation=modeled?.installation??hostedInstallation(config,fs.readFileSync(config.receipt),installedRaw,rehearsal,image);
 const raw=modeled?.raw??fs.readFileSync(candidateFile);
 assert.equal(sha(raw),config.candidateSha256,'Candidate differs from the fixture run');
 const accounts=readJson(config.identities),[author,other]=['author','other'].map(name=>{
   const {subject,jwk}=accounts[name]??{};assert.match(subject??'',/^uor:\/\/./,'Missing identity '+name);
   return identity(subject,undefined,createPrivateKey({key:jwk,format:'jwk'}));
 });
 assert.ok(author.subject!==other.subject&&author.raw!==other.raw,'The two identities must differ');
 const expected=stagePlan(raw),{manifest}=expected.bundle;
 return {installation,author,other,raw,expected,candidate:{bundleSha256:sha(raw),bundleBytes:raw.length,kernelSha256:manifest.sha256}};
}
function plan({installation,author,other,expected,candidate}){
 const staged=[...expected.parts].filter(([path])=>!Object.hasOwn(evidenceRefused,path)),parts=staged.reduce((n,[,p])=>n+p.length,0);
 return {installation,candidate,accounts:modeled?2:{author:author.subject,other:other.subject},steps:[
   'Compare all '+assets.size+' files with the pinned image',
   'Upload the private revision, lose one reply, resume from receipts and read every part back',
   'Rebuild the candidate from the saved draft and compare it with the fixture run',
   'Stage '+parts+' parts of '+staged.length+' files and one kernel head, '+(parts+1)+' ledger writes',
   'Expect '+Object.keys(evidenceRefused).length+' evidence refusals',
   'Stop. The operator exports the '+(parts+1)+' records, and --compare checks them'],
   submits:false,approves:false,promotes:false,requestsSent:0};
}
async function stageHandoff({installation,author,other,raw,expected,candidate},scope,restart=async()=>{},{receipts,rows}={receipts:[],rows:[]},transportOrigin=installation.origin,{expectComplete=false}={}){
 const {ledgerSha256}=installation,seen={responses:0};
 const connect=()=>({assets,...client(async(input,init)=>{
   const url=new URL(new URL(input).pathname,transportOrigin);assert.equal(url.pathname,'/mcp');
   const response=await network(url,{...init,redirect:'error',cache:'no-store'});
   requireLedger(ledgerSha256,response.headers);seen.responses++;return response;
 })});
 // A hosted index can lag. Retry a missing record, never a write.
 const settled=async read=>{
   for(let attempt=1;;attempt++)try{return await read()}catch(error){
     if(attempt===5||!/DRAFT_NOT_FOUND|ARTIFACT_CHUNK_NOT_FOUND/.test(error.message))throw error;
     await new Promise(resolve=>setTimeout(resolve,2000));
   }
 };
 let worker=connect();
 for(const [path,{body}] of assets){
   const file=await worker.call(author,'prism_inspect_artifact',{path,limit:1});
   assert.deepEqual([file.totalBytes,file.blake3],[body.length,digest(body)],'The installation serves another '+path);
 }
 const who=await worker.call(author,'who_am_i',{});
 assert.ok(who.authenticated&&who.uri===author.subject&&who.isMaintainer,'The installation has no maintainer '+author.subject);

 // Upload. The fifth reply is dropped, and a new session continues.
 const {finish,uploads}=await worker.call(author,'prism_compile',{action:'rebuild_workspace',
   context:{view:'handoff',expectedSource:installed.manifest.sourceBlake3,edits,operations,summary,includeUploads:true}});
 const header=finish.arguments,part=i=>uploads[i].arguments;
 const confirm=(reply,args)=>{
   assert.ok(reply.durable&&reply.sealed&&reply.visibility==='private'&&reply.blake3===digest(Buffer.from(args.contentBase64,'base64')),'Unconfirmed private part');
   assert.match(reply.rekorUuid,/^[a-f0-9]{80}$/);return reply.rekorUuid;
 };
 for(let i=0;i<4;i++)receipts.push(confirm(await worker.draft(author)(part(i)),part(i)));
 await worker.draft(author)(part(4));
 await restart();worker=connect();
 const draft=worker.draft(author),{draftId,path,chunkIndex}=part(4);
 receipts.push((await settled(()=>draft({action:'get_artifact',draftId,path,chunkIndex}))).rekorUuid);
 for(let i=5;i<uploads.length;i++)receipts.push(confirm(await draft(part(i)),part(i)));
 // Repeat every part with its receipt. The receipt must stay the same.
 for(const [i,recordUuid] of receipts.entries())
   assert.equal(confirm(await settled(()=>draft({...part(i),action:'resume_artifact',recordUuid})),part(i)),recordUuid);
 let n=0;for(const file of header.artifactManifest)for(const chunk of file.chunks)chunk.recordUuid=receipts[n++];
 const saved=await draft(header);assert.ok(saved.durable&&saved.sealed);
 await restart();worker=connect();
 n=0;for(const file of header.artifactManifest)for(const [chunkIndex,{recordUuid}] of file.chunks.entries()){
   const args=part(n++),back=await settled(()=>readPrivatePart(worker.draft(author),{...args,chunkIndex,recordUuid},partLimit));
   assert.ok(Buffer.from(back).equals(Buffer.from(args.contentBase64,'base64')),'Private readback differs');
 }
 const outside=await worker.request(other,'prism_workspace_draft',{action:'get_artifact',draftId,path,chunkIndex,recordUuid:receipts[4]});
 assert.ok(!outside.value?.found,'Another account read a private part');

 // The served console rebuilds the release from the draft and must hold it.
 const view=await publishedConsole(worker,author),drafts=async()=>(await view.gql('query($dk:String){workspaceDrafts(draftKey:$dk)}',{dk:author.draftKey},
   {requireAuth:true,headers:{'x-uor-draft-key':author.draftKey}})).workspaceDrafts.drafts;
 const [release]=(await drafts()).filter(d=>d.draftId===header.draftId);
 assert.deepEqual(release?.artifactManifest,header.artifactManifest);
 let hold;try{await view.signAndSubmitDraft(release)}catch(error){hold=error.message}
 assert.equal(hold,'Independent verification pending. No assets were staged.');
 const rebuilt=Buffer.from(JSON.stringify(view.releases[0].bundle));
 assert.ok(rebuilt.equals(raw),'The installation rebuilt another release');

 await restart();worker=connect();
 const {listed,listedHead,refusedEvidence}=await stageRelease(()=>worker,author,expected,rows,{expectComplete});
 // Writes are visible only in the ledger, so this runner reports none.
 return {type:'prism.release-handoff.staged.v1',scope,releaseReady:false,outcome:expectComplete?'complete':'incomplete-evidence',installation,candidate,author:{subject:author.subject,publicKeyRaw:author.raw},responses:seen.responses,
   upload:{draftId,manifestReceipt:saved.rekorUuid,parts:uploads.length,receipts,otherAccount:outside.refusal??null},
   recovery:{bundleSha256:sha(rebuilt),hold},ledgerSha256,rows,listed,listedHead,refusedEvidence:refusedEvidence.map(({ledgerWrites,...e})=>e)};
}
// If the run stops, the file keeps the receipts of what was already written.
async function stageTo(path,ready,scope,restart,transportOrigin,{expectComplete=false}={}){
 fs.closeSync(fs.openSync(path,'wx',0o600));
 const written={type:'prism.release-handoff.interrupted.v1',receipts:[],rows:[]},save=value=>fs.writeFileSync(path,JSON.stringify(value,null,2)+'\n');
 const state=await stageHandoff(ready,scope,restart,written,transportOrigin,{expectComplete}).catch(error=>{save(written);throw error});
 save(state);return state;
}
function compareHandoff({installation,author,expected,candidate},state,exported,{expectComplete=false,inventoryOut=null,capture=null}={}){
 assert.ok(!inventoryOut||expectComplete,'Cannot write submission inventory for an incomplete staging');
 assert.equal(state.type,'prism.release-handoff.staged.v1');
 assert.deepEqual([state.installation,state.candidate,state.author.publicKeyRaw],[installation,candidate,author.raw],'Staged for another installation, release or account');
 const {listed,listedHead,refusedEvidence,rows,type,...observed}=state,records=exportedRecords(state,exported);
 const comparison=compareStaging(expected,records,author.raw,stagePlan(installedRaw)),{rows:proposalRows}=compareRows(expected,listedHead,listed,records);
 let closure,inventoryOrder;
 try{requireClosure(comparison)}catch(error){closure=error.message}
 if(expectComplete){
   requireClosure(comparison);
   const encoded=encodeInventoryReceipts(inventoryReceipts(expected,records,author.raw,stagePlan(installedRaw)));
   inventoryOrder=encoded.order;
   if(capture)capture.inventoryBytes=encoded.bytes;
 }
 const outcome=comparison.complete?'complete':'incomplete-evidence';
 return {...observed,outcome,type:'prism.release-handoff.network.v1',
   staging:{comparison,proposalRows,...(closure!==undefined?{closure}:{}),...(inventoryOrder!==undefined?{inventoryOrder}:{}),refusedEvidence}};
}

async function rehearse(){
 const dir=fs.mkdtempSync(join(tmpdir(),'handoff-network-')),file=(name,value)=>{const path=join(dir,name);fs.writeFileSync(path,value);return path};
 const author=identity('uor://network-author'),other=identity('uor://network-member','contributor');
 ledger.trust(author.raw);await activate(author,stagePlan(installedRaw));
 let worker,requests=0,starts=0,header=id=>id,redirect=false,alter=body=>body;
 const restart=async()=>{worker=await coldWorker([author,other],false);starts++};await restart();
 const server=http.createServer(async(request,response)=>{
   requests++;const chunks=[];for await(const chunk of request)chunks.push(chunk);
   if(redirect)return response.writeHead(307,{location:'/elsewhere'}).end();
   const {host,connection,'content-length':_,...headers}=request.headers;
   const reply=await worker.fetch(new URL(request.url,endpoint),{method:request.method,headers,body:Buffer.concat(chunks)});
   const pin=header(reply.headers.get('x-prism-ledger'));
   response.writeHead(reply.status,{'content-type':reply.headers.get('content-type'),...pin?{'x-prism-ledger':pin}:{}}).end(alter(await reply.text()));
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 try{
   // A receipt in the published format. Its digests stand for no installation.
   const receipt={type:'prism.publisher.installation.v1',publisher:'uor://uor.foundation',requestSha256:packageRequests[0],scope:'isolated-testnet',status:'installed',
     bundleSha256:sha(installedRaw),entryPointSha256:sha(installed.assets['/artifacts/edge-translator-shim.js'].bodyText),ledgerSha256:ledger.ledgerId,
     slotSha256:sha('rehearsal slot'),recoveryReportSha256:sha('rehearsal recovery')},bytes=canonical(receipt);
   const people=(a,b)=>JSON.stringify({author:{subject:a.subject,jwk:a.jwk},other:{subject:b.subject,jwk:b.jwk}});
   const config={origin:'http://127.0.0.1:'+server.address().port,receipt:file('receipt.json',bytes),receiptSha256:sha(bytes),ledgerSha256:ledger.ledgerId,
     identities:file('identities.json',people(author,other)),candidateSha256:sha(fs.readFileSync(candidateFile))};
   const refusals=[],refuse=async(name,reason,attempt)=>{
     const writes=ledger.posts.length,before=requests;let message;
     try{await attempt()}catch(error){message=(error.message+' '+(error.cause?.message??'')).split('\n')[0].trim()}
     assert.match(message??'accepted',reason,name);assert.equal(ledger.posts.length,writes,name+' reached the ledger');
     refusals.push({case:name,reason:message,requestsSent:requests-before});
   };
   const changed={...receipt,bundleSha256:sha('other image')},stable={...config,origin:'https://prism.uor.foundation'};
   const offline=async(name,reason,change,rehearsal=true)=>{await refuse(name,reason,async()=>prepare({...config,...change},rehearsal));assert.equal(refusals.at(-1).requestsSent,0)};
   for(const field of networkFields)await offline('missing '+field,RegExp('^Missing '+field+'$'),{[field]:undefined});
   await offline('wrong receipt digest',/^Unauthenticated receipt bytes/,{receiptSha256:sha('other')});
   await offline('receipt for another image',/^Receipt differs from the requested installation/,{receipt:file('changed.json',canonical(changed)),receiptSha256:sha(canonical(changed))});
   // The two packages differ in image, request and entry point. A receipt with
   // the other package's image, its request, or both does not pass.
   const swap={bundleSha256:installations[isolatedImages.find(name=>name!==image)],requestSha256:packageRequests[1]};
   for(const [name,part] of [['image',{bundleSha256:swap.bundleSha256}],['request',{requestSha256:swap.requestSha256}],['image and request',swap]]){
     const bytes=canonical({...receipt,...part});
     await offline('receipt with the other package '+name,/^Receipt differs from the requested installation/,{receipt:file('other-'+name.length+'.json',bytes),receiptSha256:sha(bytes)});
   }
   await refuse('the other package as the expected image',/^Another package/,async()=>hostedInstallation(config,Buffer.from(bytes),installedRaw,true,isolatedImages.find(name=>name!==image)));
   if(replacement)await refuse('the replacement in a hosted run',/^The operator has not selected this image/,async()=>hostedInstallation({...config,origin:'https://testnet.example'},Buffer.from(bytes),installedRaw,false,image));
   await offline('other ledger digest',/^Receipt names another ledger/,{ledgerSha256:sha('other')});
   await offline('stable host',/^The stable host is not a Testnet installation/,stable,false);
   await offline('stable host with a final dot',/^The stable host is not a Testnet installation/,{origin:'https://prism.uor.foundation.'},false);
   await offline('local server in a hosted run',/^The installation is reached over https/,{},false);
   await offline('loopback name in a hosted run',/^A hosted run needs a hosted installation/,{origin:'https://localhost:8443'},false);
   await offline('remote server in a rehearsal',/^A rehearsal stays on this machine/,{origin:'https://testnet.example'});
   await offline('other candidate',/^Candidate differs from the fixture run/,{candidateSha256:sha('other')});
   await offline('one identity for both accounts',/^The two identities must differ/,{identities:file('same.json',people(author,author))});
   const ready=prepare(config,true),scope='local-rehearsal',attempt=()=>stageHandoff(ready,scope);
   const before=requests,dryRun=plan(ready);assert.equal(requests,before);
   header=()=>sha('other');await refuse('other ledger header',/^Response from another ledger/,attempt);assert.equal(refusals.at(-1).requestsSent,1);
   header=()=>null;await refuse('missing ledger header',/^Response from another ledger/,attempt);assert.equal(refusals.at(-1).requestsSent,1);
   header=id=>id;redirect=true;await refuse('redirect',/redirect/,attempt);assert.equal(refusals.at(-1).requestsSent,1);
   redirect=false;alter=body=>body.replaceAll(/blake3:[a-f0-9]{64}/g,'blake3:'+'0'.repeat(64));
   await refuse('another installed image',/^The installation serves another/,attempt);alter=body=>body;

   // The ledger changes after the third stored part. The receipts are kept.
   let began=ledger.posts.length;header=id=>ledger.posts.length-began>3?sha('other'):id;
   const stopped=join(dir,'stopped.json');await assert.rejects(stageTo(stopped,ready,scope),/Response from another ledger/);
   const kept=readJson(stopped);assert.equal(kept.receipts.length,3);assert.equal(ledger.posts.length-began,4);header=id=>id;

   began=ledger.posts.length;const staged=join(dir,'staged.json');await stageTo(staged,ready,scope,restart);
   const state=readJson(staged),ledgerWrites=ledger.posts.length-began;
   assert.equal(ledgerWrites,state.upload.parts+1+state.rows.length);
   await refuse('existing result file',/EEXIST/,()=>stageTo(staged,ready,scope));
   const exported={type:'prism.testnet.ledger-export.v1',ledgerSha256:ledger.ledgerId,entries:await ledger.read('log/entries/retrieve',{entryUUIDs:state.rows.map(r=>r.artifactUuid)})};
   const report=compareHandoff(ready,state,exported),copy=change=>{const c=structuredClone({state,exported});change(c.exported,c.state);return ()=>compareHandoff(ready,c.state,c.exported)};
   const entry=(e,i)=>Object.values(e.entries[i])[0];
   await refuse('record missing from the export',/^Record is not in the export/,copy(e=>e.entries.splice(3,1)));
   await refuse('exchanged records',/^Log index changed|^Altered|^Invalid/,copy(e=>{const [a,b]=[entry(e,3),entry(e,4)],body=a.body;a.body=b.body;b.body=body}));
   await refuse('altered record',/^Altered ledger statement/,copy(e=>{entry(e,3).attestation.data=entry(e,4).attestation.data}));
   await refuse('export from another ledger',/^Export from another ledger/,copy(e=>{e.ledgerSha256=sha('other')}));
   await refuse('staged part left out',/^Missing part|^Missing or added/,copy((_,s)=>s.rows.splice(s.rows.findIndex(r=>r.path===bundlePath)+1,1)));
   await refuse('state from another installation',/^Staged for another/,copy((_,s)=>{s.installation.receiptSha256=sha('other')}));
   await refuse('rehearsal offered as hosted',/^Not a publisher Testnet observation/,()=>reviewNetworkHandoff(report,ready.installation));
   // The hosted review accepts the same observations only under the hosted scope.
   reviewNetworkHandoff({...report,scope:'publisher-testnet'},ready.installation);
   await refuse('claimed readiness',/./,()=>reviewNetworkHandoff({...report,scope:'publisher-testnet',releaseReady:true},ready.installation));
   assert.equal(ledger.counts.publicWorkspaceCalls,0);
   const {installation:{origin,...installation},...rest}=report;
   const output={...rest,installation,note:'Local HTTP server on 127.0.0.1 with a private SQLite ledger, disposable accounts and a sample receipt. No hosted installation was contacted.',
     dryRun:{steps:dryRun.steps,requestsSent:0},workerStarts:starts,interrupted:{receiptsKept:kept.receipts.length,writesBeforeStop:4},ledgerWrites,publicWorkspaceCalls:0,refusals};
   fs.writeFileSync('build/release-handoff-'+(replacement?'replacement-':'')+'network.json',JSON.stringify(output,null,2)+'\n');
   console.log('Local rehearsal passed.',report.responses,'responses checked,',ledgerWrites,'ledger writes,',report.staging.comparison.receipts,'records compared,',refusals.length,'refusals. Not a hosted run.');
 }finally{server.close();fs.rmSync(dir,{recursive:true,force:true})}
}

const option=name=>{const at=process.argv.indexOf('--'+name);return at<0?null:process.argv[at+1]};
const expectComplete=process.argv.includes('--complete');
const inventoryOut=option('inventory-out');
const loopback=option('rehearsal-loopback');
if(loopback!==null){
 assert.ok(loopback&&!loopback.startsWith('--'),'Missing --rehearsal-loopback URL');
 const u=new URL(loopback);
 assert.ok(u.origin===loopback&&(u.protocol==='http:'||u.protocol==='https:')&&u.hostname==='127.0.0.1'&&u.port,
   'Rehearsal loopback must be an exact http(s)://127.0.0.1:<port> origin');
}
if(process.argv.includes('--rehearse'))await rehearse();
else{
 assert.ok(option('config'),'Missing --config. Use --dry-run, --stage or --compare with it, or --rehearse alone.');
 const ready=prepare(modeled?.config??readJson(option('config')));
 if(process.argv.includes('--dry-run'))console.log(JSON.stringify(plan(ready),null,2));
 else if(option('stage')){
   const state=await stageTo(option('stage'),ready,loopback?'local-rehearsal':'publisher-testnet',undefined,loopback??undefined,{expectComplete});
   console.log('Staged',state.rows.length,'records. Not compared yet. The operator now exports them by receipt.');
 }else{
   assert.ok(option('compare')&&option('records'),'Choose --dry-run, --stage, or --compare with --records');
   assert.ok(!inventoryOut||expectComplete,'Cannot write submission inventory for an incomplete staging');
   const state=readJson(option('compare')),capture={};
   const report=compareHandoff(ready,state,readJson(option('records')),{expectComplete,inventoryOut,capture});
   if(loopback){
     assert.equal(state.scope,'local-rehearsal','Expected local-rehearsal scope');
     assert.equal(report.scope,'local-rehearsal','Expected local-rehearsal scope');
     assert.throws(()=>reviewNetworkHandoff(report,ready.installation,{expectComplete}),/Not a publisher Testnet observation/);
     reviewNetworkHandoff({...report,scope:'publisher-testnet'},ready.installation,{expectComplete});
   }else{
     reviewNetworkHandoff(report,ready.installation,{expectComplete});
   }
   if(inventoryOut)fs.writeFileSync(inventoryOut,capture.inventoryBytes,{mode:0o600,flag:'wx'});
   console.log(JSON.stringify(report,null,2));
 }
}
