import {installDisplay} from './browser-display.mjs';
// One-time installation against the contributor seed. Subsequent edits run in Prism.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boot,sourcePath} from '../tests/runtime.mjs';

export const library='/artifacts/prism-runtime-library.json';
export const uiPath='/artifacts/console-ui-model.json';
const pack=value=>Buffer.from(JSON.stringify(value));

export async function installBrowserDecisions(parent,host){
  const read=path=>JSON.parse(parent.assets[path].bodyText);
  const source=read(sourcePath),lib=read(library);
  const ui=source.models[uiPath],author=ui.configuration.authoring;
  const model=JSON.parse(readFileSync(new URL('../models/browser-decisions.json',import.meta.url)));
  for(const [name,options] of Object.entries(model.forms))
    author.modes[name]={...author.modes[name],...options};
  ui.interactions.push({target:'workspace-net-name',event:'input',operation:'workspace',parameters:{action:'commands'}});
  ui.interactionFlows.workspace.steps[0].args.push({field:'workspace-net-event',fallback:''});
  const bindings=ui.interactions.filter(e=>e.operation==='workspace');
  assert.deepEqual(new Set(bindings.map(e=>e.parameters.action)),new Set(Object.keys(model.actions)));
  author.actions=model.actions;
  for(const event of ui.interactions){
    if(event.operation==='signNext')event.parameters.reviewSelection=true;
  }
  ui.configuration.openRoutes=model.navigation;
  ui.configuration.onboarding={...model.onboarding,issuers:ui.interactions
    .filter(e=>e.operation==='enrollmentIssuer').map(e=>[e.target,e.parameters.issuer])};
  const parts=lib.drivers.controller;
  function change(before,after,count=1){
    const matches=parts.filter(p=>typeof p==='string'&&p.includes(before));
    assert.equal(matches.length,1,before);
    const text=matches[0];
    assert.equal(text.split(before).length,count+1,before);
    parts[parts.indexOf(text)]=text.replaceAll(before,()=>after);
  }
  change("\nlocation.hash='#browser';", "\nlocation.hash='#'+config.openRoutes.media;");
  for(const [guard,key] of [['navigate && ','uri'],['','application']]){
    change("if("+guard+"location.hash !=='#browser')location.hash='#browser';",
      "if("+guard+"location.hash !=='#'+config.openRoutes."+key+")location.hash='#'+config.openRoutes."+key+";");
  }
  change('setOnboardingStep(2);','setOnboardingStep(config.onboarding.enrolled);');
  change('const step=Math.max(1,Math.min(4,Number(n)|| 1));',
    'const {tabs}=config.onboarding;const step=Math.max(1,Math.min(tabs.length,Number(n)|| 1));');
  change("for(let i=1;i <=4;i++){\nconst tab=el('onb-tab-' + i),panel=el('onb-panel-' + i);",
    "for(const [index,[tabId,panelId]] of tabs.entries()){\nconst i=index+1,tab=el(tabId),panel=el(panelId);");
  change("' of 4'","' of '+tabs.length");
  const providers=parts.find(p=>typeof p==='string'&&p.includes('for(const[bid,iss]of')).match(/for\(const\[bid,iss\]of[^\n]+/)[0];
  change(providers,'for(const[bid,iss]of config.onboarding.issuers){');
  change('nextState,recoveryText){','nextState,recoveryText,requested){');
  change(' const requested=menu.value;','');
  change(' nameField.oninput=()=>renderCommands(editor.testnetRegistry);',' editor.updateCommands=()=>renderCommands(editor.testnetRegistry);');
  change('afterUnlock=nameField.oninput;', 'afterUnlock=editor.updateCommands;');
  change("el('workspace-target').value='setTitle';","el('workspace-target').value=planForAction.form;",2);
  change("await selectService('setTitle');","await selectService(planForAction.form);",2);
  change(' const expectedSource=await pin();\n let result;', " if(!planForAction.run)throw Error('Unknown registry operation');\n const expectedSource=await pin();\n let result;");
  change("if(op==='factorRecord'){","if(config.authoring.modes[op]?.record){");
  change("op==='rebind'","config.authoring.modes[op]?.replacement",2);
  change("property==='factorRecord'","config.authoring.modes[property.split('/')[0]]?.multiple");
  change("last.op==='setTransition'","config.authoring.modes[last.op]?.verifyTransition");
  change("if(action!=='handoff')clearReview();",`const actions=config.authoring.actions;
if(!Object.hasOwn(actions,action))throw Error('Unknown workspace action');
const planForAction=actions[action];
if(planForAction.renderCommands){editor.updateCommands?.();return;}
if(!planForAction.handoff)clearReview();`);
  change("action==='field'||action==='destination'","planForAction.redraw");
  change("action.startsWith('net-')","planForAction.registry");
  change("action==='restore'?'Restored':'Previewed'","planForAction.result");
  for(const [action,flag] of Object.entries({
    choose:'selectForm',field:'selectField',reset:'reset','net-refresh':'list','net-apply':'apply',
    'net-build':'build',inspectTestnet:'inspect',handoff:'handoff',save:'save',restore:'restore',preview:'preview'
  }))change("if(action==='"+action+"'","if(planForAction."+flag,['restore','preview'].includes(action)?2:1);
  change("operation==='workspace'&&parameters.action==='handoff'", "operation==='workspace'&&config.authoring.actions[parameters.action]?.handoff");
  change("target==='scm-sign-top-btn'","parameters?.reviewSelection");
  change('if(!receiver)continue;', "if(!receiver)throw Error('Missing event target '+target);");
  installDisplay(ui.configuration,parts,change);
  source.library='blake3:'+host.blake3Hex(pack(lib));
  const {assets}=await host.decodeKernelBundle(parent,null,parent.manifest.sha256,0,new Set(),'fixture');
  assets.set(sourcePath,{body:pack(source)});
  assets.set(library,{body:pack(lib)});
  const compile=await boot(host,Buffer.from(parent.wasmBase64,'base64'),assets);
  const response=await compile({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.ok(!response.isError,response.structuredContent.code);
  assert.equal(response.structuredContent.releaseReady,false);
  return response.structuredContent.bundle;
}
