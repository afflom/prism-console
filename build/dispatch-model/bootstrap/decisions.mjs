// One migration of the fixed driver language. Subsequent decisions are edited
// through compiler.installProjection on the installed runtime.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/measure-child.json');
assert.equal(sha(raw),'9b65a21bc41550750aa1efaad8217dad0c3c88df8c1eead56535c017d0a67bb0');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions;
const driver='compiler.driverModule',install='compiler.installProjection';
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),data=$data=>({$data});
const get=op('$get'),eq=op('$equal'),all=op('$all'),when=op('$branch'),bind=op('$let'),call=op('$project');
const count=$length=>({$length}),keys=$keys=>({$keys}),no=$not=>({$not}),ge=op('$atLeast');
const join=op('$join'),put=(o,k,v)=>({$update:['put',o,k,v]}),json=$json=>({$json});
const pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const moduleSteps=rules[driver].output.$let;
const {browserBindings:browser,issuerBindings:edge}=moduleSteps[3][1].$data;
// Bind from the draft on this build. Reading the last installed table here
// would render the previous generation and fail cold reconstruction.
const controllerName='compiler.controller',controllerIndex=links.findIndex(f=>f.service===controllerName);
const request=i('driverRequest');
rules[driver].inputs=['driverRequest'];
rules[controllerName].output.value.$map.select.$branch[1]=call(driver,{drawer:get(i('drivers'),'drawer')});
const term=moduleSteps[5][1].$reduce.select.$let[0][1].$reduce.select.$let.at(-1).$append;
const row=i('caseRow'),table=i('operand');
// A finite decision over primitive data. Every emitted literal is JSON-encoded.
// The input comes from the existing driver operand graph, never an edit string.
const decide={$reduce:{from:get(table,'cases'),as:'caseRow',where:true,initial:json(get(table,'fallback')),
 select:join('(',i('lhs'),'===',json(get(row,'match')),'?',json(get(row,'result')),':',i('caseRow.current'),')')}};
moduleSteps[5][1].$reduce.select.$let[0][1].$reduce.select.$let[1][1].$get[0].$data.decision='predicates';
const predicates=term[1].$branch;
const extend=(service,type,inputs,output,dependencies)=>{
 const def=rules[service]={action:'return',inputs,output};
 links.push({type,derive:'projection',service,kinds:'v'.repeat(inputs.length),action:'return',context:[],dependencies,layouts:[pin(def)]});
};
extend('compiler.driverPredicate',10,['opcode','lhs','rhs','operand'],when(eq(i('opcode'),'decision'),decide,predicates[1]),[]);
predicates[1]=call('compiler.driverPredicate',i('opcode'),i('lhs'),i('rhs'),table);
links[773].dependencies.push('compiler.driverPredicate');
const param={operation:'parameter',value:0},lit=value=>({operation:'literal',value});
const node=(operation,...operands)=>({operation,operands});
const decision=(n,pairs,fallback)=>({operation:'decision',value:{cases:pairs.map(([match,result])=>({match,result})),fallback},operands:[n]});
const add=(dest,name,rows)=>dest.push({name,arity:1,rows,output:rows.length-1,effect:false});
const core=['prism-home','prism-browser','prism-explorer','prism-profile','prism-account','prism-settings'];
const tools=['prism-compiler','prism-studio','prism-testnet','uor-scm'];
assert.equal(browser.length,14);
add(browser,'prismGroupOf',[param,lit('personal'),node('property',0,1),lit('group'),node('property',0,3),
 lit('id'),node('property',0,5),decision(6,[...core.map(x=>[x,'core']),...tools.map(x=>[x,'tools'])],'apps'),
 node('otherwise',4,7),node('select',2,1,8)]);
const addTable=(dest,name,pairs,fallback)=>add(dest,name,[param,decision(0,pairs,fallback)]);
addTable(browser,'drawerCapability',[['app-stage','prism_render_media|prism_run_app']],'none');
addTable(browser,'drawerJourney',[['app-stage','J-28-personal-prism-app-launch']],'J-03-hiding-app-drawer');
for(const [name,allow] of Object.entries({
 readMethod:['GET','HEAD'],bodylessMethod:['GET','HEAD','OPTIONS'],draftWrite:['put_artifact','put','patch_graph'],
 userInfoMethod:['GET','POST'],previewMethod:['GET','HEAD']
}))addTable(edge,name,allow.map(x=>[x,true]),false);
addTable(edge,'workspaceFailure',[[401,'WORKSPACE_ACCESS_DENIED'],[403,'WORKSPACE_ACCESS_DENIED']],'WORKSPACE_CALL_FAILED');
const entry=browser[14].rows[7];
lib.drivers.drawer=entry.value;
entry.value={source:'drawer'};
const instruction=moduleSteps[5][1].$reduce.select.$let[0][1].$reduce.select.$let;
instruction[2][1]=when(eq(get(i('instruction'),'value','source'),'drawer'),get(request,'drawer'),instruction[2][1]);
moduleSteps.splice(4,0,['section',when(eq({$type:request},'object'),'browserBindings',request)]);
const {controller,edgeHost}=lib.drivers;
function replace(list,k,find,to){
 const before=list[k];assert.equal(before.split(find).length,2,find);list[k]=before.replace(find,()=>to);
}
const from=controller[2].indexOf('function prismGroupOf('),until=controller[2].indexOf('function mkDrawerCard(');
assert.ok(from>0&&until>from);
replace(controller,2,controller[2].slice(from,until),'');
replace(controller,2,"p.launchMode === 'app-stage' ? 'prism_render_media|prism_run_app' : 'none'",'drawerCapability(p.launchMode)');
replace(controller,2,"p.launchMode === 'app-stage' ? 'J-28-personal-prism-app-launch' : 'J-03-hiding-app-drawer'",'drawerJourney(p.launchMode)');
replace(edgeHost,2,"['GET','POST'].includes(request.method)",'userInfoMethod(request.method)');
for(const [a,b] of [
 ["method!=='GET'&&method!=='HEAD'",'!previewMethod(method)'],
 ["['put_artifact','put','patch_graph'].includes(fields.action)",'draftWrite(fields.action)'],
 ["[401,403].includes(result.status)?'WORKSPACE_ACCESS_DENIED':'WORKSPACE_CALL_FAILED'",'workspaceFailure(result.status)'],
 ['(method === "GET" || method === "HEAD" || method === "OPTIONS")','bodylessMethod(method)'],
 ['(method !== "GET" && method !== "HEAD")','!readMethod(method)'],
 ['if (method === "GET" || method === "HEAD")','if (readMethod(method))'],
 ['if (method !== "GET" && method !== "HEAD" && !kernel)','if (!readMethod(method) && !kernel)']
])replace(edgeHost,3,a,b);
const edit=i('edit'),root=i('root'),libraryModel=i('library'),control=get(edit,'control'),value=get(edit,'value');
const groups={'drawer.core':'core','drawer.tools':'tools','drawer.apps':'apps'};
const group=i('drawerGroup'),rule=i('drawerRule'),cases=i('drawerCases');
const chars=Array.from('abcdefghijklmnopqrstuvwxyz0123456789-',c=>c.charCodeAt(0));
const supported=all(eq(get(edit,'op'),'defineProjection'),eq(count(keys(edit)),3),
 eq({$type:value},'text'),ge(count(value),1),ge(48,count(value)),no({$prefix:[value,'-']}),
 call('compiler.validKey',value),no(call('compiler.member',['prism-settings','prism-profile'],value)),
 {$every:{from:call('compiler.byteSequence',value),as:'drawerByte',where:call('compiler.member',get(data({chars}),'chars'),i('drawerByte'))}});
const retain={$map:{from:cases,as:'drawerItem',where:no(eq(get(i('drawerItem'),'match'),value)),select:i('drawerItem')}};
const kept=i('drawerKept'),reset=eq(group,'apps');
const updated=when(reset,kept,{$append:[kept,{match:value,result:group}]});
const valid=all(
 eq(get(rule,'fallback'),'apps'),ge(64,count(i('drawerNext'))),
 when(reset,no(eq(count(kept),count(cases))),no({$some:{from:cases,as:'sameGroup',where:all(
  eq(get(i('sameGroup'),'match'),value),eq(get(i('sameGroup'),'result'),group))}})));
const apply=when(supported,bind(
 ['drawerRule',get(libraryModel,'drivers','drawer')],
 ['drawerCases',get(rule,'cases')],['drawerKept',retain],['drawerNext',updated],
 when(valid,{drawer:rule,cases:i('drawerNext')},
  {error:'STALE_PROJECTION_TARGET'})),{error:'INVALID_PROJECTION_CONTRACT'});
const prior=rules[install].output.$branch[1].$let;
const routed=when(call('compiler.member',Object.keys(groups),control),
 bind(['drawerGroup',get(data(groups),control)],apply),prior[0][1]);
extend('compiler.describeControl',0,['root','library','edit'],routed,['compiler.validKey','compiler.byteSequence','compiler.member','compiler.describeMeasure']);
prior[0][1]=call('compiler.describeControl',root,libraryModel,edit);
const proposal=k=>get(i('calculation'),k),accepted=prior[1].$branch;
accepted[2]=when({$present:proposal('drawer')},bind(
 ['saveDrawer',put(proposal('drawer'),'cases',proposal('cases'))],
 ['sealLibrary',put(root,'library',join('blake3:',{$blake3:json(libraryModel)}))],{value:true}),accepted[2]);
assert.equal(links[796].dependencies.pop(),'compiler.describeMeasure');
links[796].dependencies.push('compiler.describeControl');
for(const n of [773,796,814,815,controllerIndex]){
 const row=links[n];row.layouts=[pin(rules[row.service])];console.log(n,row.layouts[0]);
}
const schema=source.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineProjection');
schema.then.oneOf.push({required:['control','value'],properties:{control:{enum:Object.keys(groups)},value:{
 type:'string',pattern:'^[a-z0-9][a-z0-9-]{0,47}$',not:{enum:['constructor','prototype','prism-settings','prism-profile']}}},maxProperties:3});
function insert(x){
 if(!x||typeof x!=='object')return false;
 if(Array.isArray(x)){
  const idx=x.findIndex(v=>v?.attributes?.label==='New compiler calculation');
  if(idx>=0){
   x.splice(idx,0,{element:'optgroup',attributes:{label:'App drawer'},children:Object.entries(groups).map(([k,g])=>({
    element:'option',attributes:{value:'defineProjection/'+k},children:['Move Prism ID to '+g]}))});return true;
  }
 }
 return Object.values(x).some(insert);
}
assert.ok(insert(source.models['/artifacts/console-ui-model.json'].document));
source.library='blake3:'+host.blake3Hex(pack(lib));
console.log('Models',sha(pack(source)),sha(pack(lib)));
if(process.argv.includes('--inspect'))process.exit(0);
if(process.argv.includes('--compile')){await (await import('../tests/decision-compile.mjs')).compile(parent,source,lib.kernel,[773,796,814,815,controllerIndex]);process.exit(process.exitCode??0)}
const inputs=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
async function build(parent){
 const run=await boot(host,Buffer.from(parent.wasmBase64,'base64'),inputs);
 const response=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,310));
 const {bundle,releaseReady}=response.structuredContent;
 assert.equal(releaseReady,false);
 assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(pack(source)));
 assert.equal(sha(bundle.assets[library].bodyText),sha(pack(lib)));
 console.log('Generated',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
 return bundle;
}
// First pass gets a new compiler. Only that compiler can emit the decision blocks.
const first=await build(parent);
globalThis.gc?.();
const seed=await build(first);
assert.equal(first.manifest.sha256,seed.manifest.sha256);
assert.ok(seed.assets['/manager-app.js'].bodyText.includes('function prismGroupOf(p0)'));
writeFileSync('build/decisions-seed.json',pack(seed));
