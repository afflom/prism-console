import {sharedEditorImage} from '../verifier/proposal-decisions.mjs';
const sharedEditor=process.argv[2]==='--shared-editor';
import {proposalEditorImage} from '../verifier/editor-choices.mjs';
const integrated=process.argv.includes('--proposal-editor');
// Run the emitted editor adapters in Chromium. Stub the boundary ports only.
// No browser storage, remote service, signing credentials or live key.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {chromium} from 'playwright';
import {editorChoicesImage} from '../verifier/editor-choices.mjs';

const raw=readFileSync(sharedEditor?'build/shared-editor.json':integrated?'build/proposal-editor.json':'build/editor-choices.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),sharedEditor?sharedEditorImage:integrated?proposalEditorImage:editorChoicesImage);
const page=JSON.parse(raw).assets['/manager-app.js'].bodyText;
const tree=parse(page,{sourceType:'module',ecmaVersion:'latest'});
const names=['graphValue','deskPut','compileLiveBundlesInPrism','deskValue','deskAct'];
const code=names.map(name=>{
 const nodes=tree.body.filter(n=>n.id?.name===name);
 assert.equal(nodes.length,1,name);
 return page.slice(nodes[0].start,nodes[0].end);
}).join('\n');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const tab=await browser.newPage({offline:true});
 await tab.addScriptTag({content:code});
 const result=await tab.evaluate(async()=>{
  const calls=[];
  globalThis.deskRun=(...args)=>{calls.push(args);return 'compiled'};
  const compiled=await compileLiveBundlesInPrism();
  const rows=[{id:3,tag:'x'},{id:1,tag:'y'},{id:3,tag:'z'}];
  const facts={rows,picks:[{id:3,tag:'y'}],row:'untouched'};
  const pick=key=>deskValue(['matching','rows','picks',"'row."+key],facts).map(x=>x.tag);
  const matches=[pick('id'),pick('tag')];
  facts.picks=[];
  matches.push(pick('id'));
  globalThis.proposalHead=()=>({revision:1});
  globalThis.signPaeB64=value=>{calls.push(['sign',value,facts.proof]);return 'recorded'};
  const plan=facts.desk={flows:{},callbacks:{current:'selection'},writes:[]};
  facts.selection='initial';
  globalThis.proposalReview=()=>({authorize:async(a,b,head,read,sign)=>{
   calls.push([a,b,head(),read()]);
   await Promise.resolve();
   facts.selection='changed';
   calls.push([read()]);
   return sign('wire','confirmed');
  }});
  const run=target=>deskAct('authorize',['prepared','review','current',target],facts);
  const ok=await run('proof');
  const errors=[];
  try{await run('state.sessionId')}catch(e){errors.push(e.message)}
  globalThis.proposalReview=()=>({authorize:async()=>{throw Error('stale')}});
  try{await run('proof')}catch(e){errors.push(e.message)}
  return {compiled,matches,row:facts.row,ok,calls,errors};
 });
 assert.deepEqual(result,{compiled:'compiled',matches:[['x','z'],['y'],[]],row:'untouched',ok:'recorded',
  calls:[['compile',{}],['prepared','review',{revision:1},'initial'],['changed'],['sign','wire','confirmed'],
   ['prepared','review',{revision:1},'changed'],['changed']],
  errors:['Editor flow writes state.sessionId','stale']});
 console.log('Chromium matched compile forwarding, selection keys, refreshed selection, proof before sign and both refusals');
}finally{await browser.close()}
