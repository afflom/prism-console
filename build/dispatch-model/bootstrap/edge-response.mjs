import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import model from '../models/edge-response.json' with {type:'json'};

export function installEdgeResponse(source,lib,host){
 const {edgeDisplay}=source.runtime;
 assert.ok(!edgeDisplay.preview&&!edgeDisplay.offline);
 Object.assign(edgeDisplay,structuredClone(model));
 const parts=lib.drivers.edgeHost;
 const index=parts.findIndex(s=>typeof s==='string'&&s.includes('function serveGraphPreview'));
 function replace(start,end,from,to,count=1){
   const code=parts[index],i=code.indexOf(start),j=code.indexOf(end,i);
   assert.ok(i>=0&&j>i);
   const text=code.slice(i,j);
   assert.equal(text.split(from).length,count+1,from);
   parts[index]=code.slice(0,i)+text.replaceAll(from,()=>to)+code.slice(j);
 }
 const preview=(...args)=>replace('function serveGraphPreview','function executeMachine',...args);
 const offline=(...args)=>replace('function renderBootstrapAnchorHtml','<script>(function()',...args);
 const {headers,status,...props}=model.preview;
 const pairs=Object.entries(headers).map(([k,v])=>"'"+k+"':'"+v+"'").join(',');
 preview('const headers={'+pairs+'}', 'const policy=edgeDisplay.preview,headers={...policy.headers}');
 for(const [key,value] of Object.entries(props))preview("'"+value+"'",'policy.'+key);
 for(const [key,value] of Object.entries(status))preview('reject('+value+')','reject(policy.status.'+key+')',key==='unavailable'?6:1);
 for(const [key,value] of Object.entries(model.offline)){
   if(key==='empty')offline(':"none"',':edgeDisplay.offline.empty');
   else offline(value.replace('&','&amp;'),'" + esc(edgeDisplay.offline.'+key+') + "');
 }
 // Share the existing title operation's text validation and edit semantics.
 const op='setBootstrapTitle',parent='setPublisherTitle',label='Offline bootstrap page title';
 const {graph}=source;
 graph.authoring.fields[op]={label,type:'text',edit:{op}};
 const item=graph.contextSchema.properties.edits.items;
 for(const list of [item.properties.op.enum,item.allOf.find(x=>x.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum]){
   assert.ok(list.includes(parent)&&!list.includes(op));
   list.push(op);
 }
 let inserted=0;
 function visit(nodes){
   if(!Array.isArray(nodes))return;
   const i=nodes.findIndex(x=>x?.element==='option'&&x.attributes?.value===parent);
   if(i>=0){
     nodes.splice(i+1,0,{element:'option',attributes:{value:op},children:[label]});
     inserted++;
   }
   for(const n of nodes)visit(n?.children);
 }
 visit(source.models['/artifacts/console-ui-model.json'].document);
 assert.equal(inserted,1);
 const service=source.runtime.services['compiler.editDecision'];
 const fn=lib.kernel.functions.find(f=>f.service==='compiler.editDecision');
 const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
 assert.deepEqual(fn.layouts,[layout()]);
 const plan=service.output;
 plan.bindings.find(([key])=>key==='allowed')[1].$get[0].$data[op]=[];
 const titles=plan.checks.find(c=>c.error==='INVALID_TITLE').unless.$any[0].$not.$present.$get[0].$data;
 assert.equal(titles[parent],true);
 titles[op]=true;
 let branch=plan.value.$branch;
 while(branch&&!branch[0].$present?.$get[0].$data?.[parent])branch=branch[2].$branch;
 assert.equal(branch[1].key,'title');
 branch[0].$present.$get[0].$data[op]=true;
 branch[1].target={$branch:[{$equal:[{$input:'input.op'},op]},{$get:[{$input:'root'},'runtime','edgeDisplay']},branch[1].target]};
 fn.layouts=[layout()];
}
