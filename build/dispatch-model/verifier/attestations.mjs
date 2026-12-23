// https://slsa.dev/spec/v1.0/provenance
// https://github.com/in-toto/attestation/blob/main/spec/v1/statement.md
import {createHash,createPublicKey,verify} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {isDeepStrictEqual as equal} from 'node:util';
import {partitionLengths} from './browser-release.mjs';
import Ajv from 'ajv';
import formats from 'ajv-formats';
import fs from 'node:fs';
const sha=value=>createHash('sha256').update(value).digest('hex');
const hash=value=>'blake3:'+Buffer.from(blake3(Buffer.from(value))).toString('hex');
const type='https://in-toto.io/Statement/v1',predicateType='https://slsa.dev/provenance/v1';
const sourcePath='/artifacts/prism-workspace-source.json',libraryPath='/artifacts/prism-runtime-library.json';
const origin='https://prism.uor.foundation';
const ajv=new Ajv();formats(ajv);
const record=properties=>({type:'object',properties,required:Object.keys(properties)});
const resource=record({name:{type:'string',minLength:1},digest:record({sha256:{type:'string',pattern:'^[a-f0-9]{64}$'}})});
const statement=ajv.compile(record({_type:{const:type},subject:{type:'array',minItems:1,items:resource},predicateType:{type:'string',format:'uri'},predicate:{type:'object'}}));
const uri={type:'string',format:'uri'};
const definition=ajv.compile(record({buildDefinition:record({buildType:uri,externalParameters:{type:'object'},resolvedDependencies:{type:'array',minItems:1,items:resource}}),runDetails:record({builder:record({id:uri})})}));
const builder='urn:prism:testnet:independent-reproduction:v1';
const buildType='urn:prism:build:rebuild-workspace:v2';
const resourceFor=(name,value)=>({name,digest:{sha256:sha(value)}});
const dependencies=candidate=>[
  ...[sourcePath,libraryPath,'/artifacts/edge-translator-shim.js'].map(name=>resourceFor(name,candidate.assets[name].bodyText)),
  resourceFor('compiler.wasm',Buffer.from(candidate.wasmBase64,'base64')),
  ...['tests/edge-probe.mjs','tests/chatgpt-client.json','tests/identity-peers.mjs','tests/runtime.mjs','tests/fixtures.mjs',
    'package.json','package-lock.json','verifier/policy.json',
    ...fs.readdirSync('verifier').filter(name=>name.endsWith('.mjs')).sort().map(name=>'verifier/'+name),
    ...fs.readdirSync('bootstrap').filter(name=>name.endsWith('.json')).sort().map(name=>'bootstrap/'+name)
  ].map(path=>resourceFor(path,fs.readFileSync(path))),
  resourceFor('node',fs.readFileSync(process.execPath))];
export const params={action:'rebuild_workspace',context:{view:'bundle'}};
export const commandParams={action:'rebuild_workspace',context:{view:'component'}};
export function provenance(candidate,result,inspection,command){
 const raw=JSON.stringify(result.bundle);
 if(sha(raw)!==inspection.bundleSha256||hash(raw)!==result.bundleBlake3)throw Error('MCP rebuild drift');
 const compiled=Buffer.from(result.bundle.wasmBase64,'base64');
 if(sha(compiled)!==inspection.kernelSha256||!inspection.built.byteIdentical)throw Error('Kernel assembly drift');
 const portable=Buffer.from(command.componentBase64,'base64');
 if(sha(portable)!==inspection.built.componentSha256||hash(portable)!==candidate.manifest.machineComponent.blake3||
    !equal(command.machineComponent,candidate.manifest.machineComponent)||command.bundleBlake3!==result.bundleBlake3||
    !fs.readFileSync('build/machine.wasm').equals(portable))throw Error('MCP component reproduction drift');
 return {_type:type,subject:[resourceFor('bundle.json',raw),resourceFor('kernel.wasm',compiled),resourceFor('machine.wasm',portable)],predicateType,
   predicate:{buildDefinition:{buildType,externalParameters:{params,commandParams,parent:inspection.parent},resolvedDependencies:dependencies(candidate)},
   runDetails:{builder:{id:builder},metadata:{invocationId:crypto.randomUUID()}}}};
}
function validReproduction(s,candidate,inspection){
 if(!statement(s)||s.predicateType!==predicateType||!definition(s.predicate))return false;
 const {buildDefinition:b,runDetails:r}=s.predicate;
 return equal(s.subject,[{name:'bundle.json',digest:{sha256:inspection.bundleSha256}},{name:'kernel.wasm',digest:{sha256:inspection.kernelSha256}},
   {name:'machine.wasm',digest:{sha256:inspection.built.componentSha256}}])&&
  b.buildType===buildType&&equal(b.externalParameters,{params,commandParams,parent:inspection.parent})&&equal(b.resolvedDependencies,dependencies(candidate))&&r.builder.id===builder;
}
const tagPrefix='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uorc-chunk-v1:';
function length(n){const out=[];do{out.push((n&127)|(n>127?128:0));n>>>=7}while(n);return Buffer.from(out)}
function validateLedger(record,ctx){
 if(record.bundleSha256!==ctx.inspection.bundleSha256)return false;
 const {envelope:e,operatorPublicKey}=record;
 if(e.payloadType!=='application/vnd.in-toto+json'||e.signatures.length!==1)return false;
 const sig=e.signatures[0],key=createPublicKey(Buffer.from(sig.publicKey,'base64'));
 if(key.asymmetricKeyType!=='ed25519'||key.export({format:'jwk'}).x!==operatorPublicKey)return false;
 const unwrap=s=>Buffer.from(Buffer.from(s,'base64').toString(),'base64');
 const raw=unwrap(e.payload);
 const signed=Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(e.payloadType)+' '+e.payloadType+' '+raw.length+' '),raw]);
 if(!verify(null,signed,key,unwrap(sig.sig)))return false;
 const doc=JSON.parse(raw);
 if(!statement(doc)||doc.predicateType!=='https://uor.foundation/predicates/staged-uorc-chunk/v1')return false;
 const p=doc.predicate,r=p.emissionReceipt;
 const source=Buffer.from(ctx.source(sourcePath)),sizes=partitionLengths(sourcePath,source,38000,false);
 if(p.path!==sourcePath||p.chunkIndex!==0||p.rawBytes!==sizes[0]||p.chunkCount!==sizes.length||p.codec!=='uorc.edge.v1')return false;
 const bytes=source.subarray(0,p.rawBytes);
 const size=length(bytes.length);
 const frame=Buffer.concat([Buffer.from('UORC\x03\x00'),size,size,bytes]);
 if(Buffer.concat([frame,Buffer.from(blake3(frame))]).toString('base64')!==p.uorcChunkBase64)return false;
 const b3=hash(bytes),tag=sha(tagPrefix+b3),rt=hash('uor://uor/prisms/admission-controller@'+ctx.kernelVersion);
 const emission=sha(['uor-emission-v1',b3,'application/json',b3,'encodeUorcStage'].join(':'));
 const seal=sha(['uor-admitted-stage-v1',sourcePath,b3,tag,emission,rt].join(':'));
 return equal(doc.subject,[{name:sourcePath,digest:{sha256:tag}}])&&p.blake3===b3&&p.rtKappa===rt&&p.admissionSealSha256===seal&&
  r.admissionKernelVersion===ctx.kernelVersion&&r.specVersion===ctx.version&&r.emissionTagSha256===emission&&r.target===sourcePath&&
  r.sourceModelKappa===b3&&r.outputBlake3===b3&&r.emittedVia===origin+'/mcp#execute_graphql';
}
export function registerAttestations(ctx,candidate,envelope){
 ctx.test('slsa.v1','/artifacts/edge-kernel-manifest.json','Unsigned isolated rebuild provenance, parameters, input closure and all three outputs. No builder trust assertion.',
    ctx.observed.provenance,s=>validReproduction(s,candidate,ctx.inspection),
    {'substituted subject':s=>s.subject[0].digest.sha256='0'.repeat(64),'omitted dependency':s=>s.predicate.buildDefinition.resolvedDependencies.pop()});
 const scope='Independent DSSE, in-toto subject tag, admission identity and UORC frame check on the first signed source chunk using a disposable Testnet key';
 if(envelope===undefined)return ctx.unavailable('in-toto.v1',sourcePath,scope,'Missing fixture transaction');
 ctx.test('in-toto.v1',sourcePath,scope,envelope,r=>validateLedger(r,ctx),
  {'different operator':x=>x.operatorPublicKey='other','modified signature':x=>x.envelope.signatures[0].sig=Buffer.alloc(64).toString('base64')});
}
