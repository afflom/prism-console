// Behavioral oracle uses a dense array, independent of the compiler expression.
import assert from 'node:assert/strict';
const actions=['skip','copy','lower','space','equals'];
function dense(rows){
 const result=[];
 for(const {otherwise,rules} of rows){
   const code=e=>{
     const target=rows.findIndex(s=>s.name===e.next);
     assert.ok(target>=0&&actions.includes(e.emit));
     return 8*target+actions.indexOf(e.emit);
   };
   const bytes=Array(128).fill(code(otherwise));
   for(const edge of rules)for(const c of edge.chars)bytes[c.charCodeAt(0)]=code(edge);
   result.push(...bytes);
 }
 return String.fromCharCode(...result);
}
export function spanCases(doc){
 const fn={kinds:'s',layouts:['pinned']},cases=[];
 const test=(states,expected=dense(states))=>cases.push([fn,{field:'source',states},expected]);
 const src=JSON.parse(doc.assets['/artifacts/prism-workspace-source.json'].bodyText);
 for(const key of ['release.script','release.markup'])JSON.stringify(src.runtime.services[key],(k,v)=>{
   if(k==='$filterSpan')test(v.states);
   return v;
 });
 assert.ok(cases.length>=2);
 for(const count of [1,2,7,16])test(Array.from({length:count},(_,i)=>({
   name:'s'+i,otherwise:{next:'s'+((i+1)%count),emit:actions[i%5]},
   rules:actions.map((emit,j)=>({next:'s'+((j+2*i)%count),emit,chars:'A'+String.fromCharCode((i*5+j)%127,126-j)}))
 })));
 const start={next:'s',emit:'copy'},row={name:'s',otherwise:start,rules:[]};
 test([{...row,rules:Array.from({length:24},(_,j)=>({...start,emit:actions[j%5],chars:'A'}))}]);
 for(const c of ['','\u0000','\t\n\r','A','0','~',String.fromCharCode(...Array.from({length:127},(_,j)=>j))])
   test([{...row,rules:[{...start,chars:c,emit:'equals'}]}]);
 for(const other of [{}, {...fn,kinds:'v'}, {kinds:'s'}])cases.push([other,{field:'source',states:[row]},'INVALID_SPAN_FILTER']);
 cases.push([fn,{field:'target',states:[row]},'INVALID_SPAN_FILTER']);
 test(null,'ARRAY_REQUIRED');
 test([],'INVALID_SPAN_STATES');
 test(Array(17).fill(row),'INVALID_SPAN_STATES');
 test([{...row,rules:null}],'ARRAY_REQUIRED');
 test([{...row,rules:Array(25).fill({...start,chars:'a'})}],'INVALID_SPAN_ROW');
 test([{...row,name:'constructor'}],'INVALID_SPAN_ROW');
 test([row,row],'DUPLICATE_SPAN_STATE');
 test([{...row,otherwise:{...start,next:'lost'}}],'UNKNOWN_SPAN_STATE');
 test([{...row,otherwise:{...start,emit:'pass'}}],'INVALID_SPAN_OUTPUT');
 test([{...row,otherwise:{next:'s'}}],'MISSING_TEXT');
 for(const [chars,error] of [[null,'MISSING_TEXT'],['\x7f','INVALID_ASCII_CLASS'],['Ø','INVALID_ASCII_CLASS'],['😀','INVALID_ASCII_CLASS']])
   test([{...row,rules:[{...start,chars}]}],error);
 return cases;
}
