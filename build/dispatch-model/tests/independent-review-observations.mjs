// Prepare five report files for the signing exercise on a computer that cannot
// run the pinned standards observer. Issuer, passkey and capability reports are
// measured here by factor-probes.mjs. The rebuild provenance is produced here.
// The standards report is RECORDED: 33 rows come unchanged from another run of
// the same bundle, and the 3 rows that depend on the local reports are checked
// again here. This is not a fresh standards observation. origin.json says so.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {commandParams,params,provenance,registerAttestations} from '../verifier/attestations.mjs';
import {readReviewedEdits,reviewWorkspaceObservation} from '../verifier/workspace-observation.mjs';
import {issuerMutations,reviewIssuer} from '../verifier/issuer.mjs';
import {acceptsPasskey} from '../verifier/passkey.mjs';
import {assembleComponent} from '../verifier/component.mjs';
import {identify} from '../verifier/subject.mjs';
import {edgeProbe,origin} from '../verifier/transport.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
const hash=v=>'blake3:'+Buffer.from(blake3(Buffer.from(v))).toString('hex');
const [recordedFile,recordedSource,...flags]=process.argv.slice(2);
assert.ok(recordedSource,'Usage: independent-review-observations.mjs RECORDED_STANDARDS_REPORT SOURCE_LABEL --edits FILE...');
const edits=readReviewedEdits(flags),raw=fs.readFileSync('build/handoff-files-child.json'),candidate=JSON.parse(raw);
const observation=reviewWorkspaceObservation(fs.readFileSync('build/handoff-files-seed.json'),undefined,edits,raw);
const directory='build/workspace-probes/'+observation.reviewedChild,read=name=>JSON.parse(fs.readFileSync(directory+'/'+name+'.json'));
const recordedBytes=fs.readFileSync(recordedFile),report=JSON.parse(recordedBytes);
assert.equal(report.bundleSha256,observation.reviewedChild,'The recorded report covers another bundle');
for(const engine of report.engines)assert.equal(engine.recordsDigest,hash(JSON.stringify(report.records)),'The recorded report was altered');
const asset=n=>JSON.parse(candidate.assets['/artifacts/'+n+'.json'].bodyText),source=asset('prism-workspace-source');
const component=assembleComponent(asset('prism-runtime-library').kernel,source,Buffer.from(candidate.wasmBase64,'base64'));
const {reviewSubject:s,reviewSubjectBlake3}=identify(raw.toString(),component);
assert.equal(report.reviewSubjectBlake3,reviewSubjectBlake3);
const inspection={bundleSha256:observation.reviewedChild,kernelSha256:s.kernelSha256,source:s.sourceBlake3,ui:s.modelKappa,parent:s.parentRevision,
 built:{byteIdentical:true,componentSha256:sha(component)}};
fs.writeFileSync('build/bundle.json',raw);fs.writeFileSync('build/machine.wasm',component);

const probe=edgeProbe(inspection.bundleSha256,false,false,'native'),client=new Client({name:'prism-provenance',version:'1.0.0'});
let rebuilt;
try{
 await client.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp'),{fetch:(url,options)=>probe.fetch(url,options)}));
 const compile=async args=>{const r=await client.callTool({name:'prism_compile',arguments:args});assert.ok(!r.isError);return r.structuredContent};
 rebuilt=provenance(candidate,await compile(params),inspection,await compile(commandParams));
}finally{await client.close();probe.close()}
fs.writeFileSync(directory+'/reproduction-provenance.json',JSON.stringify(rebuilt,null,2)+'\n');

// Use the same acceptance functions as the standards observer.
const issuance=read('issuer-report'),passkey=read('passkey-report'),checks=new Map();
registerAttestations({inspection,observed:{provenance:rebuilt},source:path=>candidate.assets[path].bodyText,
 test:(id,path,label,input,validate,negative)=>checks.set(id,[input,validate,negative]),unavailable:()=>{}},candidate,undefined);
checks.set('openid.oidc-core-1.0',[issuance,x=>{try{return reviewIssuer(x,inspection,source.runtime.issuer).tokens===2}catch{return false}},issuerMutations()]);
checks.set('w3c.webauthn-2',[passkey,x=>acceptsPasskey(x,inspection),{'replayed assertion':x=>{x.events[2]=structuredClone(x.events[1])},'invalid signature':x=>{x.events[1].signature='AA'}}]);
for(const [id,[input,validate,negative]] of checks){
 const row=report.records.find(r=>r.standardId===id),cases=[['candidate',input,true]];
 for(const [name,mutate] of Object.entries(negative)){const copy=structuredClone(input);mutate(copy);cases.push([name,copy,false])}
 assert.deepEqual(row.tests.map(t=>t.name),cases.map(([name])=>name));
 row.tests=[];
 for(const [name,data,expected] of cases){
   let accepted;try{accepted=await validate(data)}catch{accepted=false}
   assert.equal(accepted,expected,id+' '+name);
   row.tests.push({name,expected,accepted,passed:true,dataDigest:hash(JSON.stringify(data))});
 }
}
for(const engine of report.engines)engine.recordsDigest=hash(JSON.stringify(report.records));
fs.writeFileSync(directory+'/standards-report.json',JSON.stringify(report,null,2)+'\n');
const files=Object.fromEntries(['standards-report','capability-report','issuer-report','passkey-report','reproduction-provenance'].map(n=>[n,sha(fs.readFileSync(directory+'/'+n+'.json'))]));
fs.writeFileSync(directory+'/origin.json',JSON.stringify({standards:'recorded',freshStandardsObservation:false,
 recorded:{source:recordedSource,sha256:sha(recordedBytes),rowsUnchanged:report.records.length-checks.size,rowsCheckedHere:[...checks.keys()].sort()},
 measuredHere:['capability-report','issuer-report','passkey-report','reproduction-provenance'],node:process.version,platform:process.platform,files},null,2)+'\n');
console.log('Prepared reports with a recorded standards inventory. Rows checked here:',[...checks.keys()].join(', '));
