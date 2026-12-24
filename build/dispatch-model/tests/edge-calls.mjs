import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/edge-calls.json');
assert.equal(sha(raw),'378ec355e89e3c733bc616e11cfff44bc0ecbb9e707fb81eee28e28298673408');
const bundle=JSON.parse(raw),source=JSON.parse(bundle.assets[sourcePath].bodyText);
const text=bundle.assets['/artifacts/edge-translator-shim.js'].bodyText;
const calls=source.runtime.edgeCalls;
assert.deepEqual(calls,JSON.parse(readFileSync('models/edge-calls.json')));
assert.equal(text.split(';const edgeCalls='+JSON.stringify(calls)).length,2);
const callbacks=edgeCallbackInventory(bundle).rows.find(row=>row.entry==='runKernelRequest').callbacks;
const get=name=>{
 const rows=callbacks.filter(c=>c.name===name);
 assert.equal(rows.length,1,name);
 const [row]=rows;
 const at=text.split('\n').slice(0,row.line-1).reduce((n,s)=>n+s.length+1,0)+row.column;
 const code=Buffer.from(text.slice(at)).subarray(0,row.bytes).toString();
 assert.equal(sha(code),row.sha256);
 return code;
};
const bytes=x=>new TextEncoder().encode(x);
const old=JSON.parse(readFileSync('../../docs/evidence/combined-primitives.json')).sites;
for(const [name,key] of Object.entries({claims:'identity_claims',session:'oauth_session',permits:'oauth_permits',finalize:'draft_entry'})){
 const code=get(name);
 assert.equal(calls.exports[name],key);
 assert.equal(code,old.find(r=>r.name===name).source.replace('.'+key,'[edgeCalls.exports.'+name+']'));
 const sent=[],a={alloc:x=>(sent.push(x),sent.length),get:x=>({value:x})};
 const exp=Object.fromEntries(Object.values(calls.exports).map(k=>[k,(x,y)=>[k,x,y]]));
 const make=Function('a','exp','e','edgeCalls','return ('+code+')');
 const invoke=model=>make(a,exp,{exports:exp},model)('one','two');
 assert.deepEqual(invoke(calls),{value:[key,1,2]});
 assert.deepEqual(sent,['one','two']);
 const changed=structuredClone(calls);
 changed.exports[name]='other';
 exp.other=()=>123;
 assert.deepEqual(invoke(changed),{value:123});
 exp[key]=()=>{throw Error('refused')};
 assert.throws(()=>invoke(calls),/refused/);
}
assert.equal(get('start'),old[15].source.replace('15000','edgeCalls.streamKeepaliveMs'));
assert.equal(calls.streamKeepaliveMs,15000);
for(const interval of [15000,17001])for(const mode of ['abort','cancel','aborted','error']){
 let tick,cleared=0,closed=0;
 const holder=new AbortController(),sent=[];
 if(mode==='aborted')holder.abort();
 const factory=Function('edgeCalls','c','bytes','TE','setInterval','clearInterval',
   'let ka=null;const stop='+get('stop')+';return {start'+get('start')+',cancel'+get('cancel')+'}');
 const stream=factory({...calls,streamKeepaliveMs:interval},holder,bytes('hello'),new TextEncoder(),(f,ms)=>{assert.equal(ms,interval);tick=f;return 7},
   id=>{assert.equal(id,7);cleared++});
 stream.start({enqueue:v=>{if(mode==='error'&&sent.length)throw Error();sent.push(new TextDecoder().decode(v))},close:()=>closed++});
 if(mode==='aborted'){assert.equal(tick,undefined);assert.equal(closed,1);continue}
 tick();
 if(mode==='abort')holder.abort();
 else if(mode==='cancel')stream.cancel();
 assert.equal(cleared,1);
 assert.equal(closed,Number(mode==='abort'));
 assert.deepEqual(sent,mode==='error'?['hello']:['hello',': keepalive\n\n']);
 stream.cancel();assert.equal(cleared,1);
}
const host=await loadHost(text),portable=process.argv.includes('--portable');
const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const rebuild=async store=>(await boot(host,wasmBytes,store,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
const same=await rebuild(assets);
assert.ok(!same.isError,same.structuredContent.code);
assert.equal(sha(JSON.stringify(same.structuredContent.bundle)),sha(raw));
for(const role of [...Object.keys(calls.exports),'interval']){
 const other=structuredClone(source);
 if(role==='interval')other.runtime.edgeCalls.streamKeepaliveMs=17001;
 else other.runtime.edgeCalls.exports[role]=role==='session'?'draft_entry':'oauth_session';
 const changed=new Map(assets);
 changed.set(sourcePath,{body:Buffer.from(JSON.stringify(other))});
 const refused=await rebuild(changed);
 assert.ok(refused.isError);
 assert.equal(refused.structuredContent.code,'INVALID_RELEASE_SELECTION');
}
console.log(portable?'portable':'native',sha(raw),'four bindings, eight stream cases, exact rebuild, five substitutions refused');
