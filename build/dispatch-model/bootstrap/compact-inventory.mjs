// Expand the compact release commitment inside admission.anchors before
// routing a write or reporting countersignature closure. The signed candidate
// retains its original inline rows and the staged document's receipt.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const i=$input=>({$input}),g=(...$get)=>({$get}),p=(...$project)=>({$project});
const br=(...$branch)=>({$branch}),eq=(...$equal)=>({$equal}),all=(...$all)=>({$all});
const len=$length=>({$length}),ge=(...$atLeast)=>({$atLeast}),at=(...$item)=>({$item});
const letIn=(...$let)=>({$let}),hash=$canonical=>({$sha256:{$canonical}});
const map=(from,as,select,where=true)=>({$map:{from,as,select,where}});
const every=(from,as,where)=>({$every:{from,as,where}});
const has=$present=>({$present}),absent={$absent:true};
const inventory='/artifacts/release-inventory.json',bundle='/kernel/uor-kernel-bundle.json';
const inline=['standards-catalog','standards-conformance-witness','runtime-capabilities',
 'prism-media-projections','oauth-protocol-model','capability-conformance-transcript',
 'admission-observer-model','emission-policy','flow-control-model'].map(x=>'/artifacts/'+x+'.json');
const statement=id=>({$base64Json:g(i('tb'),id,'attestation','data')});
const decode=value=>({$observe:['text',{$observe:['encode',p('codec.unpack',{$base64Bytes:value})]}]});
function findLet(node,key){
 if(!node||typeof node!=='object')return;
 if(node.$let?.[0]?.[0]===key)return node.$let;
 for(const x of Object.values(node)){const hit=findLet(x,key);if(hit)return hit}
}
export function installCompactInventory(source,lib,host){
 const rule=source.runtime.services['admission.anchors'];
 const port=lib.kernel.functions.find(r=>r.service==='admission.anchors');
 const digest=()=>host.blake3Hex(Buffer.from(canonical(rule)));
 assert.deepEqual(port.layouts,[digest()]);
 const top=rule.output.$let,table=findLet(rule.output,'tb');
 assert.equal(top[0][0],'pf');
 assert.equal(table[1][0],'fl');
 const closed=i(top[2][0]),head=i(top[4][0]),req=i('req'),doc=i('ci'),rows=i('expandedRows');
 const saved={$context:'pendingProof'};
 // The continuation is private kernel state, never a caller-supplied list.
 top[0][1]=br(has(doc),g(saved,'prior'),saved);
 top.unshift(['ci',g(saved,'inventoryDoc')]);
 const fail=br(closed,p('release.artifactVerdict',{ok:false},i('pf'),i('rq')),
   p('admission.failure','INCOMPLETE_RELEASE_ARTIFACT_CLOSURE','Invalid compact inventory'));
 const next=table[2].$branch;
 const original=next[2];
 assert.equal(original.$let[0][0],'ie');
 const full=JSON.parse(JSON.stringify(original).replaceAll('{"$input":"req"}','{"$input":"expandedRows"}'));
 const successful=full.$let[1].$branch[1].$project;
 assert.equal(successful[0],'release.artifactVerdict');
 successful[2]={$with:[i('pf'),{ledger:rows}]};
 const second=has(doc);
 // Resume the same entry point for the expanded receipts, then once
 // more for the digest of the reconstructed inventory.
 const part=at(req,1),uid=g(part,'artifactUuid'),ids=g(doc,'artifactUuids');
 const start=letIn(['ip',g(statement(uid),'predicate')],
   ['txt',decode(g(i('ip'),'uorcChunkBase64'))],['idoc',{$observe:['parse',i('txt')]}],
   ['ids',g(i('idoc'),'artifactUuids')],
   br(all(eq(len(req),12),eq(g(i('ip'),'chunkIndex'),0),eq(g(i('ip'),'chunkCount'),1),
     eq(g(i('ip'),'path'),inventory),eq(g(i('ip'),'blake3'),g(part,'blake3')),
     eq({$join:['blake3:',{$blake3:{$utf8:i('txt')}}]},g(part,'blake3')),
     eq(hash(i('ip')),g(part,'predicateSha256')),
     eq(g(statement(uid),'subject',0,'digest','sha256'),g(part,'tagSha256')),
     eq(hash(g(i('ip'),'emissionReceipt')),hash(g(part,'emissionReceipt'))),
     eq(g(i('ip'),'admissionSealSha256'),g(part,'admissionSealSha256')),
     eq(g(part,'label'),inventory),eq(g(part,'kind'),'chunk'),
     eq(g(i('idoc'),'type'),'uor.release.staged-inventory.v1'),
     eq({$type:i('ids')},'array'),ge(len(i('ids')),2),ge(512,len(i('ids'))),
     every(i('ids'),'u',all(eq({$type:i('u')},'text'),eq(len(i('u')),80))),
     eq({$sha256:i('txt')},hash(i('idoc')))),
     {$transition:[{mode:'checkEntries',pendingProof:{prior:i('pf'),inventoryDoc:i('idoc')},pendingRelease:i('rq')},
       p('transport.batch',p('ledger.retrieveEntries',i('ids')))]},fail));
 const d=i('cd'),isHead=eq(i('cu.index'),0);
 const common={artifactUuid:i('cu'),tagSha256:g(i('cs'),'subject',0,'digest','sha256'),
   emissionReceipt:g(d,'emissionReceipt'),admissionSealSha256:g(d,'admissionSealSha256'),predicateSha256:hash(d)};
 const reconstruct=map(ids,'cu',letIn(['cs',statement(i('cu'))],['cd',g(i('cs'),'predicate')],
   {$with:[br(isHead,{kind:'kernel-head',label:'kernel-head.json',path:'kernel-head.json',
       sha256:g(d,'kernelSha256'),blake3:g(d,'kernelBlake3')},
     {kind:'chunk',label:g(d,'path'),path:g(d,'path'),blake3:g(d,'blake3')}),common]}));
 const first=path=>({$find:{from:rows,as:'r',where:eq(g(i('r'),'path'),path),select:i('r')}});
 const check=letIn(['hdp',g(statement(at(ids,0)),'predicate')],
   ['expected',{type:'uor.release.staged-inventory.v1',kernelSha256:g(i('hdp'),'kernelSha256'),
     kernelBundleBlake3:g(i('hdp'),'kernelBundleBlake3'),inventorySha256:g(doc,'inventorySha256'),artifactUuids:ids}],
   all(eq(hash(doc),hash(i('expected'))),eq(hash(at(rows,0)),hash(at(req,0))),
     every([...inline,bundle],'path',eq(hash(first(i('path'))),hash(at(req,{$sum:[i('path.index'),2]}))))));
 // Keep the existing per-receipt admission checks for both the initial
 // commitment and expanded rows. No second expansion on malformed input.
 const fl=table[1][1];
 const validate=fl.$branch[2];
 validate.$find.from.$map.from=rows;
 const compact=eq(g(part,'path'),inventory);
 table.splice(1,1,['expandedRows',br(second,reconstruct,req)],['fl',br({$any:[head,all(closed,{$not:second},{$not:compact})]},absent,validate)]);
 // Share the large full-inventory verifier between both paths.
 table.splice(-1,0,['begin',all({$not:second},{$not:head},compact)],['invalid',br(second,{$not:check},false)]);
 next[0]={$any:[has(i('fl')),i('begin'),i('invalid')]};
 next[1]=br(has(i('fl')),i('fl'),br(i('begin'),start,fail));
 next[2]=full;
 // The canonical inventory is larger than the local text digest port.
 // Ask the existing SHA-256 effect for the complete, unsplit commitment.
 const verdict=full.$let[1];
 const finish=br(closed,p('release.artifactVerdict',{ok:true},i('pf'),i('rq')),verdict.$branch[2].$branch[2]);
 full.$let[1]=br(all(second,{$not:has(i('ie'))}),{$transition:[
   {mode:'checkEntries',pendingProof:{digest:g(doc,'inventorySha256'),expanded:rows,inline:req,proof:br(closed,successful[2],absent)},pendingRelease:i('rq')},
   p('text.sha256',{$canonical:rows})]},verdict);
 rule.output=br(has(g(saved,'digest')),letIn(['want',g(saved,'digest')],['verified',saved],['pf',g(saved,'proof')],['rq',{$context:'pendingRelease'}],[top[3][0],has(i('pf'))],
   {$transition:[{mode:'idle',pendingProof:absent,pendingRelease:absent},
     br(all(eq(len(i('want')),64),eq(i('want'),g(i('reply'),'sha256'))),br(closed,finish,{$transition:[{pendingProof:i('verified')},finish]}),fail)]}),rule.output);
 const closure=source.runtime.services['release.closure'];
 const cp=lib.kernel.functions.find(x=>x.service==='release.closure');
 const pins=closure.output.$let[2].$branch[1].state.pinnedMap.$indexBy;
 const inlineRows=pins.from;
 pins.from=br(all(has(g(saved,'expanded')),eq(hash(g(saved,'inline')),hash(inlineRows))),
   g(saved,'expanded'),inlineRows);
 cp.context.push('pendingProof');
 cp.dependencies.push('text.digest');
 cp.layouts=[host.blake3Hex(Buffer.from(canonical(closure)))];
 port.dependencies.push('transport.batch','ledger.retrieveEntries','text.sha256','text.digest');
 // Keep each projection inside the existing compiler limits.
 const service='admission.inventory';
 assert.ok(!source.runtime.services[service]);
 const def=source.runtime.services[service]={action:'return',inputs:['tb','expandedRows',head.$input,'ordered'],output:full.$let[0][1]};
 // A re-signed document with its own matching hash must still follow
 // bundle asset order and keep every path's chunks contiguous and ordered.
 const ordinals=findLet(def.output,'g').at(-1).$all;
 ordinals.push(br(i('ordered'),every(i('g'),'v',eq(g(i('v'),'i'),i('v.index'))),true));
 const assets=findLet(def.output,'as').at(-1).$branch[0].$not.$all;
 const paths=map(i('ch'),'x',g(i('x'),'p'));
 const grouped={$flatMap:{from:{$append:[i('ak'),bundle]},as:'path',where:true,
   select:map(i('ch'),'y',i('path'),eq(g(i('y'),'p'),i('path')))}};
 assets.push(br(i('ordered'),eq({$canonical:paths},{$canonical:grouped}),true));
 const {parse,text,encode}=port.observers;
 lib.kernel.functions.push({type:10,derive:'projection',service,kinds:'vvvv',action:'return',context:[],
   dependencies:['codec.unpack'],observers:{parse,text,encode},layouts:[host.blake3Hex(Buffer.from(canonical(def)))]});
 full.$let[0][1]=p(service,i('tb'),rows,head,second);
 port.dependencies.push(service);
 port.layouts=[digest()];
}
if(import.meta.main){
  const opt=name=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1];};
  const inPath=opt('--bundle')??'build/head-coverage.json';
  const outPath=opt('--out')??'build/compact-inventory.json';
  const raw=readFileSync(inPath);
  const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
  const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
  const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
  const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
  const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
  const pack=value=>Buffer.from(JSON.stringify(value));
  installCompactInventory(source,lib,host);
  source.library='blake3:'+host.blake3Hex(pack(lib));
  assets.set(sourcePath,{body:pack(source)});
  assets.set(library,{body:pack(lib)});
  const run=await boot(host,wasmBytes,assets);
  const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.ok(!result.isError,JSON.stringify(result.structuredContent).slice(0,800));
  const bundle=pack(result.structuredContent.bundle);
  console.log(outPath,bundle.length,sha(bundle),'headroom='+(8388608-bundle.length));
  assert.ok(bundle.length<8388608,`bundle exceeds 8MiB limit: ${bundle.length}`);
  writeFileSync(outPath,bundle);
}
