import {readerOptions} from './reader-options.mjs';
const {image:selection}=readerOptions(['--reader-media','--reader-actions','--combined-ports', '--combined-flows', '--stage-ports']);
// An inventory for independent review, never an input to classification.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {classifyCallbacks} from '../verifier/runtime-interface.mjs';
import {readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,combinedPortsImage,combinedFlowsImage,stagePortsImage,readerFlowImage,combinedBrowserImage} from '../verifier/signing-journey.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const entry='renderBrowserSurface',path='/manager-app.js';
const owners=[entry,'browseState','openBrowserUri','resolveOmniboxUri','openPersonalAppStage','stepPersonalAppEvent'];
function inventory(name,digest){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),digest);
 const bundle=JSON.parse(raw),text=bundle.assets[path].bodyText;
 const rows=classifyCallbacks(bundle).modules.find(m=>m.path===path).rows;
 const {callbacks}=rows.find(row=>row.entry===entry);
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const index=new Map();
 function visit(node,owner){
  if(!node?.type)return;
  if(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(node.type)){
   const {line,column}=node.loc.start;
   index.set(line+'.'+column,{owner,digest:sha(text.slice(node.start,node.end))});
  }
  for(const value of Object.values(node)){
   if(Array.isArray(value)){for(const child of value)visit(child,owner)}
   else if(value?.type)visit(value,owner);
  }
 }
 for(const node of tree.body)if(owners.includes(node.id?.name))visit(node,node.id.name);
 assert.equal(index.size,callbacks.length);
 const sites=callbacks.map(({name,line,column,sha256,reviewed})=>{
  const key=line+'.'+column,hit=index.get(key);
  assert.equal(hit.digest,sha256);
  index.delete(key);
  return {owner:hit.owner,name,sha256,reviewed:reviewed??null};
 });
 assert.equal(index.size,0);
 return sites;
}
const media=selection==='--reader-media';
const actions=selection==='--reader-actions';
const integrated=selection==='--combined-ports';
const combined=integrated||selection==='--combined-flows';
const ports=selection==='--stage-ports';
const [parent,baseline]=media?['reader-owner',readerOwnerImage]:actions?['reader-reset',readerResetImage]:integrated?['stage-ports',stagePortsImage]:ports||combined?['reader-flow',readerFlowImage]:['combined-browser',combinedBrowserImage];
const [child,image]=media?['reader-media',readerMediaImage]:actions?['reader-actions',readerActionsImage]:integrated?['combined-ports',combinedPortsImage]:combined?['combined-flows',combinedFlowsImage]:ports?['stage-ports',stagePortsImage]:['reader-flow',readerFlowImage];
const base=inventory(parent,baseline),next=inventory(child,image);
const accepted=sites=>sites.filter(s=>s.reviewed);
assert.equal(accepted(base).length,12);
if(media){
 assert.equal(accepted(next).length,52);
 assert.equal(next.length,base.length);
 for(const [i,site] of base.entries()){
  const item=next[i];
  assert.equal(site.name,item.name);
  assert.equal(site.owner,item.owner);
  if(site.reviewed)assert.deepEqual(item,site);
  if(site.name==='openBrowserUri'){
   assert.notEqual(item.sha256,site.sha256);
   assert.equal(item.reviewed.owner,'openBrowserUri');
  }else assert.equal(item.sha256,site.sha256);
 }
}else assert.deepEqual(accepted(next),accepted(base));
if(combined)assert.deepEqual(next,base);
if(actions){
 const nested=sites=>sites.filter(s=>s.name!=='renderBrowserSurface');
 assert.deepEqual(nested(next),nested(base));
 assert.notDeepEqual(next,base);
}
for(const owner of owners){
 const group=sites=>sites.filter(s=>s.owner===owner&&!s.reviewed);
 const launch=['openPersonalAppStage','stepPersonalAppEvent'].includes(owner);
 if(media&&launch){
  assert.deepEqual(group(next).map(s=>s.name),owner==='openPersonalAppStage'?[owner,'run','(anonymous)']:[owner]);
 }else if(!media&&launch!==ports)assert.deepEqual(group(next),group(base));
 console.error(owner,group(base).length,'->',group(next).length,'open');
}
const report={baseline,image,path,entry,sites:next};
console.log(JSON.stringify(report,null,2));
