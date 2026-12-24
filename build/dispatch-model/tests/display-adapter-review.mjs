// Check the actual worker and compiled preview projection. The only substituted
// call reads the disposable queue. Bootstrap HTML is parsed, never executed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'parse5';
import {loadHost,sourcePath} from './runtime.mjs';

const raw=readFileSync(process.argv[2]??'build/live-approval.json');
const sha=value=>createHash('sha256').update(value).digest('hex');
const image=JSON.parse(raw),worker=image.assets['/artifacts/edge-translator-shim.js'].bodyText;
const live=worker.includes('{ workspace { version revision } releaseProposals }');
const {edgeDisplay}=JSON.parse(image.assets[sourcePath].bodyText).runtime;
const expected={...JSON.parse(readFileSync('models/edge-display.json')),...JSON.parse(readFileSync('models/publisher-view.json'))};
if(edgeDisplay.preview)Object.assign(expected,JSON.parse(readFileSync('models/edge-response.json')));
assert.deepEqual(edgeDisplay,expected);
const call='const response=await runKernelRequest(a,c,new Request(query,';
assert.equal(worker.split(call).length,2);
const adapter=await loadHost(worker.replace(call,call.replace('runKernelRequest','readQueue'))+`
async function readQueue(kernel,c,request){
 kernel.requests.push([request.method,new URL(request.url).pathname,await request.json()]);
 return kernel.response();
}
export {serveGraphPreview,renderBootstrapAnchorHtml};
`);
const all=(node,tag)=>[...(node.tagName===tag?[node]:[]),...(node.childNodes??[]).flatMap(n=>all(n,tag))];
const text=node=>node.value??(node.childNodes??[]).map(text).join('');
const attr=(node,key)=>node.attrs.find(a=>a.name===key)?.value;
const ipns='test & example',view=edgeDisplay.running;
const render=manifest=>parse(adapter.renderBootstrapAnchorHtml(ipns,'local',[],'offline',manifest));
const running=render(image.manifest);
assert.equal(all(running,'script').length,0);
assert.equal(text(all(running,'h1')[0]),view.title);
assert.equal(text(all(running,'p')[0]),view.description);
assert.equal(text(all(running,'small')[0]),edgeDisplay.publisher);
assert.deepEqual(all(running,'a').map(a=>[text(a),attr(a,'href')]),view.links.map(([title,path])=>[title,'/#'+path]));
assert.deepEqual(all(running,'dt').map(text),view.facts.map(([title])=>title));
assert.deepEqual(all(running,'dd').map(text),view.facts.map(([,key])=>String(key==='ipns'?ipns:image.manifest[key]??'')));
const offline=render(null);
for(const key of ['title','notice','load'])assert.ok(text(offline).includes(edgeDisplay[key]));
assert.equal(attr(all(offline,'textarea')[0],'placeholder'),edgeDisplay.paste);
const button=all(offline,'button').find(b=>attr(b,'id')==='anchorBtn');
assert.equal(attr(button,'disabled'),'');
const scripts=all(offline,'script');
assert.equal(scripts.length,1);
assert.match(text(scripts[0]),/crypto\.subtle\.sign/);
assert.match(text(scripts[0]),/fetch\(REKOR_URL/);
console.log('Publisher and fallback parsed. Inline bootstrap remains outside display review.');
const decoded=await adapter.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const id='a'.repeat(80),revision=sha('revision'),parent=JSON.parse(image.assets[sourcePath].bodyText).parentRevision;
const operations=[{op:'upsert_concern',prism:'otel',payload:{id:'review',summary:'Example <label> & text'}}];
const admission={eligible:true,admissible:true,predecessorOk:true};
const proposal={candidateUuid:id,candidateRevision:revision,expectedRevision:parent,releaseKappa:'blake3:'+sha('release'),status:'ready_to_sign',admission,operations};
for(const engine of ['native','portable']){
 const compiled=engine==='portable'?{parsed:adapter.parseWasmPortable(decoded.wasmBytes)}:await adapter.compileKernel(decoded.wasmBytes);
 async function run(status,rows=[proposal],method='GET',search='candidate='+id,workspace={version:'1.52.0',revision:parent}){
   const requests=[],response=()=>rows instanceof Response?rows:Response.json({data:{workspace,releaseProposals:rows}});
   const reply=await adapter.serveGraphPreview({...decoded,compiled,requests,response},null,new URL('https://fixture.invalid/?'+search),method);
   assert.equal(reply.status,status);
   assert.deepEqual(requests,status===400||status===405?[]:[['POST','/graphql',{query:live?'{ workspace { version revision } releaseProposals }':'{ releaseProposals }'}]]);
   for(const [name,value] of Object.entries({'cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}))
     assert.equal(reply.headers.get(name),value);
   assert.equal(reply.headers.get('x-uor-candidate-revision'),status===200?revision:null);
   assert.equal(reply.headers.get('x-uor-candidate-uuid'),status===200?id:null);
   const body=await reply.text();
   if(status!==200||method==='HEAD')return assert.equal(body,'');
   const asides=all(parse(body),'aside').filter(a=>attr(a,'id')==='graph-preview');
   assert.equal(asides.length,1);
   const [aside]=asides;
   assert.equal(attr(aside,'aria-label'),'Graph preview');
   assert.equal(all(aside,'label').length,0);
   const result=JSON.parse(text(all(aside,'pre')[0]));
   assert.deepEqual(result.operations,operations);
   assert.equal(result.parent,workspace.revision);
   assert.equal(result.releaseKappa,proposal.releaseKappa);
 }
 await run(200);
 await run(200,[{...proposal,status:'approved_ready_to_promote'}]);
 await run(200,[proposal],'HEAD');
 await run(405,[],'POST');
 for(const query of ['','candidate=bad','candidate='+id+'&candidate='+id])await run(400,[],'GET',query);
 for(const bucket of [[],[proposal,proposal],...[{candidateUuid:'e'.repeat(80)},{candidateRevision:'bad'},
   {expectedRevision:revision},{status:'superseded'},{releaseKappa:'unverified'},{operations:[]},
   ...Object.keys(admission).map(key=>({admission:{...admission,[key]:false}}))].map(change=>[{...proposal,...change}])])
   await run(404,bucket);
 await run(503,null);
 await run(503,new Response(null,{status:503}));
 if(live){
   const head={version:'1.53.0',revision:sha('promoted')};
   const prior={status:'promoted',candidateRevision:head.revision,targetVersion:head.version};
   const next={...proposal,expectedRevision:head.revision};
   const preview=(status,rows,workspace=head)=>run(status,rows,'GET',undefined,workspace);
   await preview(200,[prior,next]);
   await preview(404,[prior,proposal]);
   await preview(404,[next]);
   await preview(404,[prior,prior,next]);
   await preview(404,[prior,next],{...head,version:'1.54.0'});
   await preview(404,[prior,next],{...head,revision:'bad'});
   await preview(404,[prior,{...next,stagedArtifacts:[{path:'/index.html'}]}]);
   await preview(503,[prior,next],null);
 }
 console.log(engine,live?'4 successful responses and 24 refusals':'3 successful responses and 17 refusals',sha(raw));
}
