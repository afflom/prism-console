import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
export function installPublisherView(source,lib,host){
 const service=source.runtime.services['compiler.edgeHost'];
 const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
 const fn=lib.kernel.functions.find(f=>f.service==='compiler.edgeHost');
 assert.deepEqual(fn.layouts,[layout()]);
 const model=JSON.parse(readFileSync('models/publisher-view.json'));
 const display=JSON.parse(readFileSync('models/edge-display.json'));
 source.runtime.edgeDisplay={...display,...model};
 addPublisherControl(source,lib,host);
 const view={$get:[{$input:'runtime'},'edgeDisplay']};
 const tail=service.output.value.at(-1).$join;
 assert.deepEqual(tail.at(-1),{$at:[{$input:'pieces'},3]});
 tail.splice(-1,0,';const edgeDisplay=',{$json:view});
 service.output.checks.push({unless:{$equal:[{$get:[view,'type']},model.type]},error:'INVALID_PUBLISHER_VIEW'});
 fn.layouts=[layout()];
 const edge=lib.drivers.edgeHost;
 // Incorporate the cold-start labels and accessible preview from #8.
 let code=edge[3];
 for(const [key,text] of Object.entries(display)){
   assert.equal(code.split(text).length,key==='title'?3:2);
   code=code.replaceAll(text,'" + esc(edgeDisplay.'+key+') + "');
 }
 assert.equal(code.split('aria-label="Graph preview"').length,2);
 code=code.replace('aria-label="Graph preview"',`aria-label="'+escape(view.heading).replaceAll('"','&quot;')+'"`);
 // Keep the original cold recovery controls and their transport. A running
 // installation routes operators to its installed SCM and Testnet controls.
 const signature='function renderBootstrapAnchorHtml(ipnsName,ledgerTag,authKeys,diagHdr){';
 const split='bootstrap=1`),{status:200';
 assert.equal(code.split(signature).length,2);
 assert.equal(code.split(split).length,2);
 const viewDriver=readFileSync('src/publisher-view.js','utf8');
 edge[3]=code.replace(signature,()=>viewDriver+signature.replace('diagHdr){','diagHdr,manifest){if(manifest)return renderPublisherView(ipnsName,manifest);'))
   .replace(split,'bootstrap=1`,man),{status:200');
}

// Expose the same typed title operation in the graphical editor, MCP and
// composed edit contracts. The kernel enforces its existing text policy.
function addPublisherControl(source,lib,host){
 const op='setPublisherTitle';
 const {graph}=source;
 const label='Running publisher page title';
 graph.authoring.fields[op]={label,type:'text',edit:{op}};
 const item=graph.contextSchema.properties.edits.items;
 item.properties.op.enum.push(op);
 item.allOf.find(x=>x.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum.push(op);
 const ui=source.models['/artifacts/console-ui-model.json'];
 let inserted=0;
 function visit(nodes){
   if(!Array.isArray(nodes))return;
   const at=nodes.findIndex(x=>x?.element==='option'&&x.attributes?.value==='setTitle');
   if(at>=0){
     nodes.splice(at+1,0,{element:'option',attributes:{value:op},children:[label]});
     inserted++;
   }
   for(const n of nodes)visit(n?.children);
 }
 visit(ui.document);
 assert.equal(inserted,1);
 const service=source.runtime.services['compiler.editDecision'];
 const fn=lib.kernel.functions.find(f=>f.service==='compiler.editDecision');
 const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
 assert.deepEqual(fn.layouts,[layout()]);
 const plan=service.output;
 // Encode the existing control-character list as one literal value. This
 // avoids emitting 34 expressions and preserves the projection node limit.
 const disallowed=plan.checks.find(c=>c.error==='INVALID_EDIT_TEXT').unless.$any[1].$all[2].$every;
 assert.deepEqual(disallowed.from,[...Array.from({length:32},(_,n)=>String.fromCharCode(n)),'\x7f','<']);
 disallowed.from={$get:[{$data:{list:disallowed.from}},'list']};
 const allowed=plan.bindings.find(([key])=>key==='allowed')[1].$get[0].$data;
 allowed[op]=[];
 const check=plan.checks.find(c=>c.error==='INVALID_TITLE').unless.$any[0];
 assert.deepEqual(check.$not,{$equal:[{$input:'input.op'},'setTitle']});
 check.$not={$any:[check.$not,{$equal:[{$input:'input.op'},op]}]};
 let title=plan.value.$branch;
 while(title&&title[0].$equal?.[1]!=='setTitle')title=title[2].$branch;
 assert.equal(title[1].key,'title');
 const publisher={$equal:[{$input:'input.op'},op]};
 title[0]={$any:[title[0],publisher]};
 title[1].target={$branch:[publisher,{$get:[{$input:'root'},'runtime','edgeDisplay','running']},title[1].target]};
 fn.layouts=[layout()];
}
