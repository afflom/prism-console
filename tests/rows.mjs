import {parse} from 'acorn';
import {boot,sourcePath} from './runtime.mjs';
import assert from 'node:assert/strict';
import {verifyRows} from '../verifier/rows.mjs';

export async function checkRows(bundle,host,src){
 const asset=name=>JSON.parse(bundle.assets[name].bodyText),uiPath='/artifacts/console-ui-model.json';
 const ui=asset(uiPath),libPath='/artifacts/prism-runtime-library.json',lib=asset(libPath);
 const parseModule=text=>parse(text,{sourceType:'module',ecmaVersion:'latest'});
 const tree=parseModule(src);
 assert.deepEqual(verifyRows(tree,src,ui,lib),{dynamicBindings:33,dynamicEffects:38,listenerSites:2});
 for(const [name,change]of [
   ['duplicate',s=>s+'\nbindRow(b,"homeLink",{uri:pl.uri});'],
   ['handler',s=>s+'\nb.addEventListener("click",()=>0);'],
   ['input',s=>s.replace('bindRow(b,"homeLink",{uri:pl.uri})','bindRow(b,"homeLink",{uri:p.uri})')],
   ['consent',s=>s.replace('"consent":true','"consent":false')],
   ['direct',s=>s+'\nb.onclick=()=>0;']
 ]){
   const text=change(src);assert.notEqual(text,src,name);
   assert.throws(()=>verifyRows(parseModule(text),text,ui,lib),name);
 }
 const source=asset(sourcePath),bytes=Buffer.from(bundle.wasmBase64,'base64');
 for(const [change,code] of [
   [rows=>delete rows.unlock,'INCOMPLETE_ROW_BINDINGS'],
   [rows=>rows.submit.consent=false,'INVALID_ROW_BINDING'],
   [rows=>rows.submit.event='input','INVALID_ROW_BINDING'],
   [rows=>rows.revoke.exclusive=false,'INVALID_ROW_BINDING'],
   [rows=>rows.publish.failure='discard','INVALID_ROW_BINDING'],
   [rows=>rows.install.steps.pop(),'INCOMPLETE_ROW_EFFECTS'],
   [rows=>rows.unlock.steps[0]='revoke','INVALID_ROW_EFFECT'],
   [rows=>rows.profileRemove.steps[1]='removeProfile','INVALID_ROW_EFFECT']
 ]){
   const modified=structuredClone(source);change(modified.models[uiPath].dynamicControls);
   const assets=new Map([[sourcePath,{body:Buffer.from(JSON.stringify(modified))}],
    [libPath,{body:Buffer.from(bundle.assets[libPath].bodyText)}]]);
   const call=await boot(host,bytes,assets);
   const result=await call({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(result.isError,true);assert.equal(result.structuredContent.code,code);
 }
 const method=name=>{const f=tree.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name===name);return src.slice(f.start,f.end)};
 const effects=[];
 const bind=Function('rowControls','rowEffect',method('bindRow')+';return bindRow')(ui.dynamicControls,
   async op=>effects.push(op));
 for(const [port,flow] of Object.entries(ui.dynamicControls)){
   let listen;
   const button={addEventListener(type,fn){assert.equal(type,flow.event);listen=fn},isConnected:true,disabled:false};
   bind(button,port,{});
   effects.length=0;
   if(flow.consent){
     await listen({isTrusted:false});assert.deepEqual(effects,[]);
     button.isConnected=false;await listen({isTrusted:true});assert.deepEqual(effects,[]);button.isConnected=true;
   }
   const pending=listen({isTrusted:true});
   if(flow.exclusive){assert.equal(button.disabled,true);await listen({isTrusted:true})}
   await pending;
   assert.deepEqual(effects,flow.steps);assert.equal(button.disabled,false);
 }
 const ensure=(ok,why)=>{if(!ok)throw Error(why)};
 const run=Function('mcpCall','deriveDraftKey','requireMatch',method('runPrivateRow')+';return runPrivateRow');
 for(const response of [{},{isError:true,executionResult:{nextState:0}},{structuredContent:{executionResult:{}}}]){
   const status={};await assert.rejects(run(async()=>response,async()=>'fixture',ensure)('uor://test/app',status));
   assert.ok(!status.textContent.includes('Sandbox OK'));
 }
 const status={};await run(async()=>({executionResult:{nextState:0}}),async()=>'fixture',ensure)('uor://test/app',status);
 assert.match(status.textContent,/nextState=0$/);
 console.log('Verified all 33 row flows, 38 effects, 13 refusals and 4 sandbox readbacks.');
}
