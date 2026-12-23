// Exact site proposals, without changing the classification.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/measurement-combined.json');
const {image,sites}=JSON.parse(readFileSync('../../docs/evidence/combined-primitives.json'));
assert.equal(image,'b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547');
assert.equal(sha(raw),image);
const bundle=JSON.parse(raw),review=runtimeReview(bundle);
assert.equal(sites.length,19);
assert.equal(new Set(sites.map(x=>x.sha256)).size,19);
const declarations=new Map();
for(const {path,rows} of review.callbacks.modules){
 const text=bundle.assets[path].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const inventories=[rows];
 if(path.endsWith('edge-translator-shim.js'))inventories.push(edgeCallbackInventory(bundle).rows);
 const source=node=>text.slice(node.start,node.end);
 for(const node of tree.body){
   if(node.type==='FunctionDeclaration')declarations.set(node.id.name,source(node));
   if(node.type==='VariableDeclaration')for(const item of node.declarations)
     if(item.id.name==='b64d')declarations.set('b64d',source(item.init));
 }
 function verify(site){
   const owners=tree.body.filter(x=>x.type==='FunctionDeclaration'&&x.id.name===site.owner);
   assert.equal(owners.length,1);
   const start=text.split('\n').slice(0,site.line-1).reduce((n,line)=>n+line.length+1,0)+site.column;
   assert.ok(start>=owners[0].start&&start+site.source.length<=owners[0].end);
   assert.ok(text.startsWith(site.source,start));
   assert.equal(sha(site.source),site.sha256);
   for(const inventory of inventories){
     const hits=inventory.filter(row=>row.entry===site.entry).flatMap(row=>row.callbacks)
       .filter(c=>['name','kind','sha256','line','column','bytes'].every(key=>c[key]===site[key]));
     assert.equal(hits.length,1,site.name);
   }
 }
 for(const site of sites.filter(s=>s.path===path)){
   verify(site);
   for(const patch of [{line:1},{source:site.source+' '},{owner:'absent'},{entry:'absent'},{name:'other'}])
     assert.throws(()=>verify({...site,...patch}),assert.AssertionError);
 }
}
const get=name=>sites.find(s=>s.name===name).source;
const make=(name,ctx={})=>Function(...Object.keys(ctx),'return ('+get(name)+')')(...Object.values(ctx));
const decl=name=>Function('return ('+declarations.get(name)+')')();
const bytes=s=>new TextEncoder().encode(s),base64=a=>Buffer.from(a).toString('base64');
const join=make('joinBytes'),equal=make('sameBytes'),canonical=decl('canonJsonStr');
const encode=make('encode',{bytes,base64}),same=make('same',{canonical});
const decode=make('issuerDecode',{b64ToBytes:decl('b64ToBytes'),bytesToB64:decl('bytesToB64')});
const fromUrl=make('b64uD',{b64d:decl('b64d')});
const digest=make('digest',{canonJsonStr:canonical,UOR_TE:new TextEncoder(),
 releaseDigest:v=>'blake3:'+Buffer.from(blake3(v)).toString('hex')});
for(const text of ['', 'a','ab','abc','\0😄','中文']){
 const parts=[bytes(text),bytes(''),bytes('🌐')],whole=join(parts);
 assert.ok(equal(whole,bytes(text+'🌐')));
 assert.ok(!equal(whole,bytes(text)));
 const changed=whole.slice();changed[0]^=1;
 assert.ok(!equal(whole,changed));
 assert.equal(encode(text),Buffer.from(text).toString('base64'));
 assert.deepEqual(fromUrl(Buffer.from(text).toString('base64url')),bytes(text));
 const value={z:[text],a:1},ordered={a:1,z:[text]};
 assert.ok(same(value,ordered)&&!same(value,{}));
 assert.deepEqual(decode(Buffer.from(JSON.stringify(value)).toString('base64url')),value);
 assert.equal(digest(value),'blake3:'+Buffer.from(blake3(bytes(JSON.stringify(ordered)))).toString('hex'));
}
assert.deepEqual(join([]),new Uint8Array());
for(const text of ['','YQ==','Zh','_w','ew'])assert.throws(()=>decode(text));
const hex=Function('return ('+sites.find(x=>x.owner==='runCrossOsUserInteropCheck').source+')')();
assert.equal(Array.from({length:256},(_,i)=>hex(i)).join(''),Buffer.from(Array.from({length:256},(_,i)=>i)).toString('hex'));
for(const [name,key] of Object.entries({claims:'identity_claims',session:'oauth_session',permits:'oauth_permits',finalize:'draft_entry'})){
 const calls=[],a={alloc:x=>(calls.push(x),calls.length),get:x=>({value:x})};
 const exp={[key]:(x,y)=>[x,y]};
 const adapter=make(name,{a,exp,e:{exports:exp}});
 assert.deepEqual(adapter('first','second'),{value:[1,2]});
 assert.deepEqual(calls,['first','second']);
 exp[key]=()=>{throw Error('refused')};
 assert.throws(()=>adapter(null,null),/refused/);
}
for(const mode of ['abort','cancel','aborted','error']){
 let tick,cleared=0,closed=0;
 const holder=new AbortController(),sent=[];
 if(mode==='aborted')holder.abort();
 const factory=Function('c','bytes','TE','setInterval','clearInterval',
   'let ka=null;const stop='+get('stop')+';return {start'+get('start')+',cancel'+get('cancel')+'}');
 const stream=factory(holder,bytes('hello'),new TextEncoder(),(f,ms)=>{assert.equal(ms,15000);tick=f;return 7},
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
console.log('19 exact sites, 95 altered rows rejected, byte, adapter and stream probes passed.');
