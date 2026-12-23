// Exercise the emitted signing model and the browser's own key store.
// All requests stay inside a new browser context on a reserved test origin.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {scanMirrorDependencies} from '../verifier/prism-cutover.mjs';
import {readerSigningImage} from '../verifier/signing-journey.mjs';
import {signingFlowsImage} from '../verifier/signing-flows.mjs';

const joint=process.argv[2]==='--reader-signing';
assert.equal(process.argv.length,joint?3:2);
const bytes=readFileSync(joint?'build/reader-signing.json':'build/signing-flows.json');
assert.equal(createHash('sha256').update(bytes).digest('hex'),joint?readerSigningImage:signingFlowsImage);
const bundle=JSON.parse(bytes),{assets}=bundle;
assert.equal(scanMirrorDependencies({bundle}).mirrorDependencyCount,0);
const forge=/^(?:[a-z0-9-]+\.)*(?:github\.com|githubusercontent\.com|githubassets\.com)$/i;
const forgeRequests=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const origin='https://signing.test';
 const context=await browser.newContext({serviceWorkers:'block'});
 const errors=[];
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(forge.test(url.hostname))forgeRequests.push(url.hostname);
  const file=url.origin===origin&&assets[url.pathname];
  if(!file||typeof file.bodyText!=='string')return route.abort();
  const probe=url.pathname==='/manager-app.js'?
   '\nglobalThis.probe={ensureLocalCustodyKey,loadExistingCustody,signPaeB64,state};':'';
  return route.fulfill({contentType:file.contentType,body:file.bodyText+probe});
 });
 async function open(){
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/index.html#scm');
  assert.equal(await page.evaluate(()=>!!globalThis.probe),true,errors.join(' '));
  return page;
 }
 const first=await open();
 const initial=await first.evaluate(async()=>{
  const {ensureLocalCustodyKey,loadExistingCustody}=probe;
  if(await loadExistingCustody())throw Error('Expected an empty browser profile');
  const key=await ensureLocalCustodyKey();
  return {publicKey:key.publicKeyRaw,privateExportable:key.keyPair.privateKey.extractable};
 });
 assert.equal(initial.privateExportable,false);
 assert.match(initial.publicKey,/^[A-Za-z0-9_-]{43}$/);
 await first.close();
 const next=await open();
 const loaded=await next.evaluate(async()=>{
  const {loadExistingCustody,signPaeB64,state}=probe;
  const key=await loadExistingCustody();
  const payload='Prism isolated browser storage check';
  const signature=Uint8Array.from(atob(await signPaeB64(btoa(payload))),c=>c.charCodeAt(0));
  const verified=await crypto.subtle.verify('Ed25519',key.keyPair.publicKey,signature,new TextEncoder().encode(payload));
  return {publicKey:key.publicKeyRaw,count:state.vaultKeys.length,privateExportable:key.keyPair.privateKey.extractable,verified};
 });
 assert.deepEqual(loaded,{...initial,count:1,verified:true});
 assert.deepEqual(errors,[]);
 assert.deepEqual(forgeRequests,[]);
 console.log('One non-exportable browser key recovered in a fresh page and verified a local test message');
}finally{await browser.close()}
