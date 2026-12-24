// Execute only the reviewed readers in the actual emitted controller.
// All requests and selectors below are synthetic inputs chosen by the reviewer.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {matchProbeHelpers} from '../verifier/browser-probes.mjs';

const raw=readFileSync('build/browser-probes.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),'b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708');
const text=JSON.parse(raw).assets['/manager-app.js'].bodyText;
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
matchProbeHelpers(tree,text);
const block=tree.body.slice(tree.body.findIndex(n=>n.id?.name==='probePick'),tree.body.findIndex(n=>n.id?.name==='intentFaults'));
assert.equal(block.length,8);
const code=block.map(n=>text.slice(n.start,n.end)).join('\n');
const calls=[],record={payload:{answer:41,other:42}};
let fault=false;
const probes={requests:{read:{method:'GET'},post:{method:'POST',headers:{version:'test'}}},
 ports:{read:['read','/fixture','payload']},run:{failed:'bad'}};
const context={probes,
 fetch:async(path,init)=>{
   calls.push([path,structuredClone(init)]);
   if(fault)throw Error('offline');
   if(init.headers)init.headers.version='changed';
   return {status:201,ok:true,json:async()=>record,text:async()=>JSON.stringify(record)};
 },
 gql:async(query,vars)=>{calls.push([query,vars]);return record},
 requireMatch(ok,why){if(!ok)throw Error(why)},
 canonJsonStr:canonical,
 journeyText:(s,{names})=>s+' '+names
};
const api=Function(...Object.keys(context),code+'\nreturn {probePick,probeGraph,probeFetch,probePort,browserSamples,probeProject,evaluateBrowserProbe}')(...Object.values(context));
const {probePick,probeGraph,probeFetch,probePort,browserSamples,probeProject,evaluateBrowserProbe}=api;
assert.equal(probePick(record,'payload.answer'),41);
assert.equal(probePick(record,'missing.answer'),undefined);
assert.equal(probePick(record,''),record);
assert.equal(await probeGraph('query',{n:3},'payload'),record.payload);
assert.equal(await probeGraph('query',{},'missing'),undefined);
await probeFetch('post','/test',{x:1});
await probeFetch('read','/get');
assert.deepEqual(calls.splice(0),[['query',{n:3}],['query',{}],
 ['/test',{method:'POST',headers:{version:'test'},body:'{"x":1}'}],['/get',{method:'GET'}]]);
assert.equal(probes.requests.post.headers.version,'test');
assert.ok(!Object.hasOwn(probes.requests.post,'body'));
const steps=[[['one','read','/first','payload.answer'],['two','status','read','/second']],
 ['*','graph','last',{},'payload']];
assert.deepEqual(await probePort(steps,{}),{one:41,two:201,answer:41,other:42});
assert.deepEqual(calls.map(c=>c[0]),['/first','/second','last']);
await assert.rejects(probePort(['constructor'],{}),/Unknown measurement source/);
const samples=browserSamples({browserMeasurements:{
 ok:['read',{n:'answer',match:['eq','other',42]}],bad:['toString',{}]}},{});
assert.equal(Object.getPrototypeOf(samples),null);
assert.deepEqual({...await samples.ok()},{n:41,match:true});
await assert.rejects(samples.bad(),/Unknown measurement source/);
fault=true;
await assert.rejects(samples.ok(),/offline/);
const data={a:true,b:true,list:[{a:true},{a:false}],hash:'blake3:'+'a'.repeat(64),v:{b:1,a:2}};
for(const [expr,result] of [
 ['list.0.a',true],['constructor',undefined],['missing.a',undefined],
 [['same','a','b'],true],[['same','missing','missing'],false],[['eq','a',1],false],
 [['text','hash'],true],[['text','a'],false],[['list','list'],true],[['list','v'],false],
 [['bool','missing'],false],[['not','missing'],true],[['string','missing'],''],
 [['canonical','v'],'{"a":2,"b":1}'],[['digest','hash'],true],[['digest','v'],false],
 [['includes','hash','ke3'],true],[['and','a','b'],true],[['and','missing',['bad']],false],
 [['every','list','a'],false],[['some','list','a'],true],[['count','list','a'],1]
])assert.equal(probeProject(data,expr),result);
for(const expr of [null,['unknown','a',true],['text','a',true],['and','a'],['count','v','a']])
 assert.throws(()=>probeProject(data,expr));
const check=(checks,values={n:2},element=()=>false)=>evaluateBrowserProbe({id:'test',probe:{checks,description:['n=',{measure:'n'}]}},values,element);
assert.equal(check([['n','minimum',2],['element.x','equals',true]],{n:2},id=>id==='x').detail,'n=2');
for(const test of [['n','equals','2'],['n','minimum',3],['n','minimum',1.5],['n','unexpected',2]]){
 const result=check([test]);
 assert.equal(result.pass,false);
 assert.deepEqual(result.evidence.rejected,['n']);
}
for(const tests of [[],null,[['n']], [['constructor','equals',true]],[['x','equals',false]]])
 assert.throws(()=>check(tests));
console.log('Checked measurement inputs, projection, port order, failure propagation and strict conditions');
