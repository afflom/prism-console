// J-29 over MCP. An agent uploads a revision in private parts. A cold worker
// recovers it from the ledger, rebuilds the release and stages it. The staged
// records are compared to an independent build before any submission.
// Accounts, keys and the ledger are disposable. No publisher is contacted.
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {createHash,createPublicKey,generateKeyPairSync,sign} from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {parse} from 'acorn';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import * as fixtures from './fixtures.mjs';
import {isolatedLedger} from './release-handoff-testnet.mjs';
import {rebuildReviewSubject} from '../verifier/evidence-review.mjs';
import {partitionLengths} from '../verifier/browser-release.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {readPrivatePart} from '../verifier/private-part-read.mjs';
import {matchReview} from '../verifier/subject.mjs';
import {bundlePath,compareStaging,comparisonRefusals,evidenceRefused,headPath,partLimit,partRefusals,requireClosure,reviewReleaseHandoff,installations,isolatedImages,
 stageLimit,stagePlan,stageRefusals,submissionRefusals,supersededRefusal,compareRows,rowRefusals} from '../verifier/release-handoff.mjs';

const ledgerName='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa';
const sha=v=>createHash('sha256').update(v).digest('hex');
// The contributor build is the default installation. --release-models selects
// the image from bootstrap/release-models.mjs, with the merged admission rules
// and the signing review. --testnet selects the isolated image from #35. It runs
// through its own entry point, with a private ledger binding. --replacement
// does the same with the package proposed to replace it, and --ownership with
// that package after its account ownership fix. --peer-address selects
// the isolated peer consumer with the successor lookup. --handoff-review
// selects the image whose review rules come from the model. The network runner
// imports this file and uses that image.
const direct=process.argv[1]===fileURLToPath(import.meta.url),replacement=['replacement','ownership','peer-address'].find(name=>process.argv.includes('--'+name)),isolated=!direct||Boolean(replacement)||process.argv.includes('--testnet'),other=['release-models','handoff-review'].find(name=>process.argv.includes('--'+name)),integrated=isolated||Boolean(other);
const installation=isolated?isolatedImages[['replacement','ownership','peer-address'].indexOf(replacement)+1]:other??'handoff-files-child';
import {edits} from './handoff-edits.mjs';
import {modeledRelease} from '../verifier/modeled-release.mjs';
export let modeled;
if(process.argv.includes('--modeled')){
 assert.ok(!direct&&!replacement&&!other&&!process.argv.includes('--rehearse')&&process.argv.includes('--config'));
 const config=JSON.parse(fs.readFileSync(process.argv[process.argv.indexOf('--config')+1]));
 modeled={config,...await modeledRelease(config,edits)};
}
const directory='build/',endpoint=new URL(modeled?modeled.installation.origin+'/mcp':isolated?'https://handoff.test/mcp':'https://prism.uor.foundation/mcp');
const installedRaw=modeled?.image??fs.readFileSync(directory+installation+'.json'),installed=JSON.parse(installedRaw);
if(!modeled)assert.equal(sha(installedRaw),installations[installation]);
const uiPath='/artifacts/console-ui-model.json',sourcePath='/artifacts/prism-workspace-source.json';
const operations=[{op:'upsert_concern',prism:'otel',payload:{id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'}}];
const summary='Stage the rebuilt console and kernel';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const progress=(...text)=>console.log('['+Math.round(process.uptime())+'s]',...text);

// The isolated run counts writes and delays reads on the private ledger only.
const databases=isolated?fs.mkdtempSync(join(tmpdir(),'handoff-')):null,ledger=isolated?isolatedLedger(databases,endpoint.hostname,ledgerName):null;
const {capturedPosts,delayIndex}=isolated?{capturedPosts:ledger.posts,delayIndex:ledger.delay}:fixtures;
if(isolated)process.on('exit',()=>{ledger.close();fs.rmSync(databases,{recursive:true,force:true})});

function identity(subject,role='maintainer',privateKey=generateKeyPairSync('ed25519').privateKey){
 const publicKey=createPublicKey(privateKey),jwk=privateKey.export({format:'jwk'}),signature=b=>sign(null,b,privateKey);
 return {subject,role,raw:publicKey.export({format:'jwk'}).x,jwk,sign:signature,
   // The console derives the draft key from the account key, so nothing else
   // has to reach the machine that reviews the draft.
   draftKey:createHash('sha256').update(signature(Buffer.from('uor.draft-box-key.v1:'+subject))).digest('base64url'),
   bearer(){
     const claim='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw:this.raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
     return 'Bearer '+claim+'.'+signature(Buffer.from(claim)).toString('base64url');
   }};
}
// MCP calls over one transport: a worker in this process, or an installation.
function client(fetch,url=endpoint){
 const request=async(actor,name,args)=>{
   const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json',authorization:actor.bearer(),'x-uor-draft-key':actor.draftKey},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
   const {result,error}=await response.json(),value=result?.structuredContent;
   if(error)return {refusal:error.message??String(error)};
   // A prepared statement can be refused inside an otherwise successful reply.
   const verdict=[value,...Object.values(value?.data??{})].find(v=>v?.admissible===false)??value;
   return {value,refusal:result.isError||value.errors?.length||verdict.admissible===false?
     [value.code,value.errors?.[0]?.message,...(verdict.contradictions??[]).map(c=>c.code+': '+c.message)].filter(Boolean).join(' · '):undefined};
 };
 const call=async(...args)=>{const {value,refusal}=await request(...args);if(refusal)throw Error(refusal);return value};
 return {fetch,request,call,draft:actor=>args=>call(actor,'prism_workspace_draft',args),
   gql:async(actor,query,variables)=>(await call(actor,'execute_graphql',{query,variables})).data};
}
// Each worker is a new module instance. Only the ledger survives a restart.
let workers=0;
async function coldWorker(members,portable){
 const host=await loadHost(installed.assets['/artifacts/edge-translator-shim.js'].bodyText+
   '\nexport {resolveEdgeKernel,rekorFetchSortedEntries,verifyRekorEnvelope,uorcEdgeDecode};\n// worker '+ ++workers);
 const decoded=await host.decodeKernelBundle(installed,null,installed.manifest.sha256,0,new Set(),'fixture');
 const publisherDirectory=fixtureDirectory(...members.map(({subject,role,raw})=>({subject,role,publicKey:{raw}})));
 let fetch,entries=host.rekorFetchSortedEntries;
 if(isolated){
   const env=ledger.bind(publisherDirectory);entries=tag=>ledger.entries(tag);
   // The entry point resolves the kernel itself. Static files carry no ledger.
   fetch=async(input,init)=>{
     const request=new Request(input,init),response=await host.default.fetch(request,env);
     if(new URL(request.url).pathname==='/mcp'){assert.equal(response.headers.get('x-prism-ledger'),ledger.ledgerId);ledger.counts.responses++}
     return response;
   };
 }else{
   const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
   const kernel={...decoded,compiled,chunkManifest:new Map(),trustedKeys:new Set(),publisherDirectory};
   fetch=async(input,init)=>{const request=new Request(input,init);return host.runKernelRequest(kernel,null,request,new URL(request.url))};
 }
 return {host,entries,assets:decoded.assets,...client(fetch)};
}
// Count ledger writes made by one attempt that must be refused.
async function refused(name,attempt){
 const before=capturedPosts.length;let reason;
 try{await attempt()}catch(error){reason=error.message}
 assert.ok(reason,name+' was accepted');
 return {case:name,reason:reason.slice(0,240),ledgerWrites:capturedPosts.length-before};
}
const text=asset=>new TextDecoder('utf-8',{fatal:true}).decode(asset.body);
// Run the review code that the console serves. Only screen updates and the
// browser key store are replaced. The submit handler and all checks are used
// as published, and every request goes to the cold worker.
async function publishedConsole(worker,actor,fetch=worker.fetch){
 const script=text(worker.assets.get('/manager-app.js')),html=text(worker.assets.get('/index.html'));
 const model=/<script[^>]*id="uor-model"[^>]*>([\s\S]*?)<\/script>/.exec(html)[1];
 const replaced=['loadExistingCustody','assemblyReadback','pushNotification','renderCustodySummary','signAndPublishPersonalDraft'];
 const declared=new Map();
 for(const node of parse(script,{ecmaVersion:'latest',sourceType:'module'}).body){
   const item=node.type==='ExportNamedDeclaration'?node.declaration:node;
   if(item?.type==='FunctionDeclaration')declared.set(item.id.name,item);
   else if(item?.type==='VariableDeclaration')for(const d of item.declarations)if(d.id.type==='Identifier')declared.set(d.id.name,item);
 }
 const used=new Set();
 const visit=node=>{
   if(Array.isArray(node))return node.forEach(visit);
   if(!node||typeof node.type!=='string')return;
   if(node.type==='Identifier'){
     const item=declared.get(node.name);
     if(item&&!replaced.includes(node.name)&&!used.has(item)){used.add(item);visit(item)}
     return;
   }
   for(const [key,value] of Object.entries(node)){
     if(node.type==='MemberExpression'&&key==='property'&&!node.computed)continue;
     if((node.type==='Property'||node.type==='MethodDefinition')&&key==='key'&&!node.computed)continue;
     if(value&&typeof value==='object')visit(value);
   }
 };
 const roots=['signAndSubmitDraft','draftFiles','loadHandoffFile','state','gql'];
 visit(roots.map(name=>({type:'Identifier',name})));
 const source=[...used].sort((a,b)=>a.start-b.start).map(n=>script.slice(n.start,n.end)).join('\n');
 const releases=[],store={getItem:()=>null,setItem(){},removeItem(){}};
 const page={document:{getElementById:id=>id==='uor-model'?{textContent:model}:null},location:{origin:endpoint.origin,hash:'#scm'},
   localStorage:store,sessionStorage:store,
   fetch(input,init){
     // Node has no document URL. Only the review route may bypass the
     // MCP instrumentation, and it must reach the very same worker.
     if(input==='/reviewed-successor'){
       assert.equal(init.method,'POST');
       assert.equal(init.mode,'same-origin');
       assert.equal(init.redirect,'error');
       return worker.fetch(new URL(input,endpoint),init);
     }
     return fetch(input,init);
   },loadExistingCustody:async()=>{},pushNotification(){},renderCustodySummary(){},
   signAndPublishPersonalDraft(){throw Error('Unexpected personal draft')},assemblyReadback:(_,release)=>releases.push(release)};
 const console_=new Function(...Object.keys(page),source+'\nreturn {'+roots.join(',')+'};')(...Object.values(page));
 const {kty,crv,x,d}=actor.jwk;
 Object.assign(console_.state,{issuance:{certificate:{subject:actor.subject,publicKey:{raw:actor.raw}}},custodyUnissued:false,
   custody:{publicKeyRaw:actor.raw,keyPair:{privateKey:await crypto.subtle.importKey('jwk',{kty,crv,x,d},'Ed25519',false,['sign'])}}});
 return {...console_,releases};
}
// Split at the byte limit, stepping back when the limit falls inside a character.
function split(bytes,width){
 const parts=[];let moved=0;
 for(let from=0;from<bytes.length;){
   let to=Math.min(bytes.length,from+width);
   if(to<bytes.length&&(bytes[to]&192)===128)moved++;
   while(to<bytes.length&&(bytes[to]&192)===128)to--;
   parts.push(bytes.subarray(from,to));from=to;
 }
 return {parts,moved};
}
const envelope=(actor,p)=>({payloadType:p.payloadType??'application/vnd.in-toto+json',payloadBase64:p.payloadBase64,publicKeyRaw:actor.raw,
 signatureBase64:actor.sign(Buffer.from(p.dssePaeBase64??p.paeBase64,'base64')).toString('base64')});
const pae=payload=>Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' '),payload]);
const resign=(actor,statement)=>{
 const payload=Buffer.from(JSON.stringify(statement));
 return envelope(actor,{payloadBase64:payload.toString('base64'),paeBase64:pae(payload).toString('base64')});
};
const statementOf=p=>JSON.parse(Buffer.from(p.payloadBase64,'base64'));
const ledgerBytes=from=>capturedPosts.slice(from).reduce((n,p)=>n+Buffer.from(p.spec.content.envelope.payload,'base64').length*3/4,0);

// Encode, sign and stage every part and the kernel head. The network runner
// uses the same function.
export async function stageRelease(current,author,expected,rows=[],{expectComplete=false}={}){
 const stageMutation='mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}';
 const stage=async(actor,d)=>(await current().gql(actor,stageMutation,{d})).stageReleaseArtifact;
 const encode=async(path,contentType,part,chunkIndex,chunkCount)=>{
   const {chunks}=await current().call(author,'prism_encode_uorc_stage',{path,contentType,contentBase64:part.toString('base64'),chunkIndex,chunkCount,maxChunkBytes:stageLimit});
   assert.equal(chunks.length,1);return chunks[0];
 };
 const refusedEvidence=[],listed=[];
 for(const [path,parts] of expected.parts){
   for(const [i,want] of parts.entries()){
     const {part,...fields}=want,chunk=await encode(path,want.contentType,part,i,parts.length);
     assert.deepEqual(chunk,fields,'Encoded part differs from the independent build '+path+' #'+i);
     if(!expectComplete&&Object.hasOwn(evidenceRefused,path)){
       const r=await refused(path,()=>stage(author,envelope(author,chunk)));
       refusedEvidence.push({path,bytes:part.length,code:/\[([A-Z_]+)\]/.exec(r.reason)?.[1],reason:r.reason,ledgerWrites:r.ledgerWrites});break;
     }
     const {artifactUuid,rekorLogIndex}=await stage(author,envelope(author,chunk));
     rows.push({path,chunkIndex:i,artifactUuid,logIndex:rekorLogIndex,tag:chunk.tagSha256});
     listed.push({kind:'chunk',artifactUuid,label:path,path,blake3:chunk.blake3,tagSha256:chunk.tagSha256,emissionReceipt:chunk.emissionReceipt,admissionSealSha256:chunk.admissionSealSha256,
       predicateSha256:sha(canonical(statementOf(chunk).predicate))});
   }
 }
 const metas=expected.parts.get(bundlePath).map(({tagSha256,blake3})=>({tagSha256,blake3})),{predicate:head,subject:headSubject}=expected.head;
 const prepareHead=async(changes={})=>(await current().gql(author,'mutation($kernelSha256:String!,$kernelBlake3:String!,$kernelBundleBlake3:String!,$bytes:Int!,$kernelChunks:JSON!,$requiredChunkTags:JSON!,$blobTagSha256:String!,$modelKappa:String!,$compressionModelKappa:String!){'+
   'prepareKernelHead(kernelSha256:$kernelSha256,kernelBlake3:$kernelBlake3,kernelBundleBlake3:$kernelBundleBlake3,bytes:$bytes,kernelChunks:$kernelChunks,requiredChunkTags:$requiredChunkTags,blobTagSha256:$blobTagSha256,modelKappa:$modelKappa,compressionModelKappa:$compressionModelKappa)}',
   {...Object.fromEntries(['kernelSha256','kernelBlake3','kernelBundleBlake3','bytes','blobTagSha256','modelKappa','compressionModelKappa'].map(k=>[k,head[k]])),
     kernelChunks:metas,requiredChunkTags:metas.map(m=>m.tagSha256),...changes})).prepareKernelHead;
 const prepared=await prepareHead();
 assert.deepEqual(statementOf(prepared),expected.head,'Prepared kernel head differs from the independent build');
 const headReceipt=await stage(author,envelope(author,prepared)),headTag=headSubject[0].digest.sha256;
 const headRow={path:headPath,chunkIndex:0,artifactUuid:headReceipt.artifactUuid,logIndex:headReceipt.rekorLogIndex,tag:headTag};
 const listedHead={kind:'kernel-head',artifactUuid:headRow.artifactUuid,label:headPath,path:headPath,sha256:head.kernelSha256,blake3:head.kernelBlake3,tagSha256:headTag,
   emissionReceipt:head.emissionReceipt,admissionSealSha256:head.admissionSealSha256,predicateSha256:sha(canonical(statementOf(prepared).predicate))};
 rows.push(headRow);
 return {stage,prepareHead,metas,head,headRow,rows,listed,listedHead,refusedEvidence};
}

// Sign release records with activated predicates for the edge resolver. It reads
// them from the public log, so the isolated run writes them there as well.
async function activate(author,{parts,head}){
 const publish=ledger?.publish??fetch,activated=type=>'https://uor.foundation/predicates/'+type+'/v1';
 const post=async statement=>{
   const {payloadBase64,signatureBase64}=resign(author,statement),b64=s=>Buffer.from(s).toString('base64');
   const pem='-----BEGIN PUBLIC KEY-----\n'+Buffer.concat([Buffer.from('MCowBQYDK2VwAyEA','base64'),Buffer.from(author.raw,'base64url')]).toString('base64')+'\n-----END PUBLIC KEY-----\n';
   await publish('https://rekor.sigstore.dev/api/v1/log/entries',{method:'POST',body:JSON.stringify({apiVersion:'0.0.2',kind:'intoto',spec:{content:{envelope:{
     payloadType:'application/vnd.in-toto+json',payload:b64(payloadBase64),signatures:[{sig:b64(signatureBase64),publicKey:b64(pem)}]}}}})});
 };
 for(const p of parts.get(bundlePath))await post({...statementOf(p),predicateType:activated('uorc-chunk')});
 await post({...head,predicateType:activated('edge-kernel-head')});
}

async function journey(portable){
 const author=identity('uor://release-author'),approver=identity('uor://release-approver'),other=identity('uor://unrelated-member','contributor');
 const archive=identity('uor://range-check'),members=[author,approver,other,archive];
 const restart=()=>coldWorker(members,portable);
 const out={engine:portable?'portable':'native'};
 const prior=stagePlan(installedRaw),live=plan=>activate(author,plan);
 const kernels={compiled:0,interpreted:0};
 if(isolated){
   // The entry point interprets a kernel that it cannot compile. Node also
   // compiles its own small HTTP parser, which must still work.
   const {compile}=WebAssembly;
   WebAssembly.compile=async bytes=>{
     if(bytes.length<1e5)return compile(bytes);
     if(!portable){kernels.compiled++;return compile(bytes)}
     kernels.interpreted++;throw Error('No compiler in this run');
   };
   ledger.trust(author.raw,approver.raw);await live(prior);
 }
 const expectedSource=installed.manifest.sourceBlake3;
 let worker=await restart();
 if(isolated)for(const [path,asset] of worker.assets){
   const response=await worker.fetch(new URL(path,endpoint)),served=Buffer.from(await response.arrayBuffer());
   // The kernel answers every /media/ path itself, and it has no such model.
   if(path==='/media/layers.mp3')assert.equal(response.status,404);
   else assert.ok(response.status===200&&served.equals(Buffer.from(asset.body)),'The entry point serves another '+path);
 }

 // 1. Compile the plan and upload every part. The agent stops after the reply
 // to one write is lost, then continues from its receipts in a new worker.
 const {finish,uploads,uploadCount,...plan}=await worker.call(author,'prism_compile',{action:'rebuild_workspace',context:{view:'handoff',expectedSource,edits,operations,summary,includeUploads:true}});
 assert.equal(plan.releaseReady,false);assert.equal(uploads.length,uploadCount);
 progress(out.engine,'compiled',uploadCount,'private parts');
 const header=finish.arguments,receipts=[],started=capturedPosts.length;
 const confirm=(reply,args)=>{
   const bytes=Buffer.from(args.contentBase64,'base64');
   assert.ok(reply.durable&&reply.sealed&&reply.visibility==='private'&&reply.rawBytes===bytes.length&&reply.blake3==='blake3:'+worker.host.blake3Hex(bytes));
   assert.match(reply.rekorUuid,/^[a-f0-9]{80}$/);return reply.rekorUuid;
 };
 const confirmed=4;
 for(const {arguments:args} of uploads.slice(0,confirmed))receipts.push(confirm(await worker.draft(author)(args),args));
 await worker.draft(author)(uploads[confirmed].arguments);receipts.push('?');
 const interrupted={confirmed,lostReceipts:1,ledgerWrites:capturedPosts.length-started};
 worker=await restart();
 const draft=worker.draft(author),recovering=capturedPosts.length;
 const lag=delayIndex(receipts[0]);
 for(const [i,receipt] of receipts.entries()){
   const args=uploads[i].arguments,{draftId,path,chunkIndex}=args;
   const recordUuid=receipt==='?'?(await draft({action:'get_artifact',draftId,path,chunkIndex})).rekorUuid:receipt;
   receipts[i]=confirm(await draft({...args,action:'resume_artifact',recordUuid}),args);
   assert.equal(receipts[i],recordUuid);
 }
 const resumed={recovered:receipts.length,writesDuringRecovery:capturedPosts.length-recovering,slowIndexReads:lag.hidden};
 for(const {arguments:args} of uploads.slice(receipts.length))receipts.push(confirm(await draft(args),args));
 let n=0;for(const file of header.artifactManifest)for(const chunk of file.chunks)chunk.recordUuid=receipts[n++];
 const saved=await draft(header);assert.ok(saved.durable&&saved.sealed);
 const uploadWrites=capturedPosts.length-started,stored=ledgerBytes(started),repeated=capturedPosts.length;
 for(const [i,{arguments:args}] of uploads.entries())confirm(await draft({...args,action:'resume_artifact',recordUuid:receipts[i]}),args);
 const duplicateRetry={parts:uploads.length,ledgerWrites:capturedPosts.length-repeated};
 // put_artifact is not idempotent. Record what a client that repeats it gets.
 await pause(1100);
 const last=uploads.at(-1).arguments,again=await draft(last);
 const pinned=await draft({action:'get_artifact',draftId:last.draftId,path:last.path,chunkIndex:last.chunkIndex,recordUuid:receipts.at(-1)});
 const files=[];n=0;
 for(const file of header.artifactManifest)files.push({path:file.path,bytes:file.rawBytes,parts:file.chunkCount,largestPart:Math.max(...file.chunks.map(c=>c.rawBytes)),
   movedBoundaries:file.chunks.slice(0,-1).filter(c=>c.rawBytes!==installedPartBytes).length,blake3:file.blake3,receipts:receipts.slice(n,n+=file.chunkCount)});
 out.upload={draftId:header.draftId,manifestReceipt:saved.rekorUuid,partBytes:installedPartBytes,parts:uploads.length,bytes:files.reduce((n,f)=>n+f.bytes,0),
   ledgerBytes:stored,files,interrupted,resumed,ledgerWrites:uploadWrites,duplicateRetry,
   repeatedPut:{ledgerWrites:capturedPosts.length-repeated,newReceipt:again.rekorUuid!==receipts.at(-1),
     pinnedReadUnchanged:pinned.rekorUuid===receipts.at(-1)&&pinned.contentBase64===last.contentBase64}};
 // A superseded draft supplies receipts that a later review must not accept.
 const early={...uploads[1].arguments,draftId:'release-'+'0'.repeat(64)},earlier=(await draft(early)).rekorUuid;
 progress(out.engine,'uploaded and resumed',uploadWrites,'writes');

 // 2. Review from a new worker with the account key and the ledger only. The
 // console code gets no file access. Its compiler input is the saved checkpoint.
 const uploader=workers;worker=await restart();
 const reviewer={uploadedWith:uploader,reviewedWith:workers};
 const reads=[],compiled=[];let intercept=null;
 const view=await publishedConsole(worker,author,async(input,init)=>{
   const response=await worker.fetch(input,init),args=JSON.parse(init.body).params.arguments;
   if(args.context?.checkpoint)compiled.push({view:args.context.view,checkpointBlake3:args.context.checkpointBlake3});
   if(args.action!=='get_artifact')return response;
   const reply=await response.json();
   if(reply.result?.structuredContent?.found)reads.push(args.recordUuid);
   intercept?.(reply.result?.structuredContent);
   return Response.json(reply,{status:response.status});
 });
 const {workspaceDrafts:{drafts}}=await view.gql('query($dk:String){workspaceDrafts(draftKey:$dk)}',{dk:author.draftKey},{requireAuth:true,headers:{'x-uor-draft-key':author.draftKey}});
 const found=drafts.filter(d=>d.kind==='prism.workspace.handoff.v1');
 assert.equal(found.length,1);
 const [release]=found;assert.deepEqual(release.artifactManifest,header.artifactManifest);
 const beforeReview=capturedPosts.length;
 const hold=await refused('unverified release',()=>view.signAndSubmitDraft(release));
 assert.equal(view.releases.length,1,hold.reason);
 assert.equal(hold.reason,'Independent verification pending. No assets were staged.');
 assert.equal(hold.ledgerWrites,0);
 const [{bundle,receipt}]=view.releases,raw=Buffer.from(JSON.stringify(bundle)),reviewedReads=[...reads],compileRequests=[...compiled];
 progress(out.engine,'cold review rebuilt',sha(raw));
 // The independent assembler starts from the reviewed installation and edits.
 const first=['witness-catalog-authority','handoff-release-files'].flatMap(name=>JSON.parse(fs.readFileSync('models/'+name+'.json')));
 // It recognizes the contributor lineage only, so the integrated image has no
 // independent assembly yet and its report says so.
 const independent=integrated?null:await rebuildReviewSubject(fs.readFileSync(directory+'handoff-files-seed.json'),undefined,[...first,...edits],raw);
 if(independent){
  assert.equal(matchReview(independent.identified,receipt),plan.reviewSubjectBlake3);
  progress(out.engine,'independent build matched');
 }
 const getPart=(i,extra={})=>{const {draftId,path,chunkIndex}=uploads[i].arguments;return {action:'get_artifact',draftId,path,chunkIndex,recordUuid:receipts[i],...extra}};
 delayIndex(receipts[1]);await worker.draft(author)(getPart(1));
 const absent=delayIndex(receipts[1],2),late=await refused('late index',()=>worker.draft(author)(getPart(1)));
 assert.match(late.reason,/DRAFT_NOT_FOUND/);assert.equal(absent.hidden,2);
 const slowIndex={missesRecoveredInRequest:1,consecutiveMissesBeforeRefusal:absent.hidden,nextRequestRecovered:(await worker.draft(author)(getPart(1))).found};
 const outside=await worker.request(other,'prism_workspace_draft',getPart(1));
 // Only the smallest multi-part file is reopened for each altered input.
 const reopen=async change=>{
   const copy=structuredClone(release);change(copy.artifactManifest,copy);
   await view.loadHandoffFile(copy,view.draftFiles(copy.artifactManifest).get(uiPath));
 };
 const ui=manifest=>manifest.find(f=>f.path===uiPath),swap=(list,key)=>{[list[0][key],list[1][key]]=[list[1][key],list[0][key]]};
 const cases={
   'altered content':()=>{intercept=row=>{row.contentBase64=(row.contentBase64[0]==='A'?'B':'A')+row.contentBase64.slice(1)};return reopen(()=>{})},
   'altered manifest digest':()=>reopen(m=>{const c=ui(m).chunks[0];c.blake3=c.blake3.replace(/.$/,x=>x==='0'?'1':'0')}),
   'missing manifest part':()=>reopen(m=>ui(m).chunks.pop()),
   'missing ledger record':()=>reopen(m=>{ui(m).chunks[0].recordUuid='f'.repeat(80)}),
   'unordered manifest':()=>reopen(m=>ui(m).chunks.reverse()),
   'exchanged receipts':()=>reopen(m=>swap(ui(m).chunks,'recordUuid')),
   'receipt from an earlier draft':()=>reopen(m=>{ui(m).chunks[0].recordUuid=earlier}),
   'oversized part':()=>reopen(m=>{const f=ui(m),d=partLimit+1-f.chunks[0].rawBytes;f.chunks[0].rawBytes+=d;f.rawBytes+=d}),
   'repeated file':()=>reopen(m=>m.push(structuredClone(ui(m))))
 };
 const partCases=[];
 for(const name of Object.keys(partRefusals)){partCases.push(await refused(name,cases[name]));intercept=null}
 out.recovery={worker:reviewer,compileRequests,parts:reviewedReads.length,receipts:reviewedReads,
   bundleSha256:sha(raw),bundleBytes:raw.length,kernelSha256:bundle.manifest.sha256,reviewSubjectBlake3:receipt.reviewSubjectBlake3,
   independentBuild:independent&&{byteIdentical:independent.assembly.reviewedChild===sha(raw),bundleSha256:independent.assembly.reviewedChild,functions:independent.assembly.assembly.functions,
     assets:independent.assembly.assembly.assets,admission:independent.admission.contradictions.map(c=>c.code)},
   hold:hold.reason,ledgerWrites:capturedPosts.length-beforeReview,slowIndex,otherAccount:{found:outside.value?.found??false,reason:outside.refusal??null},refusals:partCases};
 progress(out.engine,'refused',partCases.length,'altered private reviews');

 // Upload sizes from one byte to the limit, and files up to the whole release.
 const ranged=worker.draft(archive),jsonType='application/json',bounds=[];
 for(const size of [0,1,1024,partLimit-1,partLimit,partLimit+1]){
   const before=capturedPosts.length,r=await worker.request(archive,'prism_workspace_draft',{action:'put_artifact',visibility:'private',draftId:'bounds',path:'/range/'+size+'.txt',
     contentType:'text/plain',chunkIndex:0,chunkCount:1,contentBase64:Buffer.alloc(size,97).toString('base64')});
   bounds.push({bytes:size,stored:r.value?.stored===true,ledgerWrites:capturedPosts.length-before,...r.refusal?{reason:r.refusal}:{}});
 }
 async function roundTrip(path,contentType,bytes,width,{parts,moved}=split(bytes,width)){
   const draftId='range-'+sha(bytes).slice(0,16)+'-'+width,before=capturedPosts.length,ids=[];
   for(const [chunkIndex,part] of parts.entries()){
     new TextDecoder('utf-8',{fatal:true}).decode(part);
     const r=await ranged({action:'put_artifact',visibility:'private',draftId,path,contentType,chunkIndex,chunkCount:parts.length,contentBase64:part.toString('base64')});
     ids.push(r.rekorUuid);
   }
   const writes=capturedPosts.length-before,sealed=ledgerBytes(before),read=(await restart()).draft(archive),back=[];
   for(const [chunkIndex,recordUuid] of ids.entries())back.push(await readPrivatePart(read,{draftId,path,chunkIndex,chunkCount:parts.length,recordUuid,contentType},partLimit));
   const recovered=Buffer.concat(back);
   return {path,bytes:bytes.length,parts:parts.length,partBytes:width,largestPart:Math.max(...parts.map(p=>p.length)),movedBoundaries:moved,ledgerWrites:writes,ledgerBytes:sealed,
     recovered:recovered.length,exact:recovered.equals(bytes),receiptsSha256:sha(ids.join('\n')),firstPart:parts[0].length};
 }
 const unicode=[];
 for(const character of ['é','界','🚀'])for(let splitAt=1;splitAt<Buffer.byteLength(character);splitAt++){
   const r=await roundTrip('/range/unicode-'+Buffer.byteLength(character)+'-'+splitAt+'.txt','text/plain',Buffer.from('a'.repeat(partLimit-splitAt)+character+'tail'),partLimit);
   unicode.push({character,splitAt,firstPart:r.firstPart,exact:r.exact});
 }
 // The widest part size, up to the limit, that would cut a character in two.
 const widest=bytes=>{for(let width=partLimit;width>0;width--)if(split(bytes,width).moved)return width};
 const body=path=>Buffer.from(bundle.assets[path].bodyText),range=[],script='/manager-app.js',page='/index.html';
 // Admission checks each HTML part, so the page also needs the release cuts.
 let offset=0;const cuts=partitionLengths(page,body(page),partLimit).map(n=>body(page).subarray(offset,offset+=n));
 for(const [path,bytes,width,parts] of [[uiPath,body(uiPath),widest(body(uiPath))],[script,body(script),widest(body(script))],
   [page,body(page),partLimit,{parts:cuts,moved:0}],[sourcePath,body(sourcePath),partLimit],[bundlePath,raw,partLimit]]){
   const {firstPart,...row}=await roundTrip(path,bundle.assets[path]?.contentType??jsonType,bytes,width,parts);range.push(row);
   progress(out.engine,'round trip',path,row.bytes,'bytes in',row.parts,'parts');
 }
 Object.assign(out.upload,{bounds,unicode,range});

 // 3. Publish the installed release as the live edge release of the fixture
 // ledger. The production resolver must keep serving it from here on.
 const expected=stagePlan(raw);
 const served=async()=>{
   const {host}=await restart();
   const kernel=await host.resolveEdgeKernel(ledgerName,async()=>{throw Error('No gateway in this fixture')},{authKeys:[author.raw,approver.raw]});
   if(!kernel)return null;
   const assets=Object.fromEntries([...kernel.assets].map(([path,a])=>[path,sha(a.body)]));
   for(const build of [prior,expected]){
     const want=Object.fromEntries(Object.entries(build.bundle.assets).map(([path,a])=>[path,sha(typeof a.bodyText==='string'?a.bodyText:Buffer.from(a.bodyBase64,'base64'))]));
     if(kernel.manifest.sha256===build.bundle.manifest.sha256&&isDeepStrictEqual(assets,want))
       return {bundleSha256:build===prior?sha(installedRaw):sha(raw),kernelSha256:kernel.manifest.sha256};
   }
   throw Error('The edge resolved an unknown release');
 };
 if(!isolated)await live(prior);
 const edge={before:await served()};

 // Stage the rebuilt release through MCP and keep only receipts. The records
 // are read back from the ledger by another worker.
 worker=await restart();
 const staging=capturedPosts.length;
 const {stage,prepareHead,metas,head,headRow,rows,listed,listedHead,refusedEvidence}=await stageRelease(()=>worker,author,expected);
 const stageWrites=capturedPosts.length-staging,stagedLedgerBytes=ledgerBytes(staging);
 progress(out.engine,'staged',stageWrites,'records');

 // Cold readback by tag. The edge verifies each signature before decoding.
 worker=await restart();
 const {host,entries}=worker,fetchRecord=async row=>{
   const entry=(await entries(row.tag)).find(e=>e.uuid===row.artifactUuid);
   assert.ok(entry,'Receipt is not indexed '+row.path);assert.equal(entry.val.logIndex,row.logIndex);
   return {...row,entry:entry.val};
 };
 const records=[];for(const row of rows)records.push(await fetchRecord(row));
 const rebuilt=[];
 for(const r of records.filter(r=>r.path===bundlePath)){
   const statement=await host.verifyRekorEnvelope(r.entry,new Set([author.raw]),true,async()=>{});
   rebuilt.push(host.uorcEdgeDecode(Buffer.from(statement.predicate.uorcChunkBase64,'base64')));
 }
 const comparison=compareStaging(expected,records,author.raw,prior);
 let closure;try{requireClosure(comparison)}catch(error){closure=error.message}
 assert.ok(closure,'Incomplete evidence was accepted');
 edge.afterStaging=await served();

 // Alter one property of the recovered records at a time.
 const at=(list,path,i=0)=>list.findIndex(r=>r.path===path&&r.chunkIndex===i);
 const forge=(row,actor,change)=>{
   const statement=JSON.parse(Buffer.from(row.entry.attestation.data,'base64'));change(statement);
   const {payloadBase64,signatureBase64}=resign(actor,statement),doc=JSON.parse(Buffer.from(row.entry.body,'base64')),env=doc.spec.content.envelope;
   env.payload=Buffer.from(payloadBase64).toString('base64');env.signatures[0].sig=Buffer.from(signatureBase64).toString('base64');
   if(actor!==author){
     const pem=Buffer.from(env.signatures[0].publicKey,'base64').toString();
     const der=Buffer.concat([Buffer.from('MCowBQYDK2VwAyEA','base64'),Buffer.from(actor.raw,'base64url')]).toString('base64');
     env.signatures[0].publicKey=Buffer.from(pem.replace(/\n[^-]+\n/,'\n'+der+'\n')).toString('base64');
   }
   row.entry={...row.entry,body:Buffer.from(JSON.stringify(doc)).toString('base64'),attestation:{data:Buffer.from(payloadBase64,'base64').toString('base64')}};
 };
 const stalePart=prior.parts.get(uiPath).findIndex((p,i)=>p.blake3!==expected.parts.get(uiPath)[i].blake3);
 const js='/manager-app.js',flip=s=>(s[0]==='0'?'1':'0')+s.slice(1);
 const alterations={
   'altered part':r=>forge(r[at(r,js,1)],author,s=>{s.predicate.blake3='blake3:'+'0'.repeat(64)}),
   'missing part':r=>r.splice(at(r,js,1),1),'missing last part':r=>r.splice(at(r,js,expected.parts.get(js).length-1),1),
   'repeated part':r=>r.push({...r[at(r,js)],artifactUuid:'3f28651b144fe93c'+'0'.repeat(64)}),
   'unordered parts':r=>{const a=at(r,js),b=at(r,js,1);[r[a],r[b]]=[r[b],r[a]]},
   'stale part':r=>forge(r[at(r,uiPath,stalePart)],author,s=>Object.assign(s,statementOf(prior.parts.get(uiPath)[stalePart]))),
   'altered tag':r=>forge(r[at(r,js)],author,s=>{s.subject[0].digest.sha256=flip(s.subject[0].digest.sha256)}),
   'altered emission receipt':r=>forge(r[at(r,js)],author,s=>{s.predicate.emissionReceipt.graphqlOp='prepareKernelHead'}),
   'altered admission seal':r=>forge(r[at(r,js)],author,s=>{s.predicate.admissionSealSha256=flip(s.predicate.admissionSealSha256)}),
   'altered signature':r=>{const row=r[at(r,js)],doc=JSON.parse(Buffer.from(row.entry.body,'base64'));
     doc.spec.content.envelope.signatures[0].sig=JSON.parse(Buffer.from(r[at(r,js,1)].entry.body,'base64')).spec.content.envelope.signatures[0].sig;
     row.entry={...row.entry,body:Buffer.from(JSON.stringify(doc)).toString('base64')}},
   'other signer':r=>forge(r[at(r,js)],other,()=>{}),
   'altered attestation':r=>{const row=r[at(r,js)];row.entry={...row.entry,attestation:r[at(r,js,1)].entry.attestation}},
   'unknown file':r=>{r[at(r,js)].path='/unlisted.js'},
   'installed kernel':r=>forge(r.at(-1),author,s=>{s.predicate=structuredClone(prior.head.predicate)}),
   'head without the last part':r=>forge(r.at(-1),author,s=>{s.predicate.kernelChunks.pop();s.predicate.requiredChunkTags.pop()}),
   'head with exchanged parts':r=>forge(r.at(-1),author,s=>{const c=s.predicate.kernelChunks;[c[0],c[1]]=[c[1],c[0]]})
 };
 const comparisonCases=Object.keys(comparisonRefusals).map(name=>{
   const copy=records.map(r=>({...r}));alterations[name](copy);
   try{compareStaging(expected,copy,author.raw,prior)}catch(error){return {case:name,reason:error.message.split('\n')[0]}}
   throw Error(name+' was accepted');
 });
 // The proposal lists each record again. Those rows carry the digest of the
 // whole staged predicate, which a tag or label does not cover.
 const proposed=compareRows(expected,listedHead,listed,records),row=js=>listed.findIndex(p=>p.path===js);
 const rowChanges={
   'changed predicate digest':(_,l)=>{l[row(js)].predicateSha256=flip(l[row(js)].predicateSha256)},
   'changed kernel head digest':h=>{h.predicateSha256=flip(h.predicateSha256)},
   'predicate digest of another part':(_,l)=>{l[row(js)].predicateSha256=l[row(js)+1].predicateSha256},
   'missing predicate digest':(_,l)=>{delete l[row(js)].predicateSha256},
   'missing row':(_,l)=>{l.splice(row(js)+1,1)},'unordered rows':(_,l)=>{const i=row(js);[l[i],l[i+1]]=[l[i+1],l[i]]},
   'receipt of another part':(_,l)=>{l[row(js)].artifactUuid=l[row(js)+1].artifactUuid}
 };
 const rowCases=Object.keys(rowRefusals).map(name=>{
   const [h,l]=structuredClone([listedHead,listed]);rowChanges[name](h,l);
   try{compareRows(expected,h,l,records)}catch(error){return {case:name,reason:error.message.split('\n')[0]}}
   throw Error(name+' was accepted');
 });
 // The same kinds of change sent to the staging service.
 const [sample]=expected.parts.get('/brand-theme.css'),forged=change=>{const s=statementOf(sample);change(s,s.predicate);return resign(author,s)};
 const attempts={
   'altered frame byte':()=>stage(author,forged((_,p)=>{const f=Buffer.from(p.uorcChunkBase64,'base64');f[100]^=1;p.uorcChunkBase64=f.toString('base64')})),
   'altered digest':()=>stage(author,forged((_,p)=>{p.blake3='blake3:'+'0'.repeat(64)})),
   'altered tag':()=>stage(author,forged(s=>{s.subject[0].digest.sha256=flip(s.subject[0].digest.sha256)})),
   'altered emission receipt':()=>stage(author,forged((_,p)=>{p.emissionReceipt.outputBlake3='blake3:'+'0'.repeat(64)})),
   'altered admission seal':()=>stage(author,forged((_,p)=>{p.admissionSealSha256=flip(p.admissionSealSha256)})),
   'part index outside its file':()=>stage(author,forged((_,p)=>{p.chunkIndex=p.chunkCount})),
   'signature over other bytes':()=>stage(author,{...envelope(author,sample),signatureBase64:author.sign(Buffer.from('other')).toString('base64')}),
   'signer differs from session':()=>stage(author,envelope(approver,sample)),
   'head with an unlisted part':async()=>stage(author,envelope(author,await prepareHead({requiredChunkTags:metas.slice(1).map(m=>m.tagSha256)})))
 };
 const serverCases=[];for(const name of Object.keys(stageRefusals))serverCases.push(await refused(name,attempts[name]));
 out.staging={partBytes:stageLimit,ledgerWrites:stageWrites,ledgerBytes:stagedLedgerBytes,comparison,closure,refusedEvidence,
   files:[...expected.parts].filter(([path])=>!comparison.absent.includes(path)).map(([path,parts])=>{
     const own=records.filter(r=>r.path===path);
     return {path,parts:parts.length,bytes:parts.reduce((n,p)=>n+p.rawBytes,0),firstReceipt:own[0].artifactUuid,receiptsSha256:sha(own.map(r=>r.artifactUuid).join('\n'))};
   }),kernelHead:{receipt:headRow.artifactUuid,kernelSha256:head.kernelSha256,bundleBlake3:head.kernelBundleBlake3,parts:metas.length},
   coldReadback:{records:records.length,bundleSha256:sha(Buffer.concat(rebuilt))},comparisonRefusals:comparisonCases,proposalRows:{...proposed,refusals:rowCases},serverRefusals:serverCases};
 progress(out.engine,'compared',records.length,'records');

 // Submission. Each refusal must happen before a candidate is recorded.
 const workspace=async()=>(await worker.gql(author,'{ workspace { version revision } }')).workspace,start=await workspace();
 const testnet=await worker.call(author,'prism_verify_testnet',{operations});
 const contract=JSON.parse(installed.assets[sourcePath].bodyText).graph.authoring.verification;
 const signal=structuredClone(contract.signal);for(const key of contract.telemetry)signal.payload[key]=testnet[key];
 const prepare=async(stagedArtifacts,changes={})=>{
   const p=(await worker.gql(author,'query($targetVersion:String,$expectedRevision:String,$summary:String,$operations:JSON!,$stagedArtifacts:JSON){prepareGraphDeltaStatement(targetVersion:$targetVersion,expectedRevision:$expectedRevision,summary:$summary,operations:$operations,stagedArtifacts:$stagedArtifacts)}',
     {targetVersion:'1.53.0',expectedRevision:start.revision,summary,operations:[...operations,signal],...stagedArtifacts?{stagedArtifacts}:{},...changes})).prepareGraphDeltaStatement;
   assert.ok(p.paeBase64);return p;
 };
 const submit=async d=>{
   const reply=(await worker.gql(author,'mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d})).submitGraphDelta;
   // The rules from #19 return a refusal with every code in a normal reply.
   if(reply.admitted===false)throw Error('ADMISSION_REJECTED ['+reply.contradictions.map(c=>c.code).join(', ')+']: '+reply.contradictions[0].message);
   assert.match(reply.candidateUuid,/^[a-f0-9]{80}$/);
   return reply;
 };
 const propose=async(list,changes)=>submit(envelope(author,await prepare(list,changes)));
 const css=listed.find(p=>p.path==='/brand-theme.css'),worked=listed.find(p=>p.path==='/sw.js'),whole=[listedHead,...listed];
 const proposals={
   'incomplete release':()=>propose(whole),
   'incomplete release signed without preparation':async()=>{
     // The statement size limit admits the head, the first bundle part and every small file.
     const short=[listedHead,...listed.filter(p=>expected.parts.get(p.path).length===1),listed.find(p=>p.path===bundlePath)];
     // Its digests are recomputed, so nothing but the missing evidence is wrong.
     const statement=statementOf(await prepare([css])),{releaseKappa:prior,...core}=statement.predicate,name=statement.subject[1].name;
     assert.equal(prior,'blake3:'+worker.host.blake3Hex(Buffer.from(canonical(core))));assert.ok(name.endsWith(prior));
     assert.equal(statement.subject[1].digest.sha256,sha(canonical(statement.predicate)));
     core.stagedArtifacts=short;
     const releaseKappa='blake3:'+worker.host.blake3Hex(Buffer.from(canonical(core)));
     statement.predicate={...core,releaseKappa};
     statement.subject[1]={name:name.slice(0,-prior.length)+releaseKappa,digest:{sha256:sha(canonical(statement.predicate))}};
     return submit(resign(author,statement));
   },
   'bundle parts without a kernel head':()=>propose(listed),
   'receipt absent from the ledger':()=>propose([{...css,artifactUuid:'3f28651b144fe93c'+'0'.repeat(64)}]),
   'receipt for another file':()=>propose([{...css,artifactUuid:worked.artifactUuid}]),
   'altered part digest':()=>propose([{...css,blake3:worked.blake3}]),
   'superseded base revision':()=>propose(undefined,{expectedRevision:'f'.repeat(64)})
 };
 const submissionCases=[];for(const name of Object.keys(submissionRefusals))submissionCases.push(await refused(name,proposals[name]));
 // Omissions that the earlier images accept, so only the comparison stops them.
 // The replacement images refuse all four themselves.
 const gap=async(name,accept,change)=>{
   let accepted=false,detail;try{detail=await accept();accepted=true}catch(error){detail={reason:error.message.slice(0,240)}}
   const copy=records.map(r=>({...r}));change(copy);let reason=null;
   try{compareStaging(expected,copy,author.raw,prior)}catch(error){reason=error.message.split('\n')[0]}
   return {case:name,serverAccepted:accepted,...detail,comparisonRefused:reason!==null,comparison:reason};
 };
 const stageHead=async changes=>({kind:(await stage(author,envelope(author,await prepareHead(changes)))).kind});
 const serverGaps=[
   await gap('kernel head without the last part',()=>stageHead({kernelChunks:metas.slice(0,-1),requiredChunkTags:metas.slice(0,-1).map(m=>m.tagSha256)}),alterations['head without the last part']),
   await gap('kernel head with exchanged parts',()=>stageHead({kernelChunks:[metas[1],metas[0],...metas.slice(2)]}),alterations['head with exchanged parts']),
   await gap('interface part from the installed revision',async()=>{
     const {part,...old}=prior.parts.get(uiPath)[stalePart],{artifactUuid}=await stage(author,envelope(author,old));
     const {status}=await propose([{...listed.find(p=>p.path===uiPath),artifactUuid,blake3:old.blake3,tagSha256:old.tagSha256,emissionReceipt:old.emissionReceipt,admissionSealSha256:old.admissionSealSha256}]);
     return {status};
   },alterations['stale part']),
   await gap('one of several controller parts',async()=>{
     const {status,candidateUuid}=await propose([listed.find(p=>p.path===js)]);
     const {verified}=await worker.call(author,'prism_verify_countersign_closure',{candidateUuid});
     return {status,closureVerified:verified};
   },r=>r.splice(at(r,js,1),1))
 ];
 out.submission={refusals:submissionCases,serverGaps};
 progress(out.engine,'refused',submissionCases.length,'submissions');

 // A graph-only change goes through approval and promotion. The served kernel
 // and all assets must stay the same. The last step publishes the rebuilt
 // release with activated predicates to show that the check can see a change.
 const graph=await prepare(),candidate=await submit(envelope(author,graph));
 const closed=await worker.call(author,'prism_verify_countersign_closure',{candidateUuid:candidate.candidateUuid});
 const p=candidate.candidateUuid;
 const approval=(await worker.gql(approver,'mutation($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',{p})).prepareReleaseApprovalStatement;
 const {submitReleaseSignature:approved}=await worker.gql(approver,'mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',{p,d:envelope(approver,approval)});
 const promotion=(await worker.gql(approver,'mutation($p:String!){preparePromotionStatement(proposal:$p)}',{p})).preparePromotionStatement;
 const {deployApprovedRelease:deployed}=await worker.gql(approver,'mutation($p:String!,$d:JSON!){deployApprovedRelease(proposal:$p,dsseEnvelope:$d)}',{p,d:envelope(approver,promotion)});
 worker=await restart();
 edge.afterGraphPromotion=await served();
 const after=await workspace();
 // The promoted graph supersedes the base of the saved release draft.
 const later=await publishedConsole(worker,author),stale=await refused('superseded release draft',()=>later.signAndSubmitDraft(release));
 assert.match(stale.reason,supersededRefusal);
 await live(expected);edge.control=await served();
 out.deployment={graphOnly:{stagedArtifacts:statementOf(graph).predicate.stagedArtifacts?.length??0,status:candidate.status,approved:approved.approved,promoted:deployed.promoted,channel:deployed.channel,
   workspaceBefore:start,workspaceAfter:after,closure:{verified:closed.verified,totalArtifacts:closed.totalArtifacts,reason:closed.reason}},supersededDraft:stale,edge};
 if(isolated)out.transport={ledgerSha256:ledger.ledgerId,servedAssets:worker.assets.size-1,kernels,...ledger.counts};
 return {out,raw,bundle};
}
export {installation,activate,client,coldWorker,edits,endpoint,identity,installed,installedRaw,ledger,operations,publishedConsole,summary,uiPath};
const installedPartBytes=JSON.parse(installed.assets[sourcePath].bodyText).graph.handoff.chunkBytes;
const engine=process.argv[process.argv.indexOf('--engine')+1];
if(direct&&process.argv.includes('--engine')){
 assert.ok(['native','portable'].includes(engine));
 const {out,raw,bundle}=await journey(engine==='portable');
 const bytes=a=>typeof a.bodyText==='string'?Buffer.byteLength(a.bodyText):Buffer.from(a.bodyBase64,'base64').length;
 const candidate={bundleSha256:sha(raw),bundleBytes:raw.length,kernelSha256:bundle.manifest.sha256,assets:Object.keys(bundle.assets).length,assetBytes:Object.values(bundle.assets).reduce((n,a)=>n+bytes(a),0)};
 if(isolated)fs.writeFileSync(directory+'release-handoff-candidate-'+(replacement??'testnet')+'.json',raw);
 progress(engine,'finished');
 if(process.send)process.send({out,candidate},()=>process.disconnect());
 else console.log(JSON.stringify(out,null,2));
}else if(direct){
 // Separate processes give each engine its own accounts and ledger.
 const run=name=>new Promise((resolve,reject)=>{
   let result;const child=fork(process.argv[1],['--engine',name,...replacement?['--'+replacement]:isolated?['--testnet']:other?['--'+other]:[]],{execArgv:['--max-old-space-size=2500']});
   child.on('message',m=>{result=m});child.on('exit',code=>code===0&&result?resolve(result):reject(Error(name+' journey exited with '+code)));
 });
 const [native,portable]=await Promise.all([run('native'),run('portable')]);
 assert.deepEqual(native.candidate,portable.candidate);
 const installedKernel=installed.manifest.sha256;
 const report={type:'prism.release-handoff.review.v1',scope:'Isolated workers, disposable accounts and a fixture ledger. No hosted publisher was contacted.',releaseReady:false,installation,
   installed:{bundleSha256:sha(installedRaw),kernelSha256:installedKernel,served:{bundleSha256:sha(installedRaw),kernelSha256:installedKernel}},
   candidate:native.candidate,edits,operations,results:[native.out,portable.out]};
 // Keep the observations when a condition fails, under a name the evidence never uses.
 fs.writeFileSync(directory+'release-handoff-unreviewed-'+installation+'.json',JSON.stringify(report));
 const review=reviewReleaseHandoff(report);
 // The reviewer must notice each kind of missing or weakened observation.
 const caught=[];
 const alteredReports={
   'oversized part':r=>{r.upload.files[1].largestPart=partLimit+1},
   'lost receipt':r=>{r.upload.files[1].receipts.pop()},
   'repeated receipt':r=>{r.upload.files[1].receipts[0]=r.upload.files[1].receipts[1]},
   'write during recovery':r=>{r.upload.resumed.writesDuringRecovery=1},
   'write on duplicate retry':r=>{r.upload.duplicateRetry.ledgerWrites=1},
   'no moved boundary':r=>{for(const f of integrated?r.upload.range:r.upload.files)f.movedBoundaries=0},
   'missing character boundary':r=>{r.upload.unicode.pop()},
   'narrower range':r=>{r.upload.range.pop()},
   'inexact round trip':r=>{r.upload.range[2].exact=false},
   'installed kernel':(r,all)=>{all.candidate.kernelSha256=all.installed.kernelSha256},
   'different rebuild':r=>{r.recovery.bundleSha256='0'.repeat(64)},
   'no independent build':r=>{r.recovery.independentBuild.byteIdentical=false},
   'warm worker':r=>{r.recovery.worker.reviewedWith=r.recovery.worker.uploadedWith},
   'other compiler input':r=>{r.recovery.compileRequests[0].checkpointBlake3='blake3:'+'0'.repeat(64)},
   'write during review':r=>{r.recovery.ledgerWrites=1},
   'accepted altered part':r=>{r.recovery.refusals.shift()},
   'refused for another reason':r=>{r.recovery.refusals[0].reason='Unlock the original account'},
   'claimed complete evidence':r=>{r.staging.comparison.absent=[];r.staging.comparison.complete=true},
   'missing staged part':r=>{r.staging.comparison.parts--},
   'incomplete readback':r=>{r.staging.coldReadback.records--},
   'other staged bundle':r=>{r.staging.coldReadback.bundleSha256='0'.repeat(64)},
   'missing comparison case':r=>{r.staging.comparisonRefusals.pop()},
   'missing predicate digests':r=>{r.staging.proposalRows.rows--},
   'untested predicate digest':r=>{r.staging.proposalRows.refusals.shift()},
   'submission reached the ledger':r=>{r.submission.refusals[0].ledgerWrites=1},
   'hidden server gap':r=>{r.submission.serverGaps.pop()},
   'graph change deployed':r=>{r.deployment.edge.afterGraphPromotion=r.deployment.edge.control},
   'graph change not promoted':r=>{r.deployment.graphOnly.promoted=false},
   'superseded draft accepted':r=>{r.deployment.supersededDraft.reason=''},
   'blind edge check':r=>{r.deployment.edge.control=r.deployment.edge.before},
   'release readiness':(_,all)=>{all.releaseReady=true},
   'hosted claim':(_,all)=>{all.scope='Hosted publisher'},
   'missing engine':(_,all)=>{all.results.pop()},
   ...isolated?{'other engine':r=>{r.transport.kernels={compiled:0,interpreted:1}},'public workspace call':r=>{r.transport.publicWorkspaceCalls=1},'missing binding':r=>{delete r.transport}}:{}
 };
 // The integrated run has no independent assembly to remove. Claiming one is
 // the matching false report.
 if(integrated)alteredReports['no independent build']=r=>{r.recovery.independentBuild={byteIdentical:true,bundleSha256:report.candidate.bundleSha256}};
 for(const [name,change] of Object.entries(alteredReports)){
   const copy=structuredClone(report);change(copy.results[0],copy);
   assert.throws(()=>reviewReleaseHandoff(copy),undefined,name);caught.push(name);
 }
 const output={...report,review:{...review,mutationsCaught:caught}};
 fs.writeFileSync(directory+'release-handoff'+(replacement?'-'+replacement:isolated?'-testnet':other==='release-models'?'-integrated':other?'-model':'')+'.json',JSON.stringify(output,null,2)+'\n');
 if(process.argv.includes('--print'))console.log(JSON.stringify(output,null,2));
 console.log('J-29 private handoff, rebuild and staging comparison passed on',report.results.map(r=>r.engine).join(' and '),'engines.',caught.length,'altered reports rejected. Release remains on hold.');
}
