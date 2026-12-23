// Local verification for the member-side #46 gateway restart observation on
// PR #10 (tests/enrollment-hosted.mjs). Uses a loopback server and a retained
// Chromium profile outside the checkout; no publisher or real account is used.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {keyFingerprint} from '../verifier/enrollment-journey.mjs';

const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const checkoutRoot=fs.realpathSync(fileURLToPath(new URL('../../../',import.meta.url)));

// Verify importing enrollment-hosted.mjs never triggers the CLI even when
// --self-test is present in process.argv.
const savedArgv=process.argv;
process.argv=[process.argv[0],fileURLToPath(import.meta.url),'--self-test'];
const {observeRetainedMemberSession,observeMemberAcrossRestart}=await import('./enrollment-hosted.mjs');
process.argv=savedArgv;

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'j30-member-restart-'));
const profile=path.join(temp,'member-profile');
fs.mkdirSync(profile,{recursive:true});
fs.writeFileSync(path.join(profile,'Preferences'),'{}');
const emptyProfile=path.join(temp,'empty-profile');
fs.mkdirSync(emptyProfile,{recursive:true});

const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519');
const publicKeyRaw=publicKey.export({format:'jwk'}).x;
const otherPublicKeyRaw=crypto.generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}).x;
const handle='j30-restart-member';
const subject='uor://'+handle;
const fingerprint=keyFingerprint(publicKeyRaw);
const identity={
  kind:'publisher-testnet',
  publisher:'uor://uor.foundation',
  installationSha256:sha('restart-receipt'),
  ledgerSha256:sha('restart-ledger')
};
const bearer=(()=>{
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
})();

let servedLedger=identity.ledgerSha256;
let mcpRole='member',isMaintainer=false,whoAuthenticated=true,whoKey=publicKeyRaw;
let graphqlRole='member',graphqlHandle=handle,graphqlKey=publicKeyRaw;

const mockHtml=`<!doctype html><html><body>
  <div id="noti-custody-text">Signed in as ${subject}</div>
  <script>
    fetch('/mcp',{method:'POST',headers:{'content-type':'application/json','authorization':${JSON.stringify(bearer)}},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}})});
  </script></body></html>`;

const server=http.createServer(async(req,res)=>{
  if(req.url==='/#home'||req.url==='/'){
    res.writeHead(200,{'content-type':'text/html; charset=utf-8','x-prism-ledger':servedLedger});
    return res.end(mockHtml);
  }
  if(req.url==='/mcp'){
    const chunks=[];for await(const c of req)chunks.push(c);
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const tool=body.params?.name;
    let structuredContent;
    if(tool==='execute_graphql'){
      structuredContent={data:{userAccount:{found:true,handle:graphqlHandle,account:{handle:graphqlHandle,subject:'uor://'+graphqlHandle,publicKeyRaw:graphqlKey,role:graphqlRole}}}};
    }else if(tool==='who_am_i'){
      structuredContent={authenticated:whoAuthenticated,uri:subject,publicKeyRaw:whoKey,role:mcpRole,isMaintainer};
    }else{
      structuredContent={};
    }
    res.writeHead(200,{'content-type':'application/json','x-prism-ledger':servedLedger});
    return res.end(JSON.stringify({jsonrpc:'2.0',id:body.id??1,result:{isError:false,content:[],structuredContent}}));
  }
  res.writeHead(404,{'content-type':'application/json','x-prism-ledger':servedLedger});
  res.end('{}');
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port;

try{
  // 1) Promotion restart: member -> maintainer on MCP, GraphQL stays member.
  const observedCalls=[];
  const promote=await observeMemberAcrossRestart({
    origin,profile,identity,expectedHandle:handle,expectedKeyFingerprint:fingerprint,
    restart:async()=>{mcpRole='maintainer';isMaintainer=true},
    observeSession:(accountReply,whoReply,enrollment)=>{
      observedCalls.push({accountReply,whoReply,enrollment});
      return {
        accountRead:{source:'graphql.userAccount',found:true,role:accountReply.role,keyFingerprint:enrollment.keyFingerprint},
        effectiveRoleRead:{source:'mcp.who_am_i',authenticated:whoReply.authenticated,role:whoReply.role,isMaintainer:whoReply.isMaintainer}
      };
    }
  });
  assert.equal(observedCalls.length,2);
  assert.deepEqual(Object.keys(promote.before.readback).sort(),['handle','keyFingerprint','ledgerSha256','responsesChecked','responsesOffLedger']);
  assert.deepEqual(Object.keys(promote.after.readback).sort(),['handle','keyFingerprint','ledgerSha256','responsesChecked','responsesOffLedger']);
  assert.equal(promote.before.session.effectiveRoleRead.role,'member');
  assert.equal(promote.after.session.effectiveRoleRead.role,'maintainer');
  assert.equal(promote.after.session.effectiveRoleRead.isMaintainer,true);
  assert.equal(promote.before.session.accountRead.role,'member');
  assert.equal(promote.after.session.accountRead.role,'member');

  // 2) Revocation restart: maintainer -> member on MCP using default observer.
  const revoke=await observeMemberAcrossRestart({
    origin,profile,identity,expectedHandle:handle,expectedKeyFingerprint:fingerprint,
    restart:async()=>{mcpRole='member';isMaintainer=false}
  });
  assert.equal(revoke.before.session.effectiveRoleRead.role,'maintainer');
  assert.equal(revoke.after.session.effectiveRoleRead.role,'member');
  assert.equal(revoke.after.session.effectiveRoleRead.isMaintainer,false);
  assert.equal(revoke.after.session.accountRead.role,'member');

  // Zero leakage check on serialized output.
  const serialized=JSON.stringify({promote,revoke});
  for(const forbidden of ['Bearer ','uor1.',publicKeyRaw,profile]){
    assert.ok(!serialized.includes(forbidden),'Sensitive value leaked: '+forbidden);
  }

  // 3) Refusal cases.
  let refusals=0;
  const expectRefuse=async(fn,pattern)=>{await assert.rejects(fn,pattern);refusals++;};

  servedLedger=sha('wrong-ledger');
  await expectRefuse(()=>observeRetainedMemberSession({origin,profile,identity,expectedHandle:handle,expectedKeyFingerprint:fingerprint}),/ledger/i);
  servedLedger=identity.ledgerSha256;

  await expectRefuse(()=>observeRetainedMemberSession({origin,profile,identity,expectedHandle:'other-member',expectedKeyFingerprint:fingerprint}),/another account/);
  await expectRefuse(()=>observeRetainedMemberSession({origin,profile,identity,expectedHandle:handle,expectedKeyFingerprint:keyFingerprint(otherPublicKeyRaw)}),/key differs/);

  whoKey=otherPublicKeyRaw;
  await expectRefuse(()=>observeRetainedMemberSession({origin,profile,identity,expectedHandle:handle,expectedKeyFingerprint:fingerprint}),/differs from enrolled key|differs from MCP/);
  whoKey=publicKeyRaw;

  graphqlRole='maintainer';
  await expectRefuse(()=>observeRetainedMemberSession({origin,profile,identity,expectedHandle:handle,expectedKeyFingerprint:fingerprint}),/must remain member/);
  graphqlRole='member';

  whoAuthenticated=false;
  await expectRefuse(()=>observeRetainedMemberSession({origin,profile,identity,expectedHandle:handle,expectedKeyFingerprint:fingerprint}),/not authenticated/);
  whoAuthenticated=true;

  await expectRefuse(()=>observeRetainedMemberSession({origin,profile:emptyProfile,identity,expectedHandle:handle,expectedKeyFingerprint:fingerprint}),/non-empty/);
  await expectRefuse(()=>observeRetainedMemberSession({origin,profile:path.resolve('tests'),identity,expectedHandle:handle,expectedKeyFingerprint:fingerprint}),/outside the checkout/);

  const dotDot=fs.mkdtempSync(path.join(checkoutRoot,'..member-'));
  fs.writeFileSync(path.join(dotDot,'Preferences'),'{}');
  try{
    await expectRefuse(()=>observeRetainedMemberSession({origin,profile:dotDot,identity,expectedHandle:handle,expectedKeyFingerprint:fingerprint}),/outside the checkout/);
  }finally{fs.rmSync(dotDot,{recursive:true,force:true})}

  console.log(JSON.stringify({
    importGuardPassed:true,
    transitions:['member','maintainer','member'],
    graphqlRolePreserved:'member',
    readbackKeysPreserved:true,
    zeroLeaks:true,
    refusals
  },null,2));
}finally{
  server.close();
  fs.rmSync(temp,{recursive:true,force:true});
}
