// Run with: node publisher/ledger/account-bootstrap-test.mjs BUILD
// Entirely offline. The only signer is a fresh, non-extractable Chromium key
// in an ephemeral context. No filesystem or network access from the page.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {blake3} from '@noble/hashes/blake3';
import {testLog,origin,logOrigin,sha,decode} from './account-bootstrap-test-log.mjs';
import {assembleBootstrapHost} from './account-bootstrap-host.mjs';

const build=resolve(process.argv[2]),file=join(build,'edge-kernel-rekor-statement.json');
const bytes=readFileSync(join(build,'independent-review/final-bundle.json'));
assert.equal(sha(bytes),'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
const final=JSON.parse(bytes),shim=final.assets['/artifacts/edge-translator-shim.js'].bodyText;
const translator=assembleBootstrapHost(shim);
const url='/?bootstrap=1&release=1.52.1',lock='uor.sessionLocked.v1';
const revision='daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f';
const fresh=async (source,id)=>(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64')+'#'+id)).default;
const get=(runtime,path)=>runtime.fetch(new Request(origin+path),{});
async function workspace(runtime,version){
 const response=await get(runtime,'/mcp-snapshot.json');
 assert.equal(response.status,200);
 const {workspace:w}=await response.json();
 assert.deepEqual([w.uri,w.channel,w.version,w.revision],['uor://uor/containers','stable',version,revision]);
 const manifest=await get(runtime,'/mcp-manifest.json');
 assert.equal(manifest.status,200);
 assert.equal((await manifest.json()).version,version);
}

// Use the measured parent decoder independently of the browser. Resolve the
// post-signature ledger rows, including the dynamic assets whose GETs use the
// guest's handlers rather than serving their literal storage bytes.
async function verifyArchive(writes,read){
 const decoder=readFileSync(new URL('../cloudflare/worker/shim52.mjs',import.meta.url));
 assert.equal(sha(decoder),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
 const module=Buffer.from(decoder.toString()+'\nexport {uorcEdgeDecode};').toString('base64');
 const {uorcEdgeDecode}=await import('data:text/javascript;base64,'+module);
 const hash=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
 const records=new Map();
 for(let i=0;i<writes.length;i+=10){
  const batch=writes.slice(i,i+10);
  const rows=read('/api/v1/log/entries/retrieve',{entryUUIDs:batch});
  assert.equal(rows.length,batch.length);
  for(const [j,row] of rows.entries()){
   const statement=JSON.parse(decode(row[batch[j]].attestation.data));
   records.set(statement.subject[0].digest.sha256,statement);
  }
 }
 assert.equal(records.size,writes.length);
 const head=[...records.values()].find(row=>row.predicateType.endsWith('/edge-kernel-head/v1')).predicate;
 assert.equal(head.version,'1.52.1');
 const rebuild=(path,refs)=>Buffer.concat(refs.map(({tagSha256,blake3},index)=>{
  const {predicate:p}=records.get(tagSha256);
  assert.deepEqual([p.path,p.chunkIndex,p.chunkCount,p.blake3],[path,index,refs.length,blake3]);
  const part=Buffer.from(uorcEdgeDecode(new Uint8Array(decode(p.uorcChunkBase64))));
  assert.equal(hash(part),p.blake3);
  return part;
 }));
 const archive=rebuild('/kernel/uor-kernel-bundle.json',head.kernelChunks);
 assert.equal(hash(archive),head.kernelBundleBlake3);
 const detached=JSON.parse(archive);
 assert.equal(sha(decode(detached.wasmBase64)),head.kernelSha256);
 assert.ok(detached.wasmBase64===final.wasmBase64);
 assert.deepEqual(detached.manifest,final.manifest);
 assert.deepEqual(Object.keys(detached.chunkManifest).sort(),Object.keys(final.assets).sort());
 for(const [path,spec] of Object.entries(detached.chunkManifest)){
  const asset=final.assets[path],body=rebuild(path,spec.chunks);
  assert.equal(asset.contentType,spec.contentType);
  assert.equal(hash(body),spec.blake3,path);
  assert.ok(body.equals(asset.bodyText===undefined?decode(asset.bodyBase64):Buffer.from(asset.bodyText)),path);
 }
 return Object.keys(detached.chunkManifest).length;
}

async function profile(){
 const ids=[];
 for(let i=0;i<2;i++){
  const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
  const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
  ids.push({keyPair,publicKeyRaw});
 }
 await new Promise((resolve,reject)=>{
  const open=indexedDB.open('uor-identity-custody-v1',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('keys');
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result,tx=db.transaction('keys','readwrite'),store=tx.objectStore('keys');
   for(const row of ids)store.put(row,'vault:'+row.publicKeyRaw);
   store.put(ids[0].publicKeyRaw,'active-key-id');
   tx.oncomplete=()=>{db.close();resolve()};
   tx.onabort=()=>reject(tx.error);
  };
 });
 return ids[1].publicKeyRaw;
}
async function choose(raw){
 await new Promise((resolve,reject)=>{
  const open=indexedDB.open('uor-identity-custody-v1',1);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result,tx=db.transaction('keys','readwrite');
   tx.objectStore('keys').put(raw,'active-key-id');
   tx.oncomplete=()=>{db.close();resolve()};
   tx.onabort=()=>reject(tx.error);
  };
 });
}
test('pinned direct release requires two approvals and resolves through the signed log',{timeout:180000},async t=>{
 const packageBytes=readFileSync(file),pkg=JSON.parse(packageBytes);
 assert.equal(sha(packageBytes),'6497bd6005dae1a9f508d68d1d301ed83c32b4405cc6b502aefe64fb709646b0');
 assert.equal(pkg.chunkStatements.length,233);
 const {state,writes,observed,put,read,allow}=testLog(t,pkg);
 const errors=[],batches=[];
 let runtime;
 const browser=await chromium.launch();
 t.after(()=>browser.close());
 const context=await browser.newContext({serviceWorkers:'block'});
 await context.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  try{
   if(u.origin===origin&&r.method()==='GET'){
    if(u.pathname==='/test-profile')return await route.fulfill({contentType:'text/html',body:'<!doctype html>'});
    assert.ok(['/', '/favicon.ico'].includes(u.pathname),u.pathname);
    if(u.pathname==='/favicon.ico')return await route.fulfill({status:204});
    const response=await runtime.fetch(new Request(r.url(),{headers:r.headers()}),{});
    return await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),
      body:Buffer.from(await response.arrayBuffer())});
   }
   assert.equal(u.origin,logOrigin);
   const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'POST, GET',
    'access-control-allow-headers':'content-type','access-control-expose-headers':'Location'};
   if(r.method()==='OPTIONS')return await route.fulfill({status:204,headers});
   if(u.pathname==='/api/v1/log/entries'&&r.method()==='POST'){
    if(state.allowHead)assert.deepEqual(batches.flat(),[...writes,...writes],'Two independent pre-head readbacks required');
    const body=put(r.postDataJSON());
    // A concurrent publication can report a conflict. Require a readback
    // of that exact statement, even if the HTTP reply has no receipt.
    if(writes.length===2)return await route.fulfill({status:409,
      headers:{...headers,location:logOrigin+u.pathname+'/'+writes[1]},body:''});
    return await route.fulfill({status:201,headers,json:body});
   }
   const query=r.method()==='POST'?r.postDataJSON():null;
   if(u.pathname==='/api/v1/log/entries/retrieve'){
    assert.ok(query.entryUUIDs.length<=10);
    batches.push(query.entryUUIDs);
   }
   return await route.fulfill({status:200,headers,json:read(u.pathname,query)});
  }catch(error){errors.push(String(error.message).slice(0,150));await route.abort()}
 });
 const page=await context.newPage();
 page.setDefaultTimeout(7000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/test-profile');
 const raw=await page.evaluate(profile);
 allow(raw);
 state.wrongParent=true;
 const missing=await fresh(translator,'missing');
 assert.equal((await get(missing,url+'&check=1')).status,409);
 state.wrongParent=false;
 runtime=await fresh(translator,'prior');
 const baseline=await fresh(shim,'baseline');
 for(const path of ['/?bootstrap=1','/mcp-manifest.json']){
  const before=await get(baseline,path),after=await get(runtime,path);
  assert.equal(after.status,before.status);
  assert.equal(sha(await after.text()),sha(await before.text()));
 }
 await workspace(runtime,'1.52.0');
 const check=await get(runtime,url+'&check=1');
 assert.equal(check.status,200);
 assert.equal((await check.json()).packageSha256,sha(packageBytes));
 const files=page.locator('#anchorBtn'),activate=page.locator('#activateBtn'),input=page.locator('#pkgFile');
 const denied=async reason=>{
  await page.locator('#out.err').waitFor();
  assert.ok(await files.isDisabled(),reason);
  assert.ok(await activate.isDisabled(),reason);
  assert.equal(writes.length,0);
 };
 const open=async()=>{
  const response=await page.goto(origin+url);
  assert.equal(response.status(),200);
 };
 const expectProgress=async text=>{
  await page.waitForFunction(text=>document.querySelector('#out')?.textContent.includes(text)||
   document.querySelector('#out.err'),text,{timeout:105000});
  const out=await page.locator('#out').textContent();
  assert.ok(out.includes(text),text+' not reached: '+out.slice(-230)+' '+errors.join(', '));
 };
 try{
  await open();
  await denied('unlisted selected key');
  await page.evaluate(choose,raw);
  await page.evaluate(key=>localStorage.setItem(key,'1'),lock);
  await open();
  await denied('explicit lock');
  await page.evaluate(key=>localStorage.removeItem(key),lock);
  await open();
  const changed=Buffer.from(packageBytes);
  const pos=changed.indexOf(pkg.chunkStatements[0].payloadBase64);
  assert.ok(pos>=0);
  changed[pos]=changed[pos]===65?66:65;
  await input.setInputFiles({name:'altered.json',mimeType:'application/json',buffer:changed});
  await denied('altered package');
  await open();
  await input.setInputFiles(file);
  await page.waitForFunction(()=>!document.querySelector('#anchorBtn').disabled);
  assert.equal(writes.length,0);
  assert.ok(await activate.isDisabled());
  state.allowFiles=true;
  await files.click();
  await expectProgress('233 file statements confirmed');
  assert.equal(writes.length,233);
  assert.ok(observed.has(writes[1]),'Missing conflict readback');
  assert.deepEqual(batches.flat(),writes,'Confirm all receipts before enabling the activating head');
  assert.ok(await files.isDisabled());
  assert.ok(await activate.isEnabled());
  await workspace(await fresh(translator,'files-only'),'1.52.0');
  assert.equal(writes.length,233);
  state.allowHead=true;
  await activate.click();
  await expectProgress('1.52.1 activation submitted');
  assert.equal(writes.length,234);
  assert.equal(batches.length,48);
  assert.deepEqual(await (await get(runtime,url+'&verify=1')).json(),{signed:true,active:false});
  assert.equal((await get(runtime,url+'&check=1')).status,409);
  assert.deepEqual(errors,[]);
 }catch(err){
  t.diagnostic(JSON.stringify({posts:writes.length,errors,status:(await page.locator('#out').textContent({timeout:800}).catch(()=>''))?.slice(-150)}));
  throw err;
 }
 await context.close();
 observed.clear();
 const active=await fresh(translator,'activated');
 await workspace(active,'1.52.1');
 assert.deepEqual(await (await get(active,url+'&verify=1')).json(),{signed:true,active:true});
 assert.equal((await get(active,url+'&check=1')).status,409);
 const dynamic=path=>final.manifest.dynamicPaths.includes(path)||final.manifest.dynamicPrefixes.some(s=>path.startsWith(s));
 let served=0;
 for(const [path,asset] of Object.entries(final.assets)){
  if(dynamic(path))continue;
  const response=await get(active,path);
  assert.equal(response.status,200,path);
  const expected=asset.bodyText!==undefined?Buffer.from(asset.bodyText):decode(asset.bodyBase64);
  assert.equal(sha(Buffer.from(await response.arrayBuffer())),sha(expected),path);
  served++;
 }
 const coldReadbacks=writes.filter(id=>observed.has(id)).length;
 assert.ok(coldReadbacks>=227);
 const reconstructed=await verifyArchive(writes,read);
 assert.equal(reconstructed,42);
 t.diagnostic(JSON.stringify({host:sha(translator),approvals:2,submitted:writes.length,browserReadbacks:batches.flat().length,coldReadbacks,reconstructed,
   staticAssets:served,version:'1.52.1',revision,scmPromotion:false}));
});
