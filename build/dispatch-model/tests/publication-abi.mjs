// Export the two internal functions without changing either body. Compare
// actual records, asset bytes, rendered text and exact errors across engines.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {loadHost,sourcePath} from './runtime.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const cases=[],path='/catalog/uor-foundation.json';
const media=(patch,expected=null)=>{
 const object={'@type':'AudioObject',transcript:'Reading',recording:{path:'/media/Ab-19.mp3',bodyBase64:'AQID',encodingFormat:'audio/mpeg'}};
 const topic={'@type':'PrismApp',embeds:[object,{'@type':'PrismApp'}]};
 const feed={items:[topic]},assets={};
 patch(object.recording,object,topic,feed,assets);
 cases.push({args:[{[path]:feed},assets,'9.0.0'],expected});
};
media(()=>{});media((r,o,t,f)=>f.items=[]);media((r,o,t)=>delete t.embeds);
media((r,o,t,f)=>delete f.items,'ARRAY_REQUIRED');
media((r,o,t)=>t.embeds.push(structuredClone(o)),'INVALID_MEDIA_TARGET');
media((r,o,t,f,a)=>a[r.path]={},'INVALID_MEDIA_TARGET');
media(r=>delete r.path,'MISSING_TEXT');media(r=>r.path=1,'MISSING_TEXT');
for(const p of ['/media/7.mp3','/media/-.mp3','/media/'+'a'.repeat(117)+'.mp3'])media(r=>r.path=p);
for(const p of ['/media/.mp3','/media/a.b.mp3','/media/x.mp3.exe','/Media/x.mp3','/media/x.MP3','/media/../x.mp3','/media/a_b.mp3','/media/A%2Fb.mp3','/media/é.mp3','/media/𝒂.mp3','/media/a\0.mp3','/media/'+'a'.repeat(118)+'.mp3'])media(r=>r.path=p,'INVALID_MEDIA_TARGET');
media(r=>r.encodingFormat='text/plain','INVALID_MEDIA_TARGET');media((r,o)=>delete o.transcript,'INVALID_MEDIA_TARGET');
media((r,o)=>o['@type']='VideoObject','INVALID_MEDIA_TARGET');
for(const v of ['','?','AQ','AQI','A QID','AQID=','AB==','===='])media(r=>r.bodyBase64=v,'INVALID_MEDIA_ENCODING');
for(const v of ['YQ==','YWI=','/+/+'])media(r=>r.bodyBase64=v);
const orig=JSON.parse(readFileSync('build/publication.json'));
const model=JSON.parse(orig.assets[sourcePath].bodyText),lib=JSON.parse(orig.assets['/artifacts/prism-runtime-library.json'].bodyText);
const ui=model.models['/artifacts/console-ui-model.json'];
const fields={title:'A new title',ui:'blake3:test',source:'blake3:test',runtime:model.runtime};
const render=(role,doc=ui,extra={},expected=null)=>cases.push({render:true,args:[{role,...extra},fields,doc,lib],expected});
render('resource',ui,{value:'hello'});render('manifest',{manifest:{id:'abc',name:'old'}});render('abi');render('not-a-role',ui,{},'UNKNOWN_PROJECTION');
render('stylesheet',{stylesheet:[],designTokens:{color:{}}});render('document',{document:[]});
render('document',{document:[{}]}, {},'MISSING_ELEMENT');render('stylesheet',{stylesheet:[{}],designTokens:{color:{}}},{},'BAD_STYLE');
render('controller');render('edgeHost');render('cache');
const baseline=[];
for(const artifact of ['publication','publication-child']){
 const b=JSON.parse(readFileSync('build/'+artifact+'.json'));
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const wat=op('print',Buffer.from(b.wasmBase64,'base64')).toString();
 const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "media" (func 599)) (export "render" (func 600)))');
 for(const portable of [false,true]){
   const env=host.createHostEnv();
   const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
   const {media,render,memory}=instance.exports;
   const view=new DataView(memory.buffer),word=n=>view.getUint32(n,true),out=875000;
   for(const [idx,row] of cases.entries()){
     const args=row.render?[row.args[0],row.args[1],structuredClone(row.args[2]),row.args[3]]:structuredClone(row.args);
     const name=artifact+' '+(portable?'portable':'native')+' case '+idx;
     view.setUint32(out,0xffffffff,true);
     (row.render?render:media)(out,...args.map(x=>env.alloc(x)));
     const fault=word(out)?Buffer.from(memory.buffer,word(out),word(out+4)).toString():null;
     assert.equal(fault,row.expected,name);
     const observed=fault||hash(row.render?env.get(word(out+4)):args);
     if(idx===baseline.length)baseline.push(observed);
     else assert.equal(observed,baseline[idx],name);
   }
   console.log(artifact,portable?'portable':'native',cases.length,'publication observations');
 }
}
