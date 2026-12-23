// Regression test for the account-ownership fail-closed fix (#8 / #31).
// Proves that when the Rekor index lists records, any unavailable, malformed,
// empty, or incomplete second read on either the identity lookup or the account
// lookup refuses with IDENTITY_PROOF_REQUIRED and writes zero ledger entries.
// Preserves the legitimate empty-index and verified-owner flows.
//
// Usage:
//   node --max-old-space-size=1900 tests/provider-ownership-failclosed.mjs \
//     [--fixed build/provider-ownership.json] \
//     [--control /path/to/old-provider-ownership.json] \
//     [--out ../../docs/evidence/provider-ownership-failclosed.json]
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts,mockTokeninfo} from './fixtures.mjs';
import {buildProviderOwnership,installProviderOwnership} from '../bootstrap/provider-ownership.mjs';
import {googleIssuer,sha256Hex} from '../verifier/provider-link.mjs';

const option=name=>{
  const at=process.argv.indexOf('--'+name);
  return at<0?null:process.argv[at+1];
};

const basePath=option('base')??new URL('../build/handoff-files-child.json',import.meta.url);
const fixedPath=option('fixed');
const controlPath=option('control');
const outPath=option('out');

const baseRaw=fs.readFileSync(basePath);
const base=JSON.parse(baseRaw);
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const fixedRaw=fixedPath?fs.readFileSync(fixedPath):await buildProviderOwnership(base,host);
const fixed=JSON.parse(fixedRaw);
const controlRaw=controlPath?fs.readFileSync(controlPath):null;
const control=controlRaw?JSON.parse(controlRaw):null;

const baseFetch=globalThis.fetch;
let faultHook=null;
let publishCount=0;
let indexCalls=0;
let retrieveCalls=0;

globalThis.fetch=async(url,init={})=>{
  const u=String(url);
  if(u.startsWith('https://rekor.sigstore.dev/api/v1/index/retrieve'))indexCalls++;
  if(u.startsWith('https://rekor.sigstore.dev/api/v1/log/entries/retrieve'))retrieveCalls++;
  if(u==='https://rekor.sigstore.dev/api/v1/log/entries'&&init.method==='POST')publishCount++;
  if(faultHook){
    const intercepted=faultHook(u,init);
    if(intercepted)return intercepted;
  }
  return baseFetch(url,init);
};

const makeKernel=async(bundle,portable)=>{
  const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
  const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
  return {publisherDirectory:fixtureDirectory(),...decoded,compiled,chunkManifest:new Map(),trustedKeys:new Set()};
};
const makeBearer=(subject,publicKeyRaw,privateKey)=>{
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
};
const apiTransport=async kernel=>{
  const call=async(p,method,headers={},body=null)=>{
    const init={method,headers:{'content-type':'application/json',...headers}};
    if(body!==null&&body!==undefined)init.body=typeof body==='string'?body:JSON.stringify(body);
    const request=new Request('https://prism.uor.foundation'+p,init);
    const response=await host.runKernelRequest(kernel,null,request,new URL(request.url));
    const text=await response.text();
    let json=null;try{json=JSON.parse(text);}catch{}
    return {status:response.status,text,json,sc:json?.result?.structuredContent??json};
  };
  const gql=(query,variables={},headers={})=>call('/mcp','POST',headers,{
    jsonrpc:'2.0',id:Date.now(),method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}
  });
  const enroll=async handle=>{
    const keyPair=crypto.generateKeyPairSync('ed25519');
    const publicKeyRaw=keyPair.publicKey.export({format:'jwk'}).x;
    const prep=await gql('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',
      {h:handle,pk:publicKeyRaw});
    const pe=prep.sc.data.prepareAccountEnrollmentStatement;
    const envelope={
      payloadType:pe.payloadType,
      payloadBase64:pe.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(pe.paeBase64,'base64'),keyPair.privateKey).toString('base64'),
      publicKeyRaw
    };
    const reply=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:envelope});
    assert.equal(reply.sc?.data?.registerUserAccount?.enrolled,true,JSON.stringify(reply.sc));
    return {handle,keyPair,publicKeyRaw,bearer:makeBearer('uor://'+handle,publicKeyRaw,keyPair.privateKey),subject:'uor://'+handle};
  };
  const update=async(account,query,variables,{linkProofs}={})=>{
    const prepReply=await gql(query,variables,{authorization:account.bearer});
    if(prepReply.sc?.errors)return {errors:prepReply.sc.errors,stage:'prepare'};
    const prepared=prepReply.sc.data.prepareAccountUpdateStatement;
    const envelope={
      payloadType:prepared.payloadType,
      payloadBase64:prepared.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(prepared.paeBase64,'base64'),account.keyPair.privateKey).toString('base64'),
      publicKeyRaw:account.publicKeyRaw
    };
    const reply=await gql('mutation($d:JSON!,$lp:JSON){updateUserAccount(dsseEnvelope:$d,linkProofs:$lp)}',
      {d:envelope,...(linkProofs!==undefined?{lp:linkProofs}:{})},{authorization:account.bearer});
    if(reply.sc?.errors)return {errors:reply.sc.errors,stage:'update'};
    return {reply};
  };
  const linkedCount=async account=>(await gql('{ userAccount }',{},{authorization:account.bearer}))
    .sc.data.userAccount.account.linkedIdentities.filter(row=>row.verified===true).length;
  return {gql,enroll,update,linkedCount};
};
const nonceFor=account=>sha256Hex(Buffer.from('uor.oidc-link.v1:'+account.subject+':'+account.publicKeyRaw));
const tokenFor=(account,sub,email)=>{
  const payload={iss:googleIssuer,aud:'prism-console-web.apps.googleusercontent.com',email_verified:true,
    exp:Math.floor(Date.now()/1000)+600,nonce:nonceFor(account),sub,email};
  const token=Buffer.from('{"alg":"RS256"}').toString('base64url')+'.'+
    Buffer.from(JSON.stringify(payload)).toString('base64url')+'.fixture';
  mockTokeninfo.set(token,{...payload,exp:String(payload.exp)});
  return token;
};
const link=async(transport,account,subject,email)=>{
  const proofs=[{idToken:tokenFor(account,subject,email)}];
  return transport.update(account,
    'query($l:JSON,$lp:JSON){prepareAccountUpdateStatement(linkedIdentities:$l,linkProofs:$lp)}',
    {l:[{issuer:googleIssuer,providerName:'Google',subject,email,verified:true}],lp:proofs},
    {linkProofs:proofs});
};

const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64');
const accountEntry=(predicate,uuid='fault-uuid-1',logIndex=9999999999)=>([{
  [uuid]:{
    logIndex,
    attestation:{data:b64({predicateType:'https://uor.foundation/predicates/user-account/v1',predicate})}
  }
}]);

const secondReadFaults={
  http_500:()=>new Response('server error',{status:500,headers:{'content-type':'text/plain'}}),
  http_503:()=>new Response('unavailable',{status:503,headers:{'content-type':'text/plain'}}),
  network_error:()=>Promise.reject(new Error('ledger unavailable')),
  malformed_json:()=>new Response('{not-json',{status:200,headers:{'content-type':'application/json'}}),
  non_array_json:()=>new Response('{}',{status:200,headers:{'content-type':'application/json'}}),
  empty_array:()=>new Response('[]',{status:200,headers:{'content-type':'application/json'}}),
  empty_entry:()=>new Response(JSON.stringify([{}]),{status:200,headers:{'content-type':'application/json'}}),
  wrong_predicate:()=>new Response(JSON.stringify([{
    'fault-uuid-1':{logIndex:9999999999,attestation:{data:b64({predicateType:'https://example.invalid/other',predicate:{}})}}
  }]),{status:200,headers:{'content-type':'application/json'}}),
  missing_handle:()=>new Response(JSON.stringify(accountEntry({type:'uor.user-account.v1',subject:'uor://holder',publicKeyRaw:'pk',role:'member'})),
    {status:200,headers:{'content-type':'application/json'}}),
  missing_subject:()=>new Response(JSON.stringify(accountEntry({type:'uor.user-account.v1',handle:'holder',publicKeyRaw:'pk',role:'member'})),
    {status:200,headers:{'content-type':'application/json'}})
};

const indexFaults={
  index_http_500:()=>new Response('server error',{status:500,headers:{'content-type':'text/plain'}}),
  index_network_error:()=>Promise.reject(new Error('ledger unavailable')),
  index_malformed_json:()=>new Response('{not-json',{status:200,headers:{'content-type':'application/json'}}),
  index_non_array:()=>new Response('{}',{status:200,headers:{'content-type':'application/json'}})
};

function makeTargetFault(targetHash,mode,buildResponse){
  let armRetrieve=false;
  let fired=false;
  const hook=(u,init)=>{
    if(u.startsWith('https://rekor.sigstore.dev/api/v1/index/retrieve')){
      const body=JSON.parse(init.body||'{}');
      if(body.hash===targetHash){
        if(mode==='index'){
          fired=true;
          return buildResponse();
        }
        armRetrieve=true;
      }else{
        armRetrieve=false;
      }
      return null;
    }
    if(armRetrieve&&u.startsWith('https://rekor.sigstore.dev/api/v1/log/entries/retrieve')){
      fired=true;
      return buildResponse();
    }
    return null;
  };
  return {hook,wasFired:()=>fired};
}

const identityHash=subject=>'sha256:'+sha256Hex(Buffer.from('uor-oidc-verified:v1:'+googleIssuer+':'+subject));
const handleHash=handle=>'sha256:'+sha256Hex(Buffer.from('uor-account-handle-v1:'+handle));

const report={
  type:'prism.provider-ownership.failclosed.v1',
  scope:'Isolated fixture ledger and mock tokeninfo on both native and portable engines; no hosted observation',
  baseBundleSha256:sha256Hex(baseRaw),
  fixedBundleSha256:sha256Hex(fixedRaw),
  ...(controlRaw?{controlBundleSha256:sha256Hex(controlRaw)}:{}),
  engines:[],
  ...(control?{controlRegressions:[]}:{}),
  redaction:'No tokens, bearers, raw handles, raw subjects, or email addresses are recorded.'
};

// Verify installProviderOwnership binds to compacted response.account $let names (e.g. z0).
{
  const sourceCopy=JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText);
  const libCopy=JSON.parse(base.assets['/artifacts/prism-runtime-library.json'].bodyText);
  const bindings=sourceCopy.runtime.services['response.account'].output.$transition[1].$let;
  const oldName=bindings[0][0];
  assert.equal(oldName,'items');
  const renamed=JSON.parse(JSON.stringify(sourceCopy.runtime.services['response.account']).replaceAll('"$input":"items"','"$input":"z0"'));
  renamed.output.$transition[1].$let[0][0]='z0';
  sourceCopy.runtime.services['response.account']=renamed;
  installProviderOwnership(sourceCopy,libCopy,host);
  const addedCheck=JSON.stringify(sourceCopy.runtime.services['response.account'].output.$transition[1].$let.at(-1));
  assert.ok(addedCheck.includes('"$input":"z0"'),'Expected compacted z0 binding in response.account guard');
  assert.ok(!addedCheck.includes('"$input":"items"'),'Unexpected literal items reference in compacted response.account guard');
}

try{
  // 1. Fixed image: full failure matrix + legitimate empty-index and owner flows on both engines.
  for(const portable of [false,true]){
    const engine=portable?'portable':'native';
    const transport=await apiTransport(await makeKernel(fixed,portable));
    const holder=await transport.enroll('fc-holder-'+engine);
    const email='fc-'+engine+'@example.invalid';
    const sharedSubject='fc-shared-'+engine;

    // Seed holder owning sharedSubject (tests legitimate empty-index link first!).
    publishCount=0;
    const seedLink=await link(transport,holder,sharedSubject,email);
    assert.ok(!seedLink.errors,'Legitimate empty-index link failed: '+JSON.stringify(seedLink.errors));
    assert.equal(publishCount,1,'Legitimate empty-index link should publish once');
    assert.equal(await transport.linkedCount(holder),1);

    // Verified owner normal renewal flow (both identity and account reads succeed).
    publishCount=0;
    const renew=await link(transport,holder,sharedSubject,email);
    assert.ok(!renew.errors,'Verified owner renewal failed: '+JSON.stringify(renew.errors));
    assert.equal(publishCount,1,'Verified owner renewal should publish once');
    assert.equal(await transport.linkedCount(holder),1);

    const applicant=await transport.enroll('fc-applicant-'+engine);
    const idHash=identityHash(sharedSubject);
    const accHash=handleHash(holder.handle);

    const refusedSecondRead=[];
    for(const [stage,targetHash] of [['identity',idHash],['account',accHash]]){
      for(const [name,buildResponse] of Object.entries(secondReadFaults)){
        const trap=makeTargetFault(targetHash,'retrieve',buildResponse);
        faultHook=trap.hook;
        publishCount=0;
        const result=await link(transport,applicant,sharedSubject,email);
        faultHook=null;
        assert.equal(trap.wasFired(),true,`${engine} ${stage}/${name}: fault hook did not fire`);
        assert.ok(result.errors,`${engine} ${stage}/${name}: unexpectedly accepted`);
        assert.equal(result.errors[0].extensions?.code,'IDENTITY_PROOF_REQUIRED',`${engine} ${stage}/${name}: wrong code`);
        assert.match(result.errors[0].message??'',/ownership lookup failed/i,`${engine} ${stage}/${name}: wrong message`);
        assert.equal(publishCount,0,`${engine} ${stage}/${name}: wrote ledger entry`);
        refusedSecondRead.push(stage+':'+name);
      }
    }

    const refusedIndex=[];
    for(const [stage,targetHash] of [['identity',idHash],['account',accHash]]){
      for(const [name,buildResponse] of Object.entries(indexFaults)){
        const trap=makeTargetFault(targetHash,'index',buildResponse);
        faultHook=trap.hook;
        publishCount=0;
        const result=await link(transport,applicant,sharedSubject,email);
        faultHook=null;
        assert.equal(trap.wasFired(),true,`${engine} ${stage}/${name}: fault hook did not fire`);
        assert.ok(result.errors,`${engine} ${stage}/${name}: unexpectedly accepted`);
        assert.equal(result.errors[0].extensions?.code,'IDENTITY_PROOF_REQUIRED',`${engine} ${stage}/${name}: wrong code`);
        assert.match(result.errors[0].message??'',/ownership lookup failed/i,`${engine} ${stage}/${name}: wrong message`);
        assert.equal(publishCount,0,`${engine} ${stage}/${name}: wrote ledger entry`);
        refusedIndex.push(stage+':'+name);
      }
    }

    // Applicant still has zero verified links after all 24 refused attempts.
    assert.equal(await transport.linkedCount(applicant),0);
    // Conflict refusal with healthy reads still rejects cleanly with zero writes.
    publishCount=0;
    const conflict=await link(transport,applicant,sharedSubject,email);
    assert.ok(conflict.errors);
    assert.equal(conflict.errors[0].extensions?.code,'IDENTITY_PROOF_REQUIRED');
    assert.equal(publishCount,0);

    // Legitimate empty-index link on applicant for a fresh unlinked subject still succeeds.
    const freshSubject='fc-fresh-'+engine;
    publishCount=0;
    const freshLink=await link(transport,applicant,freshSubject,email);
    assert.ok(!freshLink.errors,JSON.stringify(freshLink.errors));
    assert.equal(publishCount,1);
    assert.equal(await transport.linkedCount(applicant),1);

    report.engines.push({
      engine,
      emptyIndexAccepted:true,
      ownerRenewalAccepted:true,
      conflictRefusedZeroWrites:true,
      secondReadRefusals:refusedSecondRead.length,
      indexRefusals:refusedIndex.length,
      publishCallsOnRefusals:0
    });
  }

  // 2. Optional regression control: prove the old image published on failed/empty second reads.
  // Use a fresh holder and shared subject per case so an accepted fault cannot contaminate the next case.
  if(control){
    for(const portable of [false,true]){
      const engine=portable?'portable':'native';
      const transport=await apiTransport(await makeKernel(control,portable));
      const email='ctrl-'+engine+'@example.invalid';
      const accepted=[];
      let caseIndex=0;
      for(const stage of ['identity','account']){
        for(const name of ['http_500','malformed_json','empty_array','network_error']){
          const tag=`c${caseIndex++}-${stage[0]}-${name.slice(0,4)}-${engine}`;
          const holder=await transport.enroll('ch-'+tag);
          const sharedSubject='cs-'+tag;
          const seedLink=await link(transport,holder,sharedSubject,email);
          assert.ok(!seedLink.errors);
          const targetHash=stage==='identity'?identityHash(sharedSubject):handleHash(holder.handle);
          const applicant=await transport.enroll('ca-'+tag);
          const trap=makeTargetFault(targetHash,'retrieve',secondReadFaults[name]);
          faultHook=trap.hook;
          publishCount=0;
          const result=await link(transport,applicant,sharedSubject,email);
          faultHook=null;
          assert.equal(trap.wasFired(),true,`control ${engine} ${stage}/${name}: fault hook did not fire`);
          assert.ok(!result.errors,`Expected old control image to accept ${stage}/${name}`);
          assert.equal(publishCount,1,`Expected old control image to publish on ${stage}/${name}`);
          accepted.push(stage+':'+name);
        }
      }
      report.controlRegressions.push({engine,publishedOnFaults:accepted.length,cases:accepted});
    }
  }
}finally{
  faultHook=null;
  globalThis.fetch=baseFetch;
}

assert.equal(capturedPosts.length>0,true);
const serialized=JSON.stringify(report,null,2)+'\n';
if(outPath)fs.writeFileSync(outPath,serialized);
console.log(serialized);
