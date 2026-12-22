import {verifiedDependencies} from './preflight.mjs';
import {verifyGrants} from './grants.mjs';
import {reviewNavigation} from './navigation.mjs';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {blake3} from '@noble/hashes/blake3';
import {check} from './check.mjs';
import {edgeProbe,origin} from './transport.mjs';
import {registerProfiles} from './profiles.mjs';
import {registerReferences} from './references.mjs';

import {params,commandParams,provenance,registerAttestations} from './attestations.mjs';
const file=p=>fs.readFileSync(p);
const sha=x=>createHash('sha256').update(x).digest('hex');
const hash=v=>'blake3:'+Buffer.from(blake3(Buffer.from(v))).toString('hex');
const pins=JSON.parse(file('verifier/policy.json'));
// A release review must independently execute the probes with a fresh
// isolated host. The report being checked is never an input to any probe.
export async function observeStandards(verified=null){
const raw=file('build/bundle.json');
assert.equal(sha(raw),pins.seedSha256);
const inspection=verified??check(raw.toString());
assert.equal(inspection.bundleSha256,sha(raw));
// One verification run, two isolated workers. The portable worker
// passes only a parsed program to the host. No engine fallback is permitted.
const native=await exercise(inspection,raw,'native',Boolean(verified));
const portable=await exercise(inspection,raw,'portable',true);
assert.deepEqual(portable,native,'Independent engine observations disagree');
const engines=[native,portable].map((result,i)=>({
 engine:i===0?'native':'portable',kernelSha256:result.kernelSha256,bundleSha256:result.bundleSha256,
 catalog:result.catalog,grantsDigest:hash(JSON.stringify(result.grants)),recordsDigest:hash(JSON.stringify(result.records)),
 positive:result.records.reduce((n,r)=>n+r.tests.filter(t=>t.passed&&t.expected).length,0),
 negative:result.records.reduce((n,r)=>n+r.tests.filter(t=>t.passed&&!t.expected).length,0)
}));
return {...native,engines};
}
async function exercise(inspection,raw,engine,replay){
const candidate=JSON.parse(raw);
const wasm=Buffer.from(candidate.wasmBase64,'base64');
const source=p=>p==='/artifacts/prism-machine.wasm'?file('build/machine.wasm'):candidate.assets[p].bodyText;
const doc=p=>JSON.parse(source(p));
const asset=k=>doc('/artifacts/'+k+'.json');
const catalog=asset('standards-catalog');
const worker=edgeProbe(inspection.bundleSha256,false,false,engine);
const sdk=new Client({name:'prism-independent-observer',version:'1.0.0'});
const observed={http:[]};
const proofFile='build/passkey-report.json';
if(fs.existsSync(proofFile)){
 const result=JSON.parse(file(proofFile));
 if(result.bundleSha256===inspection.bundleSha256)observed.passkey=result;
}
if(fs.existsSync('build/issuer-report.json')){
 const transcript=docFromFile('build/issuer-report.json');
 if(transcript.bundleSha256===inspection.bundleSha256)observed.issuer=transcript;
}
function docFromFile(name){return JSON.parse(file(name))}
const navFile='build/navigation-report.json';
if(fs.existsSync(navFile)){
 const nav=JSON.parse(file(navFile));
 if(nav.bundleSha256===inspection.bundleSha256)observed.playback=reviewNavigation(nav,inspection,candidate).playback;
}
let protocol;
try{
 for(const [path,key] of Object.entries({
   '/.well-known/openid-configuration':'openidConfiguration',
   '/.well-known/oauth-authorization-server':'authorizationServerMetadata',
   '/.well-known/oauth-protected-resource/mcp':'protectedResourceMetadata',
   '/.well-known/jwks.json':'jwks','/oauth/client-metadata.json':'selfClientMetadata'
 })){
   const response=await worker.fetch(origin+path);
   observed.http.push({path,status:response.status,method:'GET',mime:response.headers.get('content-type')?.split(';')[0]});
   observed[key]=await response.json();
 }
 const fetch=async (url,options)=>{
   const r=await worker.fetch(url,options);
   if(options?.body&&JSON.parse(options.body).method==='initialize')protocol=(await r.clone().json()).result.protocolVersion;
   return r;
 };
 await sdk.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp'),{fetch}));
 const call=async (name,args)=>{
   const r=await sdk.callTool({name,arguments:args},undefined,{timeout:engine==='portable'?130000:60000});
   if(r.isError)throw Error('MCP probe failed '+name);
   return r.structuredContent;
 };
 const model=await call('prism_compile',{action:'rebuild_workspace',context:{view:'graph'}});
 observed.provenance=provenance(candidate,await call('prism_compile',params),inspection,await call('prism_compile',commandParams));
 if(replay){
   // The random run identifier identifies the earlier invocation. Preserve
   // only that label and reconstruct all of its inputs and outputs here.
   const saved=docFromFile('build/reproduction-provenance.json');
   const id=saved.predicate.runDetails.metadata.invocationId;
   assert.match(id,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
   observed.provenance.predicate.runDetails.metadata.invocationId=id;
   assert.deepEqual(observed.provenance,saved,'Rebuild provenance differs from the candidate');
 }else fs.writeFileSync('build/reproduction-provenance.json',JSON.stringify(observed.provenance,null,2)+'\n');
 observed.info=sdk.getServerVersion();
 observed.mcp={protocol,serverInfo:observed.info,tools:(await sdk.listTools()).tools,
    templates:(await sdk.listResourceTemplates()).resourceTemplates,resources:(await sdk.listResources()).resources,
    prompts:(await sdk.listPrompts()).prompts,source:model.sourceBlake3};
 const query='{ workspace { version revision } }';
 const answer=await call('execute_graphql',{query,variables:{}});
 observed.graphql={queries:[query,'mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}'],revision:answer.data.workspace.revision};
 observed.event=(await call('prism_verify_testnet',{})).cloudEvent;
}finally{await sdk.close();worker.close()}

const lock=JSON.parse(file('package-lock.json')).packages;
function identity(item){
 const spec=item.validatorPackage,split=spec.lastIndexOf('@'),name=spec.slice(0,split),version=spec.slice(split+1);
 let bytes,actual,lockIntegrity;
 if(name==='node:crypto'){bytes=file(process.execPath);actual=process.versions.node}
 else if(name==='wasm-tools'){
   bytes=file(execFileSync('which',['wasm-tools'],{encoding:'utf8'}).trim());
   actual=execFileSync('wasm-tools',['--version'],{encoding:'utf8'}).trim().split(' ')[1];
 }else if(name==='uor.prism-in-kernel-verifier'){bytes=wasm;actual=candidate.manifest.admissionKernelVersion}
 else{
   bytes=file('node_modules/'+name+'/package.json');
   const pkg=JSON.parse(bytes);
   assert.equal(name,pkg.name);actual=pkg.version;
   const dependency=lock['node_modules/'+name];
   assert.equal(dependency.version,actual);
   lockIntegrity=dependency.integrity;
   assert.ok(lockIntegrity?.startsWith('sha512-'));
 }
 assert.equal(actual,version,spec);
 const integrity='sha256:'+sha(bytes);
 assert.equal(integrity,item.validatorIntegrity,spec);
 return {validatorRef:name,validatorVersion:actual,validatorKind:item.validatorKind,validatorIntegrity:integrity,lockIntegrity};
}
const checks=new Map();
function add(id,definition){assert.ok(!checks.has(id),id);checks.set(id,definition)}
const ctx={inspection,wasmtime:pins.wasmtime,source,doc,asset,wasm,observed,sourceHash:inspection.source,version:pins.version,kernelVersion:pins.kernel,parent:pins.parent,
 has:path=>Object.hasOwn(candidate.assets,path),
 test:(id,path,label,input,validate,negative)=>add(id,{path,label,input,validate,negative}),
 unavailable:(id,path,label,reason)=>add(id,{path,label,reason})};
registerProfiles(ctx);
registerAttestations(ctx,candidate);
registerReferences(ctx);
assert.deepEqual([...checks.keys()].sort(),[...pins.standards].sort());
const records=[];
for(const row of catalog.standards){
 const id=row.id,{path,label,input,validate,negative,reason}=checks.get(id);
 const artifact=path==='/prism-edge-kernel.wasm'?wasm:source(path);
 const evidence={standardId:id,...identity(row),artifactPath:path,artifactKappa:hash(artifact),scope:label,tests:[]};
 records.push(evidence);
 if(reason){evidence.status='unverified';evidence.reason=reason;continue}
 const run=async (name,data,expected)=>{
   let accepted,detail;
   try{accepted=await validate(data)}
   catch(err){detail=String(err.message).slice(0,180);accepted=null}
   const dataDigest=hash(data instanceof Uint8Array?data:JSON.stringify(data));
   const passed=accepted===expected&&!detail;
   evidence.tests.push({name,expected,accepted,passed,dataDigest,detail});
 };
 await run('candidate',structuredClone(input),true);
 for(const [name,mutate] of Object.entries(negative)){
   let data=structuredClone(input);
   const change=mutate(data);
   if(typeof input==='string'||(input instanceof Uint8Array&&change instanceof Uint8Array))data=change;
   assert.notDeepEqual(data,input,id+' invalid negative fixture '+name);
   await run(name,data,false);
 }
 evidence.status=evidence.tests.every(t=>t.passed)?'profile-passed':'failed';
}
const ids=status=>records.filter(r=>r.status===status).map(r=>r.standardId);
const grants=await verifyGrants(inspection.bundleSha256,engine);
const report={grants,type:'prism.independent.standards-observations.v1',scope:'Candidate-specific profiles. No production provider or publisher attestations.',
  catalog:catalog.kappa,source:inspection.source,ui:inspection.ui,parent:inspection.parent,bundleSha256:inspection.bundleSha256,
  kernelSha256:inspection.kernelSha256,dependencies:verifiedDependencies,toolchainLock:sha(file('package-lock.json')),
  passedProfiles:ids('profile-passed'),failedProfiles:ids('failed'),unverified:ids('unverified'),records};
return JSON.parse(JSON.stringify(report));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=await observeStandards();
 const {records}=report;
fs.writeFileSync('build/standards-report.json',JSON.stringify(report,null,2)+'\n');
console.log('Matching independent native and portable results',report.engines[0].positive,'positive checks and',report.engines[0].negative,'negative checks per engine');
console.log('Standards inventory',records.length,'profile passes',report.passedProfiles.length,'failures',report.failedProfiles,'unverified',report.unverified);
if(!process.argv.includes('--observe')&&(report.failedProfiles.length||report.unverified.length))process.exitCode=2;
}
