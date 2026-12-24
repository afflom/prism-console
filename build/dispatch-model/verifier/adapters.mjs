import {selfTestImages} from './proposal-decisions.mjs';
import {readerSigningImage,enrollmentImage,combinedEnrollmentImage,sharedEnrollmentImage} from './signing-journey.mjs';
import {handlePart,marker as handleMarker} from './handle-browser.mjs';
import {identityPart,marker as identityMarker} from './identity-browser.mjs';
import {marker,surfaceParts} from './surface-bindings.mjs';
import {marker as handoffMarker,handoffPart} from './handoff-review.mjs';
import {marker as signingMarker,signingJourneyPart} from './signing-journey.mjs';
import {marker as accountControlMarker,accountControlPart} from './account-control.mjs';
import {marker as editorMarker,workspaceEditorPart} from './workspace-editor.mjs';
import {marker as browsingMarker,browsingPart} from './browsing.mjs';
import {marker as probesMarker,probesPart} from './browser-probes.mjs';
import {marker as readbackMarker,readbackPart} from './journey-readback.mjs';
import {marker as setupMarker,accountSetupPart} from './account-setup.mjs';
import {marker as interactionMarker,interactionRulesPart} from './interaction-rules.mjs';
import {marker as accountProfileMarker,accountProfilePart} from './account-profile.mjs';
import {manifestProgram} from './manifest-rules.mjs';
// Attribute module text to its actual input, independently of handler counts.
// Byte counts include comments and data. Function counts include callbacks
// and nested definitions. These measures are not execution coverage.
import {workerParts} from './worker.mjs';
import {sections,edgePieces} from './driver-ports.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
const sha=value=>createHash('sha256').update(value).digest('hex');
const bytes=Buffer.byteLength;
function analyze(text,parts){
 const ranges=[];
 let offset=0;
 for(const [origin,value] of parts){
   assert.equal(typeof value,'string');
   assert.ok(text.startsWith(value,offset),'Mismatch in '+origin+' at '+offset);
   ranges.push({origin,start:offset,end:offset+value.length,bytes:bytes(value)});
   offset+=value.length;
 }
 assert.equal(offset,text.length);
 const functions=[];
 function visit(node,parent){
   if(!node||typeof node!=='object')return;
   if(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(node.type)){
     const segments=new Set(ranges.filter(r=>r.start<node.end&&node.start<r.end).map(r=>r.origin));
     assert.ok(segments.size);
     const origin=segments.size===1?[...segments][0]:'mixed';
     const name=node.id?.name??parent?.id?.name??parent?.key?.name??'(anonymous)';
     functions.push({name,origin,line:node.loc.start.line,bytes:bytes(text.slice(node.start,node.end))});
   }
   for(const child of Object.values(node)){
     if(Array.isArray(child))for(const n of child)visit(n,node);
     else if(child?.type)visit(child,node);
   }
 }
 visit(parse(text,{sourceType:'module',ecmaVersion:'latest',locations:true}));
 const sources=Object.fromEntries([...new Set(ranges.map(r=>r.origin))].map(id=>[id,
   ranges.filter(r=>r.origin===id).reduce((n,r)=>n+r.bytes,0)]));
 assert.equal(Object.values(sources).reduce((n,k)=>n+k,0),bytes(text));
 return {sha256:sha(text),bytes:bytes(text),sources,functions:functions.length,
   functionOrigins:Object.fromEntries([...new Set(functions.map(f=>f.origin))].map(id=>[id,functions.filter(f=>f.origin===id).length])),
   largest:functions.sort((a,b)=>b.bytes-a.bytes).slice(0,12)};
}
export function reviewAdapters(bundle){
 return audit(bundle);
}
// Only the disposable origin changes the peer audience. Require its exact
// model value, then check the unchanged policy against the stable digest.
export function reviewBridgeAdapters(bundle,model,parentBytes){
 assert.equal(model.origin,parentBytes&&[readerSigningImage,enrollmentImage,combinedEnrollmentImage,sharedEnrollmentImage,...selfTestImages].includes(sha(parentBytes))?'https://review.test':'https://bridge.test');
 assert.equal(model.peerAudience,model.origin);
 return audit(bundle,model.peerAudience,parentBytes);
}
function audit(bundle,audience,parentBytes){
 const body=path=>bundle.assets[path].bodyText;
 const {drivers}=JSON.parse(body('/artifacts/prism-runtime-library.json'));
 const source=JSON.parse(body('/artifacts/prism-workspace-source.json')), {runtime}=source;
 const ui=JSON.parse(body('/artifacts/console-ui-model.json'));
 const blocks=sections(source,drivers);
 const controller=projectController(source,drivers,ui,blocks,audience,parentBytes);
 const host=edgePieces(drivers,runtime,blocks);
 assert.equal(host.length,runtime.draftSigning?13:11);
 const worker=body('/sw.js'),workerPrefix=worker.slice(0,worker.indexOf('\n')+1);
 assert.equal(workerPrefix,'/* Source Model Kappa: '+ui.modelKappa+' */\n');
 const [header,bodyCode]=workerParts(ui.serviceWorker,bundle.manifest.sourceBlake3,blocks.worker);
 const scripts={
   '/manager-app.js':analyze(body('/manager-app.js'),controller),
   '/artifacts/edge-translator-shim.js':analyze(body('/artifacts/edge-translator-shim.js'),host),
   '/sw.js':analyze(body('/sw.js'),[['modelKappa',workerPrefix],['policy',header],['driverModel',bodyCode]])
 };
 assert.deepEqual(Object.keys(scripts).sort(),Object.entries(bundle.assets).filter(([path,a])=>/\.m?js$/.test(path)||/javascript/.test(a.contentType)).map(([path])=>path).sort());
 return {bundleSha256:sha(JSON.stringify(bundle)),scripts,
  scope:'Static module attribution. Library literals include comments and data. Worker behavior is derived from the same sealed driver language.'};
}

export function projectController(source,drivers,ui,blocks=sections(source,drivers),audience,parentBytes){
 const render='function wireEvents() {\n  installInteractions('+JSON.stringify(ui.interactions)+', '+JSON.stringify(ui.interactionFlows)+');\n}\nconst rowControls='+JSON.stringify(ui.dynamicControls)+';\n';

 const [bindings]=surfaceParts(source,drivers),[rules]=handoffPart(source,drivers),[signing]=signingJourneyPart(source,drivers);
 const [handle]=handlePart(source,drivers);
 let identity;
 if(audience!==undefined){
   assert.equal(audience,parentBytes&&[readerSigningImage,enrollmentImage,combinedEnrollmentImage,sharedEnrollmentImage,...selfTestImages].includes(sha(parentBytes))?'https://review.test':'https://bridge.test');
   const {runtime}=source;
   assert.equal(runtime.interop.audience,audience);
   const interop={...runtime.interop,audience:'https://prism.uor.foundation'};
   assert.deepEqual(identityPart({runtime:{...runtime,interop}},drivers),[JSON.stringify(interop)]);
   identity=JSON.stringify(runtime.interop);
 }else [identity]=identityPart(source,drivers);
 const [accountProfile]=accountProfilePart(source,drivers),[accountControl]=accountControlPart(source,drivers),[workspaceEditor]=workspaceEditorPart(source,drivers),[interactionRules]=interactionRulesPart(source,drivers),[accountSetup]=accountSetupPart(source,drivers),[browsing]=browsingPart(source,drivers),[browserProbes]=probesPart(source,drivers),[journeyReadback]=readbackPart(source,drivers);
 const controller=drivers.controller.flatMap(row=>{
   if(row===marker)return [['surfaceBindings',bindings]];
   if(row===handleMarker)return [['handlePolicy',handle]];
   if(row===identityMarker)return [['identityPolicy',identity]];
   if(row===handoffMarker)return [['handoffReview',rules]];
   if(row===signingMarker)return [['signingJourney',signing]];
   if(row===accountControlMarker)return [['accountControl',accountControl]];
   if(row===editorMarker)return [['workspaceEditor',workspaceEditor]];
   if(row===probesMarker)return [['browserProbes',browserProbes]];
   if(row===readbackMarker)return [['journeyReadback',journeyReadback]];
   if(row===browsingMarker)return [['browsing',browsing]];
   if(row===setupMarker)return [['accountSetup',accountSetup]];
   if(row===interactionMarker)return [['interactionRules',interactionRules]];
   if(row===accountProfileMarker){
     assert.ok(accountProfile);
     return [['accountProfile',accountProfile]];
   }
   if(row==='@prism:browserBindings@')return [['driverModel',blocks.browserBindings+manifestProgram(source)]];
   if(row==='@prism:rowEffects@')return [['driverModel',blocks.rowEffects]];
   if(row==='@prism:eventInputs@')return [['driverModel',blocks.eventInputs]];
   if(row==='@prism:stateWrites@')return [['driverModel',blocks.stateWrites]];
   if(typeof row==='string')return [['library',row]];
   if(row.field==='ui')return [['modelKappa',ui.modelKappa]];
   assert.deepEqual(row,{field:'interactionGraph'});
   return [['interactionGraph',render]];
 });
 assert.equal(controller.filter(([key])=>key==='interactionGraph').length,1);
 return controller;
}
