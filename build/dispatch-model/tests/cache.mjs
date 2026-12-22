import {expectedBundle} from './probe-subject.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const raw=fs.readFileSync('build/bundle.json');
const bundleSha256=createHash('sha256').update(raw).digest('hex');
assert.equal(bundleSha256,expectedBundle);
const {assets}=JSON.parse(raw);
const policy=JSON.parse(assets['/artifacts/console-ui-model.json'].bodyText).serviceWorker;
const origin='https://prism.uor.foundation',handlers=new Map(),entries=new Map();
const key=value=>typeof value==='string'?value:new URL(value.url).pathname;
const stores=new Set(['prism-console-old','unrelated']);
const cache={match:async r=>entries.get(key(r))?.clone(),put:async (r,v)=>{entries.set(key(r),v.clone())}};
let fetches=0,offline=false,privateResponse=false,claimed=false;
const context={URL,Response,self:{location:{origin},addEventListener(name,handler){assert.ok(!handlers.has(name));handlers.set(name,handler)},clients:{claim(){claimed=true}},skipWaiting(){}},
 caches:{async keys(){return [...stores]},async delete(name){stores.delete(name)},async open(name){stores.add(name);return cache}},
 fetch:async(r,opts)=>{
  if(offline)throw Error('Disconnected');
  fetches++;
  assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
  if(privateResponse)return new Response('private content',{headers:{'cache-control':'private, no-store'}});
  return new Response(assets[key(r)==='/'?'/index.html':key(r)].bodyText);
 }};
vm.runInNewContext(assets['/sw.js'].bodyText,context,{timeout:2000});
const lifecycle=async name=>{
 let wait;handlers.get(name)({waitUntil:promise=>wait=promise});assert.ok(wait);await wait;
};
const request=(path,options)=>{
 let result;handlers.get('fetch')({request:new Request(new URL(path,origin),options),respondWith:p=>result=p});return result;
};
privateResponse=true;
await assert.rejects(lifecycle('install'),/cannot be cached/);
assert.equal(entries.size,0);
privateResponse=false;
await lifecycle('install');await lifecycle('activate');
assert.equal(claimed,true);assert.ok(stores.has('unrelated'));assert.ok(!stores.has('prism-console-old'));
assert.deepEqual([...entries.keys()].sort(),policy.shell.toSorted());
const bypass=[
 ...['/graphql','/mcp','/proposals.json','/mcp-snapshot.json','/oauth/token','/.well-known/jwks.json','/artifacts/runtime-capabilities.json','/?candidate=preview','/manager-app.js?v=untrusted','https://other.invalid/','/unlisted'].map(p=>[p]),
 ...['authorization','x-uor-draft-key','x-uor-capability','range'].map(name=>['/',{headers:{[name]:'test'}}]),
 ['/',{method:'POST'}],['/',{cache:'no-store'}]
];
for(const args of bypass)assert.equal(request(...args),undefined);
const n=fetches;
await request('/favicon.ico');assert.equal(fetches,n);
privateResponse=true;
assert.equal(await (await request('/')).text(),'private content');assert.equal(fetches,n+1);
offline=true;
for(const p of policy.shell)assert.ok(await (await request(p)).text()===assets[p==='/'?'/index.html':p].bodyText,p);
fs.writeFileSync('build/cache-report.json',JSON.stringify({bundleSha256,scope:'Generated worker in a lifecycle harness with in-memory caches',bypassed:bypass.length,offline:entries.size},null,2));
console.log('Service worker exclusions',bypass.length,'offline shell assets',entries.size,'private response not stored');
