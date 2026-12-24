// Execute the dispatcher extracted from the emitted worker with local host doubles.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
const sha=x=>createHash('sha256').update(x).digest('hex');

export function loadEmittedExecEffect(edgeSource,stubs){
 const match=edgeSource.match(/;const edgeEffectPolicy=(\{[\s\S]*?\})(?=;|\/|\n)/);
 assert.ok(match,'Missing emitted edgeEffectPolicy');
 const policyText=match[1];
 const tree=parse(edgeSource,{ecmaVersion:'latest',sourceType:'module'});
 const fnNode=tree.body.find(n=>n.type==='FunctionDeclaration'&&n.id?.name==='execEffect');
 assert.ok(fnNode,'Missing emitted execEffect');
 const fnSource=edgeSource.slice(fnNode.start,fnNode.end);
 const factory=new Function(
   'stubs',
   `const {PRIVATE_DIRECTORY,directoryEffect,TD,TE,bytesToB64,b64ToBytes,resolveChunkedAsset,fetchImmutable,resolveIpnsCid,fetchWithTimeout,sha256Hex,verifyEd25519,acceptsGrantee,DATA_CACHE} = stubs;\n` +
   `const edgeEffectPolicy = ${policyText};\n` +
   `${fnSource}\n` +
   `return { execEffect, edgeEffectPolicy };`
 );
 return factory(stubs);
}

export async function exerciseExecEffect(edgeSource,expectedPolicy){
 const fetchCalls=[];
 let fetchMode='ok';
 let textThrows=false;
 const cache=new Map();
 const stubs={
   PRIVATE_DIRECTORY:{path:'/proposals.json'},
   directoryEffect:()=>({ok:true,status:200,headers:{'content-type':'application/json'},bodyText:'{"dir":true}'}),
   TD:new TextDecoder(),
   TE:new TextEncoder(),
   bytesToB64:u8=>Buffer.from(u8).toString('base64'),
   b64ToBytes:s=>new Uint8Array(Buffer.from(s,'base64')),
   resolveChunkedAsset:async()=>null,
   fetchImmutable:async(cid,p)=>cid==='missing'?null:{status:200,contentType:'text/plain',body:Buffer.from('imm:'+cid+p)},
   resolveIpnsCid:async()=>'cid-ipns',
   fetchWithTimeout:async(url,init,timeoutMs)=>{
     fetchCalls.push({url,method:init.method,timeoutMs});
     if(fetchMode==='throw')throw Error('boom');
     return {
       ok:true,
       status:200,
       headers:{get:name=>({location:'loc-v','content-type':'application/json','retry-after':'2'})[name]??null},
       text:async()=>{if(textThrows)throw Error('bad body');return 'ok-body';}
     };
   },
   sha256Hex:async data=>sha(Buffer.from(data)),
   verifyEd25519:async(pk)=>pk==='good',
   acceptsGrantee:async()=>true,
   DATA_CACHE:cache
 };

 const {execEffect,edgeEffectPolicy}=loadEmittedExecEffect(edgeSource,stubs);
 assert.deepEqual(edgeEffectPolicy,expectedPolicy);

 // Malformed & unknown ops.
 await assert.rejects(()=>execEffect(null),/Malformed kernel effect/);
 await assert.rejects(()=>execEffect({op:'nope'}),/Unknown host effect nope/);

 // fetch_cid & fetch_cid_batch & batch.
 const assets=new Map([['/a.txt',{contentType:'text/plain',body:Buffer.from('alpha')}]]);
 assert.equal((await execEffect({op:'fetch_cid',path:'/proposals.json'},null,assets)).bodyText,'{"dir":true}');
 assert.equal((await execEffect({op:'fetch_cid',path:'/a.txt'},null,assets)).bodyText,'alpha');
 assert.equal((await execEffect({op:'fetch_cid',path:'/b.txt'},null,assets)).status,502);
 assert.equal((await execEffect({op:'fetch_cid',path:'/b.txt'},'cid-1',assets)).bodyText,'imm:cid-1/b.txt');
 const cidBatch=await execEffect({op:'fetch_cid_batch',paths:['/a.txt','/b.txt']},'cid-1',assets);
 assert.deepEqual(cidBatch.results.map(r=>r.bodyText),['alpha','imm:cid-1/b.txt']);
 const batch=await execEffect({op:'batch',ops:[{op:'sha256',text:'hi'},{op:'fetch_ipns',ipns:'k',path:'/p'}]},null,assets);
 assert.equal(batch.results[0].sha256,sha('hi'));
 assert.equal(batch.results[1].bodyText,'imm:cid-ipns/p');
 assert.equal((await execEffect({op:'fetch_ipns',path:'/proposals.json'},null,assets)).bodyText,'{"dir":true}');
 assert.equal((await execEffect({op:'fetch_ipns',path:'/a.txt'},null,assets)).bodyText,'alpha');

 // fetch: non-HTTPS refused, GET retries, POST non-retrieve does not retry, POST /retrieve retries.
 await assert.rejects(()=>execEffect({op:'fetch',url:'http://example.invalid/x'}),/HTTPS required/);
 fetchMode='ok';
 const okRes=await execEffect({op:'fetch',url:'https://example.invalid/x'});
 assert.equal(okRes.status,200);
 assert.deepEqual(okRes.headers,{location:'loc-v','content-type':'application/json','retry-after':'2'});
 assert.equal(okRes.bodyText,'ok-body');
 textThrows=true;
 const fallbackBody=await execEffect({op:'fetch',url:'https://example.invalid/y'});
 assert.equal(fallbackBody.bodyText,'');
 textThrows=false;

 fetchMode='throw';
 fetchCalls.length=0;
 const getFail=await execEffect({op:'fetch',url:'https://example.invalid/g'});
 assert.equal(getFail.status,504);
 assert.equal(fetchCalls.length,expectedPolicy.fetch.retryAttempts);
 assert.ok(fetchCalls.every(c=>c.timeoutMs===expectedPolicy.fetch.timeoutMs));

 fetchCalls.length=0;
 await execEffect({op:'fetch',url:'https://example.invalid/p',method:'POST'});
 assert.equal(fetchCalls.length,1);

 fetchCalls.length=0;
 await execEffect({op:'fetch',url:'https://example.invalid/api/v1/retrieve',method:'POST'});
 assert.equal(fetchCalls.length,expectedPolicy.fetch.retryAttempts);

 // sha256 & ed25519_verify.
 assert.equal((await execEffect({op:'sha256',base64:Buffer.from('abc').toString('base64')})).sha256,sha('abc'));
 assert.equal((await execEffect({op:'ed25519_verify',publicKeyRaw:'good',text:'hello'})).ok,true);
 assert.equal((await execEffect({op:'ed25519_verify',publicKeyRaw:'good',text:'uor_cap1.tok'})).ok,true);
 assert.equal((await execEffect({op:'ed25519_verify',publicKeyRaw:'bad',text:'hello'})).ok,false);

 // cache_set / cache_get / cache_del + default TTL & clamping.
 await execEffect({op:'cache_set',key:'k1',value:{v:1}});
 const cached=cache.get('k1');
 assert.equal(cached.ttlMs,expectedPolicy.cache.defaultTtlSec*1000);
 assert.deepEqual(await execEffect({op:'cache_get',key:'k1'}),{hit:true,value:{v:1}});
 await execEffect({op:'cache_set',key:'k2',value:2,ttlSec:0.001});
 assert.equal(cache.get('k2').ttlMs,expectedPolicy.cache.minTtlMs);
 await execEffect({op:'cache_set',key:'k3',value:3,ttlSec:999999});
 assert.equal(cache.get('k3').ttlMs,expectedPolicy.cache.maxTtlMs);
 await execEffect({op:'cache_del',key:'k1'});
 assert.deepEqual(await execEffect({op:'cache_get',key:'k1'}),{hit:false,value:null});
 return {opsExercised:10,retryAttemptsObserved:expectedPolicy.fetch.retryAttempts,timeoutMsObserved:expectedPolicy.fetch.timeoutMs,defaultCacheTtlMs:expectedPolicy.cache.defaultTtlSec*1000};
}
