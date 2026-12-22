// One-time installation of typed Studio fields against the contributor seed.
// The model supplies the field rules; the controller text comes from src/.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boot,sourcePath} from '../tests/runtime.mjs';

export const library='/artifacts/prism-runtime-library.json';
export const uiPath='/artifacts/console-ui-model.json';
const pack=value=>Buffer.from(JSON.stringify(value));
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
// The text from `from` up to `to`. `keep` also takes the closing marker.
export function section(text,from,to,keep=false){
  const start=text.indexOf(from),end=text.indexOf(to,start+from.length);
  assert.ok(start>=0&&end>start&&text.indexOf(from,start+1)<0,from);
  return text.slice(start,keep?end+to.length:end);
}
export const sections=[
  // The field list of renderStudioFields, through the head of its loop.
  {from:'const parseTypedValue=(rawStr,origVal)=>{',to:'for(const[k,val,inPl,origVal]of fields){',keep:true,
    text:()=>file('../src/studio-fields.js').trimEnd()},
  {from:'function updateStudioValue(row,raw){',to:'async function runPrivateRow(',
    text:()=>section(file('../src/row-runtime.js'),'function updateStudioValue(row,raw){','async function runPrivateRow(')},
  {from:'const op=sub(v.template);',to:'return Object.fromEntries(Object.entries(v).map(',
    text:()=>section(file('../src/action-runtime.js'),'const op=sub(v.template);','return Object.fromEntries(Object.entries(v).map(')}
];
const scope=['{document:inp,operation:opObj,index:idx,payload:inPl,field:k,original:origVal,parse:parseTypedValue}',
  '{document:inp,operation:opObj,index:idx,payload:inPl,field:k,path:fieldPath,original:origVal,parse:parseTypedValue}'];

export function installController(parts){
  function change(before,after){
    const matches=parts.filter(p=>typeof p==='string'&&p.includes(before));
    assert.equal(matches.length,1,before);
    const text=matches[0];
    assert.equal(text.split(before).length,2,before);
    parts[parts.indexOf(text)]=text.replace(before,()=>after);
  }
  for(const {from,to,keep,text} of sections){
    const part=parts.find(p=>typeof p==='string'&&p.includes(from));
    assert.ok(part,from);
    change(section(part,from,to,keep),text());
  }
  change(scope[0],scope[1]);
}
// The server half of the typed edit contract. Each vocabulary entry named in
// the model declares its field types, and admission refuses an operation that
// carries one of those fields, at the top level or in its payload, as another type.
export const typeFailure={code:'OPERATION_FIELD_TYPE_FORBIDDEN',
  message:'Operation field does not have the type declared by its operationVocabulary entry (Rank 42 / Gate 22)',prism:'admission'};
const input=name=>({$input:name});
// The kernel names every JSON number "integer", and reports a null as "absent":
// a declared field may be left out or null, and is refused as any other type.
const typed=holder=>{
  const kind={$type:{$get:[holder,{$get:[input('declared'),'field']}]}},declared={$get:[input('declared'),'type']};
  return {$any:[{$equal:[kind,'absent']},{$equal:[kind,declared]},{$all:[{$equal:[declared,'number']},{$equal:[kind,'integer']}]}]};
};
export const typeRule={require:{$any:[{$not:{$equal:[{$type:{$get:[input('schema'),'fieldTypes']}},'array']}},
  {$every:{from:{$get:[input('schema'),'fieldTypes']},as:'declared',where:{$all:[typed(input('operation')),
    {$any:[{$not:{$equal:[{$type:{$get:[input('operation'),'payload']}},'object']}},typed({$get:[input('operation'),'payload']})]}]}}}]},
  failure:typeFailure};
export function installFieldTypes(source,types){
  const vocabulary=source.models['/mcp-manifest.json'].graphqlSchema.operationVocabulary;
  for(const [op,fieldTypes] of Object.entries(types)){
    const entry=vocabulary.find(row=>row?.op===op);
    assert.ok(entry&&!Object.hasOwn(entry,'fieldTypes'),op);
    entry.fieldTypes=structuredClone(fieldTypes);
  }
  // The rules that run once an operation has matched its vocabulary entry.
  const known=source.runtime.services['admission.evaluate'].output[2].each.rules[1].rules[1].each.rules[1];
  assert.deepEqual(known.when,{$present:input('schema')});
  assert.equal(known.rules.length,1);
  known.rules.push(structuredClone(typeRule));
}
export async function installStudioTypes(parent,host){
  const read=path=>JSON.parse(parent.assets[path].bodyText);
  const source=read(sourcePath),lib=read(library);
  const ui=source.models[uiPath];
  assert.ok(!Object.hasOwn(ui.configuration,'studio'));
  ui.configuration.studio=JSON.parse(file('../models/studio-types.json'));
  installController(lib.drivers.controller);
  installFieldTypes(source,ui.configuration.studio.types);
  source.library='blake3:'+host.blake3Hex(pack(lib));
  const {assets}=await host.decodeKernelBundle(parent,null,parent.manifest.sha256,0,new Set(),'fixture');
  assets.set(sourcePath,{body:pack(source)});
  assets.set(library,{body:pack(lib)});
  const compile=await boot(host,Buffer.from(parent.wasmBase64,'base64'),assets);
  const response=await compile({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.ok(!response.isError,response.structuredContent?.code);
  assert.equal(response.structuredContent.releaseReady,false);
  return response.structuredContent.bundle;
}
