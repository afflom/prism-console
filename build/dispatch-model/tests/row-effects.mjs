import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {sections} from '../verifier/driver-ports.mjs';

// Only run the exact independently reconstructed dispatcher. The sandbox has
// no signing, persistence, browser navigation, or network authority.
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const code=sections(source).rowEffects;
assert.equal(bundle.assets['/manager-app.js'].bodyText.split(code).length,2);
const record=[],returned=Promise.resolve({ok:true});
const state={subscriptions:['first','second'],installedPrisms:[],sessionLocked:true,_whoRefreshed:'prior'};
const storage={},location={};
const env={state,location,localStorage:{setItem:(k,v)=>{storage[k]=v}},el:id=>{
 assert.equal(id,'drawer-search-input');return {value:'needle'};
}};
const calls='openBrowserUri openPersonalAppStage closeDrawer savePersonalPins renderDrawer renderDockPinned renderHome renderSettingsFavorites syncMediaSession renderExplorer pushNotification renderMediaStage stepPersonalAppEvent runPrivateRow signAndPublishPersonalDraft dismissScmDraft signAndSubmitDraft displayHandoff signReviewedRow renderStudioFields updateStudioValue unlinkOidcIdentity saveProfileLocal renderProfileFields custodyPutMeta loadExistingCustody revokeSelectedAssistant loadConnectedAgents';
for(const name of calls.split(' '))env[name]=(...args)=>{record.push([name,...args]);return returned;};
const dispatch=vm.runInNewContext(code+'\nrowEffect',env,{timeout:1000,contextCodeGeneration:{strings:false,wasm:false}});
const app={id:'app',uri:'uor://app',pinned:true,route:'#workspace',launchMode:'app-stage'};
const item={name:'Item',id:7,uri:'uor://item',route:'#scm'};
const draft={draftId:'proposal',sealed:true},control={value:'field value'},event={isTrusted:true};
const row={app,item,draft,uri:'uor://record',source:'first',name:'next',doc:{id:'doc'},status:{},visibility:{value:''},output:{id:2},
 proposal:{head:1},index:1,link:{service:'link'},list:[1,2,3],key:{publicKeyRaw:'pk'},agent:{id:5}};
const direct={
 open:['openBrowserUri',row.uri],launch:['openPersonalAppStage',app.uri,app],close:['closeDrawer'],savePins:['savePersonalPins'],
 drawer:['renderDrawer','needle'],dock:['renderDockPinned'],home:['renderHome'],favorites:['renderSettingsFavorites'],
 sync:['syncMediaSession',item.name,control],explorer:['renderExplorer'],preview:['openBrowserUri',item.uri,true,item],
 reset:['stepPersonalAppEvent',null,0],advance:['stepPersonalAppEvent','next'],stage:['openPersonalAppStage',row.uri,row.doc],
 stageRecord:['openPersonalAppStage',app.uri,app],run:['runPrivateRow',app.uri,row.status],publish:['signAndPublishPersonalDraft',draft,'private'],
 discard:['dismissScmDraft','proposal',true],submit:['signAndSubmitDraft',draft],rebuild:['displayHandoff',draft,control,row.output],
 review:['signReviewedRow',event,row.proposal],edit:['renderStudioFields',1],field:['updateStudioValue',row,control.value],
 unlinkOnboarding:['unlinkOidcIdentity',row.link,'onb-oidc-idtoken-input'],saveProfile:['saveProfileLocal'],fields:['renderProfileFields'],
 activateKey:['custodyPutMeta','active-key-id','pk'],reloadKey:['loadExistingCustody'],unlinkAccount:['unlinkOidcIdentity',row.link,'acct-oidc-idtoken-input'],
 revoke:['revokeSelectedAssistant',row.agent],refreshAgents:['loadConnectedAgents']
};
const observed=new Set();
let runs=0;
function expect(name,expected=[],result=undefined){
 record.length=0;
 const output=dispatch(name,row,control,event);
 assert.equal(output,result,name+' return');
 assert.deepEqual(record,expected,name+' calls');
 for(const [i,call]of expected.entries())for(const [j,argument]of call.entries())
   if(argument&&typeof argument==='object')assert.equal(record[i][j],argument,name+' identity');
 observed.add(name);runs++;
}
for(const [name,args]of Object.entries(direct))expect(name,[args],returned);
assert.equal(state.sessionLocked,false);assert.equal(state._whoRefreshed,null);
expect('select');assert.equal(state.selectedDrawerId,'app');
expect('toggle');assert.equal(app.pinned,false);
expect('installed');assert.equal(control.textContent,'Installed');
expect('removeProfile');assert.deepEqual(row.list,[1,3]);
expect('removeSource');assert.deepEqual(structuredClone(state.subscriptions),['second']);assert.equal(storage['uor.subscriptions.v1'],'["second"]');
assert.throws(()=>dispatch('removeSource',row,control,event),/Subscription changed/);
row.source='second';env.localStorage.setItem=()=>{throw Error('out of storage')};
assert.throws(()=>dispatch('removeSource',row,control,event),/out of storage/);
assert.deepEqual(structuredClone(state.subscriptions),['second']);
expect('visit');assert.equal(location.hash,'#scm');
expect('install',[['pushNotification','stream','Installed Item into Hiding App Drawer'],['renderDrawer']],returned);
expect('install');
assert.deepEqual(structuredClone(state.installedPrisms),[{id:7,name:'Item',uri:item.uri,route:'#scm',pinned:false,builtIn:false,group:'tools'}]);
item.route='#browser';expect('visit',[['openBrowserUri',item.uri,true,item]],returned);
item.mediaUrl='uor://media';expect('preview',[['renderMediaStage',item]],returned);
row.visibility.value='public';expect('publish',[['signAndPublishPersonalDraft',draft,'public']],returned);
state.selectedDrawerId=null;app.launchMode='route';expect('launch');assert.equal(location.hash,app.route);assert.equal(state.selectedDrawerId,app.id);
delete row.app;expect('select');assert.equal(state.selectedDrawerId,item.id);
assert.throws(()=>dispatch('constructor',row,control,event),/Unknown dynamic action/);
assert.throws(()=>dispatch('unknown',row,control,event),/Unknown dynamic action/);
assert.deepEqual(record,[]);
const required=new Set(Object.values(source.models['/artifacts/console-ui-model.json'].dynamicControls).flatMap(x=>x.steps));
assert.deepEqual(observed,required);assert.equal(observed.size,38);
console.log('Checked',observed.size,'dynamic effects across',runs,'dispatches and 4 refusals');
