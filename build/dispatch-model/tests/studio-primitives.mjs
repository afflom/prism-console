// Exercise the shipped JSON helpers separately from operation selection and SCM.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {readFileSync,writeFileSync} from 'node:fs';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const path='/manager-app.js';
const images=[];
for(const [image,pin] of [['compact-browser','5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d'],
 ['studio-paths','f26824e38bf3c93f53a46a09d0e4d5bba84c75a46aed207e62400cfe3c129fa7'],
 ['short-scopes','317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584']]){
 const raw=readFileSync('build/'+image+'.json');
 assert.equal(sha(raw),pin);
 const bundle=JSON.parse(raw),text=bundle.assets[path].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const owners=tree.body.filter(node=>node.id?.name==='renderStudioFields');
 assert.equal(owners.length,1);
 const [owner]=owners;
 const begin=text.indexOf('const parseTypedValue=',owner.start);
 const end=text.indexOf('for(const key of Object.keys(c))',begin);
 assert.ok(begin>=owner.start&&end>begin&&end<owner.end);
 const fragment=text.slice(begin,end);
 const guarded=image==='studio-paths';
 assert.equal(sha(fragment),guarded?'1f45cff6d1ee0544d0bc764b1330d9fdcb509f6ad57c87aa40418db6f0e9cb99':'db70f8fb68027e040af12f256d9ac657534335c3762d7f52672473d920e172ea');
 const review=runtimeReview(bundle),row=review.callbacks.modules.find(m=>m.path===path).rows.find(r=>r.entry==='loadPlatformData');
 const offsets=[0];
 for(let i=0;i<text.length;i++)if(text[i]==='\n')offsets.push(i+1);
 const sites=row.callbacks.flatMap(c=>{
   const offset=offsets[c.line-1]+c.column;
   if(offset<begin||offset>=end)return [];
   const source=Buffer.from(text.slice(offset)).subarray(0,c.bytes).toString();
   assert.equal(sha(source),c.sha256);
   assert.equal(c.kind,'library');
   if(!guarded)assert.deepEqual(c.reviewed,{owner:'renderStudioFields',category:'generic-json'});
   assert.ok(offset+source.length<=end);
   return [{name:c.name,sha256:c.sha256,source}];
 });
 assert.deepEqual(sites.map(c=>c.name),['parseTypedValue','kind','sameTypes','(anonymous)','visit']);
 const d=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).configuration.studio.fields;
 function helpers(fields){
   return runInNewContext(fragment+';({parseTypedValue,walk(value){visit(value,[]);return JSON.stringify(f)}})',
     {d:fields},{timeout:1000,contextCodeGeneration:{strings:false,wasm:false}});
 }
 const {parseTypedValue:convert,walk}=helpers(d);
 const good=[['true',false,true],['false',true,false],['-2.5e2',0,-250],['0',1,0],
   ['',null,null],['null',null,null],['false','', 'false'],['π','', 'π'],
   ['{"a":[2,true],"b":null}',{a:[1,false]},{a:[2,true],b:null}],
   ['[{"a":1}]',[],[{a:1}]]];
 for(const [text,initial,value] of good)assert.equal(JSON.stringify(convert(text,initial)),JSON.stringify(value));
 const bad=[['1',true],['True',false],['null',false],[' ',null],['"null"',null],
   ...[' 1','1\n','Infinity','1e999','NaN','01','0x10','+1','false','"1"','[]','null'].map(text=>[text,0]),
   ['{}',[]],['[]',{}],['{"x":true}',{x:1}],['[{"a":["1"]}]',[{a:[1]}]],['{',{}]];
 if(guarded)bad.push(['{"count":1e999}',{}],['[{"a":[-1e999]}]',[]]);
 for(const [text,initial] of bad)assert.throws(()=>convert(text,initial));
 assert.deepEqual(d.blockedNames,['__proto__','constructor','prototype']);
 const input=JSON.parse('{"ok":[0,false,null,{},[]],"__proto__":1,"nested":{"constructor":1,"prototype":2,"text":"yes"}}');
 assert.deepEqual(JSON.parse(walk(input)),[[['ok',0],0],[['ok',1],false],[['ok',2],null],[['ok',3],{}],[['ok',4],[]],[['nested','text'],'yes']]);
 const stricter=helpers({...d,blockedNames:[...d.blockedNames,'text']});
 assert.deepEqual(JSON.parse(stricter.walk(input)),JSON.parse(helpers(d).walk(input)).slice(0,-1));
 if(images.length)assert.deepEqual(sites.slice(guarded?1:0),images[0].sites.slice(guarded?1:0));
 images.push({image,sha256:pin,controller:sha(text),entry:row.entry,owner:owner.id.name,
   accepted:good.length,refused:bad.length,sites});
}
writeFileSync('build/studio-primitives.json',JSON.stringify(images,null,2)+'\n');
