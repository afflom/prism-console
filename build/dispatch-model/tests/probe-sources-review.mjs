// Exercise the emitted measurement adapters with a real DOM. Stub only
// transport and data. Do not invoke trial, compile, storage or navigation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {chromium} from 'playwright';
import {matchProbeHelpers} from '../verifier/browser-probes.mjs';

function source(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const text=JSON.parse(raw).assets['/manager-app.js'].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 matchProbeHelpers(tree,text);
 const first=tree.body.find(n=>n.id?.name==='probePick');
 const last=tree.body.find(n=>n.declarations?.[0].id.name==='probeSources');
 assert.ok(first.end<last.start);
 return text.slice(first.start,last.end);
}
const code=source('browser-probes','b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708');
assert.ok(source('combined-account-views','5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8')===code);
assert.ok(source('account-transport','d9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d')===code);
if(process.argv[2]==='--issuer-transport')assert.ok(source('issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536')===code);
if(process.argv[2]==='--journey-readback')assert.ok(source('journey-readback','467eb63f6efb15108fbc29ee56cec61a63b753072c8f6be0e7482df4755e218a')===code);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const requests=[],errors=[];
 page.on('request',r=>requests.push(r.url()));
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.abort());
 await page.setContent('<style>:root{--custom:  green }</style><div id="items" data-kind="one"><i title="A"></i><i title="B"></i></div><i></i>');
 const result=await page.evaluate(async code=>{
   const calls=[],data={result:{n:17},ignored:42};
   const fetch=async(url,init)=>{
     calls.push([url,init.method,init.body??null]);
     if(url==='/failed')throw Error('offline');
     if(url==='/bad')return new Response('invalid');
     if(url==='/denied')return new Response('private',{status:403});
     return Response.json(data,{status:201});
   };
   const env={fetch,el:id=>document.getElementById(id),config:{field:0},state:{field:false},
     probes:{requests:{read:{method:'GET'},post:{method:'POST'}}},
     gql:async(q,v)=>{calls.push([q,v]);return data}};
   const sources=Function(...Object.keys(env),code+';return probeSources;')(...Object.values(env));
   const run=(name,...args)=>sources[name]({model:{field:'measured'}},...args);
   const failures=[];
   for(const url of ['/failed','/bad']){
     try{await run('read',url,'result.n')}catch(e){failures.push(e.name)}
   }
   const measured=[
     await run('graph','sample',{limit:2},'result'),await run('read','/one','result.n'),
     await run('status','read','/denied'),await run('answer','/two',{x:5},'result.n'),
     await run('reply','/three',{},['result']),await run('reply','/denied',{},['result']),
     ...['state','setting','model'].map(name=>run(name,'field')),
     run('style',{color:'--custom',unset:'--none'}),run('offers','Array'),run('offers','absentXYZ'),
     run('worker')===Boolean(navigator.serviceWorker),
     run('attribute','items','data-kind'),run('present','items','i'),run('present','absent','i'),
     run('count','items','i'),run('count','absent','i')===undefined,
     run('each','i',{label:'title'})
   ];
   return {calls,failures,measured};
 },code);
 assert.deepEqual(result.failures,['Error','SyntaxError']);
 assert.deepEqual(result.calls,[
   ['/failed','GET',null],['/bad','GET',null],['sample',{limit:2}],['/one','GET',null],
   ['/denied','GET',null],['/two','POST','{"x":5}'],['/three','POST','{}'],['/denied','POST','{}']
 ]);
 assert.deepEqual(result.measured,[
   {n:17},17,403,17,{ok:true,body:'{"result":{"n":17},"ignored":42}',result:{n:17}},
   {ok:false,body:'private',result:undefined},false,0,'measured',{color:'green',unset:''},
   true,false,true,'one',true,false,2,true,[{label:'A'},{label:'B'},{label:null}]
 ]);
 assert.deepEqual(errors,[]);
 assert.deepEqual(requests,[]);
 console.log('Measured 15 sources on identical emitted code across',process.argv[2]?4:3,'images with no network requests');
}finally{await browser.close()}
