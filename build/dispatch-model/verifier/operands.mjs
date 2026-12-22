import assert from 'node:assert/strict';
export const services=['compiler.parameters','compiler.inputBinding','compiler.recordFields'];
// Independent examples for the argument layout, including a frame and spans.
// Decode in declaration order, keeping named parameters separate from locals.
export function examples(){
 const rows=[];
 const add=(name,args,want)=>rows.push([name,args,want]);
 const layout=(names,kinds,want)=>add('parameters',[names,kinds],want);
 for(const kinds of ['','v','S','vSst','pvv','pibstSzvd','SSSSSSSSSSSSSSSS','vbibitisSvtz']){
   let arity=0;
   const names=Array.from(kinds,(_,i)=>'arg'+i);
   const ports=Object.fromEntries(names.map((name,i)=>{
     const pair=[arity,kinds.charCodeAt(i)];
     arity+=/s/i.test(kinds[i])?2:1;
     return [name,pair];
   }));
   layout(names,kinds,{arity,ports});
 }
 for(const [names,kinds]of [[null,''],['arg','v'],[['a'],null],[['a','b'],'v'],[[],'v'],[Array.from({length:17},(_,i)=>String(i)),'v'.repeat(17)]])
   layout(names,kinds,'WRONG_PROJECTION_INPUTS');
 for(const name of ['','constructor','prototype','__proto__',false,3,'first'])layout(['first',name],'vv','INVALID_PROJECTION_PORT');
 for(const kind of ['X','0',' '])layout(['input'],kind,'UNSUPPORTED_PORT_TYPE');
 const parameter=(name,binding,want)=>add('inputBinding',[{key:binding},name],want);
 const index=4;
 for(const [code,fields] of [
   [118,{}],[105,{convert:'json_from_i32'}],[98,{convert:'json_from_bool'}],[100,{indirect:true}],
   [116,{vocabulary:true}],[115,{convert:'mem_to_str',extent:5}],[83,{convert:'mem_to_str',extent:5,optional:true}]
 ])parameter('key',[index,code],{index,...fields});
 for(const id of ['','__proto__',false])parameter(id,[index,118],'INVALID_RUNTIME_INPUT');
 parameter('missing',[index,118],'UNBOUND_RUNTIME_INPUT');
 for(const code of [112,122,120,374])parameter('key',[index,code],'UNSUPPORTED_PORT_TYPE');
 for(const bad of [[1],{},[0,0,1],[-1,118],[0.5,118],[2,'118'],[2147483648,118]])
  parameter('key',bad,'EXPECTED_UNSIGNED_INTEGER');
 const fields=(record,want)=>add('recordFields',[record],want);
 fields({},[]);
 const literal={$input:'title'};
 fields({title:literal,part:{$optional:0},active:{$optional:false},items:[1,2]},[
   {name:'title',value:literal,optional:false},{name:'part',value:0,optional:true},
   {name:'active',value:false,optional:true},{name:'items',value:[1,2],optional:false}]);
 for(const invalid of [null,3,[]])fields(invalid,'EXPECTED_PROJECTION_RECORD');
 for(const key of ['','__proto__','constructor','prototype','$tag'])fields({[key]:1},'INVALID_RUNTIME_PROPERTY');
 fields({title:{$optional:'text',other:3}},'INVALID_OPTIONAL_FIELD');
 return rows;
}
export function inspectOperands(memory,store,get,lookup){
 const rows=examples(),frame=880000;
 const view=new DataView(memory.buffer),word=i=>view.getUint32(frame+i,true);
 for(const [i,[suffix,args,want]]of rows.entries()){
   const name='compiler.'+suffix;
   for(const n of [0,4])view.setUint32(frame+n,0xffffffff,true);
   try{
     lookup(name)(frame,...structuredClone(args).map(store));
     const actual=word(0)?Buffer.from(memory.buffer,word(0),word(4)).toString('utf8'):get(word(4));
     assert.deepEqual(actual,want);
   }catch(error){assert.fail(name+' observation '+i+' '+error.message)}
 }
 return rows.length;
}
