// Review just the generic readers in the emitted page. Give them a different
// vocabulary and DOM layout from the console, then check each observable effect.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {chromium} from 'playwright';

const raw=readFileSync('build/browsing-paths.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),'a31e6353237ac27ccd84557dc5b9f09c432d57f215bb8ca8fd305901b01459e7');
const code=JSON.parse(raw).assets['/manager-app.js'].bodyText;
const {body}=parse(code,{ecmaVersion:'latest',sourceType:'module'});
const readers=['browseText','browseIs','browseStep','browseFirst','browseNode','browseView','browseStore'];
const names=[...readers,'journeyText','journeyIs','journeyView','graphValue','handoffRule','requireMatch','bindButtonData'];
const declarations=names.map(name=>{
 const found=body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===name);
 assert.equal(found.length,1,name);
 return code.slice(found[0].start,found[0].end);
});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const origin='https://reader.test/';
 const requests=[];
 await page.route('**/*',route=>{
   requests.push(route.request().url());
   return route.request().url()===origin?route.fulfill({contentType:'text/html',body:'<!doctype html>'}):route.abort();
 });
 await page.goto(origin);
 await page.addScriptTag({content:'const browse={};\n'+declarations.join('\n')});
 const results=await page.evaluate(()=>{
   const records=[];
   for(let i=0;i<64;i++){
     const label='<b>é '+i+'</b>',uri='item-'+i,name='field'+i,open=Boolean(i&1),shown=Boolean(i&2);
     const value={id:i,label,open,shown,uri:'wrong',nested:{value:i%4}};
     const slot='Select-{id} Inspect-{id} label {id} Read';
     Object.assign(browse,{
       texts:{[name]:['item ',{when:'present open',then:'{label}',else:'{id}'}]},
       rules:{[name]:['present open','!present shown']},
       steps:{[name]:['closed {id}','present open','present shown'],empty:['no rules']},
       stores:{[name]:'pref-'+i},patterns:'prefix-'+i+'-',
       views:{[name]:{nodes:[['section.box',['button|{label} | {uri}',{id:slot}],
         ['span|{id}',{when:'present shown'}]]],set:[[slot,'title','{uri}','present open']]}}
     });
     const attempt=key=>{try{browseStep(key,value);return true}catch(e){return e.message}};
     const [el]=browseView(name,uri,value);
     const button=el.querySelector('button');
     browseStore(name,{id:i});
     records.push([browseText(name,value),browseIs(name,value),attempt(name),attempt('empty'),
       browseFirst(['absent','nested.value','label'],value),browseFirst(['absent'],value,'other'),
       el.className,el.children.length,button.type,button.textContent,button.children.length,
       button.getAttribute('title'),['opm','uml','prism','pattern','mcp','journey','role'].map(key=>button.getAttribute('data-uor-'+key)),el.querySelector('span')?.textContent??null,
       localStorage.getItem('pref-'+i)]);
   }
   const original=Storage.prototype.setItem;
   try{
     Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')};
     browseStore('field63',{id:'dropped'});
   }finally{Storage.prototype.setItem=original}
   return {records,count:localStorage.length,last:localStorage.getItem('pref-63')};
 });
 assert.deepEqual(requests,[origin]);
 assert.equal(results.count,64);
 assert.equal(results.last,'{"id":63}');
 assert.equal(results.records.length,64);
 for(const [i,record] of results.records.entries()){
   const label='<b>é '+i+'</b>',uri='item-'+i,open=i%2===1,shown=i%4>=2;
   assert.deepEqual(record,['item '+(open?label:i),open&&!shown,open&&shown?true:'closed '+i,'no rules',
     i%4||label,'other','box',shown?2:1,'button',label+' | '+uri,0,open?uri:null,
     ['Select-'+i,'Inspect-'+i,uri,'prefix-'+i+'-label',String(i),'Read','anonymous'],shown?String(i):null,
     JSON.stringify({id:i})]);
 }
 console.log('64 rendering, rule, binding and persistence cases passed, including denied storage.');
}finally{await browser.close()}
