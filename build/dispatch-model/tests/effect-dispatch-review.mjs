// Independent review of the worker's effect dispatcher on the combined image.
// Runs the served execEffect on random effects and compares every answer, and
// every call that it makes, with the conditions written out again below.
//   node tests/effect-dispatch-review.mjs [count] [build/image.json]
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
const args=process.argv.slice(2),N=Number(args.find(a=>/^\d+$/.test(a))??40000),file=args.find(a=>a.endsWith('.json'))??'build/transaction-editor.json';
const raw=readFileSync(file),image=JSON.parse(raw),text=image.assets['/artifacts/edge-translator-shim.js'].bodyText,source=JSON.parse(image.assets[sourcePath].bodyText),clone=structuredClone;
const {edgeEffectPolicy:policy,directory}=source.runtime,b64=x=>Buffer.from(x).toString('base64');
const node=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>n.declaration??n).find(n=>n.id?.name==='execEffect');
const given=['PRIVATE_DIRECTORY','edgeEffectPolicy','directoryEffect','TD','TE','bytesToB64','b64ToBytes','resolveChunkedAsset','resolveIpnsCid','fetchImmutable','fetchWithTimeout','sha256Hex','verifyEd25519','acceptsGrantee','DATA_CACHE','Date'];
const make=new Function(...given,text.slice(node.start,node.end)+'\nreturn execEffect;');

// ---- a world: what the release holds and how the network answers
let seed=1;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},one=a=>a[rnd(a.length)];
const cap=policy.delegatedPrefix,paths=['/proposals.json','proposals.json','//proposals.json','/proposals.json/','/PROPOSALS.json','./proposals.json','/a.js','a.js','/part','part','/none','',undefined,null,7];
function effect(depth=0){
 const op=one([...policy.allowedOps,...policy.allowedOps,'exec','',undefined,'Fetch']);
 const e={op};
 if(op==='batch'){if(depth<2)e.ops=one([undefined,[],Array.from({length:1+rnd(3)},()=>effect(depth+1))]);return e}
 if(op==='fetch_cid'||op==='fetch_ipns')return {...e,path:one(paths),ipns:'k51',method:one([undefined,'HEAD','GET'])};
 if(op==='fetch_cid_batch')return {...e,paths:one([undefined,[],[one(paths),one(paths)]])};
 if(op==='fetch')return {...e,url:one(['https://a.test/x','https://a.test/retrieve','http://a.test','HTTPS://a.test','https:/a','ftp://a',undefined,' https://a.test']),method:one([undefined,'GET','get','POST','DELETE']),headers:one([undefined,{a:'b'}]),...one([{},{body:'text'},{body:''},{bodyBase64:b64('bytes')}])};
 if(op==='sha256')return {...e,...one([{text:'a'},{base64:b64('a')},{},{text:0}])};
 if(op==='ed25519_verify')return {...e,publicKeyRaw:one(['good','good','bad','throws']),signatureBase64:'sig',urlSafeSig:one([undefined,true,false]),...one([{text:'plain'},{text:cap+'body.x'},{text:cap+'body.x'},{text:cap},{text:cap.slice(0,-1)},{text:cap.toUpperCase()},{text:' '+cap},{dataBase64:b64('data')},{},{text:null},{text:5},{text:{}}])};
 if(op?.startsWith('cache'))return {...e,key:one(['k','new']),value:one(['v',null]),ttlSec:one([undefined,0,1,60,1e9,'5','x'])};
 return e;
}
const plan=n=>{seed=n*7919+13;return {effect:effect(),cid:one(['cid','cid','cid',null]),kernel:one(['full','map','none']),bearer:one([null,'Bearer x']),online:one([true,true,false]),status:one([200,404]),failures:rnd(4),grant:one([true,false]),age:one([0,500,2999,3000,4000,1e9]),ttl:one([undefined,1000,60000,1,1e12])}};
function world(p,log){
 const encode=t=>new TextEncoder().encode(t),assets=new Map([['/a.js',{body:encode('A'),contentType:'text/a'}]]),chunkManifest=new Map([['/part',{name:'part'}],['/lost',{}]]),trustedKeys=new Set(['t']);
 let left=p.failures;const cache=new Map([['k',{at:1e12-p.age,ttlMs:p.ttl,val:'old'}]]),say=(...x)=>log.push(clone(x));
 return {kernel:p.kernel==='full'?{assets,chunkManifest,trustedKeys}:p.kernel==='map'?assets:null,cache,given:{
  PRIVATE_DIRECTORY:directory,edgeEffectPolicy:p.policy??policy,directoryEffect:k=>{say('directory');return {private:true}},TD:new TextDecoder(),TE:new TextEncoder(),bytesToB64:b=>Buffer.from(b).toString('base64'),b64ToBytes:t=>new Uint8Array(Buffer.from(t,'base64')),
  resolveChunkedAsset:async(spec,keys)=>{say('chunk',spec.name,[...keys]);return {body:encode('P'),contentType:'text/p'}},resolveIpnsCid:async k=>{say('ipns',k);return '/ipfs/named'},
  fetchImmutable:async(cid,path,method)=>{say('immutable',cid,path,method);return p.online?{status:p.status,contentType:'text/n',body:method==='HEAD'?null:encode('N')}:null},
  fetchWithTimeout:async(url,init,ms)=>{say('fetch',url,{...init,body:init.body===undefined?null:String(init.body)},ms);if(left-->0)throw Error('down');return new Response('answer',{status:p.status,headers:{'content-type':'text/r','x-secret':'hidden',location:'/l'}})},
  sha256Hex:async b=>createHash('sha256').update(b).digest('hex'),verifyEd25519:async(key,sig,bytes,safe)=>{say('verify',key,sig,Buffer.from(bytes).toString(),safe);if(key==='throws')throw Error('key');return key==='good'},
  acceptsGrantee:async(e,k,c,bearer)=>{say('grant',e.text,c,bearer);return p.grant},DATA_CACHE:cache,Date:{now:()=>1e12}}};
}

// ---- the same, in my own words
async function expected(e,p,w,log){
 const say=(...x)=>log.push(clone(x)),fail=m=>{throw Error(m)},miss={ok:false,status:502,headers:{},bodyText:''};
 const ops=['batch','fetch_cid','fetch_cid_batch','fetch_ipns','fetch','sha256','ed25519_verify','cache_get','cache_set','cache_del'];
 if(!e||!e.op)fail('Malformed kernel effect');
 if(!ops.includes(e.op))fail('Unknown host effect '+e.op);
 const found=(type,t)=>({ok:true,status:200,headers:{'content-type':type},bodyText:t,bodyBase64:b64(t)});
 // The publisher directory never comes from the release or the network.
 const read=async(kind,path,ipns,method,cid)=>{
  if(path==='/proposals.json'||path==='proposals.json'){say('directory');return {private:true}}
  const name=String(path||''),key=name[0]==='/'?name:'/'+name;
  if(key==='/a.js'&&p.kernel!=='none')return found('text/a','A');
  if(kind==='cid'&&key==='/part'&&p.kernel==='full'){say('chunk','part',['t']);return found('text/p','P')}
  if(kind==='ipns'){say('ipns',ipns);cid='/ipfs/named'}else if(!cid)return miss;
  say('immutable',cid,path,method||'GET');
  return !p.online?miss:{ok:true,status:p.status,headers:{'content-type':'text/n'},bodyText:method==='HEAD'?'':'N',bodyBase64:method==='HEAD'?null:b64('N')};
 };
 if(e.op==='batch')return {many:e.ops??[]};
 if(e.op==='fetch_cid')return read('cid',e.path,null,e.method,p.cid);
 if(e.op==='fetch_ipns')return read('ipns',e.path,e.ipns,e.method);
 if(e.op==='fetch_cid_batch')return {results:await Promise.all((e.paths??[]).map(x=>read('cid',x,null,undefined,p.cid)))};
 if(e.op==='fetch'){
  if(typeof e.url!=='string'||!e.url.startsWith('https://'))fail('HTTPS required for outbound host effect');
  const again=(e.method??'GET').toUpperCase()==='GET'||e.url.endsWith('/retrieve'),body=e.bodyBase64?'98,121,116,101,115':e.body===undefined?null:e.body;
  for(let i=0;i<(again?2:1);i++){say('fetch',e.url,{method:e.method??'GET',headers:e.headers??{},body},15000);if(i>=p.failures)return {ok:p.status===200,status:p.status,headers:{location:'/l','content-type':'text/r','retry-after':''},bodyText:'answer'}}
  return {ok:false,status:504,headers:{},bodyText:'outbound_fetch_error:down'};
 }
 if(e.op==='sha256')return {sha256:createHash('sha256').update(e.base64?'a':String(e.text??'')).digest('hex')};
 if(e.op==='ed25519_verify'){
  // A capability is only good with its grant. Text that is no text is refused.
  if(e.text!=null&&typeof e.text!=='string')return {ok:false};
  say('verify',e.publicKeyRaw,'sig',e.dataBase64?'data':e.text??'',e.urlSafeSig===true);
  if(e.publicKeyRaw!=='good')return {ok:false};
  if(!e.text?.startsWith('uor_cap1.'))return {ok:true};
  say('grant',e.text,p.cid,p.bearer);return {ok:p.grant};
 }
 const limit=x=>Math.min(86400000,Math.max(1000,x));
 if(e.op==='cache_get'){const hit=e.key==='k'&&p.age<limit(p.ttl??3000);return {hit,value:hit?'old':null}}
 if(e.op==='cache_set'){w.now=[e.key,{at:1e12,ttlMs:limit((Number(e.ttlSec)||3)*1000),val:e.value}];return {ok:true}}
 w.gone=e.key;return {ok:true};
}
async function outcome(run){try{return {value:await run()}}catch(e){return {error:e.message}}}
async function serve(p,log){const w=world(p,log),run=make(...given.map(k=>w.given[k]));return {...await outcome(()=>run(clone(p.effect),p.cid,w.kernel,p.bearer)),cache:[...w.cache]}}
async function oracle(e,p,log){
 const w={},r=await outcome(()=>expected(e,p,w,log));
 if(!r.value?.many)return r;
 const parts=[];for(const x of r.value.many)parts.push(await oracle(x,p,log));
 return parts.some(x=>x.error)?{error:'batch'}:{value:{results:parts.map(x=>x.value)}};
}
const flat=log=>log.map(x=>JSON.stringify(x)).sort(),tally={};
for(let n=0;n<N;n++){
 const p=plan(n),a=[],b=[];if(p.effect.op==='batch'&&JSON.stringify(p.effect).includes('cache_'))continue;
 const got=await serve(p,a),want=await oracle(p.effect,p,b),tag=n+' '+JSON.stringify(p);
 if(want.error==='batch')assert.ok(got.error,tag);else{assert.equal(got.error,want.error,tag);assert.deepEqual(got.value,want.value,tag)}
 // Retries share one counter, so a batch of fetches is compared by its other calls.
 if(want.error!=='batch'&&!(p.effect.op==='batch'&&JSON.stringify(p.effect).includes('"fetch"')))assert.deepEqual(flat(a),flat(b),tag);
 if(p.effect.op==='cache_set')assert.deepEqual(new Map(got.cache).get(p.effect.key),{at:1e12,ttlMs:Math.min(86400000,Math.max(1000,(Number(p.effect.ttlSec)||3)*1000)),val:p.effect.value});
 if(p.effect.op==='cache_del')assert.ok(!new Map(got.cache).has(p.effect.key));
 tally[p.effect.op??'none']=(tally[p.effect.op??'none']??0)+1;
}
console.log(tally);

// ---- every value of the policy decides something
const silent=[];let tried=0;
const edits=[];(function visit(x,path){if(x&&typeof x==='object'){Object.keys(x).forEach(k=>visit(x[k],[...path,k]));if(Array.isArray(x))x.forEach((v,i)=>edits.push([path.join('.')+' without '+(typeof v==='string'?v:i),m=>path.reduce((o,k)=>o[k],m).splice(i,1)]));return}
 edits.push([path.join('.')+' = '+x,m=>{path.slice(0,-1).reduce((o,k)=>o[k],m)[path.at(-1)]=typeof x==='number'?x+1:'~'+x}])})(policy,[]);
for(const [label,edit] of edits){
 const m=clone(policy);edit(m);tried++;let seen=false;
 for(let n=0;n<Math.min(N,12000)&&!seen;n++){const p=plan(n),a=[],b=[];const x=await serve(p,a),y=await serve({...p,policy:m},b);seen=JSON.stringify([x,flat(a)])!==JSON.stringify([y,flat(b)])}
 if(!seen)silent.push(label);
}
console.log(tried,'changes to the policy,',silent.length,'never seen:',silent);

// ---- no service asks for a signature over one value and a grant in another
const both=[],one1=[];
for(const [name,s] of Object.entries(source.runtime.services))(function visit(x){if(!x||typeof x!=='object')return;if(x.op==='ed25519_verify'){one1.push(name);const {text:t,dataBase64:d}=x;if(t&&d&&!(t.$optional?.$when&&JSON.stringify(d.$optional?.$when?.[0])===JSON.stringify({$not:t.$optional.$when[0]})))both.push(name)}Object.values(x).forEach(visit)})(s);
assert.deepEqual(both,[]);console.log(one1.length,'signature requests in the kernel, none with both a text and data');
console.log(createHash('sha256').update(raw).digest('hex'));
