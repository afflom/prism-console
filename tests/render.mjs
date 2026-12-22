import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {boot} from './runtime.mjs';
import {readZip} from './formats.mjs';
const js='text/javascript; charset=utf-8',html='text/html; charset=utf-8',svg='image/svg+xml';
const formats=['image/png','audio/wave','audio/midi','application/zip',svg,html,'manifest','text/plain','text/spdx',
 'text/markdown',js,'application/manifest+json','application/activity+json','application/ld+json','application/wasm',
 'application/uor-holo+json','application/vnd.uor.holo+json','bogus','text/css','application/json','*/*',''];
export function renderCases({functions,contracts,baseline,bundle}){
 const apps=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).builtInPrisms;
 const checks={};
 const sample=(id,args,verify)=>{
   assert.ok(id>=0);
   (contracts[id]??=[]).push(args);
   (checks[id]??=[]).push(verify);
 };
 const graphic=functions.findIndex(f=>f.service==='media.graphic');
 const description=functions.findIndex(f=>f.service==='media.description');
 for(const app of [...apps,{}])for(const type of formats){
   const args=[app,type],old=baseline(281,args).value;
   sample(281,args,value=>assert.deepEqual(value,type===js?{...old,conforms:true}:old));
   if([html,svg].includes(type))sample(graphic,args,body=>assert.equal(body,old.bodyText));
   if([js,'application/ld+json','application/manifest+json','application/activity+json','application/uor-holo+json','text/spdx'].includes(type))
     sample(description,args,body=>assert.equal(body,old.bodyText));
 }
 const bytes=n=>new Uint8Array(n).map((_,i)=>(i*7)%255);
 const music=bytes(58),wave=bytes(300),picture=bytes(268);
 for(const text of ['<svg/>','雪'.repeat(1300)]){
   const args=[music,wave,text,picture],old=baseline(317,args).value;
   sample(317,args,value=>assert.deepEqual(value,old));
 }
 for(const n of [4097,32768,98304,98305]){
   const text='S'.repeat(n);
   sample(317,[music,wave,text,picture],value=>{
     if(n>98304)return assert.equal(value,null);
     readZip(Buffer.from(value),{'audio/midi':Buffer.from(music),'audio/wave':Buffer.from(wave),'image/png':Buffer.from(picture),[svg]:Buffer.from(text)});
   });
 }
 return checks;
}
export async function exerciseRenderer({host,decoded,source,caller}){
 const ui=source.models['/artifacts/console-ui-model.json'];
 const app=ui.builtInPrisms.find(a=>a.prism==='prism-compiler');
 const replies=[];
 for(const call of [caller,await boot(host,decoded.wasmBytes,decoded.assets,true)]){
   const render=async(prismModel,accept)=>(await call({prismModel,accept},'prism_render_media')).structuredContent;
   const records=[];
   for(const model of [...ui.builtInPrisms,{...app,prism:'Prism "quoted"\nlabel'},{...app,uri:'uor://prism/prisms/sw'}]){
     const r=await render(model,js);
     assert.ok(r.conforms);assert.equal(r.status,200);
     const tree=parse(r.bodyText,{ecmaVersion:'latest',sourceType:'module'});
     if(model.uri.endsWith('/sw')){
       assert.equal(tree.body.length,2);
       const list=tree.body[0].declarations[0],listener=tree.body[1].expression;
       assert.equal(list.id.name,'DYNAMIC_PREFIXES');
       assert.deepEqual(list.init.elements.map(x=>x.value),[...new Set([...ui.serviceWorker.networkOnly,'/media/'])]);
       assert.equal(listener.callee.object.name,'self');assert.equal(listener.callee.property.name,'addEventListener');assert.equal(listener.arguments[0].value,'fetch');
     }else{
       assert.equal(tree.body.length,1);assert.equal(tree.body[0].type,'ExportNamedDeclaration');
       const declaration=tree.body[0].declaration;
       assert.equal(declaration.kind,'const');assert.equal(declaration.declarations.length,1);
       const [entry]=declaration.declarations;
       assert.equal(entry.id.name,'PRISM_MODULE');assert.equal(entry.init.type,'ObjectExpression');
       assert.equal(entry.init.properties.length,3);
       assert.deepEqual(Object.fromEntries(entry.init.properties.map(prop=>{
         assert.equal(prop.value.type,'Literal');assert.equal(prop.computed,false);
         return [prop.key.name,prop.value.value];
       })),{uri:model.uri,prism:model.prism,modelKappa:r.modelKappa});
     }
     records.push(r);
   }
   const large={...app,title:'Δ'.repeat(3000)},files={};
   for(const accept of ['audio/midi','audio/wave',svg,'image/png','application/zip']){
     const r=await render(large,accept);
     assert.equal(r.rendered,true);
     files[accept]=r.isBinary?Buffer.from(r.bodyBase64,'base64'):Buffer.from(r.bodyText);
     records.push(r.emissionReceipt);
   }
   assert.ok(files[svg].length>4096);readZip(files['application/zip'],files);
   for(const [title,accept] of [['Δ'.repeat(25500),'application/zip']]){
     const r=await render({...app,title},accept);
     assert.equal(r.status,422);assert.equal(r.code,'MEDIA_OUTPUT_UNAVAILABLE');assert.equal(r.bodyBase64,undefined);
   }
   const style=await render({...app,facets:{...app.facets,aesthetics:{lightCanvas:'oklch(0.5 0.12 32)',darkCanvas:'oklch(0 0 0); --bad: 1'}}},'text/css');
   assert.match(style.bodyText,/oklch\(0.5 0.12 32\)/);assert.ok(!style.bodyText.includes('--bad'));
   replies.push(records);
 }
 assert.deepEqual(...replies);
 console.log('Checked 220 media responses against the archive. Both engines emitted ten data modules, one network listener and a complete large SVG in a checked ZIP.');
}
