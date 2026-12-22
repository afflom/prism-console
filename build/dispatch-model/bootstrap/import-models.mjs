import {detach} from './bindings.mjs';
import {migrateRows} from './rows.mjs';
import {hostDriver} from './host.mjs';
// One-time migration from the v1 instruction-and-template snapshot to editable definitions.
import fs from 'node:fs';
import {parse} from 'parse5';
import {parse as javascript} from 'acorn';
import postcss from 'postcss';
import assert from 'node:assert/strict';
const original=JSON.parse(fs.readFileSync('build/source.json'));
const ui=original.models['/artifacts/console-ui-model.json'];
const library={type:'prism.runtime.library.v1',kernel:original.kernel,drivers:{}};
const source={type:'prism.workspace.source.v2',version:original.version,title:original.title,
 parentRevision:original.parentRevision,graph:original.graph,models:original.models,projections:[]};
const voids=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
function node(n){
 if(n.nodeName==='#text')return n.value;
 if(n.nodeName==='#documentType')return {doctype:n.name};
 if(n.nodeName==='#comment')return null;
 const attrs=Object.fromEntries(n.attrs.map(a=>[a.name,a.value]));
 const out={element:n.tagName,attributes:attrs};
 if(attrs['data-bind']){out.control=attrs['data-bind'];assert.equal(attrs.id,out.control);delete attrs['data-bind']}
 if(voids.has(n.tagName))out.void=true;
 else if(n.tagName==='script'&&attrs.id==='uor-model'){
   ui.configuration=JSON.parse(n.childNodes[0].value);
   delete ui.configuration.modelKappa;delete ui.configuration.releaseMeta.kernelSha256;
   out.configuration=true;
 }else out.children=n.childNodes.map(node).filter(x=>x!=null);
 return out;
}
function css(n){
 if(n.type==='decl')return {property:n.prop,value:n.value,important:n.important};
 if(n.type==='rule')return {selector:n.selector,items:n.nodes.map(css).filter(Boolean)};
 if(n.type==='atrule')return {selector:'@'+n.name+' '+n.params,items:n.nodes.map(css).filter(Boolean)};
 assert.equal(n.type,'comment');return null;
}
function controller(text){
 text=migrateRows(text);
 text=detach(text,'roleLabel proposalLogIndex actionableProposal releaseDigest sameRecord providerName sameIdentity identityDigest accountMarker accountSlot privateIdentity privateBinding stageResult'.split(' '));
 const ast=javascript(text,{sourceType:'module',ecmaVersion:'latest'});
 const wire=ast.body.find(n=>n.id?.name==='wireEvents');
 assert.ok(wire);
 const parts=[text.slice(0,wire.start),'@prism:browserBindings@',detach(fs.readFileSync('src/action-runtime.js','utf8'),['interactionReceiver']),{field:'interactionGraph'},fs.readFileSync('src/row-runtime.js','utf8'),text.slice(wire.end)];
 return parts.flatMap(p=>typeof p==='string'?p.split('@@ui@@').flatMap((t,i)=>i?[{field:'ui'},t]:[t]):p);
}
for(const target of original.targets){
 const path=target.path;
 const text=target.parts.map(p=>typeof p==='string'?p:p.control?' data-bind="'+p.control+'"':p.token?'token-'+p.mode+'-'+p.token:'@@'+p.field+'@@').join('');
 const spec={path,contentType:target.contentType};source.projections.push(spec);
 switch(path){
 case '/index.html':
   spec.role='document';ui.document=parse(text).childNodes.map(node).filter(Boolean);break;
 case '/brand-theme.css':
   spec.role='stylesheet';ui.stylesheet=postcss.parse(text).nodes.map(css).filter(Boolean);break;
 case '/manager-app.js':
   library.drivers.rowPorts=Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync('bootstrap/rows.json'))).map(([id,x])=>[id,x.contract]));
   spec.role='controller';library.drivers.controller=controller(text);break;
 case '/sw.js':
   spec.role='cache';ui.serviceWorker={cacheName:'prism-console-v1520-netfirst',shell:['/','/index.html','/brand-theme.css','/manager-app.js','/manifest.webmanifest','/favicon.ico','/catalog/uor-foundation.json'],networkOnly:['/mcp','/mcp-snapshot.json','/proposals.json','/.well-known/','/oauth/','/artifacts/otel-'],networkFirst:['/','/index.html','/manager-app.js','/brand-theme.css']};
   break;
 case '/manifest.webmanifest':spec.role='manifest';ui.manifest=JSON.parse(text);break;
 case '/artifacts/edge-translator-shim.js':spec.role='edgeHost';library.drivers.edgeHost=hostDriver(text);break;
 case '/artifacts/uor_host_abi.rs':spec.role='abi';library.drivers.abi=text;break;
 case '/favicon.ico':case '/uor-signature.json':spec.role='resource';spec.value=text;break;
 default:throw Error(path);
 }
}
// Strip the former implementations. Retain the boundaries of each port group.
function strip(text,start,end,marker){
 const a=text.indexOf(start),b=text.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a&&text.lastIndexOf(start)===a&&!text.includes(marker));
 return [text.slice(0,a+start.length),marker,text.slice(b)];
}
const drivers=library.drivers;
const browser=drivers.controller.findIndex(x=>typeof x==='string'&&x.includes('const setters={'));
assert.ok(browser>=0);
const [before,writes,rest]=strip(drivers.controller[browser],'const setters={','\n  };','@prism:stateWrites@');
drivers.controller.splice(browser,1,before,writes,...strip(rest,'const sources={','\n      };','@prism:eventInputs@'));
const effects=drivers.controller.findIndex(x=>typeof x==='string'&&x.includes('function rowEffect('));
assert.ok(effects>=0);
const effectSource=drivers.controller[effects];
const method=javascript(effectSource,{sourceType:'module',ecmaVersion:'latest'}).body.filter(node=>node.id?.name==='rowEffect');
assert.equal(method.length,1);
drivers.controller.splice(effects,1,effectSource.slice(0,method[0].start),'@prism:rowEffects@',effectSource.slice(method[0].end));
const host=strip(drivers.edgeHost[0],'    uor_host: {','\n    },','@prism:host@');
drivers.edgeHost[0]=host.join('');
const schema=source.graph.contextSchema;
schema.properties.view.enum.push('model','edit','run');
Object.assign(schema.properties,{edits:{type:'array',maxItems:32,items:{type:'object',required:['op','value'],properties:{op:{enum:['setTitle','setPartBytes','setControlLabel','setTransition']},control:{type:'string'},prism:{type:'string'},from:{type:'string'},event:{type:'string'},value:{}}}},checkpoint:{type:'object',additionalProperties:true},prism:{type:'string'},state:{type:'string'},event:{type:'string'}});
schema.description='Inspect a graph, run a built-in UML transition or edit an isolated workspace. Edits require expectedSource equal to the graph sourceBlake3. Store a returned checkpoint with prism_workspace_draft put_artifact, and restore it with its digest. No release writes.';
schema.properties.checkpointBlake3={type:'string'};
fs.writeFileSync('build/runtime.json',JSON.stringify(library));
fs.writeFileSync('build/model.json',JSON.stringify(source));
console.log('Imported driver without event handlers');
