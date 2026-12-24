// Local rehearsal of tests/mcp-delegation-hosted.mjs. The command runs in its own
// process with files as its only input. This process serves the worker that
// tests/mcp-delegation.mjs uses, on a local HTTP server and the fixture ledger.
// Use --write <file> to keep the summary.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash,generateKeyPairSync,randomBytes} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import {gzipSync} from 'node:zlib';
import {grantStorage} from './grant-store.mjs';
import {target} from './mcp-delegation-hosted.mjs';
import {bundleSha256,capturedPosts,coldWorker,imageFile} from './mcp-delegation-worker.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewHostedDelegation} from '../verifier/mcp-delegation.mjs';
import {verifyReceipt} from '../verifier/publisher-receipt.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
const image=fs.readFileSync(imageFile),entryPoint='/artifacts/edge-translator-shim.js';

const files=fs.mkdtempSync('build/rehearsal-'),{storage,tmp}=grantStorage();
const file=(name,body)=>{const path=files+'/'+name;fs.writeFileSync(path,body,{mode:0o600});return path};
// A simulated request and receipt. No publisher issued them.
const ledger=sha('rehearsal ledger');
const request=Buffer.from(canonical({type:'prism.testnet.installation-request.v1',publisher:'uor://uor.foundation',scope:'isolated-testnet',
  imageSha256:bundleSha256,entryPoint,entryPointSha256:sha(JSON.parse(image).assets[entryPoint].bodyText)}));
const fields={type:'prism.publisher.installation.v1',publisher:'uor://uor.foundation',scope:'isolated-testnet',status:'installed',
  requestSha256:sha(request),bundleSha256,entryPointSha256:JSON.parse(request).entryPointSha256,ledgerSha256:ledger,
  slotSha256:sha('rehearsal slot'),recoveryReportSha256:sha('rehearsal recovery')};
const receipt=Buffer.from(canonical(fields)),receiptSha256=sha(receipt);
const identities=()=>{
  const one=role=>({handle:'j33-'+role+'-'+randomBytes(4).toString('hex'),privateKey:generateKeyPairSync('ed25519').privateKey.export({format:'jwk'})});
  return {account:one('owner'),unrelated:one('unrelated')};
};

let worker,portable=false,served=()=>ledger,requests=0;
const server=http.createServer(async(req,res)=>{
  try{
    requests++;
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const body=Buffer.concat(chunks);
    // Each new MCP session gets a cold worker.
    if(!worker||body.includes('"method":"initialize"'))worker=await coldWorker(portable,storage);
    const response=await worker(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,...body.length?{body}:{}}));
    const headers=Object.fromEntries(response.headers),id=served(requests);
    if(id)headers['x-prism-ledger']=id;
    res.writeHead(response.status,{...headers,'content-encoding':'gzip'});
    res.end(gzipSync(Buffer.from(await response.arrayBuffer())));
  }catch(error){res.writeHead(500);res.end(String(error.message))}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const good={'base-url':base,image:imageFile,request:file('request.json',request),receipt:file('receipt.json',receipt),
  'receipt-digest':file('receipt.sha256',receiptSha256+'\n'),'ledger-digest':file('ledger.sha256',ledger+'\n')};
const command=changes=>new Promise(resolve=>{
  const args=Object.entries({...good,...changes}).filter(([,v])=>v!==null).flatMap(([k,v])=>['--'+k,v]);
  execFile(process.execPath,['tests/mcp-delegation-hosted.mjs',...args],{env:{},maxBuffer:1<<24},(error,stdout,stderr)=>resolve({code:error?.code??0,stdout,stderr}));
});
try{
  // 1. The three scenarios on each engine.
  const runs=[];
  for(portable of [false,true]){
    worker=null;
    const people=identities(),used=file('identities.json',JSON.stringify(people)),before=capturedPosts.length;
    const run=await command({identities:used});
    assert.equal(run.code,0,run.stderr);
    // Two enrollments, a delegation, the agent's edit, a revocation and the
    // account's edit. No refused request reached the ledger.
    assert.equal(capturedPosts.length-before,6);
    for(const person of Object.values(people))assert.ok(!(run.stdout+run.stderr).includes(person.privateKey.d));
    const report=JSON.parse(run.stdout);
    runs.push({engine:portable?'portable':'native',ledgerWrites:6,report});
    // Used identities are refused before anything is written.
    const again=await command({identities:used});
    assert.notEqual(again.code,0);assert.match(again.stderr,/already used/);assert.equal(capturedPosts.length-before,6);
  }

  // 2. Refusals before any request. Stable addresses are checked in process only.
  const refused=['used identities'];
  for(const address of ['https://prism.uor.foundation','https://PRISM.uor.foundation./','https://prism.uor.foundation:8443','https://a.prism.uor.foundation'])
    assert.throws(()=>target(address),/public stable host/);
  refused.push('stable host');
  const identity=file('fresh.json',JSON.stringify(identities()));
  const resigned=changes=>{const body=Buffer.from(canonical({...fields,...changes}));
    return {receipt:file('altered.json',body),'receipt-digest':file('altered.sha256',sha(body))}};
  const twice=identities();twice.unrelated=twice.account;
  const cases={
    'missing base URL':[{'base-url':null},/Missing --base-url/],
    ...Object.fromEntries(['image','request','receipt','receipt-digest','ledger-digest','identities'].map(name=>['missing '+name,[{[name]:null},RegExp('Missing --'+name)]])),
    'absent file':[{receipt:files+'/absent'},/ENOENT/],
    'empty digest':[{'receipt-digest':file('empty','')},/Empty --receipt-digest/],
    'plain http':[{'base-url':'http://testnet.invalid'},/over https/],
    'address with a path':[{'base-url':base+'/mcp'},/origin only/],
    'wrong receipt digest':[{'receipt-digest':file('other.sha256',sha('other'))},/differs from the supplied digest/],
    'wrong ledger digest':[{'ledger-digest':file('other-ledger.sha256',sha('other'))},/another ledger/],
    'altered receipt':[{receipt:file('substituted.json',canonical({...fields,slotSha256:sha('other')}))},/differs from the supplied digest/],
    'staged receipt':[resigned({status:'staged'}),/differs from the installation request/],
    'other image':[{image:file('image.json','{}')},/Image differs/],
    'other request':[{request:file('other-request.json',canonical({...JSON.parse(request),bindings:{}}))},/differs from the installation request/],
    'one identity twice':[{identities:file('twice.json',JSON.stringify(twice))},/separate test identities/]
  };
  const quiet=requests;
  for(const [name,[changes,reason]] of Object.entries(cases)){
    const run=await command({identities:identity,...changes});
    assert.notEqual(run.code,0,name);assert.match(run.stderr,reason,name);assert.equal(run.stdout,'',name);refused.push(name);
  }
  assert.equal(requests,quiet,'A refused configuration sent a request');

  // 3. Refusals of a response. The command sends nothing after the first one.
  for(const [name,header,after] of [['other ledger',()=>sha('another'),1],['no ledger header',()=>null,1],['ledger change during the run',n=>n<20?ledger:sha('another'),20]]){
    requests=0;served=header;const before=capturedPosts.length;
    const run=await command({identities:file('fresh.json',JSON.stringify(identities()))});
    assert.notEqual(run.code,0,name);assert.match(run.stderr,/Worker ledger differs from installation/);assert.equal(run.stdout,'',name);
    assert.equal(requests,after,name);if(after===1)assert.equal(capturedPosts.length,before,name);
    refused.push(name);
  }

  // 4. The rehearsal cannot pass as a publisher observation, and neither can a
  // publisher report with a gap.
  const installed=verifyReceipt({image,request,receipt,receiptSha256,ledgerSha256:ledger}),{report}=runs[0];
  assert.throws(()=>reviewHostedDelegation(report,installed),/Not a publisher-testnet observation/);
  const claimed=structuredClone(report);
  claimed.scope='publisher-testnet';claimed.environment.ledger=installed.ledger;
  reviewHostedDelegation(claimed,installed); // the control for the cases below
  const altered={
    'rehearsal scope':r=>{r.scope='local-rehearsal'},
    'no installation':r=>{delete r.environment.ledger},
    'fixture ledger':r=>{r.environment.ledger.kind='fixture'},
    'other installation':r=>{r.environment.ledger.installationSha256=sha('other')},
    'other reported image':r=>{r.environment.bundleSha256=sha('other')},
    'response off the ledger':r=>{r.environment.responsesOffLedger=1},
    'credential in the report':r=>{r.result.note='uor1.x.y'},
    'claimed write count':r=>{r.result.unrelated.writeDraft.ledgerWrites=0},
    'refused draft stored':r=>{r.result.accountAfterRevocation.draftCount=2},
    'agent after revocation':r=>{r.result.revoked.reconnected.whoAmI.authenticated=true}
  };
  for(const [name,change] of Object.entries(altered)){
    const copy=structuredClone(claimed);change(copy);
    assert.throws(()=>reviewHostedDelegation(copy,installed),undefined,name);
  }
  const summary={type:'prism.mcp-delegation.rehearsal.v1',scope:'local-rehearsal',
    note:'Local HTTP server, fixture ledger and a simulated receipt. No publisher installation was contacted.',
    runs,refused,alteredReportsRefused:Object.keys(altered)};
  const at=process.argv.indexOf('--write');
  if(at>0)fs.writeFileSync(process.argv[at+1],JSON.stringify(summary,null,2)+'\n');
  console.log('Local rehearsal passed on native and portable: '+runs.map(r=>r.report.environment.responsesChecked).join(' and ')+
    ' responses checked, '+refused.length+' refused runs, '+Object.keys(altered).length+' altered reports refused. No installation was contacted.');
}finally{server.close();server.closeAllConnections();for(const path of [files,tmp])fs.rmSync(path,{recursive:true,force:true})}
