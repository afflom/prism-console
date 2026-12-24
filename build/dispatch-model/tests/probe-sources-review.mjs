// Exercise the emitted measurement adapters with a real DOM. Stub
// transport, temporary storage and data. No trial, compile or navigation.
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
const variants=[
 ['shared-browser','51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb'],
 ['issuer-pages','61f5683c7290e5af58f4be12f48349d27bf629a158e266df8c5ca254473c1fec'],
 ['issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536'],
 ['browsing-order','aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4'],
 ['latest-navigation','7e3d14de5b98caa6b5a0ef841c596f64a3b1b36d697355d25f33d44d6a2993b0'],
 ['latest-order','0f1db844525f7511227ec4126d2afcd63ac8ea41847ed6488da2811d78318b90'],
 ['journey-readback','15a11c4a67960ac1aac53370b2c70d5e242188c40bab9ddb74c69fc7d39edde0'],
 ['ordered-readback','c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67'],
 ['drawer-collection','207ce1816ffd020e7525606e9cde2b71f9ef29321e1c957c5b888336d940a69d'],
 ['recovery-page','f78d6e9fb7e77d43624a8252b45fbc95604b0452eef383f8a0f5983b03ba0e9e'],
];
const extra=process.argv.slice(2);
for(const flag of extra){
 const row=variants.find(([name])=>flag==='--'+name);
 assert.ok(row,'Unknown image '+flag);
 assert.ok(source(...row)===code,'Changed measurement sources on '+flag);
}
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
   const operations=[],storage=new Map([['unrelated','keep']]);
   let next=0,mode;
   const localStorage={
     setItem(key,value){
       operations.push(['write',key,value]);
       if(mode==='quota')throw Error(mode);
       storage.set(key,value);
     },
     getItem(key){
       operations.push(['read',key]);
       if(mode==='denied')throw Error(mode);
       return mode==='different'?'other':storage.get(key);
     },
     removeItem(key){operations.push(['remove',key]);storage.delete(key)}
   };
   const env={localStorage,crypto:{randomUUID:()=>String(++next)},fetch,el:id=>document.getElementById(id),config:{field:0},state:{field:false},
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
   document.body.innerHTML='<p>firstAlpha secondBeta first alpha</p>';
   const written=run('written',['first','second'],['Alpha','Beta','alpha','Gamma','Alpha']);
   const saved=[];
   for(mode of ['ok','different','quota','denied']){
     try{saved.push(run('stored','sample.',{label:'Δ',value:false}))}
     catch(error){saved.push(error.message)}
   }
   return {calls,failures,measured,written,saved,operations,remaining:[...storage]};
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
 assert.deepEqual(result.written,[true,true,false,false,true].map(found=>({found})));
 assert.deepEqual(result.saved,[true,false,'quota','denied']);
 assert.deepEqual(result.remaining,[['unrelated','keep']]);
 assert.deepEqual(result.operations,[1,2,3,4].flatMap(i=>{
   const key='sample.'+i;
   return [['write',key,'{"label":"Δ","value":false}'],...i===3?[]:[['read',key]],['remove',key]];
 }));
 assert.deepEqual(errors,[]);
 assert.deepEqual(requests,[]);
 console.log('Measured 17 sources on identical emitted code across',3+extra.length,'images with no network requests');
}finally{await browser.close()}
