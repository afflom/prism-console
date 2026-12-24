import {loadHost,fixtureDirectory} from './runtime.mjs';
import './fixtures.mjs';
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const raw=fs.readFileSync('build/bundle.json'),doc=JSON.parse(raw);
const disabled=process.argv.includes('--without-wildcard');
const sharingOnly=disabled||process.argv.includes('--sharing-only');
if(disabled)assert.equal(JSON.parse(doc.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.directory.grants.wildcard,'disabled');
const selection=JSON.parse(doc.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.releaseSelection;
const bindings=selection?'versionAllows,releaseModel':'semverIsPatch';
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+(sharingOnly?'':'\nexport {'+bindings+'};'));
// J-27 retains the original step ID. Record the actual implementation exercised.
let allows=host.semverIsPatch,patchRule;
if(!sharingOnly&&selection){
 assert.deepEqual(host.releaseModel,selection);
 const operators=selection.signers.filter(row=>row.keys==='operator');
 assert.deepEqual(operators,[{keys:'operator',version:['same','same','greater']}]);
 const policy=operators[0].version;
 allows=(current,next)=>host.versionAllows(policy,current,next);
 patchRule={operation:'versionAllows',policy};
}
const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const signer=subject=>{
 const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519');
 const key=publicKey.export({format:'jwk'}).x;
 const sign=data=>data+'.'+crypto.sign(null,Buffer.from(data),privateKey).toString('base64url');
 const token=sign('uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url'));
 return {subject,key,sign,signature:data=>crypto.sign(null,data,privateKey).toString('base64'),bearer:'Bearer '+token,certificate:{subject,publicKey:{raw:key}}};
};
const owner=signer('uor://stream-owner'),peer=signer('uor://reader'),another=signer('uor://other-reader');
const compiled=process.argv.includes('--portable')?{parsed:host.parseWasmPortable(d.wasmBytes)}:await host.compileKernel(d.wasmBytes);
const kernel={...d,compiled,publisherDirectory:fixtureDirectory(owner.certificate,peer.certificate,another.certificate)};
const rpc=async(method,params,actor,cap)=>{
 const url=new URL('https://prism.uor.foundation/mcp');
 const req=new Request(url,{method:'POST',headers:{'content-type':'application/json',...(actor?{authorization:actor.bearer}:{}),...(cap?{'x-uor-capability':cap}:{})},body:JSON.stringify({jsonrpc:'2.0',id:31,method,params})});
 const response=await host.runKernelRequest(kernel,null,req,url);
 const {result,error}=await response.json();
 return {contents:result?.contents,status:response.status,value:result?.structuredContent,error:!!(error||result?.isError),detail:error?.message||result?.content?.[0]?.text};
};
const inbox=owner.subject+'/agents/helper/inbox',stream=owner.subject+'/streams/briefing',uri=owner.subject+'/prisms/briefing';
const grant=async(uri,grantee,streamUri)=>rpc('tools/call',{name:'prism_issue_capability_grant',arguments:{issuer:owner.subject,grantee,issuerPublicKeyRaw:owner.key,resources:[uri],scopes:['read'],ttlSec:180,streamUri}},owner);
const gql=async(query,variables)=>(await rpc('tools/call',{name:'execute_graphql',arguments:{query,variables}},owner)).value;
// Isolated synthetic publication. This model does not attest to the release.
const model={prism:'briefing',uri,title:'Shared briefing',operator:uri+'/operator',version:'0.1.0',visibility:'shared',
 facets:{humanStakeholder:{goal:'Read the briefing'},machineStakeholder:{goal:'Serve the shared edition'},concerns:[{id:'scope',title:'Limit sharing'}],
    standardsProfile: { implementationLevel: "full", conformanceStatus: "verified", catalogArtifact: "/artifacts/standards-catalog.json", standards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"], referencedStandards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"] },
 threats:[{id:'privacy',control:'Explicit capability'}],opl:{objects:['Edition'],processes:['Publish'],links:[{from:'Publish',to:'Edition',label:'produces'}]},
 uml:{initialState:'Draft',states:['Draft','Issued'],transitions:[{from:'Draft',to:'Issued',event:'publish'}]},
 authorization:{policy:'Stream capability'},aesthetics:{tokenSet:'w3c.dtcg-1.0'},desiredState:{version:'0.1.0',inSpec:true},
 health:{invariant:'orphans == 0'},api:{transport:'https://prism.uor.foundation/mcp',uri}}};
const p=await gql('query($ns:String,$pm:JSON,$visibility:String){prepareNamespaceCommitStatement(namespace:$ns,prismModel:$pm,visibility:$visibility)}',{ns:owner.subject,pm:model,visibility:"shared"});
const prep=p?.data?.prepareNamespaceCommitStatement;
assert.deepEqual([prep?.admissible,prep?.visibility,prep?.sealed],[true,'shared',false]);
const receipt=await gql('mutation($d:JSON!,$ns:String){publishNamespaceCommit(dsseEnvelope:$d,namespace:$ns)}',{ns:owner.subject,d:{payloadType:prep.payloadType,payloadBase64:prep.payloadBase64,publicKeyRaw:owner.key,signatureBase64:owner.signature(Buffer.from(prep.dssePaeBase64,'base64'))}});
assert.equal(receipt?.data?.publishNamespaceCommit?.published,true);
const run=(actor,token)=>rpc('tools/call',{name:'prism_run_app',arguments:{uri,state:0,event:'publish'}},actor,token);
const read=(actor,token)=>rpc('resources/read',{uri:inbox},actor,token);
const proofs=[],boundaries=[];
for(const [resource,grantee,source,access] of [[inbox,peer.subject,undefined,read],[uri,'*',stream,run],...(sharingOnly?[[uri,peer.subject,stream,run]]:[])]){
 const {value,error}=await grant(resource,grantee,source);
 assert.equal(error,false);
 const {signingInput,claims}=value;
 assert.equal(claims.iss,owner.subject);
 assert.equal(claims.sub,grantee);
 assert.equal(claims.streamUri,source);
 assert.deepEqual(claims.resources,[resource]);
 assert.deepEqual(claims.scopes,['read']);
 assert.equal(claims.issuerPublicKeyRaw,owner.key);
 assert.ok(signingInput.startsWith('uor_cap1.'));
 assert.deepEqual(JSON.parse(Buffer.from(signingInput.split('.')[1],'base64url')),claims);
 const cap=owner.sign(signingInput);
 const own=await access(owner),before=await access(peer),after=await access(peer,cap);
 const other=await (access===read?run:read)(peer,cap);
 const alternate=await access(another,cap);
 const anonymous=await access(null,cap);
 const changed=owner.sign('uor_cap1.'+Buffer.from(JSON.stringify({...claims,exp:claims.iat-1})).toString('base64url'));
 const expired=await access(peer,changed);
 const statuses=[own.status,before.status,after.status,other.status,alternate.status,anonymous.status,expired.status];
 if(disabled&&grantee==='*'){
   assert.deepEqual(statuses,[200,403,403,403,403,403,403]);
   proofs.push({resource,grantee,stream:source,statuses,result:'Wildcard refused'});
   continue;
 }
 assert.deepEqual(statuses,grantee!=='*'?[200,403,200,403,403,403,403]:[200,403,200,403,200,200,403]);
 const trial=async(diff,expected)=>{
   const signed=owner.sign('uor_cap1.'+Buffer.from(JSON.stringify({...claims,...diff})).toString('base64url'));
   const outcome=await access(peer,signed);
   assert.equal(outcome.status,expected,JSON.stringify(diff));
   return outcome.status;
 };
 const parent=resource.slice(0,resource.lastIndexOf('/'));
 const checks=[];
 for(const diff of [{resources:[resource.slice(0,-1)]},{resources:[resource+'/extra']},{scopes:[]},
     {scopes:['write']},{scopes:'read'},{exp:String(claims.exp)},{exp:claims.exp+0.5},{exp:claims.exp+4294967296}]){
   checks.push(await trial(diff,403));
 }
 for(const suffix of ['.','..','..trailing']){
   const response=await access(peer,cap+suffix);
   assert.equal(response.status,403);
   checks.push(response.status);
 }
 for(const grant of [parent,parent+'/',parent+'/*'])checks.push(await trial({resources:[grant]},200));
 boundaries.push({resource,checks});
 let result;
 if(access===read){
   assert.deepEqual(after.contents,own.contents);
   const item=JSON.parse(after.contents[0].text);
   assert.equal(item.uri,inbox);
   result=item.kind;
   assert.equal(result,'AgentInbox');
 }else{
   result=after.value.executionResult.nextStateName;
   assert.equal(result,'Issued');
   assert.equal(own.value.executionResult.nextStateName,result);
 }
 proofs.push({resource,grantee,stream:source??null,statuses,result});
}
const wildcard=await grant(inbox,'*',stream);
assert.equal(wildcard.error,true);
assert.equal(wildcard.value.code,'UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN');
const versions=sharingOnly?undefined:['1.51.1','1.52.0','2.0.0','1.51.0','invalid'].map(v=>allows('1.51.0',v));
if(!sharingOnly)assert.deepEqual(versions,[true,false,false,false,false]);
const report={id:'J-27-capability-grant-and-stream-sharing',scope:'Isolated MCP requests with disposable keys and simulated ledger',
 bundleSha256:crypto.createHash('sha256').update(raw).digest('hex'),
 steps:['/mcp#prism_issue_capability_grant','/mcp#X-UOR-Capability',...(sharingOnly?[]:['/artifacts/edge-translator-shim.js#semverIsPatch'])],
 cases:['owner','beforeGrant','reader','otherResource','secondReader','anonymous','expired'],proofs,boundaries,wildcard:wildcard.value.code,patchRule,versions};
fs.writeFileSync(sharingOnly?'build/sharing-only.json':'build/grants-report.json',JSON.stringify(report,null,2)+'\n');
console.log('Named inbox and stream grants exercised, cross-resource and wildcard agent access refused.');
