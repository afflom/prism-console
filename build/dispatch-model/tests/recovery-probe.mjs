// No credentials or network outside this process. A new instance gets
// a pin and the original request, never the writer's memory.
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,fixtureDirectory} from './runtime.mjs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {capturedPosts} from './fixtures.mjs';
import {bootstrap as installed} from './recovery-inputs.mjs';
import {parse} from 'acorn';
import {runInNewContext} from 'node:vm';
import Ajv from 'ajv';
const compose=process.argv.includes('--compose'),profile=compose?'compose':'policy';
const policy=compose||process.argv.includes('--policy'),trial=process.argv.includes('--baseline')?'seed':'child';
const expected=policy?JSON.parse(readFileSync('build/'+profile+'-review.json')).observations.at(trial==='seed'?0:-1).bundle:null;
const compact=process.argv.includes('--range-rows');
const bootstrap=policy?expected:compact?'ca430c7c7077c08ac757d62535862ffc075f0d56e810282712ad64a77573700b':installed;
const file=readFileSync(policy?'build/'+profile+'-'+trial+'.json':compact?'build/range-rows-seed.json':'build/recovery-seed.json');
assert.equal(crypto.createHash('sha256').update(file).digest('hex'),bootstrap);
const b=JSON.parse(file);
const body=id=>b.assets[id].bodyText;
const host=await loadHost(body('/artifacts/edge-translator-shim.js'));
const d=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
const calls=JSON.parse(body('/mcp-manifest.json')).tools.find(t=>t.name==='prism_workspace_draft');
const valid=new Ajv({strict:false}).compile(calls.inputSchema);
const portable=process.argv.includes('--portable'),engine=portable?'portable':'native';
const key=()=>crypto.randomBytes(32).toString('base64url');
function identity(sub){
 const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519'),raw=publicKey.export({format:'jwk'}).x;
 const stamp='uor1.'+Buffer.from(JSON.stringify({sub,publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const authorization='Bearer '+stamp+'.'+crypto.sign(null,Buffer.from(stamp),privateKey).toString('base64url');
 return {cert:{subject:sub,publicKey:{raw},role:'maintainer'},authorization};
}
const user=identity('uor://afflom'),peer=identity('uor://fixturepeer');
const start=()=>boot(host,d.wasmBytes,d.assets,portable,fixtureDirectory(user.cert,peer.cert));
const headers={authorization:user.authorization,'x-uor-draft-key':key()};
const read={action:'get_artifact',draftId:'release-'+'b'.repeat(64),path:'/manager-app.js',chunkIndex:0};
const part={...read,action:'put_artifact',chunkCount:2,contentType:'text/javascript',contentBase64:'YQ==',visibility:'private'};
const put=async args=>{
 const writer=await start();
 const r=await writer(args,calls.name,'tools/call',headers);
 assert.ok(!r.isError,r.structuredContent?.code);
 return r.structuredContent;
};
const stored=await put(part),resume={...part,recordUuid:stored.rekorUuid,action:'resume_artifact'};
assert.ok(stored.sealed&&stored.durable&&stored.stored);
assert.ok(valid(resume),JSON.stringify(valid.errors));
// A newer entry cannot silently replace an older reviewed receipt.
const newer=await put({...part,contentBase64:'Yg=='});
assert.notEqual(newer.rekorUuid,stored.rekorUuid);
const publicPart=await put({...part,visibility:'public'});
assert.equal(publicPart.visibility,'public');
const call=await start();
const request=(args,h=headers)=>call(args,calls.name,'tools/call',h);
const fetchFixture=globalThis.fetch,queries=[];
globalThis.fetch=async(url,init)=>{
 queries.push([String(url),JSON.parse(init.body)]);
 return fetchFixture(url,init);
};
const recovered=await request(resume);
globalThis.fetch=fetchFixture;
const lookups=queries.slice(0,-1);
assert.equal(lookups.length,3);
for(const [url,data] of lookups){
 assert.equal(url,'https://rekor.sigstore.dev/api/v1/index/retrieve');
 assert.deepEqual(Object.keys(data),['hash']);assert.match(data.hash,/^sha256:[0-9a-f]{64}$/);
}
assert.deepEqual(queries.slice(-1),[['https://rekor.sigstore.dev/api/v1/log/entries/retrieve',{entryUUIDs:[resume.recordUuid]}]]);
assert.ok(!recovered.isError,recovered.structuredContent.code);
const r=recovered.structuredContent;
assert.equal(r.found,true);assert.equal(r.sealed,true);assert.equal(r.durable,true);
assert.equal(r.stored,undefined);assert.equal(r.rekorUuid,stored.rekorUuid);
assert.equal(r.blake3,stored.blake3);assert.equal(r.rawBytes,1);
assert.equal(r.contentBase64,part.contentBase64);
const refused=[];
async function deny(label,args,h=headers){
 const out=await request(args,h);
 assert.equal(out.isError,true,label);
 assert.ok(!out.structuredContent?.contentBase64&&!out.structuredContent?.stored,label);
 refused.push(label);
}
for(const [label,patch] of Object.entries({
 public:{visibility:'public'},unknown:{recordUuid:'e'.repeat(80)},newer:{recordUuid:newer.rekorUuid},
 publicPin:{recordUuid:publicPart.rekorUuid},missing:{recordUuid:undefined},short:{recordUuid:'a'},
 malformed:{draftId:'release-'+'x'.repeat(64)},draft:{draftId:'release-'+'f'.repeat(64)},
 path:{path:'/index.html'},media:{contentType:'application/json'},index:{chunkIndex:1},negative:{chunkIndex:-1},
 count:{chunkCount:3},bytes:{contentBase64:'Yg=='},empty:{contentBase64:''},extra:{stored:true}
})){
 const args=JSON.parse(JSON.stringify({...resume,...patch}));
 if(['public','missing','short','malformed','negative','empty','extra'].includes(label))assert.equal(valid(args),false,label);
 await deny(label,args);
}
await deny('key',resume,{...headers,'x-uor-draft-key':key()});
await deny('peer',resume,{...headers,authorization:peer.authorization});
await deny('anonymous',resume,{'x-uor-draft-key':headers['x-uor-draft-key']});
assert.equal(capturedPosts.length,3);
const paths=['/manager-app.js','/artifacts/edge-translator-shim.js'];
const programs=paths.map(path=>{
 const text=body(path),node=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.find(n=>n.id?.name==='recoveredPrivatePart');
 assert.ok(node);return text.slice(node.start,node.end);
});
assert.equal(programs[0],programs[1]);
let mutations=0;
for(const str of programs){
 const accept=runInNewContext('('+str+')',{},{timeout:500});
 assert.equal(accept(r,resume),true);
 for(const k of ['found','sealed','durable','visibility','draftId','path','contentType','chunkIndex','chunkCount','contentBase64','rekorUuid']){
   const copy={...r};delete copy[k];
   assert.equal(accept(copy,resume),false,k);
   assert.equal(accept({...r,[k]:'changed'},resume),false,k);
   mutations+=2;
 }
}
// Check the generated journal parser and the browser's use of the shared
// predicate in isolation. The full browser trial covers review and writes.
const browser=body(paths[0]),journal={value:''},actions=[];
const names=['saveHandoff','resumePins','recoveredPrivatePart','requireMatch','confirmedBytes'];
const script=parse(browser,{ecmaVersion:'latest',sourceType:'module'}).body
 .filter(n=>names.includes(n.id?.name)).map(n=>browser.slice(n.start,n.end)).join('\n');
const fileEntry={chunks:[{rawBytes:1,chunkIndex:0,blake3:r.blake3}]};
let next;
const test=runInNewContext(script+'\n({saveHandoff,resumePins})',{
 el:()=>journal,checkPrivatePlan:()=>new Map([[part.path,fileEntry]]),
 draftRequest:async input=>{actions.push(input.arguments.action);return next}
},{timeout:1000});
const prefix=part.draftId+'@',uuid=r.rekorUuid;
const plan={finish:{arguments:{draftId:part.draftId}},uploads:[{name:calls.name,arguments:part},{name:calls.name,arguments:part}]};
for(const text of [part.draftId,prefix+'abc',prefix+uuid+'@'+uuid,prefix+'?@'+uuid,
  prefix+uuid+'@'+newer.rekorUuid+'@?',prefix+'?@?',prefix.replace('b','a')+uuid])
 assert.throws(()=>test.resumePins(text,plan),/receipts do not match/);
assert.equal(test.resumePins(prefix+uuid+'@?',plan).length,2);
const replay=pin=>test.saveHandoff({},plan,'',[],{},prefix+pin);
for(const patch of [{sealed:false},{found:false},{visibility:'public'},{rawBytes:2},{blake3:'other'},{rekorUuid:newer.rekorUuid},{contentBase64:'Yg=='}]){
 next={...r,...patch};
 await assert.rejects(replay(uuid),/Private recovery mismatch|Private part receipt mismatch/);
}
next={found:false};
await assert.rejects(replay('?'),/Waiting for the last private receipt/);
assert.deepEqual(actions,[...Array(7).fill('resume_artifact'),'get_artifact']);
assert.ok(!fileEntry.chunks[0].recordUuid);
const report={engine,bootstrap,refused,mutations,journalRefusals:7,browserReadRefusals:actions.length,initialWrites:3,recoveryWrites:capturedPosts.length-3,pinned:true};
if(policy){
 report.indexQueries=lookups.length;report.entryReads=queries.length-lookups.length;
 report.results=[];
 const limit=compose?part.path.length:64;
 for(const chunkCount of [limit,limit+1]){
   const data={...part,chunkCount};
   const saved=await put(data);
   const args={...data,recordUuid:saved.rekorUuid,action:'resume_artifact'};
   const before=capturedPosts.length;
   let reads=0;
   globalThis.fetch=async(url,init)=>{
     if(String(url).endsWith('/log/entries/retrieve'))reads++;
     return fetchFixture(url,init);
   };
   const result=await request(args);
   globalThis.fetch=fetchFixture;
   const allowed=trial==='seed'||chunkCount<=limit;
   if(compose)assert.equal(reads,Number(allowed));
   assert.equal(!result.isError,allowed);
   if(!allowed){
     assert.equal(result.structuredContent.code,compose?'PRIVATE_RECEIPT_RULE_FAILED':'PRIVATE_RECOVERY_MISMATCH');
     assert.equal(result.structuredContent.contentBase64,undefined);
   }
   assert.equal(capturedPosts.length,before);
   if(!compose)for(const text of programs){
     const accept=runInNewContext('('+text+')',{},{timeout:500});
     assert.equal(accept({...r,rekorUuid:args.recordUuid,chunkCount},args),allowed);
   }
   report.results.push({chunkCount,allowed,...(compose?{reads}:{})});
 }
}
writeFileSync('build/'+(policy?profile+'-'+trial+'-recovery-':compact?'range-rows-recovery-':'recovery-')+engine+'.json',JSON.stringify(report,null,2)+'\n');
console.log(engine,'Recovered pinned entry,',refused.length,'refusals,',mutations,'changed fields refused, no recovery writes.');
