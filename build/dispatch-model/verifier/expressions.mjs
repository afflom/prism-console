import {targets} from './linked.mjs';
import {digest} from './lowering.mjs';
// Independent grammar. Never infer arities from an observed program or the emitter.
import assert from 'node:assert/strict';
const arity=new Map();
function declare(keys,...ns){for(const name of keys.split(' ')){
 assert.ok(!arity.has(name),name);
 arity.set(name,ns);
}}
declare('lastParameter lookupTerm unit now_sec invokeDependency expression document json_new_arr repeat json_new_obj validateRows adapterInputs framePointer replaying',0);
declare('readBinding boundAdapter json_from_i32 json_from_bool empty parameters json_clone read operand json_to_i32 json_type val_len json_parse literal json_keys integerAt signedAt fields indexOrLast nonzeroAt result scratch allocate groupWidth discard leave octet repeatIf sha256Format property whitespace bindingConstant boundSpan steps parameter bindingOperand bindingText serialize unsignedCounter compiler.driverModule markers argumentNumber blake3_hex scratchBinding rule unalias setFrame setReplay',1);
declare('json_get matchBinding readByteAt readWordAt capture bindings bind alternatives equal positive json_at str_concat mem_to_bytes difference val_eq quotient remainder shiftRight before exclusive after writeByte b64_encode distinct negative sum atEnd residue json_push within shiftLeft wordAt mem_to_str hex64Format blake3Format writeWord scratchRead byteAt containsByte json_del later atOrPast str_starts_with json_stringify boundByte memberOf hexEncode scratchBoundRead',2);
declare('chooseValue str_slice str_split_get bytes_to_mem json_set storeAt digestHex str_to_mem digestBytes scratchWrite fill skip nextToken upsert writeWordAt writeByteAt ifArgument locate transfer scratchBoundWrite alias',3);
declare('writeDecimal compareText',4);
declare('matchesAlternative searchText findAscii containsAlternative',5);
declare('reachableSubset',6);
declare('ifBound guard',2,3);
declare('word',0,1);
declare('intersection union',0,2);
declare('leaveIf',1,2);
declare('sequence scope cycle',...Array.from({length:64},(_,i)=>i+1));
const names=new Set('readBinding ifBound boundAdapter matchBinding readByteAt readWordAt capture read bind alternatives literal allocate property bindingConstant boundSpan bindingOperand writeWordAt writeByteAt bindingText serialize ifArgument boundByte memberOf argumentNumber scratchBinding scratchBoundWrite scratchBoundRead alias rule unalias'.split(' '));
const indices=new Set('operand integerAt signedAt fields indexOrLast nonzeroAt scratch groupWidth leave storeAt wordAt byteAt parameter'.split(' '));
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const int=n=>Number.isInteger(n)&&(n|0)===n;
const index=n=>int(n)&&n>=0;
export function assertPlanCatalog(c,profile=false,plan=false,linked=false){
 const audit=profile==='audit',workspace=audit||profile==='workspace',publication=workspace||profile==='publication';
 if(workspace){
   assert.deepEqual(c.adapterResults.compileBatch,['sequence',['parameter',0],['parameter',1],['adapterInputs'],0,['invokeDependency'],['guard',['word',['parameter',0]],['result',['unit']]],['json_from_bool',1]]);
   assert.deepEqual(c.operators.$subjectFrame.services,['compiler.resolveSubjects']);
 }
 if(publication)assert.deepEqual(c.adapterResults.checkedParts,['sequence',['parameter',0],['adapterInputs'],['invokeDependency'],['guard',['word',['parameter',0]],['result',['unit']]],['wordAt',4,['parameter',0]]]);
 assert.equal(digest(c.operators.$loweringFrame),'d5aafa618e6160ee952eebde49591b5d2d61c5006abe4322a703afc88882956d');
 assert.equal(digest(c.adapterResults.visitPlan),'964af08c09c56aaa06ba3af27fe56f1ad1da1cb3dde1433d721f8dc7696b3ffc');
 assert.equal(digest(c.operators.$expressionFrame),'c11e2df2d97fb37718a5ac050f93b7c6d08e57397a256b829767f452e895dbf0');
 assert.equal(digest(c.adapterResults.visitOperand),'265d6c5cf8b455e7a39078306371122ad5bce5b871ead5be1faf2a0bd335caef');
 let nodes=0;
 const visit=(node,depth=0)=>{
   assert.ok(depth<96&&++nodes<65536,'oversize expression plan');
   if(int(node))return;
   assert.ok(Array.isArray(node),'plan node must be an instruction or i32');
   const [raw,...args]=node;
   const tag=linked&&typeof raw==='string'&&raw.startsWith('link.')?raw.slice(5):raw;
   if(tag!==raw){
     assert.ok(Object.hasOwn(targets,tag));
     assert.equal(c.ports[raw].origin,'generated');
   }
   assert.ok(arity.get(tag)?.includes(args.length),'invalid instruction or arity '+String(tag).slice(0,36));
   if(Object.hasOwn(c.ports,tag))assert.equal(args.length,c.ports[tag].signature[0].length,'port arity '+tag);
   for(const [i,x]of args.entries()){
     if((i===0&&names.has(tag))||tag==='alias'){
       assert.ok(typeof x==='string'&&(x.length>0||tag==='literal'||tag==='unalias'||(tag==='alias'&&i===1)),'name required for '+tag);
     }else if(tag==='matchBinding'&&i===1){
       assert.ok(record(x)&&Object.keys(x).length>0,'empty binding branches');
       for(const child of Object.values(x))visit(child,depth+1);
     }else if(i===0&&(tag==='scratchRead'||tag==='scratchWrite'))assert.ok(int(x),'invalid scratch offset');
     else if((i===0&&indices.has(tag))||(i===1&&tag==='leaveIf'))assert.ok(index(x),'invalid index for '+tag);
     else visit(x,depth+1);
   }
 };
 assert.equal(Object.keys(c.operators).length,plan?108:audit?107:workspace?106:105);
 for(const key of ['$literalFrame','$advanceFrame']){
   const rule=c.operators[key];
   assert.equal(rule.form,'plan');assert.equal(rule.sealed,true);
   assert.deepEqual(rule.services,['compiler.emitLiteral','compiler.emitSpan']);
 }
 for(const key of ['$pageStart','$byteCharacters']){
   const rule=c.operators[key];
   assert.equal(rule.form,'plan');assert.equal(rule.sealed,true);
   assert.deepEqual(rule.services,['compiler.planeInstruction']);
 }
 for(const [name,op] of [...Object.entries(c.operators),['each',c.each]]){
   assert.equal(op.form==='field',name==='$optional');
   if(op.form==='relation'){
     assert.ok(Array.isArray(op.required)&&op.required.every(k=>typeof k==='string'));
     for(const key of ['initial','step','convert'])visit(op[key]);
   }else if(op.form==='plan'||op.form==='field')visit(op.body);
   else assert.ok(['adapter','unary','binary','fold'].includes(op.form),'unknown form '+name);
 }
 assert.equal(c.each.form,'relation');
 visit(c.requiredField);visit(c.traversal);
 for(const [map,keys]of [[c.adapterInputs,'0 1 v i K a S s B T R X'],[c.adapterResults,'value integer boolean effect issues checkedIssues presence payload diagnostic pair outcome finding route replay resolution digest emission visitPlan visitOperand'+(publication?' checkedParts':'')+(workspace?' compileBatch':'')+(plan?' applyPlan':'')]]){
   assert.deepEqual(Object.keys(map).sort(),keys.split(' ').sort());
   for(const program of Object.values(map))visit(program);
 }
 return nodes;
}
