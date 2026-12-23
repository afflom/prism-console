// Run #17's complete graphical and MCP sequence through #35's generated
// translator, using only the disposable resolver and private SQLite binding.
import {createHash} from 'node:crypto';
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
const demand=process.argv[2]==='--on-demand';
const bound=demand||process.argv[2]==='--bound-issuer';
if(bound)assert.equal(process.argv.length,6);
const built=bound?await (await import('./issuer-peer.mjs')).buildIssuerPeer(process.argv[5],process.argv[4],true,false,true,demand,demand):null;
const review=process.argv[2]==='--studio-review';
if(!review&&!bound)assert.equal(pinnedImage,images.testnet[1]);
const tests=resolve(process.argv[3],'tests');
const {exerciseLifecycle}=await import(join(tests,'named-lifecycle.mjs'));
const {checkNamedSession}=await import(join(tests,'named-session.mjs'));
const raw=readFileSync(bound?join(built.root,'publisher-testnet.json'):review?'build/publisher-studio-review.json':imageFile);
const {sourceBlake3:expectedSource}=JSON.parse(raw).manifest;
let escaped=0;
const resolver=demand?{unknown:[],summary:{bundleSha256:createHash('sha256').update(raw).digest('hex'),
  kernelSha256:JSON.parse(raw).manifest.sha256}}:await publisherResolver(raw,async()=>{escaped++;throw Error('Binding bypassed')},false,undefined,false,undefined,bound?'issuer-bound':review?'review':false);
assert.equal(resolver.summary.bundleSha256,bound?built.imageSha256:review?reviewPin:pinnedImage);
const dir=mkdtempSync(join(tmpdir(),'publisher-lifecycle-'));
const counts={reads:0,writes:0,probes:0};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
let binding,send,credentials;
const sessions=[],errors=[];
const directory={publisherDirectory:fixtureDirectory()};
const probe=demand?(await import('./on-demand-probe.mjs')).onDemandProbe(built,dir,origin):bound?await slotProbe(built.root,dir,origin,raw,{...built,issuer:true}):process.argv.includes('--slot')?await slotProbe(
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
  if(bound){
    // Only exercise the hosted verifier in memory. The saved report remains
    // explicitly scoped to a disposable fixture and excludes the mock receipt.
    const {redactLifecycleReport,checkHostedLifecycleReport}=await import(resolve(process.argv[3],'verifier/named-hosted.mjs'));
    const hash=b=>createHash('sha256').update(b).digest('hex');
    const receiptSha256=demand?probe.verified.receiptSha256:hash('disposable lifecycle receipt');
    const verified=demand?probe.verified:{origin,imageSha256:built.imageSha256,receiptSha256,slotSha256:hash('disposable slot'),
      requestSha256:hash(readFileSync(join(built.root,'publisher-installation-request.json'))),
      packageManifestSha256:built.manifest,ledger:{kind:'publisher-testnet',publisher:'uor://uor.foundation',
        installationSha256:receiptSha256,ledgerSha256:probe.ledgerSha256}};
    const redacted=redactLifecycleReport({verified,expectedSource,prefix:'trial',owner:'uor://afflom',sessions,
      result:report,responsesChecked:probe.evidence.ledgerHeaders,responsesOffLedger:0});
    checkHostedLifecycleReport(redacted,verified,expectedSource);
    for(const key of ['slotSha256','requestSha256','packageManifestSha256']){
      const changed=structuredClone(redacted);
      changed.environment[key]=hash('another');
      assert.throws(()=>checkHostedLifecycleReport(changed,verified,expectedSource));
      delete changed.environment[key];
      assert.throws(()=>checkHostedLifecycleReport(changed,verified,expectedSource));
    }
    assert.equal(probe.writes(),14);
    assert.equal(probe.evidence.slotOpens,demand?2:3);
    if(demand){
      await binding.close();
      await probe.retire();
    }
  }
  writeFileSync(bound?join(process.argv[5],'lifecycle.json'):review?(probe?'build/studio-slot-lifecycle.json':'build/studio-review-lifecycle.json'):probe?'build/slot-lifecycle.json':'build/publisher-testnet-lifecycle.json',JSON.stringify({
    scope:demand?'Disposable signed materialized workspace and SQLite ledger':'Local generated translator with disposable resolver and SQLite ledger',publisherVerified:false,
    ...resolver.summary,...(probe?{package:probe.evidence,ledgerWrites:probe.writes()}:{counts}),sessions,...report
  },null,2)+'\n');
}finally{await browser.close();await binding?.close();rmSync(dir,{recursive:true,force:true})}
