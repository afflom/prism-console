// Install two typed publication interfaces on the assembly trial. The
// inherited functions stay intact until an agent authors the projections.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost,boot,sourcePath} from '../tests/runtime.mjs';
import {auditRules} from './audit-rules.mjs';
import {subjects} from './subjects.mjs';
import {canonical} from '../verifier/canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
const audit=process.argv.includes('--audit');
const raw=readFileSync(audit?'build/workspace-child.json':'build/assembly-trial.json');
assert.equal(sha(raw),audit?'5a6351798ddd270fa09edd5cba38d13639f28d89bb44b8fdd32f448b51c77454':'fb97fc8f89cfed2cb9b5745035409a458feaf0c0aa4ec4e91bf595fc7a3a69f9');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const digest=v=>host.blake3Hex(Buffer.from(canonical(v)));
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
const s=source.runtime.services,fn=lib.kernel.functions;
const catalog=s['compiler.intrinsicCatalog'].output.$data,install=s['compiler.installProjection'];
const registry=install.output.$let[1][1].$get[0].$data;
const variants=source.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineProjection').then.properties.value.oneOf;
const findMenu=x=>!x||typeof x!=='object'?null:x.attributes?.label==='Compiler definitions'?x:Object.values(x).map(findMenu).find(Boolean);
const menu=findMenu(source.models['/artifacts/console-ui-model.json']);
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),len=$length=>({$length}),has=$present=>({$present}),no=$not=>({$not});
const g=op('$get'),eq=op('$equal'),all=op('$all'),any=op('$any'),ge=op('$atLeast'),gt=op('$greater'),branch=op('$branch'),letIn=op('$let'),obs=op('$observe'),join=op('$join');
const type=(x,t)=>eq({$type:x},t),put=(o,k,v)=>({$update:['put',o,k,v]}),del=(o,k)=>({$update:['remove',o,k]});
const each=(from,as,select,initial=true,where=true)=>({$reduce:{from,as,initial,where,select}});
const check=(error,unless)=>({error,unless}),id=v=>join('blake3:',{$blake3:v});
let serial=0;
const seq=(...exprs)=>letIn(...exprs.slice(0,-1).map(x=>['before'+serial++,x]),exprs.at(-1));
function contract({contract,kinds,slot,property,name,variable,columns,groups,choices,inputs,bindings,after,checks,result,dependencies=[],observers}){
 const dictionary=Object.fromEntries([...Object.entries(groups),...columns.map(n=>[n,[n]])].map(([n,members])=>[n,{members,expr:members}]));
 assert.ok(!registry[contract]&&!s[name]&&fn[slot].body);
 for(const [, ,keys] of choices)assert.deepEqual(keys.flatMap(k=>dictionary[k].members),columns);
 const binding={type:fn[slot].type,derive:'projection',service:name,kinds:kinds||'p'+'v'.repeat(inputs.length),action:'result',context:[],dependencies,...(observers?{observers}:{})};
 const template={contract,slot,property,name,variable,ordered:columns,dictionary,seed:digest(fn[slot]),binding,
   rule:{action:'result',inputs:['destination',...inputs]},bindings,read:{$flatMap:{as:'section',where:true,select:i('section')}},after,checks,result};
 registry[contract]=template;
 variants.push({type:'object',additionalProperties:false,required:['contract','columns'],properties:{contract:{const:contract},columns:{type:'array',enum:choices.map(x=>x[2])}}});
 for(const [key,label,selected] of choices)menu.children.push({element:'option',attributes:{value:'defineProjection/'+key,'data-edit':JSON.stringify({op:'defineProjection',value:{contract,columns:selected}})},children:[label]});
 console.log(contract,digest(template));
}
if(!audit){
 const name='compiler.publishMedia';
 catalog.operators.$update.services.push(name);
 catalog.operators.$encode64.services.push(name);
 const feed=i('feed'),entries=i('entries'),item=i('entry'),object=i('embed'),recording=i('recording'),path=i('path'),encoded=i('encoded'),bytes=i('bytes');
 const assets=i('assets'),version=i('version'),mime=g(recording,'encodingFormat');
 const versioned=x=>branch(eq(g(x,'@type'),'PrismApp'),put(x,'softwareVersion',version),true);
 const stamp=x=>seq(del(x,'kappa'),put(x,'kappa',id({$canonical:x})));
 const stem=i('stem'),n=i('octet'),range=(a,b)=>all(ge(n,a),ge(b,n));
 const pathValid=all({$prefix:[path,'/media/']},eq(join(stem,'.mp3'),path),gt(len(path),11),ge(128,len(path)),
   {$every:{from:{$project:['compiler.byteSequence',stem]},as:'octet',where:any(gt(7,i('octet.index')),eq(n,45),range(48,57),range(65,90),range(97,122))}});
 const target=all(pathValid,eq(mime,'audio/mpeg'),eq(g(object,'@type'),'AudioObject'),gt(len(g(object,'transcript')),0),no(has(g(assets,path))));
 const valid=all(gt(len(bytes),0),ge(8388608,len(bytes)),eq({$encode64:bytes},encoded));
 const props={encodingFormat:mime,contentUrl:join('https://prism.uor.foundation',path),contentDigest:id(bytes)};
 const render=seq(put(assets,path,seq(put(i('asset'),'contentType',mime),put(i('asset'),'bodyBase64',encoded),i('asset'))),del(object,'recording'),
   each(i('columns'),'column',put(object,i('column'),g(props,i('column')))),stamp(object),'');
 const audio=letIn(['path',g(recording,'path')],['stem',{$split:[path,'.',0]}],
   branch(no(type(path,'text')),'MISSING_TEXT',branch(ge(len({$utf8:path}),8388608),'WORKSPACE_SIZE_LIMIT',
    branch(target,letIn(['asset',{}],['encoded',g(recording,'bodyBase64')],['bytes',{$base64Bytes:encoded}],branch(valid,render,'INVALID_MEDIA_ENCODING')),'INVALID_MEDIA_TARGET'))));
 const embed=letIn(['recording',g(object,'recording')],branch(has(recording),audio,seq(versioned(object),stamp(object),'')));
 const entry=letIn(['versioned',versioned(item)],['issue',each(g(item,'embeds'),'embed',embed,'',eq(i('embed.current'),''))],
   branch(eq(i('issue'),''),seq(stamp(item),''),i('issue')));
 const columns=Object.keys(props);
 contract({contract:'catalog.media.v1',name,slot:568,property:'mediaColumns',variable:'columns',columns,groups:{recording:columns},
  choices:[['recording','Catalog · Recording metadata',['recording']],['metadata','Catalog · Format, URL and digest',columns]],
  inputs:['models','assets','version'],bindings:[['feed',g(i('models'),'/catalog/uor-foundation.json')],['entries',g(feed,'items')]],
  after:[['issueCode',branch(array(entries),seq(put(feed,'totalItems',len(entries)),each(entries,'entry',entry,'',eq(i('entry.current'),''))),'ARRAY_REQUIRED')]],
  checks:['ARRAY_REQUIRED','MISSING_TEXT','WORKSPACE_SIZE_LIMIT','INVALID_MEDIA_TARGET','INVALID_MEDIA_ENCODING'].map(error=>check(error,no(eq(i('issueCode'),error)))),
  result:true,dependencies:['compiler.byteSequence']});
}
function array(x){return type(x,'array')}
if(!audit){
 // Observer calls propagate the checked parts ABI before joining the text.
 const ptr=['parameter',0];
 catalog.adapterResults.checkedParts=['sequence',ptr,['adapterInputs'],['invokeDependency'],['guard',['word',ptr],['result',['unit']]],['wordAt',4,ptr]];
 const role=i('role'),ui=i('ui'),fields=i('fields'),drivers=i('drivers'),stamp=g(fields,'ui');
 const is=name=>eq(role,name);
 const views=['document','stylesheet'],programs=['cache','controller','edgeHost'],documents=['manifest','resource','abi'],columns=[...views,...programs,...documents];
 const port=(index,signature)=>({target:lib.kernel.imports.length+index,signature,result:'checkedParts'});
 const observers={view:port(588,'vvv'),cache:port(539,'vv'),controller:port(590,'vvv'),edge:port(589,'vv'),join:{target:491,signature:'v0i',result:'value'}};
 const text=parts=>letIn(['parts',parts],obs('join',i('parts'),len(i('parts'))));
 const dispatch=branch(any(is('document'),is('stylesheet')),text(obs('view',role,ui,fields)),
  branch(is('cache'),join('/* Source Model Kappa: ',stamp,' */\n',text(obs('cache',ui,fields))),
   branch(is('controller'),text(obs('controller',drivers,ui,stamp)),
    branch(is('edgeHost'),text(obs('edge',drivers,g(fields,'runtime'))),
     branch(is('manifest'),{$json:{$with:[g(ui,'manifest'),{name:g(fields,'title')}]}},
      branch(is('resource'),g(i('target'),'value'),g(drivers,role)))))));
 contract({contract:'application.render.v1',name:'compiler.renderTarget',slot:569,property:'renderRoles',variable:'roles',columns,groups:{views,programs,documents},
   choices:[['families','Render · Three role families',['views','programs','documents']],['roles','Render · Eight target roles',columns],
    ['viewRoles','Render · Separate document and stylesheet',[...views,'programs','documents']],['programRoles','Render · Separate programs',['views',...programs,'documents']],
    ['dataRoles','Render · Separate output documents',['views','programs',...documents]],['joinedViews','Render · Group views',['views',...programs,...documents]],
    ['joinedPrograms','Render · Group programs',[...views,'programs',...documents]],['joinedData','Render · Group output documents',[...views,...programs,'documents']]],
   inputs:['target','fields','ui','library'],bindings:[['role',g(i('target'),'role')],['drivers',g(i('library'),'drivers')]],after:[],
   checks:[check('UNKNOWN_PROJECTION',{$some:{from:i('roles'),as:'supported',where:eq(i('supported'),role)}})],result:dispatch,observers});
}
const workspace=process.argv.includes('--workspace');
if(audit){
 assert.ok(!workspace);
 auditRules({catalog,contract});
 const sizes=Object.values(registry).map(r=>Buffer.byteLength(canonical(r)));
 console.log('Catalog bytes',Buffer.byteLength(canonical(registry)),'largest recipe',Math.max(...sizes));
 assert.ok(sizes.every(n=>n<=65536));
 // Keep the templates once, in the source model. Bind their canonical
 // byte sequence in the installer, including the original property order.
 source.runtime.projectionContracts=JSON.parse(canonical(registry));
 const contracts=g(i('root'),'runtime','projectionContracts');
 const registryPin=digest(registry);
 install.output.$let[1][1].$get[0]=branch(eq({$blake3:{$json:contracts}},registryPin),contracts,{});
 // Each domain is a separate data literal under the original fixed limits.
 const {ports,operators,...other}=catalog;
 s['compiler.intrinsicCatalog'].output={$let:[['parts',{$data:other}],{$with:[{$data:{ports,operators}},
   Object.fromEntries(Object.keys(other).map(key=>[key,g(i('parts'),key)]))]}]};
 console.log('Source registry',registryPin,'intrinsic size',Buffer.byteLength(canonical(catalog)));
}
if(workspace){
 subjects({catalog,contract});
 // Restore the five unprojected slots and corresponding source properties.
 // This makes all eight edits possible from one installed runtime.
 const file=readFileSync('build/combined.json');
 assert.equal(sha(file),'84e2c9be3102af5e55368bd605ae88f7b4c253763fe4d5657c7c8459117eca04');
 const before=JSON.parse(JSON.parse(file).assets[library].bodyText).kernel.functions;
 for(const slot of [477,472,446,447,442]){
   const service=fn[slot].service;
   const row=Object.values(registry).find(x=>x.slot===slot);
   assert.equal(service,row.name);
   assert.equal(row.seed,digest(before[slot]));
   delete s[service];delete source.runtime[row.property];
   fn[slot]=before[slot];
 }
 assert.equal(fn.filter(x=>!x.derive).length,24);
}
for(const slot of [496,796]){
 const port=fn[slot];port.layouts=[digest(s[port.service])];console.log(port.service,port.layouts[0]);
}
console.log('plans',sha(canonical(Object.fromEntries(Object.entries(catalog.operators).filter(([,v])=>['plan','relation','field','adapter'].includes(v.form))))));
source.library='blake3:'+host.blake3Hex(pack(lib));
const inputs=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
const run=await boot(host,Buffer.from(base.wasmBase64,'base64'),inputs);
const reply=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!reply.isError,reply.structuredContent.code);
const {bundle,releaseReady}=reply.structuredContent;
assert.equal(releaseReady,false);
assert.equal(bundle.assets[sourcePath].bodyText,pack(source).toString());
assert.equal(bundle.assets[library].bodyText,pack(lib).toString());
console.log('Publication bootstrap',sha(pack(bundle)),bundle.manifest.sha256);
writeFileSync(audit?'build/audit-seed.json':workspace?'build/workspace-seed.json':'build/publication.json',pack(bundle));
