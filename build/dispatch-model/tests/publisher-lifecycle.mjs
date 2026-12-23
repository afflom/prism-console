// Run #17's complete graphical and MCP sequence through #35's generated
// translator, using only the disposable resolver and private SQLite binding.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';
import {fixtureDirectory} from './runtime.mjs';
import {previewPolicy} from './browser-draft.mjs';
import {slotProbe} from './slot-probe.mjs';
import {fixtureBinding} from './rehearsal-ledger.mjs';
import {publisherResolver,origin,reviewPin} from './publisher-resolver.mjs';
import {imageFile,images,pinnedImage} from '../verifier/publisher-images.mjs';
const review=process.argv[2]==='--studio-review';
if(!review)assert.equal(pinnedImage,images.testnet[1]);
const tests=resolve(process.argv[3],'tests');
const {exerciseLifecycle}=await import(join(tests,'named-lifecycle.mjs'));
const {checkNamedSession}=await import(join(tests,'named-session.mjs'));
const raw=readFileSync(review?'build/publisher-studio-review.json':imageFile);
const {sourceBlake3:expectedSource}=JSON.parse(raw).manifest;
let escaped=0;
const resolver=await publisherResolver(raw,async()=>{escaped++;throw Error('Binding bypassed')},false,undefined,false,undefined,review?'review':false);
assert.equal(resolver.summary.bundleSha256,review?reviewPin:pinnedImage);
const dir=mkdtempSync(join(tmpdir(),'publisher-lifecycle-'));
const counts={reads:0,writes:0,probes:0};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
let binding,send,credentials;
const sessions=[],errors=[];
const directory={publisherDirectory:fixtureDirectory()};
const probe=process.argv.includes('--slot')?await slotProbe(
  process.argv[process.argv.indexOf('--slot')+1],dir,origin,raw,review):null;
async function restart(){
  await binding?.close();
  if(probe){
    binding={...probe.connection(),env:{PRISM_DIRECTORY:directory.publisherDirectory,PRISM_LEDGER_ID:probe.ledgerSha256}};
    send=binding.send;
  }else{
    binding=fixtureBinding(dir,'lifecycle',directory.publisherDirectory,counts);
    send=await resolver.open('native');
  }
  credentials=undefined;
}
async function execute(url,init){
  const reply=await send(url,init,binding.env);
  if(url.pathname==='/mcp'){
    assert.equal(reply.headers.get('x-prism-ledger'),binding.env.PRISM_LEDGER_ID);
  }
  return reply;
}
try{
  await restart();
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1400,height:900}});
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin)return route.abort();
    const headers=req.headers();
    if(url.pathname==='/mcp'&&headers.authorization&&headers['x-uor-draft-key']){
      credentials={authorization:headers.authorization,'x-uor-draft-key':headers['x-uor-draft-key'],'content-type':'application/json'};
    }
    const reply=await execute(url,{method:req.method(),headers,body:req.postData()??undefined});
    return route.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:Buffer.from(await reply.arrayBuffer())});
  });
  const {go,open}=await previewPolicy(page,{set publisherDirectory(value){
    binding.env.PRISM_DIRECTORY=directory.publisherDirectory=value;
  }},true,origin);
  async function rpc(name,args){
    assert.ok(credentials);
    const response=await execute(new URL('/mcp',origin),{method:'POST',headers:credentials,
      body:JSON.stringify({jsonrpc:'2.0',id:17,method:'tools/call',params:{name,arguments:args}})});
    const {result,error}=await response.json();
    if(error||result.isError)throw Error(error?.message??result.structuredContent.code);
    return result.structuredContent;
  }
  async function confirm(){
    await page.locator('#workspace-net-name').fill('trial-alpha');
    await go('net-refresh',/named Testnets/);
    sessions.push({ledgerSha256:binding.env.PRISM_LEDGER_ID,...await checkNamedSession({rpc,subject:'uor://afflom',expectedSource})});
  }
  await confirm();
  const report=await exerciseLifecycle({page,go,rpc,expectedSource,prefix:'trial',open:async()=>{
    await restart();
    await open();
    await confirm();
  }});
  assert.equal(sessions.length,2);
  assert.deepEqual(sessions[0],sessions[1]);
  assert.deepEqual(errors,[]);
  assert.equal(escaped,0);
  assert.deepEqual(resolver.unknown,[]);
  writeFileSync(review?(probe?'build/studio-slot-lifecycle.json':'build/studio-review-lifecycle.json'):probe?'build/slot-lifecycle.json':'build/publisher-testnet-lifecycle.json',JSON.stringify({
    scope:'Local generated translator with disposable resolver and SQLite ledger',publisherVerified:false,
    ...resolver.summary,...(probe?{package:probe.evidence,ledgerWrites:probe.writes()}:{counts}),sessions,...report
  },null,2)+'\n');
}finally{await browser.close();await binding?.close();rmSync(dir,{recursive:true,force:true})}
