// Disconnected coverage of private receipt and file checks. No release credit.
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {draftReader} from '../verifier/browser-handoff.mjs';
import {sha} from '../verifier/browser-capture.mjs';

const paths=['/workspace/edit.json','/manager-app.js'];
const terms={read:'get_artifact',tool:'prism_workspace_draft',generated:'generated'};
const source={runtime:{handoffReview:{terms,limits:{partBytes:38500}}},
  graph:{handoff:{files:paths.map(path=>({path,role:'revision'}))}}};
const digest=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
const draftId='private-draft';
const reads=[];
const artifactManifest=paths.map(path=>{
 const buffers=['first','last'].map(text=>Buffer.from(path+text));
 const contentType='text/plain',chunkCount=buffers.length;
 const chunks=buffers.map((b,chunkIndex)=>{
   const recordUuid=sha(b)+'a'.repeat(16);
   const chunk={recordUuid,chunkIndex,rawBytes:b.length,blake3:digest(b)};
   const args={action:'get_artifact',draftId,path,chunkIndex,recordUuid};
   const row={draftId,path,chunkIndex,chunkCount,contentType,found:true,durable:true,sealed:true,visibility:'private',
     rekorUuid:recordUuid,contentBase64:b.toString('base64'),blake3:chunk.blake3,rawBytes:b.length};
   const meta={httpStatus:200,ledgerSha256:sha('ledger'),requestDigest:sha(JSON.stringify(args)),responseDigest:sha(JSON.stringify(row))};
   reads.push({args,row,meta});
   return chunk;
 });
 const value=Buffer.concat(buffers);
 return {path,contentType,chunkCount,rawBytes:value.length,blake3:digest(value),chunks};
});
async function replay(mutate=()=>{}){
 const reader=draftReader(source);
 const input=structuredClone({reads,queue:{status:200,data:{drafts:[{draftId,artifactManifest}]}}});
 mutate(input.reads,input.queue.data.drafts[0].artifactManifest,input.queue);
 for(const {args,row,meta} of input.reads)await reader.observe(args,row,meta);
 return reader.evidence(input.queue);
}
const actual=await replay();
assert.equal(actual.summary.parts,4);
assert.equal(actual.summary.files,2);
assert.doesNotMatch(JSON.stringify(actual),/private-draft|manager-app|contentBase64|rekorUuid/);
assert.deepEqual(await replay(r=>r.reverse()),actual);
const changes=[
 r=>r[0].args.action='resume_artifact',r=>r[0].meta.ledgerSha256=sha('different'),
 r=>r.pop(),r=>delete r[0].args.recordUuid,r=>r[1].row.rekorUuid=r[0].row.rekorUuid,
 r=>r[0].row.draftId='wrong',r=>r[0].row.path=paths[1],r=>r[0].row.chunkIndex=1,
 r=>r[0].row.contentBase64=r[1].row.contentBase64,r=>r[0].row.contentType='text/html',
 r=>r[0].row.visibility='public',r=>r[0].row.sealed=false,r=>r[0].row.durable=false,
 r=>r[0].row.found=false,r=>r[0].row.blake3=r[1].row.blake3,r=>r[0].meta.httpStatus=403,
 (_,f)=>f[0].chunks.reverse(),(_,f)=>f[0].rawBytes++,(_,f)=>f[0].blake3=f[1].blake3,
 (_,f)=>f[0].chunks[0].blake3=f[1].chunks[0].blake3,(_,f)=>f[0].chunks[0].recordUuid=f[1].chunks[0].recordUuid,
 (r,f)=>{r.splice(2);f.pop()},(_,f,q)=>q.errors=[{}],(_,f,q)=>q.data.drafts.push(q.data.drafts[0])
];
for(const mutate of changes)assert.equal(await replay(mutate),null,String(mutate));
console.log('J-29 complete private manifest matched, altered readbacks refused',changes.length);

// Intercepted Chromium. The final refresh after dismissal must not replace
// J-29's queue, or change the default evidence used for a graph draft.
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createSessionRecorder} from '../verifier/browser-capture.mjs';
const bundle=JSON.parse(readFileSync('build/handoff-files-child.json'));
bundle.assets['/artifacts/prism-workspace-source.json'].bodyText=JSON.stringify(source);
const ledger={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:sha('installed'),ledgerSha256:sha('ledger')};
const rec=createSessionRecorder({bundleBytes:Buffer.from(JSON.stringify(bundle)),ledger});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const origin='https://handoff.test',page=await browser.newPage();
 await rec.attachPage(page,origin);
 let drafts=[{draftId,artifactManifest}],alter=false;
 await page.route('**/*',route=>{
   const r=route.request();
   if(r.url()===origin+'/')return route.fulfill({contentType:'text/html',body:'<title>SCM fixture</title>'});
   const {name,arguments:args}=r.postDataJSON().params;
   let content;
   if(name==='execute_graphql')content={data:{workspaceDrafts:{drafts}}};
   else{
     const {row}=reads.find(x=>x.args.recordUuid===args.recordUuid);
     content=alter?{...row,contentBase64:'YQ=='}:row;
   }
   return route.fulfill({headers:{'x-prism-ledger':ledger.ledgerSha256},json:{result:{structuredContent:content}}});
 });
 await page.goto(origin);
 const call=async(name,args)=>{
   await page.evaluate(params=>fetch('/mcp',{method:'POST',body:JSON.stringify({method:'tools/call',params})}).then(r=>r.json()),{name,arguments:args});
   await rec.flush();
 };
 const list=()=>call('execute_graphql',{query:'query { workspaceDrafts }'});
 const read=i=>call('prism_workspace_draft',reads[i].args);
 const j29='J-29-zero-host-web-agent-release-handoff';
 await list();
 const first=rec.evidenceForStep('workspaceDrafts');
 for(const i of [0,1,2])await read(i);
 assert.equal(rec.evidenceForStep('workspaceDraftArtifact'),null);
 await read(3);
 const proof=rec.evidenceForStep('workspaceDraftArtifact');
 assert.deepEqual(proof.summary,actual.summary);
 drafts=[];
 await list();
 assert.deepEqual(rec.evidenceForStep('workspaceDrafts',j29),first);
 assert.notDeepEqual(rec.evidenceForStep('workspaceDrafts'),first);
 assert.deepEqual(rec.evidenceForStep('workspaceDraftArtifact'),proof);
 alter=true;
 await read(3);
 assert.equal(rec.evidenceForStep('workspaceDraftArtifact'),null);
 assert.equal(rec.responsesOffLedger,0);
 console.log('J-29 queue retained across dismissal, partial and damaged reads refused in Chromium');
}finally{await browser.close()}
