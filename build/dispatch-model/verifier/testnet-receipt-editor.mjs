// Derive new comparisons from named, typed fields. Neither a draft nor a
// rendered form selects a JavaScript expression or an unrestricted path.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
import {sharedGuards} from './testnet-result-model.mjs';
export const editorInstallation='16452c78558d64d20db4f4a3e373cb30816adeb6d83c30f2b11318e1c94edbd4';
export const editorLayouts={editOne:'82ed1d8e0c4a6b60c35834e3e49ca014c2e5fc47da39ca64a03b93bdec55e255',
 editContract:'fff802edf1a14b6635d11cc497162a8b20d241919d8f3ede2af58d2afe7c0975'};
const op='requireTestnetMatch';
function fields(){
 const result={};
 for(const [domain,pairs] of [['source',[['builtSource','sourceBlake3'],['reviewedSource','reviewSubject.sourceBlake3'],['manifestSource','bundle.manifest.sourceBlake3']]],
   ['revision',[['builtParent','parentRevision'],['reviewedParent','reviewSubject.parentRevision'],['checkpointParent','checkpoint.parentRevision']]]]){
   for(const [key,field] of pairs)result[key]={domain,path:['result','successor',...field.split('.')]};
 }
 return result;
}
function append(guards,control,value){
 const spec=fields();
 assert.ok(Object.hasOwn(spec,control)&&Object.hasOwn(spec,value)&&typeof control==='string'&&typeof value==='string');
 const left=spec[control],right=spec[value];
 assert.ok(control!==value&&left.domain===right.domain);
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 assert.ok(!guards.namedBuild.some(([kind,a,b])=>kind==='samePresent'&&
   ((same(a,left.path)&&same(b,right.path))||(same(a,right.path)&&same(b,left.path)))));
 guards.namedBuild.push(['samePresent',left.path,right.path]);
}
export function replayReceiptComparison(source,edit){
 assert.deepEqual(Object.keys(edit).sort(),['control','op','value']);
 assert.equal(edit.op,op);
 append(source.graph.authoring.browserGuards,edit.control,edit.value);
}
export function editedGuards(author){
 const spec=fields(),guards=sharedGuards();
 assert.deepEqual(author.testnetReceiptFields,spec);
 const nameFor=path=>Object.keys(spec).find(k=>JSON.stringify(spec[k].path)===JSON.stringify(path));
 for(const [kind,a,b] of author.browserGuards.namedBuild.slice(guards.namedBuild.length)){
   assert.equal(kind,'samePresent');
   append(guards,nameFor(a),nameFor(b));
 }
 assert.deepEqual(author.browserGuards.namedObservation,guards.namedObservation);
 assert.deepEqual(author.browserGuards.namedBuild,guards.namedBuild);
 return guards;
}
export function checkEditorInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),expectedLib=structuredClone(oldLibrary),spec=fields();
 const names=Object.keys(spec),author=expected.graph.authoring;
 author.testnetReceiptFields=spec;
 const schema=expected.graph.contextSchema.properties.edits.items;
 schema.properties.op.enum.push(op);schema.allOf.push({if:{properties:{op:{const:op}}},then:{required:['control','value'],maxProperties:3,
   properties:{control:{enum:names},value:{enum:names}}}});
 const ui=expected.models['/artifacts/console-ui-model.json'],menus=[];
 function walk(n){if(!n||typeof n!=='object')return;if(n.attributes?.id==='workspace-target')menus.push(n);Object.values(n).forEach(walk)}
 walk(ui.document);assert.equal(menus.length,1);
 const children=[];
 for(const name of names){
   const key=op+'/'+name;assert.ok(!Object.hasOwn(author.forms,key));
   const peers=names.filter(other=>other!==name&&spec[name].domain===spec[other].domain);
   author.forms[key]={type:'text',edit:{op,control:name}};
   children.push({element:'option',attributes:{value:key},children:[name+' must match · enter '+peers.join(' or ')]});
 }
 menus[0].children.push({element:'optgroup',attributes:{label:'Require matching Testnet build fields'},children});
 for(const [slot,method] of [[572,'editOne'],[818,'editContract']]){
   const name='compiler.'+method,pin=editorLayouts[method];assert.equal(digest(source.runtime.services[name]),pin);
   assert.equal(expectedLib.kernel.functions[slot].service,name);expectedLib.kernel.functions[slot].layouts=[pin];
   expected.runtime.services[name].output=source.runtime.services[name].output;
 }
 expected.library=source.library;
 assert.deepEqual(source,expected);assert.deepEqual(library,expectedLib);
}
