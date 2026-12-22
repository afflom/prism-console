// Install a typed calculation editor once. The resident kernel constructs new
// service definitions, edges and layouts from the same form the browser sends.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/columns-child.json');
assert.equal(sha(raw),'cff6d5c67883e99183916da4a351a84d267eacc92ead92a045f0e39aff18b361');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions;
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),data=$data=>({$data});
const get=op('$get'),eq=op('$equal'),all=op('$all'),any=op('$any'),when=op('$branch'),bind=op('$let'),call=op('$project');
const count=$length=>({$length}),keys=$keys=>({$keys}),exists=$present=>({$present}),no=$not=>({$not}),ge=op('$atLeast');
const hash=x=>({$blake3:{$canonical:x}}),join=op('$join'),put=(o,k,v)=>({$update:['put',o,k,v]}),push=(o,v)=>({$update:['append',o,v]});
const pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const measure='compiler.measurements',describe='compiler.describeMeasure',prefix='compiler.measure.';
const controls={
 'measure.services':'Count services',
 'measure.dependencies':'Count service dependencies',
 'measure.arguments':'Count service input slots',
 'measure.sum':'Add two calculations',
 'measure.maximum':'Larger of two calculations'
};
const add=(service,inputs,output,dependencies)=>{
 const rule=rules[service]={action:'return',inputs,output};
 links.push({type:inputs.length===1?1:0,derive:'projection',service,kinds:'v'.repeat(inputs.length),action:'return',context:[],dependencies,layouts:[pin(rule)]});
};
assert.equal(links.length,807);
add(measure,['ports'],{},[]);
const edit=i('edit'),root=i('root'),libraryModel=i('library'),rows=i('rows'),services=i('services');
const name=i('name'),first=i('first'),second=i('second'),control=get(edit,'control'),value=get(edit,'value');
const functionName=n=>join(prefix,n),is=(x,t)=>eq({$type:x},t),token=n=>({$split:[value,' ',n]});
const catalog=i('catalog'),expressions=get(catalog,'output'),slot=i('slot'),combined=i('combined');
const allLetters=Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',x=>x.charCodeAt(0));
const valid=t=>all(is(t,'text'),ge(count(t),1),ge(30,count(t)),call('compiler.validKey',t),
 {$every:{from:call('compiler.byteSequence',t),as:'letter',where:call('compiler.member',get(data({allLetters}),'allLetters'),i('letter'))}});
const choice=n=>eq(control,'measure.'+n);
const eligible=all(eq(get(edit,'op'),'defineProjection'),eq(count(keys(edit)),3),is(value,'text'),is(control,'text'),
 call('compiler.member',Object.keys(controls),control),valid(name),valid(first),
 when(combined,all(valid(second),no(eq(first,second)),eq(value,join(name,' ',first,' ',second))),eq(value,join(name,' ',first))));
const known=t=>all(exists(get(expressions,t)),exists(get(services,functionName(t))));
const ruleOk=all(eq(get(slot,'service'),measure),eq({$item:[get(slot,'layouts'),0]},hash(catalog)),
 ge(7,count(keys(expressions))),no(exists(get(expressions,name))),no(exists(get(services,functionName(name)))),
 when(combined,all(known(first),known(second)),{$some:{from:rows,as:'port',where:all(eq(get(i('port'),'derive'),'projection'),{$prefix:[get(i('port'),'service'),join(first,'.')]})}}));
// Build single-key expression nodes as data, with no write permissions.
let ordinal=0;
const node=(key,select)=>({$indexBy:{from:[key],as:'operator'+(++ordinal),where:true,key:i('operator'+ordinal),select}});
const invocation=n=>node('$project',[functionName(n),data(i('ports'))]);
const filter=node('$all',[data(eq(get(i('row'),'derive'),'projection')),node('$prefix',[data(get(i('row'),'service')),join(first,'.')])]);
const relation={from:data(i('ports')),as:'row',where:filter};
const term=when(choice('services'),node('$count',relation),node('$reduce',{...relation,initial:0,
 select:node('$sum',[data(i('row.current')),when(choice('arguments'),data(count(get(i('row'),'kinds'))),data(count(get(i('row'),'dependencies'))))])}));
const combine=when(choice('sum'),node('$sum',[i('left'),i('right')]),
 node('$branch',[node('$greater',[i('left'),i('right')]),i('left'),i('right')]));
const plan=bind(['name',token(0)],['first',token(1)],['second',token(2)],['combined',any(choice('sum'),choice('maximum'))],
 when(eligible,bind(['services',get(root,'runtime','services')],['catalog',get(services,measure)],
 ['rows',get(libraryModel,'kernel','functions')],['slot',{$item:[rows,807]}],
 when(ruleOk,bind(['left',invocation(first)],['right',when(combined,invocation(second),true)],
  ['definition',{action:'return',inputs:['ports'],output:when(combined,combine,term)}],
  {services,rows,catalog,slot,name,service:functionName(name),definition:i('definition'),reference:invocation(name),
   port:{type:1,derive:'projection',service:functionName(name),kinds:'v',action:'return',context:[],
      dependencies:when(combined,[functionName(first),functionName(second)],[]),layouts:[hash(i('definition'))]}}),
  {error:'STALE_PROJECTION_TARGET'})),{error:'INVALID_PROJECTION_CONTRACT'}));
add(describe,['root','library','edit'],plan,['compiler.validKey','compiler.byteSequence','compiler.member']);
const result=i('calculation'),r=k=>get(result,k);
const apply=bind(['calculation',call(describe,root,libraryModel,edit)],when(exists(r('error')),result,bind(
 ['bindMeasure',put(r('services'),r('service'),r('definition'))],
 ['registerMeasure',push(r('rows'),r('port'))],
 ['exposeMeasure',put(get(r('catalog'),'output'),r('name'),r('reference'))],
 ['requireMeasure',push(get(r('slot'),'dependencies'),r('service'))],
 ['pinMeasures',put(r('slot'),'layouts',[hash(r('catalog'))])],
 ['pinLibrary',put(root,'library',join('blake3:',{$blake3:{$json:libraryModel}}))],{value:true})));
const update=(slot,dependency,modify)=>{
 const row=links[slot],rule=rules[row.service];
 assert.equal(pin(rule),row.layouts[0]);
 modify(rule);row.dependencies.push(dependency);row.layouts=[pin(rule)];
};
update(796,describe,rule=>{rule.output=when(exists(control),apply,rule.output)});
const report=i('report'),totals=i('totals'),label=i('label'),graph=get(report,'graph');
const cards={$map:{from:keys(totals),as:'label',where:true,select:{
 id:join('measure.',label),kind:'calculation',label:join(label,' · ',{$json:get(totals,label)}),inputs:['kernel']}}};
const shown=bind(['totals',call(measure,get(i('library'),'kernel','functions'))],
 ['annotations',put(report,'measurements',totals)],
 put(report,'graph',{$with:[graph,{nodes:{$flatMap:{from:[get(graph,'nodes'),cards],as:'group',where:true,select:i('group')}}}]}));
update(779,measure,rule=>{
 const steps=rule.output.$let;
 steps.splice(-1,0,['calculated',when(all(exists(graph),no(i('changed')),
  ge(count(keys(get(root,'runtime','services',measure,'output'))),1)),shown,true)]);
});
const form=source.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineProjection');
const installed=form.then,option=(names,n)=>({required:['control'],properties:{
 control:{enum:names},value:{type:'string',pattern:'^[A-Za-z]{1,30}( [A-Za-z]{1,30}){'+n+'}$'}}});
form.then={oneOf:[{...installed,not:{required:['control']}},option(Object.keys(controls).slice(0,3),1),option(Object.keys(controls).slice(3),2)]};
const document=source.models['/artifacts/console-ui-model.json'].document;
function insert(row){
 if(!row||typeof row!=='object')return false;
 if(Array.isArray(row)){
   const idx=row.findIndex(x=>x?.attributes?.label==='Compiler definitions');
   if(idx>=0){
    // Both original record targets have already been extracted in the parent.
    const used=['defineProjection/draftArgs','defineProjection/releaseFields'];
    row[idx].children=row[idx].children.filter(n=>!used.includes(n.attributes?.value));
    row.splice(idx,0,{element:'optgroup',attributes:{label:'New compiler calculation'},children:Object.entries(controls).map(([key,title],n)=>({
     element:'option',attributes:{value:'defineProjection/'+key},children:[title+(n<3?' (name namespace)':' (name first second)')]}))});
    return true;
   }
 }
 return Object.values(row).some(insert);
}
assert.ok(insert(document));
function tip(node){
 if(!node||typeof node!=='object')return false;
 if(node.attributes?.id==='workspace-editor'){
   node.children.splice(2,0,{element:'p',attributes:{class:'muted'},children:[
    'To add a calculation, choose a count and enter a name and namespace, such as Inventory compiler. To combine saved calculations, enter a new name followed by two existing names. Use letters and single spaces. Up to eight calculations appear on the build graph after activation.'
   ]});return true;
 }
 return Object.values(node).some(tip);
}
assert.ok(tip(document));
source.library='blake3:'+host.blake3Hex(pack(lib));
for(const n of [779,796,807,808])console.log(n,links[n].layouts[0]);
console.log('Models',sha(pack(source)),sha(pack(lib)));
if(process.argv.includes('--inspect'))process.exit(0);
const callModel=await boot(host,Buffer.from(parent.wasmBase64,'base64'),new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]));
const response=await callModel({action:'rebuild_workspace',context:{view:'bundle'}});
if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,310));
const {bundle,releaseReady}=response.structuredContent;
assert.equal(releaseReady,false);
assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(pack(source)));
assert.equal(sha(bundle.assets[library].bodyText),sha(pack(lib)));
console.log('Bootstrap',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
writeFileSync('build/measure-seed.json',pack(bundle));
