import {captureFixtures} from './fixtures.mjs';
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
return observePair(raw,inspection,Boolean(verified));
}
// Separate, fixed development subject. Production keeps its original pin and
// never takes the development profile or a caller-supplied alternate digest.
export async function observeFactor(){
 const raw=file('build/bundle.json');
 assert.equal(sha(raw),'cb531db5912bf0681b1a5a3ff6e8b9624a7fcb7bea35b710c478baca4f428075');
 const {checkFactorChild}=await import('./check.mjs');
 const {edits}=await import('../tests/factor-inputs.mjs');
 const reviewed=checkFactorChild(file('build/factor-seed.json'),raw.toString(),edits);
 return observePair(raw,reviewed,false);
}
// The development subject is pinned separately. Verify the full reconstruction
// before running any candidate code or consuming profile observations.
export async function observeReplay(){
 const {checkReplay}=await import('./check.mjs');
 const {bootstrap,edits,reviewedChild,reviewedSubject}=await import('../tests/replay-inputs.mjs');
 const raw=file('build/bundle.json'),seed=file('build/replay-seed.json');
 assert.equal(sha(raw),reviewedChild);
 assert.equal(sha(seed),bootstrap);
 const reviewed=checkReplay(file('build/factor-seed.json').toString(),seed.toString(),raw.toString(),edits);
 assert.equal(reviewed.reviewSubjectBlake3,reviewedSubject);
 assert.equal(sha(file('build/machine.wasm')),reviewed.built.componentSha256);
 const result=await observePair(raw,reviewed,false);
 return {...result,reviewSubjectBlake3:reviewed.reviewSubjectBlake3};
}
export async function observeStandardsRecords(profile='standards-records'){
 assert.ok(['standards-records','testnet-receipts','workspace'].includes(profile));
 const parent=profile==='testnet-receipts'?'range-operators':'testnet-console';
 const {verifyFormDistribution}=await import('./form-release.mjs');
 const raw=file('build/bundle.json'),candidate=JSON.parse(raw);
 let assembly,reviewedSource,installation;
 if(profile==='workspace'){
   const {reviewWorkspaceObservation}=await import('./workspace-observation.mjs');
   const intent=JSON.parse(file('build/workspace-review.json'));
   const checked=reviewWorkspaceObservation(file('build/workspace-base.json'),file('build/factor-seed.json'),intent.operations,raw);
   assert.deepEqual(checked,intent);
   ({assembly,reviewedSource}=checked);
   const {reviewedObserverOrigin}=await import('./origin-installation.mjs');
   installation=reviewedObserverOrigin(file('build/workspace-base.json'));
 }else{
   const pinned=await import('../tests/'+profile+'-inputs.mjs');
   reviewedSource=pinned.reviewedSource;
   assembly=verifyFormDistribution(raw,file('build/factor-seed.json'),[],{bundle:pinned.reviewedChild,kernel:pinned.kernel},file('build/'+parent+'-seed.json'));
 }
 return observeRecordPair(raw,candidate,assembly,reviewedSource,installation);
}

// Capacity measurements for a fixed local build. Keep this separate from
// installation verification and the independent workspace review.
export async function observeMeasurement(){
 const {reviewedChild,reviewedSource,image}=await import('../tests/measurement-inputs.mjs');
 const raw=file('build/bundle.json');
 assert.equal(sha(raw),reviewedChild);
 const candidate=JSON.parse(raw);
 const {boot,loadHost}=await import('../tests/runtime.mjs');
 const host=await loadHost(candidate.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const kernel=candidate.manifest.sha256;
 const decoded=await host.decodeKernelBundle(candidate,null,kernel,0,new Set(),'fixture');
 assert.equal(sha(decoded.wasmBytes),kernel);
 const send=await boot(host,decoded.wasmBytes,decoded.assets);
 const reply=await send({action:'rebuild_workspace',context:{expectedSource:reviewedSource,view:'bundle'}});
 assert.ok(!reply.isError);
 assert.equal(reply.structuredContent.releaseReady,false);
 assert.ok(raw.equals(Buffer.from(JSON.stringify(reply.structuredContent.bundle))));
 const lib=JSON.parse(candidate.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const observer=image==='declared-successor'?{origin:'https://review.test',jwksPath:'/oauth/identity/jwks.json'}:undefined;
 return observeRecordPair(raw,candidate,{bundle:reviewedChild,kernel,assets:Object.keys(candidate.assets).length,
   functions:lib.kernel.functions.length},reviewedSource,observer);
}

async function observeRecordPair(raw,candidate,assembly,reviewedSource,installation){
 const {assembleComponent}=await import('./component.mjs');
 const {identify}=await import('./subject.mjs');
 const asset=name=>JSON.parse(candidate.assets['/artifacts/'+name+'.json'].bodyText);
 const lib=asset('prism-runtime-library'),source=asset('prism-workspace-source'),caps=asset('runtime-capabilities');
 const component=assembleComponent(lib.kernel,source,Buffer.from(candidate.wasmBase64,'base64'));
 assert.ok(component.equals(file('build/machine.wasm')));
 const identity=identify(raw.toString(),component),s=identity.reviewSubject;
 assert.equal(s.sourceBlake3,reviewedSource);
 const inspection={bundleSha256:assembly.bundle,bundleBlake3:s.bundleBlake3,source:s.sourceBlake3,
   parent:s.parentRevision,ui:s.modelKappa,kernelSha256:assembly.kernel,assets:assembly.assets,
   built:{byteIdentical:true,functions:assembly.functions,componentSha256:sha(component)},
   unresolved:{libraryFunctions:lib.kernel.functions.filter(f=>!f.derive||f.fragments||f.body).length,
     handlerBodies:Object.keys(lib.handlers||{}).length,runtimeComplete:caps.inPrismRuntimeComplete,graphicalAuthoringOnly:caps.graphicalAuthoringOnly}};
 const result=await observePair(raw,inspection,false,installation);
 return {...result,reviewSubjectBlake3:identity.reviewSubjectBlake3};
}
async function observePair(raw,inspection,replay,installation){
assert.equal(inspection.bundleSha256,sha(raw));
// One verification run, two isolated workers. The portable worker
// passes only a parsed program to the host. No engine fallback is permitted.
const fixtures=captureFixtures();
const native=await exercise(inspection,raw,'native',replay,fixtures,installation);
const portable=await exercise(inspection,raw,'portable',true,fixtures,installation);
fixtures.verify();
assert.deepEqual(portable,native,'Independent engine observations disagree');
const engines=[native,portable].map((result,i)=>({
 engine:i===0?'native':'portable',kernelSha256:result.kernelSha256,bundleSha256:result.bundleSha256,
 catalog:result.catalog,grantsDigest:hash(JSON.stringify(result.grants)),recordsDigest:hash(JSON.stringify(result.records)),
 positive:result.records.reduce((n,r)=>n+r.tests.filter(t=>t.passed&&t.expected).length,0),
 negative:result.records.reduce((n,r)=>n+r.tests.filter(t=>t.passed&&!t.expected).length,0)
}));
return {...native,engines};
}
async function exercise(inspection,raw,engine,replay,fixtures,installation){
const host=installation?.origin??origin;
const candidate=JSON.parse(raw);
const wasm=Buffer.from(candidate.wasmBase64,'base64');
const source=p=>p==='/artifacts/prism-machine.wasm'?file('build/machine.wasm'):candidate.assets[p].bodyText;
const doc=p=>JSON.parse(source(p));
const asset=k=>doc('/artifacts/'+k+'.json');
const catalog=asset('standards-catalog');
const worker=edgeProbe(inspection.bundleSha256,false,false,engine,false,host);
const sdk=new Client({name:'prism-independent-observer',version:'1.0.0'});
const observed={http:[]};
const proof=fixtures.load('passkey-report');
const transcript=fixtures.load('issuer-report');
const nav=fixtures.load('navigation-report');
if(proof?.bundleSha256===inspection.bundleSha256)observed.passkey=proof;
if(transcript?.bundleSha256===inspection.bundleSha256)observed.issuer=transcript;
if(nav?.bundleSha256===inspection.bundleSha256)observed.playback=reviewNavigation(nav,inspection,candidate).playback;
let protocol;
try{
 for(const [path,key] of Object.entries({
   '/.well-known/openid-configuration':'openidConfiguration',
   '/.well-known/oauth-authorization-server':'authorizationServerMetadata',
   '/.well-known/oauth-protected-resource/mcp':'protectedResourceMetadata',
   '/.well-known/jwks.json':'jwks','/oauth/client-metadata.json':'selfClientMetadata'
 })){
   const response=await worker.fetch(host+path);
   observed.http.push({path,status:response.status,method:'GET',mime:response.headers.get('content-type')?.split(';')[0]});
   observed[key]=await response.json();
 }
 const fetch=async (url,options)=>{
   const r=await worker.fetch(url,options);
   if(options?.body&&JSON.parse(options.body).method==='initialize')protocol=(await r.clone().json()).result.protocolVersion;
   return r;
 };
 await sdk.connect(new StreamableHTTPClientTransport(new URL(host+'/mcp'),{fetch}));
 const call=async (name,args)=>{
   const r=await sdk.callTool({name,arguments:args},undefined,{timeout:installation?310000:engine==='portable'?130000:60000});
   if(r.isError)throw Error('MCP probe failed '+name);
   return r.structuredContent;
 };
 const model=await call('prism_compile',{action:'rebuild_workspace',context:{view:'graph'}});
 observed.provenance=provenance(candidate,await call('prism_compile',params),inspection,await call('prism_compile',commandParams));
 if(replay){
   // The random run identifier identifies the earlier invocation. Preserve
   // only that label and reconstruct all of its inputs and outputs here.
   const saved=JSON.parse(file('build/reproduction-provenance.json'));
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
const ctx={installation,inspection,wasmtime:pins.wasmtime,source,doc,asset,wasm,observed,sourceHash:inspection.source,version:pins.version,kernelVersion:pins.kernel,parent:pins.parent,
 has:path=>Object.hasOwn(candidate.assets,path),
 test:(id,path,label,input,validate,negative)=>add(id,{path,label,input,validate,negative}),
 unavailable:(id,path,label,reason)=>add(id,{path,label,reason})};
registerProfiles(ctx);
registerAttestations(ctx,candidate,fixtures.load('stage-envelope'));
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
const grants=await verifyGrants(inspection.bundleSha256,engine,host);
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
