// One-time conversion of the application part of assemble_image into model
// projections. Services take a frame and return {value} or {error}.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {blake3} from '@noble/hashes/blake3';
const hash=v=>Buffer.from(blake3(Buffer.from(canonical(v)))).toString('hex');
const op=k=>(...a)=>({[k]:a}),g=op('$get'),eq=op('$equal'),yes=op('$all'),branch=op('$branch'),obs=op('$observe'),join=op('$join'),letIn=op('$let');
const i=$input=>({$input}),has=$present=>({$present}),no=$not=>({$not}),json=$json=>({$json}),len=$length=>({$length});
const is=(x,t)=>eq({$type:x},t),obj=x=>is(x,'object'),array=x=>is(x,'array');
const chain=(...items)=>items.reduceRight((r,fn)=>fn(r));
const bind=(...pairs)=>next=>letIn(...pairs,next);
const check=(unless,error)=>next=>branch(unless,next,{error});
const attempt=(key,x)=>next=>letIn([key+'Outcome',x],branch(has(g(i(key+'Outcome'),'error')),i(key+'Outcome'),letIn([key,g(i(key+'Outcome'),'value')],next)));
const every=(from,as,where)=>({$every:{from,as,where}});
const some=(from,as,where)=>({$some:{from,as,where}});
const each=(from,as,select)=>({$reduce:{from,as,where:true,select,initial:true}});
const call=(name,...args)=>({$project:['compiler.'+name,...args]});
const update=op('$update'),put=(o,k,v)=>update('put',o,k,v),append=(o,x)=>update('append',o,x);
const id=x=>join('blake3:',{$blake3:x});
let index=0;
const seq=(...items)=>letIn(...items.slice(0,-1).map(x=>['operation'+index++,x]),items.at(-1));
const apply=(...operations)=>bind(...operations.map(x=>['change'+index++,x]));
const stamp=(o,k='modelKappa')=>seq(update('remove',o,k),put(o,k,id({$canonical:o})));
const frame=i('frame'),root=i('root'),models=i('models'),graph=i('graph'),binary=i('binary');
const path=n=>'/artifacts/'+n+'.json',doc=n=>g(models,path(n)),mime='application/json';
const edge=doc('edge-kernel-manifest'),km=doc('uor-kernel-bundle-manifest'),app=doc('prism-app-bundle-manifest');
const ui=doc('console-ui-model'),cat=doc('standards-catalog'),table=doc('uorc-rule-table-v1'),caps=doc('runtime-capabilities');
const sha=g(binary,'sha256'),source=g(frame,'report','sourceBlake3'),parent=g(root,'parentRevision');
const start=()=>bind(['root',g(frame,'root')],['models',g(root,'models')],['graph',g(root,'graph')],['binary',g(frame,'binary')]);
const msg='. rebuild_workspace compiles the resident kernel and console. context.view selects graph, model, run, testnet, edit, handoff, function, receipt, artifact, component or bundle. No release writes.';
const man=g(models,'/mcp-manifest.json'),snapshot=g(models,'/mcp-snapshot.json'),tools=g(man,'tools'),resources=g(man,'resources');
const tool=i('tool'),schema=g(tool,'inputSchema'),props=g(schema,'properties'),ctx=g(graph,'contextSchema');
const named=n=>eq(g(tool,'name'),n);
const rows=n=>({$count:{from:tools,as:'tool',where:named(n)}});
const item=i('item'),view=i('view'),record=i('record'),protocol=doc('oauth-protocol-model');
const discovery=g(graph,'discovery','documents'),url=g(item,'path'),prop=g(item,'property');
const supported={'/oauth-authorization-server.json':'authorizationServerMetadata','/oauth-protected-resource.json':'protectedResourceMetadata','/oauth/client-metadata.json':'selfClientMetadata','/.well-known/jwks.json':'jwks'};
function discover(){
 const views=[man,snapshot,g(snapshot,'workspace'),g(snapshot,'admissionController')];
 const versioned=['flow-control-model','admission-observer-model','edge-wasm-host-model'].map(doc);
 return chain(start(),
  check(yes(array(tools),array(resources)),'ARRAY_REQUIRED'),
  check(yes(eq(rows('prism_compile'),1),eq(rows('prism_workspace_draft'),1)),'COMPILER_NOT_DISCOVERABLE'),
  check(every(tools,'tool',branch(named('prism_workspace_draft'),no(has(g(props,'edits'))),true)),'STALE_DRAFT_DISCOVERY'),
  check(every(tools,'tool',branch(named('prism_compile'),array(g(props,'action','enum')),true)),'ARRAY_REQUIRED'),
  apply(each(tools,'tool',branch(named('prism_workspace_draft'),
    put(props,'edits',{$with:[g(ctx,'properties','edits'),{minItems:1}]}),
    branch(named('prism_compile'),seq(append(g(props,'action','enum'),'rebuild_workspace'),put(tool,'description',join(g(tool,'description'),msg)),
      put(schema,'if',{properties:{action:{const:'rebuild_workspace'}},required:['action']}),put(schema,'then',{properties:{context:ctx}})),true)))),
  attempt('contracts',obs('resources',root)),
  check(every(i('contracts'),'record',no(some(resources,'item',eq(g(record,'uri'),g(item,'uri'))))),'DUPLICATE_RESOURCE'),
  apply(each(i('contracts'),'record',append(resources,{uri:g(record,'uri'),name:g(record,'prism'),description:g(record,'title'),mimeType:mime}))),
  check(yes(eq(len(parent),64),every(views,'view',obj(view))),'INVALID_DISCOVERY_REVISION'),
  apply(each(views,'view',put(view,'revision',parent))),
  check(every(versioned,'record',obj(record)),'MISSING_SERVICE_MODEL'),
  apply(each(versioned,'record',seq(put(record,'specVersion',g(root,'version')),put(record,'admissionKernelVersion',g(edge,'admissionKernelVersion')),stamp(record))),stamp(protocol)),
  check(yes(array(discovery),eq(len(discovery),4)),'INCOMPLETE_DISCOVERY'),
  check(every(discovery,'item',yes(has(g({$data:supported},url)),eq(prop,g({$data:supported},url)),no(has(g(models,url))),obj(g(protocol,prop)))),'INVALID_DISCOVERY_PROJECTION'),
  check(eq(len({$keys:{$indexBy:{from:discovery,as:'item',key:url,where:true,select:true}}}),4),'INVALID_DISCOVERY_PROJECTION'),
  apply(each(discovery,'item',put(models,url,g(protocol,prop)))),{value:true});
}
const spec=g(graph,'component'),component=g(binary,'component'),raw=g(binary,'raw'),context=i('context'),patterns=doc('uor-patterns-model');
function manifests(){
 const standard=eq(g(record,'validatorKind'),'w3c-wasm-portable-no-sign-ext'),standards=g(cat,'standards');
 return chain(start(),
  check(yes(obj(edge),obj(km)),'MISSING_MANIFEST'),
  bind(['descriptor',{path:g(spec,'path'),command:g(spec,'command'),blake3:id(component),kernelSha256:sha,bytes:len(component)}]),
  apply(put(edge,'machineComponent',i('descriptor')),put(g(models,'/simd-lowering-manifest.json'),'sha256',sha)),
  attempt('projected',call('discoveryDocuments',frame)),
  apply(stamp(caps)),attempt('context',obs('context',root)),
  apply(put(models,path('agent-operating-context'),context),stamp(context,'kappa'),stamp(patterns),put(table,'inPrismRuntimeComplete',g(caps,'inPrismRuntimeComplete')),
    put(table,'patternRegistryKappa',g(patterns,'modelKappa')),stamp(table,'kappa'),
    put(edge,'modelKappa',g(doc('edge-wasm-host-model'),'modelKappa')),put(edge,'compressionModelKappa',g(doc('uor-compression-model'),'modelKappa')),
    put(km,'patternRegistryKappa',g(patterns,'modelKappa')),
    each([edge,km],'record',seq(put(record,'ruleTableKappa',g(table,'kappa')),put(record,'sha256',sha),put(record,'blake3',g(binary,'blake3')),
      put(record,'bytes',len(raw)),put(record,'sourceBlake3',source),put(record,'admissionSource',path('prism-workspace-source')),update('remove',record,'kernelBundleBlake3')))),
  check(array(standards),'ARRAY_REQUIRED'),check(some(standards,'record',standard),'MISSING_WASM_VALIDATOR'),
  apply(put(cat,'standardCount',len(standards)),each(standards,'record',branch(standard,put(record,'validatorIntegrity',join('sha256:',sha)),true)),stamp(cat,'kappa'),stamp(ui),put(app,'modelKappa',g(ui,'modelKappa'))),
  attempt('policy',obs('testnet',g(root,'runtime','services','testnet.inventory','output','$cases'),table,g(table,'kappa'),context)),
  attempt('reader',obs('limits',root)),
  {value:{ui:g(ui,'modelKappa'),testnet:i('policy'),sha,source,runtime:g(root,'runtime'),readerLimits:i('reader'),title:g(root,'title')}});
}
const assets=i('assets'),key=i('key'),appPath=path('prism-app-bundle-manifest');
const asset=(name,content,type=mime)=>obs('asset',assets,name,type,content);
const batch=(from,as,select,where=true)=>({$reduce:{from,as,initial:{value:true},where:yes(no(has(g(i(as+'.current'),'error'))),where),select}});
const shell=['/index.html','/manager-app.js','/sw.js','/brand-theme.css','/manifest.webmanifest'];
const pending=['standards-conformance-witness','capability-conformance-transcript'].map(path);
function image(){
 const body=g(assets,key,'bodyText'),targets=g(root,'projections');
 return chain(start(),attempt('fields',call('manifestDocuments',frame)),bind(['assets',{}]),
  attempt('workspace',asset(path('prism-workspace-source'),g(frame,'text'))),
  attempt('media',obs('media',models,assets,g(root,'version'))),
  attempt('documents',batch({$keys:models},'key',asset(key,json(g(models,key))),no(eq(key,appPath)))),
  attempt('libraryAsset',asset(path('prism-runtime-library'),g(frame,'libraryText'))),
  check(array(targets),'ARRAY_REQUIRED'),
  attempt('projected',batch(targets,'item',chain(attempt('rendered',obs('render',item,i('fields'),ui,g(frame,'library'))),
    asset(url,i('rendered'),g(item,'contentType'))))),
  check(every(shell,'key',{$greater:[len(body),0]}),'MISSING_APP_TARGET'),
  check(obj(app),'MODEL_MISSING'),
  apply(put(app,'entries',{$indexBy:{from:shell,as:'key',key,where:true,select:id(body)}})),
  attempt('appAsset',asset(appPath,json(app))),
  attempt('pending',batch(pending,'key',asset(key,json({type:'uor.verification-pending.v1',allPassed:false,kernelSha256:sha,reason:'Independent candidate verification required'})))),
  check(no(has(g(assets,g(spec,'path')))),'DUPLICATE_COMPONENT_PATH'),
  {value:{raw,component,descriptor:g(edge,'machineComponent'),assets,manifest:edge,kernel:km,app,functions:g(binary,'functions')}});
}
// Keep the original byte and component writers. Return their raw outputs
// at the successful join before any application documents are synthesized.
function splitWriter(kernel){
 const fn=kernel.functions[559],lines=fn.body.split('\n');
 assert.equal(lines.length,6393);
 assert.equal(lines[648],'local.set 26');
 assert.equal(lines[2504],'br 7');
 const emit=['call 4','local.set 12'];
 for(const [line,local] of [[2442,24],[2449,26],[738,28],[687,29],[2494,27]]){
   assert.equal(lines[line],'call 15');
   emit.push('local.get 12',...lines.slice(line-2,line+1),'local.get '+local);
   if(local===27)emit.push('call 28');
   emit.push('call 10','drop');
 }
 lines.splice(649,2498-649,...emit);
 fn.body=lines.join('\n');
}
export function installAssetModel(source,lib){
 index=0;
 const rules=source.runtime.services,k=lib.kernel,func=k.functions;
 const catalog=rules['compiler.intrinsicCatalog'];
 const port=(slot,signature)=>({target:slot+k.imports.length,signature,result:'outcome'});
 function bindService(name){
   const service='compiler.'+name,f=func.find(r=>r.service===service);
   const deps=new Set();
   JSON.stringify(rules[service],(key,value)=>{if(key==='$project')deps.add(value[0]);return value});
   f.dependencies=[...deps];f.layouts=[hash(rules[service])];
 }
 function define(name,output,observers){
   const service='compiler.'+name;
   assert.ok(!Object.hasOwn(rules,service));
   rules[service]={action:'return',inputs:['frame'],output};
   func.push({type:1,derive:'projection',service,kinds:'v',action:'return',context:[],observers});
   catalog.output.$data.operators.$update.services.push(service);
   bindService(name);
 }
 splitWriter(k);
 define('discoveryDocuments',discover(),{resources:port(493,'v')});
 define('manifestDocuments',manifests(),{context:port(464,'v'),testnet:port(565,'vvvv'),limits:port(566,'v')});
 define('assetDocuments',image(),{asset:port(567,'vvvv'),media:port(568,'vvv'),render:port(569,'vvvv')});
 const stages=rules['compiler.publish'].output.$let.at(-1).$let;
 assert.equal(stages[0][0],'imageResult');
 stages[0][1]=chain(attempt('binary',stages[0][1]),call('assetDocuments',{$with:[frame,{binary}]}));
 bindService('publish');
 const catalogPort=func.find(f=>f.service==='compiler.intrinsicCatalog');
 catalogPort.layouts=[hash(catalog)];
}
