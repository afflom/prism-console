import assert from 'node:assert/strict';
import {frames} from './stage.mjs';
import {unsignedLength as size} from './uorc.mjs';
import {blake3} from '@noble/hashes/blake3';
const sha='b'.repeat(64),pin={sha256:sha},tag='a'.repeat(64);
const header={type:'uor.edge.kernel-head.v1',kernelSha256:sha,blobTagSha256:tag,requiredChunkTags:[tag]};
const prefix='https://uor.foundation/predicates/',head=prefix+'edge-kernel-head/v1',chunk=prefix+'staged-uorc-chunk/v1',kernel=prefix+'edge-kernel/v1';
const closure='INCOMPLETE_RELEASE_ARTIFACT_CLOSURE',schema='DRIFTED_SCHEMA_FORM_FORBIDDEN',custody='CUSTODY_OVERWRITE_FORBIDDEN',layout='CONFLATED_OS_LAUNCHER_FORBIDDEN',link='UNLINKED_UI_ELEMENT_FORBIDDEN';
const opaque='OPAQUE_OR_PASSIVE_MCP_FORBIDDEN',contextError='AGENT_CONTEXT_MANIFEST_VIOLATION';
const version='1.52.0';
const tool={name:'execute_graphql',annotations:{},description:'Run a query',inputSchema:{properties:{query:{}}}};
const manifest={initialize:{instructions:'agent-operating-context operator imperative-logic',serverInfo:{version},capabilities:{resources:{subscribe:true},logging:{},completions:{}}},
 graphqlSchema:{dsseEnvelopeFormat:'v1',mandatoryFacets:Array(12).fill('test')},resourceTemplates:[{}],machineJourneys:Array(10).fill({}),tools:[tool]};
const summary={uri:'uor://uor/prisms/demo',operator:'uor://uor/prisms/demo/operator',facetBitmask:4095,patternSignature:'pattern',admissionSpecVersion:version};
const snapshot={organizations:[{uri:'uor://sample',namespace:'sample'}],admissionController:{specVersion:version,totalRules:42},prismSummaries:[summary]};
const asset=x=>({bodyText:JSON.stringify(x)});
const bundle={manifest:pin,wasmBase64:'AGFzbQEAAAA=',assets:{'/mcp-manifest.json':asset(manifest),'/mcp-snapshot.json':asset(snapshot)},
 chunkManifest:Object.fromEntries(['/index.html','/manager-app.js','/manifest.webmanifest','/sw.js'].map(path=>[path,{chunks:[tag]}]))};
function pack(payload,n=payload.length,flags=0){
 const raw=Buffer.concat([Buffer.from([85,79,82,67,3,flags]),size(n),size(payload.length),payload]);
 return Buffer.concat([raw,blake3(raw)]);
}
function block(path,body){
 const raw=Buffer.from(body);
 return {path,blake3:'blake3:'+Buffer.from(blake3(raw)).toString('hex'),uorcChunkBase64:pack(raw).toString('base64')};
}
const envelope=value=>({manifest:pin,uorcBundleBase64:pack(Buffer.from(JSON.stringify(value))).toString('base64')});
export const services=['release.script','codec.release','release.markup','release.artifact','release.manifest','release.snapshot','release.bundle'];
export function examples(){
 const rows=[];
 const add=(slot,args,want)=>rows.push({name:services[slot],args,want,test:x=>{
   if(Buffer.isBuffer(want)){assert.ok(x instanceof Uint8Array);assert.equal(x.length,want.length);assert.ok(Buffer.from(x).equals(want))}
   else assert.equal(x,want);
 }});
 for(const [code,want] of [
  ['',null],['v.result.content[0].text','FORBIDDEN_UNGUARDED_MCP_ERROR'],['createContainer2()',null],
  ['function createContainer(){}',schema],['foo.createCatalogEntity()',schema],['// createOrganization()',null],
  ['/* importStandardsAuthority */',null],['// ignored\nbuildReleaseCandidate()',schema],
  ['/* ignored */promoteNamespacePatch()',schema],['db.put("ed25519-keypair")',custody],["uorIdbPut('ed25519-keypair')",custody],
  ['db.put("other")',null],['registerServiceWorkerDeferred()','FORBIDDEN_CONSOLE_REGRESSION'],
  ['registerServiceWorkerDeferred();registration.unregister()',null]
 ])add(0,[code],want);
 for(const [input,out]of frames){
  const valid=Buffer.isBuffer(out)&&input.length<=81920&&!(input[5]&248);
  add(1,[input],valid?out:null);
 }
 for(const n of [262144,262145])add(1,[pack(Buffer.from([31,65,...size(n-19),0]),n,1)],n===262144?Buffer.alloc(n,65):null);
 add(1,[pack(Buffer.from('abc'),3,32)],null);
 for(const [doc,want] of [
  ['<a>',link],['<button title="data-uor-opm=1">',link],['<a data-uor-opm="open">',null],
  ['<button data-uor-opm=ok>',null],['<script>let x="<button>";</script><style><a></style>',null],
  ['<a ID = "prism-nav" data-uor-opm=ok>',layout],["<div id='quick-create-btn'>",layout],
  ['<span DATA-ORG-TAB = calendar>',layout],['<div id="not-prism-nav">',null],['<span id="prism-nav-item">',null],
  ['Prism Suite Switcher',layout],['Launcher &amp; App Drawer',layout]
 ])add(2,[doc],want);
 const artifact=(name,pred,pin,want)=>add(3,[name,pred,pin],want);
 artifact('test',null,null,'Missing predicate');artifact('test',{},null,'Bad predType');
 artifact(head,header,pin,null);artifact(head,header,{sha256:'wrong'},'Pinned mismatch');
 artifact(head,{},null,'Bad head pred');
 for(const requiredChunkTags of [[],['abc'],[sha.toUpperCase()]])artifact(head,{...header,requiredChunkTags},null,closure);
 for(const [path,text,want]of [
  ['/test','sample',null],['/manager-app.js','function createOrganization(){}',schema],['/manager-app.js','// createOrganization()',null],
  ['/index.html','<button>',link],['/index.html','<a data-uor-opm=ok>',null],['/index.html','<div id="prism-nav">',layout],
  ['/artifacts/edge-translator-shim.js','KERNEL_INFLIGHT','FORBIDDEN_CROSS_REQUEST_IO'],
  ['/artifacts/edge-translator-shim.js','KERNEL_MISS_TTL_MS','FORBIDDEN_NULL_KERNEL_CACHE'],
  ['/artifacts/edge-translator-shim.js','eff.op === "fetch"','FORBIDDEN_UNCAUGHT_EFFECT_FETCH'],
  ['/artifacts/edge-translator-shim.js','eff.op === "fetch";outbound_fetch_error',null],
  ['/artifacts/uorc-rule-table-v1.json','{"regex":"bad"}','BRITTLE_ADMISSION_PATTERN_FORBIDDEN']
 ])artifact(chunk,block(path,text),null,want);
 artifact(chunk,{},null,'Chunk pred invalid');
 artifact(chunk,{...block('/x','abc'),blake3:'false'},null,'BLAKE3 err');
 artifact(chunk,block('/x','abc'),{blake3:'false'},'Pinned mismatch');
 artifact(kernel,{},null,'Kernel pred invalid');
 artifact(kernel,envelope(bundle),pin,null);artifact(kernel,envelope(bundle),{sha256:'false'},'Pinned mismatch');
 artifact(kernel,envelope({...bundle,manifest:{sha256:'other'}}),null,'Kernel sha err');
 artifact(kernel,envelope({...bundle,chunkManifest:{}}),null,closure);
 artifact(kernel,envelope({...bundle,assets:{'/loader.js':{}}}),null,'OUT_OF_BAND_ASSET_OVERRIDE_FORBIDDEN: /loader.js');
 for(const [doc,want]of [[manifest,null],[{},'INCOMPLETE_CONTROL_PLANE_MANIFEST'],[{...manifest,initialize:{...manifest.initialize,instructions:'operator'}},contextError],
  [{...manifest,tools:[]},opaque],[{...manifest,tools:[{...tool,inputSchema:{}}]},opaque],[{...manifest,machineJourneys:[]},opaque]])add(4,[doc],want);
 for(const [doc,want]of [[snapshot,null],[{},'INCOMPLETE_ORGANIZATION_MODEL'],[{...snapshot,prismSummaries:[{...summary,facetBitmask:7}]},'WHOLE_UOR_IN_SPEC_VIOLATION'],
  [{...snapshot,admissionController:{specVersion:'old'}},contextError]])add(5,[doc,version],want);
 for(const [doc,want]of [[bundle,null],[{},'Bad kernel'],[{...bundle,assets:{'/mcp-manifest.json':asset({})}},'INCOMPLETE_CONTROL_PLANE_MANIFEST']])add(6,[doc,sha],want);
 return rows;
}
export function inspectArtifact(memory,store,get,lookup){
 const bytes=new Uint8Array(memory.buffer),ptr=800000;
 let n=0;
 for(const {name,args,test}of examples()){
  let handles;
  if(['release.script','release.markup'].includes(name)){
    const data=Buffer.from(args[0]);bytes.set(data,ptr);handles=[ptr,data.length];
  }else handles=args.map(x=>store(x));
  const value=get(lookup(name)(...handles));
  try{test(value)}catch(e){assert.fail(name+' observation '+n+' '+e.message.slice(0,180))}
  n++;
 }
 return n;
}
