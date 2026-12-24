// Independent controls for the optional edge-dispatch image.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {reviewedDispatchSites} from '../verifier/edge-dispatch-sites.mjs';
import {helpers} from '../verifier/edge-dispatch.mjs';

const raw=readFileSync('build/edge-dispatch.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),'0236dabf2bb9051482a4ba283433bbc1d90ddc1be7de3113205075f20d11d4f1');
const image=JSON.parse(raw),edge='/artifacts/edge-translator-shim.js',text=image.assets[edge].bodyText;
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
const review=runtimeReview(image),rows=review.callbacks.modules.find(m=>m.path===edge).rows;
const sites=[],open=[];
for(const node of tree.body){
 const owner=node.type==='ExportDefaultDeclaration'?'default':node.id?.name;
 if(!helpers.some(([name])=>name===owner))continue;
 const position=p=>p.line*1e6+p.column;
 for(const [i,row] of rows.entries())for(const [j,c] of row.callbacks.entries()){
  if(position(c)<position(node.loc.start)||position(c)>=position(node.loc.end))continue;
  if(!c.reviewed){open.push(owner+'/'+c.name);continue}
  assert.equal(c.reviewed.owner,owner);
  sites.push([i,j]);
 }
}
assert.equal(sites.length,32);
assert.equal(reviewedDispatchSites.length,sites.length);
assert.deepEqual(open,['serveGraphPreview/serveGraphPreview','compareIsolated/compareIsolated',
 'runWorkspaceFlow/runWorkspaceFlow','runWorkspaceFlow/I','runKernelRequest/runKernelRequest',
 'serveEntry/serveEntry','serveEntry/o','serveEntry/z','serveEntry/A','serveEntry/l']);
const check=primitiveReviewSnapshot(image),bare=structuredClone(rows);
for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
const actual=structuredClone(bare);
check(edge,actual,tree);
for(const [i,j] of sites){
 assert.deepEqual(actual[i].callbacks[j],rows[i].callbacks[j]);
 const moved=structuredClone(bare),edited=structuredClone(bare);
 moved[i].callbacks[j].line=tree.loc.end.line+1;
 edited[i].callbacks[j].sha256='0'.repeat(64);
 assert.throws(()=>check(edge,moved,tree),/Moved host helper/);
 assert.throws(()=>check(edge,edited,tree),/Unreviewed host helper/);
}
console.log('32 dispatch reviews, 64 changes refused, 10 open',review.decisions.counts);

// Run the emitted worker against invented rules and in-memory host responses.
const expose='export {dispatchFits,publicHost,spelledWith,edgeDispatch,replayEffect,replayCall,workspaceProtocol,releaseModel,kernelAnswer,DATA_CACHE};';
const inject='export function wire(host,env,boot){execEffect=host;createHostEnv=env;instantiateKernel=boot}';
const w=await import('data:text/javascript;base64,'+Buffer.from(text+'\n'+expose+inject).toString('base64'));
const row={path:'/alt',query:'key',when:{live:false}},url=new URL('https://example.test/alt?key=');
assert.ok(w.dispatchFits(row,url,{live:false}));
assert.ok(!w.dispatchFits(row,url,{live:0}));
assert.ok(!w.dispatchFits(row,new URL('/alt',url),{live:false}));
assert.ok(!w.dispatchFits(row,new URL('/next?key',url),{live:false}));
w.edgeDispatch.hosts.unshift({suffix:'.test',host:'first'},{suffix:'.test',host:'second'});
assert.equal(w.publicHost('example.test'),'first');
assert.equal(w.publicHost('example.invalid'),'example.invalid');
assert.deepEqual(['xy','xx','x','xz',12].map(v=>w.spelledWith({length:2,characters:'xy'},v)),[true,true,false,false,false]);
let calls=0,request,reply;
w.wire(async()=>({ok:true,seq:++calls}),()=>({alloc:x=>x,get:x=>x,imports:{},attach(){}}),
 async()=>({exports:{edge_init:r=>{request=r;return {op:'respond',body:JSON.stringify(reply),status:200}}}}));
const {ledger}=w.releaseModel,state={record:true,known:new Map(),tape:[],assets:new Map()};
const effects=w.edgeDispatch.replay.effects;
effects.readOther={run:'record',method:'POST',ledger:['index']};
effects.collect={each:'batch',op:'fixed',as:'path'};
effects.fixed={answer:{ok:true}};
const one={op:'readOther',url:ledger.origin+ledger.index,method:'POST'};
const run=op=>w.replayEffect(state,op);
const list=await run({op:'collect',batch:['a','b']});
list.results[0].ok=false;
assert.deepEqual(list.results[1],{ok:true});
assert.deepEqual(await run({op:'fixed'}),{ok:true});
for(const change of [{op:'constructor'},{method:'GET'},{url:ledger.origin+ledger.entries}])
 await assert.rejects(run({...one,...change}),/Effect not permitted/);
const first=await run(one);
first.seq=0;
state.record=false;
assert.equal((await run(one)).seq,1);
await assert.rejects(run({...one,body:'other'}),/unavailable publisher input/);
delete state.known;
assert.equal((await run(one)).seq,1);
await assert.rejects(run(one),/Changed external read/);
assert.equal(calls,1);
const protocol=w.workspaceProtocol,params={name:'sample'},rpc=()=>w.replayCall({},params,state);
reply={jsonrpc:protocol.version,id:1,result:{structuredContent:{test:1}}};
assert.deepEqual(await rpc(),{test:1});
assert.deepEqual(JSON.parse(request.bodyText),{jsonrpc:protocol.version,id:1,method:protocol.call,params});
const good=reply;
for(const change of [{id:2},{result:{}},{error:{code:1}}]){
 reply={...good,...change};
 await assert.rejects(rpc(),/Incomplete replay/);
}
const abort=new AbortController();
w.DATA_CACHE.set('drop',1);w.DATA_CACHE.set('keep',1);
const response=w.kernelAnswer({invalidateCacheKeys:['drop'],headers:{'content-type':'text/event-stream'},body:'test'},abort);
abort.abort();
assert.equal(await response.text(),'test');
assert.ok(!w.DATA_CACHE.has('drop')&&w.DATA_CACHE.has('keep'));
console.log('Alternate rules, replay isolation, RPC refusals, cache and abort passed');
