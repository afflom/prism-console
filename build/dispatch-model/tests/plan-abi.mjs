// Expose the same function index in both binaries without modifying its body.
// Compare literal storage, instruction streams, locals and exact diagnostics.
import {readFileSync} from 'node:fs';
import {comparePlans} from './compare-plans.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sourcePath} from './runtime.mjs';
import {bootstrap} from './plan-inputs.mjs';
const evaluator=process.argv.includes('--evaluator');
const read=n=>JSON.parse(readFileSync('build/'+n+'.json'));
const seed=read(evaluator?'core-child':'plan-seed'),child=read(evaluator?'evaluator-child':'plan-child');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
if(evaluator)assert.equal(hash(seed),'40e57bacf0fb0fb3ca2d22a89e7deb3faa22753a3af07982167cdd11be743f2a');
else{
 assert.equal(hash(seed),bootstrap);
 assert.ok(readFileSync('build/plan-loop.log','utf8').includes('Child '+hash(child)+' '+child.manifest.sha256));
}
const root=JSON.parse(seed.assets[sourcePath].bodyText),s=root.runtime.services;
const k=JSON.parse(seed.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const [other,main]=s['compiler.intrinsicCatalog'].output.$let;
const c={...main.$with[0].$data,...other[1].$data},ops=c.operators;
const fixtures=[];
const add=(key,arg,service,error,extra={})=>fixtures.push({key,arg,service:service||ops[key]?.services?.[0]||'sample',error,...extra});
const doc={$input:'node'};
const region={field:'source',open:60,close:62,assignment:61,select:['<button','<a'],ignore:[['<script','</script>'],['<style','</style>']],delimiters:[9,10,12,13,32,62],quotes:[34,39]};
const token={field:'a',value:'b',mode:'word',contains:'Prism',fold:false};
const cases=[{id:'D-1',label:'example',expect:{present:true}}];
const frame={...ops.$unpack.fixed,...ops.$unpack.formats['codec.unpack']};
const media=[...ops.$mediaScript.fields.map($input=>({$input})),true];
const fallback=ops.$canvas.colors[0];
for(const [key,args] of Object.entries({
 $input:['node','missing','__proto__'], $context:['missing'], $data:[{},false],$absent:[true,false,1],
 $mask:[['add',1,2],['bad',1,2],{}],$project:[['method',true],['missing'],['method']],$refresh:[['method',true]],
 $blocks:[[1,2],[1,2,'utf8'],{}],$graphField:[true],$namedResult:[true],$validDigest:[['hex64','x'],['invalid','x']],
 $counterBytes:[{...ops.$counterBytes.fixed,key:1,payload:2},{}],$tokens:[token,{...token,contains:'ÿ'}, {...token,mode:'leading',contains:''}, {...token,contains:null}],
 $update:[['append',[],true],['replaceIndex',[],0,true],['put',1],true],$transition:[{}],$termOffset:[root.runtime.lexicon.terms[0],'does not exist'],
 $model:['missing'],$canvas:[[true,fallback],[true,'invalid'],[0]],$mediaScript:[media,[0,0,0,0]],
 $cases:[cases,[],[{...cases[0],id:'D-0'}],[{...cases[0],label:'constructor'}]],$filterSpan:[{}],
 $sections:[region,{...region,select:[]},{...region,open:-1},{...region,select:['xx']},{...region,quotes:'bad'}],
 $unpack:[frame,{...frame,capacity:1},{...frame,checksum:'other'}],$let:[[['a',true],true]]
}))for(const arg of args)add(key,arg);
for(const [key,spec] of Object.entries(ops)){
 if(spec.form==='plan'&&spec.services)add(key,[], 'no.such.service');
}
for(const service of ['mcp.schemaContract','admission.jsonClosure','ordinary']){
 for(const [as,from] of [['element',doc],['property',{$keys:doc}],['element',{$input:'other'}],['other',doc]]){
   const valid=service==='ordinary'||(as!=='other'&&from.$input!=='other');
   add('$map',{as,from,where:true,select:true},service,valid?(as==='other'?'DUPLICATE_ROW_BINDING':null):'INVALID_SCHEMA_DESCENT');
 }
 add('$map',{as:'element'},service,'INVALID_RELATION');
}
add('$blocks',[1,2,'utf8'],'compiler.handoff',null);
add('$blocks',[1,2],'compiler.handoff','INVALID_BYTE_PARTITION');
add('$canvas',[true,'invalid'],'media.description','INVALID_CANVAS');
add('$branch',[true,1,2],'sample',null,{real:true});
add('$branch',[true],'sample','BAD_PROJECTION_CHOICE',{real:true});
add('$input','node','sample',null,{real:true});
add('$mask',['intersect',5,3],'sample',null,{real:true});
add('$let',[[ 'a',true],{$input:'a'}],'sample',null,{real:true});
add('$sections',region,'admission.markup',null,{real:true});
const kinds=new Set(Object.values(ops).map(x=>x.binding).filter(Boolean));
for(const row of fixtures)kinds.delete(ops[row.key].binding);
assert.deepEqual([...kinds],[]);
await comparePlans(seed,child,fixtures);
