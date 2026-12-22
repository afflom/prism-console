// Independent document derivation from the published high-level inputs.
// No calls to the compiler, the browser adapter or its escaping services.
import assert from 'node:assert/strict';
import {identify} from './subject.mjs';
import {assembleComponent} from './component.mjs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
const sha=value=>createHash('sha256').update(value).digest('hex');
const digest=text=>'blake3:'+Buffer.from(blake3(Buffer.from(text))).toString('hex');
const escape=value=>{
 assert.equal(typeof value,'string');
 return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
   .replaceAll('"','&quot;').replaceAll("'","&#39;");
};
export function deriveViews(bundle){
 const body=path=>bundle.assets[path].bodyText;
 const source=JSON.parse(body('/artifacts/prism-workspace-source.json'));
 const uiPath='/artifacts/console-ui-model.json',ui=source.models[uiPath];
 const modelKappa=digest(canonical(ui));
 assert.deepEqual(JSON.parse(body(uiPath)),{...ui,modelKappa});
 const rules=JSON.parse(body('/artifacts/uorc-rule-table-v1.json'));
 const services=source.runtime.services,cases=services['testnet.inventory'].output.$cases;
 const inventory=source.graph.contextSchema.properties.edits.items.allOf;
 const readers=inventory.find(c=>c.if.properties.op.const==='setReaderLimit').then.oneOf;
 const config=structuredClone(ui.configuration);
 config.releaseMeta.kernelSha256=sha(Buffer.from(bundle.wasmBase64,'base64'));
 config.modelKappa=modelKappa;
 config.testnet={definitions:digest(JSON.stringify(cases.map(c=>digest(canonical(c))))),cases:cases.length,
   ruleTableKappa:rules.kappa,ranks:rules.ranks.length,
   closureGates:JSON.parse(body('/artifacts/agent-operating-context.json')).closureGates,
   kernelVersion:rules.admissionKernelVersion};
 const options=[
  ['machineOptions','setTransition',ui.builtInPrisms.map(p=>[p.prism,p.title])],
  ['readerOptions','setReaderLimit',readers.map(r=>[r.properties.setting.const,r.title])],
  ['runtimeOptions','setProjection',Object.keys(services).map(s=>[s,s])]
 ];
 const anchors=new Set(),selectors=new Set();
 function render(n){
   if(typeof n==='string')return escape(n==='@@title@@'?source.title:n);
   if(n.doctype==='html')return '<!DOCTYPE html>';
   const tag=n.element;
   assert.match(tag,/^[A-Za-z][A-Za-z0-9-]*$/);
   const fields=Object.entries(n.attributes??{});
   if(n.control){
     assert.equal(n.attributes.id,n.control);
     assert.ok(!anchors.has(n.control));
     anchors.add(n.control);
     for(const name of ['opm','uml','prism','pattern','mcp','journey','role'])
       fields.push(['data-uor-'+name,ui.elementBindings[n.control][name]]);
   }
   const opening='<'+tag+fields.map(([key,value])=>{
     assert.match(key,/^[\w.:-]+$/);
     if(['hidden','disabled','open'].includes(key)&&value==='')return ' '+key;
     const val=value==='Source Model Kappa: @@ui@@'?'Source Model Kappa: '+modelKappa:value;
     return ' '+key+'="'+escape(val)+'"';
   }).join('')+'>';
   if(n.void)return opening;
   let inside;
   const select=options.find(([key])=>n[key]);
   if(select){
     const [key,operation,entries]=select;
     assert.equal(tag,'optgroup');assert.ok(!selectors.has(key));selectors.add(key);
     inside=entries.map(([id,title])=>'<option value="'+operation+'/'+escape(id)+'">'+escape(title)+'</option>').join('');
   }else if(n.configuration){
     assert.equal(tag,'script');assert.equal(n.attributes.type,'application/json');
     inside=JSON.stringify(config);assert.ok(!inside.includes('<'));
   }else inside=n.children.map(render).join('');
   return opening+inside+'</'+tag+'>';
 }
 const html=ui.document.map(render).join('');

 assert.equal(anchors.size,Object.keys(ui.elementBindings).length);
 assert.equal(selectors.size,options.length);
 const style=rows=>rows.map(row=>{
   if(Object.hasOwn(row,'selector'))return row.selector+' {\n'+style(row.items)+'}\n';
   const match=/^token-([^-]+)-(.+)$/.exec(row.value);
   const value=match?ui.designTokens.color[match[1]][match[2]].$value:row.value;
   return row.property+': '+value+(row.important?' !important':'')+';\n';
 }).join('');
 const css='/* Source Model Kappa: '+modelKappa+' */\n'+style(ui.stylesheet);

 return {html,css,summary:{document:sha(html),stylesheet:sha(css),controls:anchors.size,options:options.map(([,op,entries])=>[op,entries.length])}};
}
export function verifyViews(bundle){
 const {summary}=deriveViews(bundle);
 assert.equal(summary.document,sha(bundle.assets['/index.html'].bodyText),'Document differs from the source model');
 assert.equal(summary.stylesheet,sha(bundle.assets['/brand-theme.css'].bodyText),'Stylesheet differs from the source model');
 return summary;
}
// The checker owns the exact inputs and expected changes. Never infer an
// expected digest from a receipt supplied with the edited view.
const fixtures=new Map();
function expectedChild(candidate,parent){
 const child=structuredClone(candidate),assets=child.assets;
 const read=path=>JSON.parse(assets[path].bodyText);
 const write=(path,doc)=>assets[path].bodyText=JSON.stringify(doc);
 const sourcePath='/artifacts/prism-workspace-source.json',uiPath='/artifacts/console-ui-model.json';
 const model=read(sourcePath),ui=model.models[uiPath];
 model.title="A&B's Δ > a";
 ui.designTokens.color.light.canvas.$value='oklch(0.87 0.01 77)';
 const flatten=rows=>rows.flatMap(row=>typeof row==='object'?[row,...flatten(row.children??[])]:[]);
 const buttons=flatten(ui.document).filter(node=>node.control==='comp-run-btn');
 assert.equal(buttons.length,1);
 buttons[0].children=['Test “Prism” & "render" > ok'];
 write(sourcePath,model);
 const sourceBlake3=digest(assets[sourcePath].bodyText);
 const modelKappa=digest(canonical(ui)),previous=read(uiPath).modelKappa;
 write(uiPath,{...ui,modelKappa});
 child.manifest.sourceBlake3=sourceBlake3;
 for(const name of ['edge-kernel-manifest','uor-kernel-bundle-manifest']){
   const path='/artifacts/'+name+'.json';write(path,{...read(path),sourceBlake3});
 }
 const {html,css,summary}=deriveViews(child);
 assets['/index.html'].bodyText=html;
 assets['/brand-theme.css'].bodyText=css;
 assets['/sw.js'].bodyText=assets['/sw.js'].bodyText.replaceAll(previous,modelKappa).replaceAll(candidate.manifest.sourceBlake3,sourceBlake3);
 assets['/manager-app.js'].bodyText=assets['/manager-app.js'].bodyText.replaceAll(previous,modelKappa);
 write('/manifest.webmanifest',{...read('/manifest.webmanifest'),name:model.title});
 const appPath='/artifacts/prism-app-bundle-manifest.json',app=read(appPath);
 app.modelKappa=modelKappa;
 for(const path of Object.keys(app.entries))app.entries[path]=digest(assets[path].bodyText);
 write(appPath,app);
 const component=assembleComponent(read('/artifacts/prism-runtime-library.json').kernel,model,Buffer.from(child.wasmBase64,'base64'));
 const {reviewSubject,reviewSubjectBlake3}=identify(JSON.stringify(child),component);
 const [machines,limits,services]=summary.options.map(pair=>pair[1]);
 const options={'State machines':machines,'Runtime reader limits':limits,'Runtime projections':services};
 return {bundleSha256:parent,engines:['native','portable'].map(engine=>({engine,verified:summary,options,controls:summary.controls,
   subject:reviewSubjectBlake3,bundleBlake3:reviewSubject.bundleBlake3}))};
}
export function reviewViews(report,candidate,inspection){
 const key=inspection.bundleSha256;
 if(!fixtures.has(key)){
   assert.equal(sha(JSON.stringify(candidate)),key);
   fixtures.set(key,expectedChild(candidate,key));
 }
 assert.deepEqual(report,fixtures.get(key));
 return {controls:report.engines[0].controls,editedReview:report.engines[0].subject};
}
