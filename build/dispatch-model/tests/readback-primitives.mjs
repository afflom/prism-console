// Test only the generic operations. Stub the policy and all side effects.
// The real Testnet entry, routing and inventory guard are in journey-routing.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {helpers} from '../verifier/journey-readback.mjs';
import {readbackSiteOwners} from '../verifier/host-sites.mjs';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const ordered=process.argv.includes('--ordered-readback');
const raw=readFileSync(ordered?'build/ordered-readback.json':'build/journey-readback.json');
assert.equal(sha(raw),ordered
 ?'c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67'
 :'15a11c4a67960ac1aac53370b2c70d5e242188c40bab9ddb74c69fc7d39edde0');
const {assets}=JSON.parse(raw);
const {runtime}=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText);
const model=runtime.journeyReadback;
const script=assets['/manager-app.js'].bodyText;
const {body}=parse(script,{ecmaVersion:'latest',sourceType:'module'});
const extract=name=>{
 const nodes=body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===name);
 assert.equal(nodes.length,1);
 const code=script.slice(nodes[0].start,nodes[0].end);
 if(name!=='graphValue')assert.equal(sha(code),new Map(helpers).get(name));
 return code;
};
const calls=[],data=new Map();
const readback={shapes:{pattern:{prefix:'x',chars:'x',least:0}},fields:{pair:['x','y']},reasons:{ok:'detail'},
 texts:{detail:'arbitrary'},queries:{sample:['query','field']},requests:structuredClone(model.requests)};
const env={readback,
 readbackIs:(name,facts)=>name==='ok'&&(facts.row??facts).valid===true,
 requireMatch:(ok,why)=>{if(!ok)throw Error(why)},
 journeyText:(text,facts)=>text+facts.label,
 journeyIs:(text,facts)=>text===facts.fallback,
 sessionStorage:{getItem:key=>data.get(key)},
 gql:async(...args)=>{calls.push(args);return {field:args[1],other:0}},
 AbortSignal:{timeout:ms=>({ms})},
 fetch:async(...args)=>{calls.push(args);return 'response'}
};
const names=['readbackRule','readbackShape','readbackRow','readbackStep','readbackText','readbackPick','readbackSlot',
 'readbackAsk','readbackInit','readbackSend','readbackCall'];
assert.deepEqual(names,readbackSiteOwners);
const api=Function(...Object.keys(env),['graphValue',...names].map(extract).join('\n')+
 '\nreturn {'+names.join(',')+'}').apply(null,Object.values(env));
const {readbackRule:rule,readbackPick:pick,readbackStep:step}=api;
// A different alphabet, prefix and length constraint must work without
// changing either interpreter or the application model on disk.
readback.shapes.custom={prefix:'Ω.',first:'~',chars:'~1',least:2,most:3};
for(const [v,expected] of [['Ω.~1',true],['Ω.~~~',true],['Ω.1~',false],
 ['Ω.~',false],['Ω.~111',false],['Ω.~2',false],['X.~1',false]])
 assert.equal(rule({v},'like v custom'),expected);
for(const [op,yes,no] of [
 ['equal v n',1,'1'],['like v pattern','xx',1],['integer v',-3,1.5],
 ['whole v',0,-1],['whole v',Number.MAX_SAFE_INTEGER,2**53],['over v n',2,1],
 ['least v n',1,0],['size v 1',[0],[]],['list v',[],{}],
 ['own v key',{key:null},Object.create({key:true})],['among v list',1,'1'],
 ['match v pair other',{x:1,y:2,z:3},{x:1,y:0}],['any v ok',[{valid:true}],[]],
 ['each v ok',[{valid:true}],[{valid:false}]],['one v ok',[{valid:true},{valid:false}],[{valid:true},{valid:true}]]
]){
 for(const [v,expected] of [[yes,true],[no,false]])
   assert.equal(rule({v,n:1,list:[1],other:{x:1,y:2}},op),expected,op);
}
assert.equal(rule({valid:true},'also ok'),true);
assert.equal(rule({fallback:'custom v'},'custom v'),true);
assert.equal(rule({fallback:'other'},'custom v'),false);
assert.equal(api.readbackRow('ok',{row:{valid:true}})({valid:false}),false);
step('ok',{valid:true});
assert.throws(()=>step('ok',{valid:false,label:' reason'}),/arbitrary reason/);
assert.deepEqual(pick({n:'a.b',zero:0,missing:'missing.value'},{a:{b:false}}),{n:false,zero:0,missing:undefined});
assert.equal(api.readbackSlot('key'),null);
data.set('key','{"x":1}');
assert.deepEqual(api.readbackSlot('key'),{x:1});
data.set('key','{');
assert.throws(()=>api.readbackSlot('key'),SyntaxError);
assert.equal(await api.readbackAsk('sample',42),42);
assert.equal(await api.readbackAsk('sample',0,{requireAuth:false}),0);
assert.deepEqual(calls.splice(0),[['query',42,{requireAuth:true}],['query',0,{requireAuth:false}]]);
assert.deepEqual(api.readbackInit('open'),{...model.requests.open,signal:{ms:model.requests.timeoutMs}});
for(const [jsonrpc,method,timeoutMs] of [['2.0','tools/call',10000],['other','method',250]]){
 readback.requests.call=[jsonrpc,method];readback.requests.timeoutMs=timeoutMs;
 const packet=api.readbackCall(2,'name',{x:'Δ'});
 assert.deepEqual(packet,{jsonrpc,id:2,method,params:{name:'name',arguments:{x:'Δ'}}});
 assert.equal(await api.readbackSend('/sample',packet),'response');
 assert.deepEqual(calls.splice(0),[['/sample',{...model.requests.post,signal:{ms:timeoutMs},body:JSON.stringify(packet)}]]);
}
console.log('Eleven emitted reader helpers and four inner callbacks checked');
