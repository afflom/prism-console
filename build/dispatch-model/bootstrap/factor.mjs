// Factor selected members of a pure record projection into a new, named
// projection. A draft selects fields, never code, target IDs, hashes or rights.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/evaluator-child.json');
assert.equal(sha(raw),'a89aec1f95768bef4e67236631c88ab07831442c005a327539bdb682980b089c');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const contract='factor.record.v1',op=k=>(...args)=>({[k]:args}),i=$input=>({$input});
const g=op('$get'),eq=op('$equal'),all=op('$all'),or=op('$any'),when=op('$branch'),bind=op('$let'),call=op('$project'),upd=op('$update');
const count=$length=>({$length}),keys=$keys=>({$keys}),exists=$present=>({$present}),not=$not=>({$not}),ge=op('$atLeast');
const is=(x,t)=>eq({$type:x},t),hash=x=>({$blake3:{$canonical:x}}),put=(o,k,v)=>upd('put',o,k,v);
const each=(from,as,where)=>({$every:{from,as,where}}),member=(a,b)=>call('compiler.member',a,b);
const column=i('column'),columns=i('columns'),target=i('target'),name=i('name'),record=i('record');
const rows=i('links'),fn=i('entry'),rule=i('rule'),inputs=g(rule,'inputs'),service=i('service');
const edit=i('edit'),v=g(edit,'value'),root=i('root'),libraryModel=i('library'),symbols=i('symbols');
const alphabet=Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',x=>x.charCodeAt(0));
const valid=all(eq(g(edit,'op'),'defineProjection'),eq(count(keys(edit)),2),is(v,'object'),eq(count(keys(v)),4),
 is(target,'text'),{$prefix:[target,'compiler.']},is(name,'text'),ge(count(name),1),ge(32,count(name)),
 each(call('compiler.byteSequence',name),'letter',member(g({$data:{alphabet}},'alphabet'),i('letter'))),
 is(columns,'array'),ge(count(columns),1),ge(16,count(columns)),
 each(columns,'choice',call('compiler.validKey',i('choice'))),
 eq(count(keys({$indexBy:{from:columns,as:'choice',where:true,key:i('choice'),select:true}})),count(columns)));
const eligible=all(exists(fn),eq(g(fn,'derive'),'projection'),eq(g(fn,'action'),'return'),eq(g(rule,'action'),'return'),
 eq(count(keys(fn)),8),eq(count(keys(rule)),3),eq(count(g(fn,'context')),0),eq(count(g(fn,'dependencies')),0),
 member(['v','vv','vvv'],g(fn,'kinds')),eq(count(inputs),count(g(fn,'kinds'))),not(member(inputs,'selectedMembers')),
 eq(count(g(fn,'layouts')),1),eq({$item:[g(fn,'layouts'),0]},hash(rule)),is(record,'object'),
 each(keys(record),'key',not({$prefix:[i('key'),'$']})),each(columns,'key',exists(g(record,i('key')))),
 not(exists(g(symbols,service))));
const index=(from,select)=>({$indexBy:{from,as:'column',key:column,where:true,select}});
const args={$map:{from:inputs,as:'param',where:true,select:put({},'$input',i('param'))}};
const selected=index(columns,g(record,column));
const remap=index(keys(record),when(member(columns,column),put({},'$get',[{$data:{$input:'selectedMembers'}},column]),g(record,column)));
const install=bind(['target',g(v,'source')],['columns',g(v,'columns')],['name',g(v,'name')],
 when(valid,bind(['service',{$join:['compiler.record.',name]}],['links',g(libraryModel,'kernel','functions')],
 ['symbols',g(root,'runtime','services')],['rule',g(symbols,target)],['record',g(rule,'output')],
 ['entry',{$find:{from:rows,as:'port',where:eq(g(i('port'),'service'),target),select:i('port')}}],
 when(eligible,{service,links:rows,symbols,rule,entry:fn,record,columns},{error:'STALE_PROJECTION_TARGET'})),{error:'INVALID_PROJECTION_CONTRACT'}));
const helper='compiler.factorRecord',validated=i('validated');
const apply=bind(['validated',call(helper,root,libraryModel,edit)],when(exists(g(validated,'error')),validated,bind(
   ...['service','links','symbols','rule','entry','record','columns'].map(k=>[k,g(validated,k)]),
   ['definition',{action:'return',inputs,output:selected}],
   ['port',{type:g(fn,'type'),derive:'projection',service,kinds:g(fn,'kinds'),action:'return',context:[],dependencies:[],layouts:[hash(i('definition'))]}],
   ['arguments',{$flatMap:{from:[[service],args],as:'part',where:true,select:i('part')}}],
   ['invocation',put({},'$project',i('arguments'))],
   ['output',put({},'$let',[['selectedMembers',i('invocation')],remap])],
   ['caller',put(rule,'output',i('output'))],['edge',upd('append',g(fn,'dependencies'),service)],
   ['pin',put(fn,'layouts',[hash(rule)])],['added',put(symbols,service,i('definition'))],
   ['linked',upd('append',rows,i('port'))],
   ['libraryId',put(root,'library',{$join:['blake3:',{$blake3:{$json:libraryModel}}]})],
   {value:true})));
const f=lib.kernel.functions[796],installer=source.runtime.services[f.service];
assert.equal(f.service,'compiler.installProjection');

const handler=source.runtime.services[helper]={action:'return',inputs:installer.inputs,output:install};
lib.kernel.functions.push({...f,service:helper,dependencies:[...f.dependencies],layouts:[host.blake3Hex(Buffer.from(canonical(handler)))]});
f.dependencies.push(helper);
installer.output=when(eq(g(v,'contract'),contract),apply,installer.output);
console.log('helper',lib.kernel.functions.at(-1).layouts[0]);
f.layouts=[host.blake3Hex(Buffer.from(canonical(installer)))];
const variants=source.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineProjection').then.properties.value.oneOf;
variants.push({type:'object',additionalProperties:false,required:['contract','name','source','columns'],properties:{
 contract:{const:contract},name:{type:'string',pattern:'^[A-Za-z]{1,32}$'},source:{type:'string',pattern:'^compiler[.]'},
 columns:{type:'array',uniqueItems:true,minItems:1,maxItems:16,items:{type:'string',minLength:1}}}});
const find=x=>!x||typeof x!=='object'?null:x.attributes?.label==='Compiler definitions'?x:Object.values(x).map(find).find(Boolean);
const menu=find(source.models['/artifacts/console-ui-model.json'].document);
for(const [choice,name,caller,fields,title] of [
 ['draftArgs','DraftArguments','privateRequest',['arguments'],'Extract private draft arguments'],
 ['releaseFields','ReviewIdentity','reviewSubject',['publisher','target','version'],'Extract release identity fields']
]){
 const value={contract,name,source:'compiler.'+caller,columns:fields};
 menu.children.push({element:'option',attributes:{value:'defineProjection/'+choice,'data-edit':JSON.stringify({op:'defineProjection',value})},children:[title]});
}
source.library='blake3:'+host.blake3Hex(pack(lib));
console.log('installer',f.layouts[0],sha(pack(source)),sha(pack(lib)));
if(process.argv.includes('--inspect'))process.exit(0);
const callModel=await boot(host,Buffer.from(parent.wasmBase64,'base64'),new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]));
const response=await callModel({action:'rebuild_workspace',context:{view:'bundle'}});
if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,310));
const {bundle,releaseReady}=response.structuredContent;
assert.equal(releaseReady,false);
assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(pack(source)));
assert.equal(sha(bundle.assets[library].bodyText),sha(pack(lib)));
console.log('Bootstrap',sha(pack(bundle)),bundle.manifest.sha256);
writeFileSync('build/factor-seed.json',pack(bundle));
