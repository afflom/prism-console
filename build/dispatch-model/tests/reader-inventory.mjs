import {readerOptions} from './reader-options.mjs';
const {image:selection}=readerOptions(['--reader-actions','--combined-ports', '--combined-flows', '--stage-ports']);
// An inventory for independent review, never an input to classification.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {classifyCallbacks} from '../verifier/runtime-interface.mjs';
import {readerActionsImage,readerResetImage,combinedPortsImage,combinedFlowsImage,stagePortsImage,readerFlowImage,combinedBrowserImage} from '../verifier/signing-journey.mjs';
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
const actions=selection==='--reader-actions';
const integrated=selection==='--combined-ports';
const combined=integrated||selection==='--combined-flows';
const ports=selection==='--stage-ports';
const [parent,baseline]=actions?['reader-reset',readerResetImage]:integrated?['stage-ports',stagePortsImage]:ports||combined?['reader-flow',readerFlowImage]:['combined-browser',combinedBrowserImage];
const [child,image]=actions?['reader-actions',readerActionsImage]:integrated?['combined-ports',combinedPortsImage]:combined?['combined-flows',combinedFlowsImage]:ports?['stage-ports',stagePortsImage]:['reader-flow',readerFlowImage];
const base=inventory(parent,baseline),next=inventory(child,image);
const accepted=sites=>sites.filter(s=>s.reviewed);
assert.equal(accepted(base).length,12);
assert.deepEqual(accepted(next),accepted(base));
if(combined)assert.deepEqual(next,base);
if(actions){
 const nested=sites=>sites.filter(s=>s.name!=='renderBrowserSurface');
 assert.deepEqual(nested(next),nested(base));
 assert.notDeepEqual(next,base);
}
for(const owner of owners){
 const group=sites=>sites.filter(s=>s.owner===owner&&!s.reviewed);
 if(['openPersonalAppStage','stepPersonalAppEvent'].includes(owner)!==ports)assert.deepEqual(group(next),group(base));
 console.error(owner,group(base).length,'->',group(next).length,'open');
}
const report={baseline,image,path,entry,sites:next};
console.log(JSON.stringify(report,null,2));
