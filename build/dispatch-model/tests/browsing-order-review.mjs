// Independent behavior checks for five host helpers in the two ordered
// browsers. The changes below live in memory and have no release authority.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {orderDigests,orderHelpers} from '../verifier/browsing.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const names=['browseFlow','browseRecord','browseSource','browseMake','renderValNode'];
const assets=[
 ['browsing-order','aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4'],
 ['latest-order','0f1db844525f7511227ec4126d2afcd63ac8ea41847ed6488da2811d78318b90']
];
for(const [stem,pin] of assets){
 const raw=readFileSync('build/'+stem+'.json');
 assert.equal(sha(raw),pin);
 const {assets}=JSON.parse(raw),text=assets['/manager-app.js'].bodyText;
 const model=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.browsing;
 const {body}=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 function emitted(name){
   const found=body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===name);
   assert.equal(found.length,1,name);
   const [{start,end}]=found,code=text.slice(start,end);
   if(orderHelpers.includes(name))assert.equal(sha(code),orderDigests[name],name);
   return code;
 }
 const node=(tag,style,textContent)=>({tag,style,textContent,children:[],append(...xs){this.children.push(...xs)}});
 const helpers=[...names,'graphValue','journeyText','browseFirst','browseText'].map(emitted).join('\n');
 const {browseFlow,browseRecord,browseSource,browseMake,renderValNode}=
   Function('browse','mkEl','mkUorBtn',helpers+'\nreturn {'+names.join(',')+'}')(model,node,(uri,label)=>({uri,label}));

 // A pending port holds later work. Neither kind of failure may run the commit.
 const log=[],gate=Promise.withResolvers();
 const steps={first:()=>{log.push(1)},hold:()=>gate.promise,commit:()=>{log.push(2)}};
 const run=browseFlow(['first','hold','commit'],steps);
 assert.deepEqual(log,[1]);
 gate.resolve();await run;
 browseFlow(['commit','first'],steps);
 assert.deepEqual(log,[1,2,2,1]);
 const fail=()=>{throw Error('port refused')};
 assert.throws(()=>browseFlow(['fail','commit'],{...steps,fail}),/port refused/);
 await assert.rejects(browseFlow(['fail','commit'],{...steps,fail:async()=>fail()}),/port refused/);
 assert.deepEqual(log,[1,2,2,1]);

 // Preserve false ahead of the fallback value, and zero as an unmodified value.
 model.records.probe={print:{text:'<{row.name}>'},amount:{value:'row.n'},enabled:{flag:['missing','off','on']},
   first:{from:['empty','row.name']},fallback:{from:['missing'],other:'absent'},literal:{other:12}};
 const facts={row:{name:'alpha',n:0},empty:'',off:false,on:true};
 assert.deepEqual(browseRecord('probe',facts),{print:'<alpha>',amount:0,enabled:false,first:'alpha',fallback:'absent',literal:12});
 model.records.probe.enabled.flag.reverse();
 assert.equal(browseRecord('probe',facts).enabled,true);

 model.sources=[['same','u:test','exact'],['starts','u:','prefix'],['ends','.txt']];
 assert.equal(browseSource('u:test'),'exact');
 model.sources.reverse();
 assert.equal(browseSource('u:test'),'prefix');
 assert.equal(browseSource('a.txt'),'a.txt');
 assert.equal(browseSource('none'),null);

 // Replace vocabulary, field priority, link scheme, separator and display limits.
 model.scheme='x:';
 model.separator='|';
 model.value.parts.words='section.notes';
 model.value.label=['display','name'];
 model.value.address=['target'];
 model.texts.open='go';
 model.limits.list=1;
 model.limits.pairs=1;
 Object.assign(model.value.parts,{entry:'li.row',pairs:'dl',text:'code'});
 assert.equal(browseMake('text','a').tag,'code');
 const words=renderValNode('a|x:b');
 assert.equal(words.tag,'section');assert.equal(words.style,'notes');
 assert.equal(words.children[0].textContent,'a');
 assert.equal(words.children[1].uri,'x:b');
 const list=renderValNode([{display:'<b>text</b>',name:'other',target:'x:open'},'hidden','hidden']);
 assert.equal(list.children.length,2);
 const [row,more]=list.children;
 assert.equal(row.tag,'li');assert.equal(row.style,'row');
 assert.equal(row.textContent,'<b>text</b>');
 assert.deepEqual(row.children,[' ',{uri:'x:open',label:'go'}]);
 assert.ok(more.textContent);
 const pairs=renderValNode({key:'x:key',hidden:'hidden'});
 assert.equal(pairs.tag,'dl');assert.equal(pairs.children.length,1);
 assert.equal(pairs.children[0].children[1].uri,'x:key');
 assert.equal(renderValNode('uor://value').tag,'code');
 console.log(stem,'passed order, failure, record, address and display checks');
}
