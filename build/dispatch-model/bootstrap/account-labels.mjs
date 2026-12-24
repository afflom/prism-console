// Extend the account display image with editable notification labels.
import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import account from '../models/account-display.json' with {type:'json'};
const pack=x=>Buffer.from(JSON.stringify(x));
const hash=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/account-display.json');
assert.equal(hash(raw),'4d739dc40a6b704d4cc558471c05401a86ba19aac89bbdf47c43335af5a8b8ea');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
import {canonical} from '../verifier/canonical.mjs';
const ui=source.models['/artifacts/console-ui-model.json'];
const display=ui.configuration.display.account;
assert.deepEqual(display,account);
display.labels={};
const fields=source.graph.authoring.fields;
const item=source.graph.contextSchema.properties.edits.items;
const contract=item.allOf.find(x=>x.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum;
const service=source.runtime.services['compiler.editDecision'];
const fn=lib.kernel.functions.find(f=>f.service==='compiler.editDecision');
const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
assert.deepEqual(fn.layouts,[layout()]);
const plan=service.output;
const allowed=plan.bindings.find(([key])=>key==='allowed')[1].$get[0].$data;
const keys={},options=[];
for(const row of display.switches){
 const [key,,,label]=row;
 const op='set'+key[0].toUpperCase()+key.slice(1)+'Label';
 assert.ok(!fields[op]&&!allowed[op]);
 display.labels[key]=row.pop();
 keys[op]=key;
 allowed[op]=[];
 fields[op]={label:label+' button label',type:'text',edit:{op}};
 item.properties.op.enum.push(op);
 contract.push(op);
 options.push({element:'option',attributes:{value:op},children:[fields[op].label]});
}
let inserted=0;
function visit(nodes){
 if(!Array.isArray(nodes))return;
 const at=nodes.findIndex(n=>n?.element==='option'&&n.attributes?.value==='setPublisherTitle');
 if(at>=0){nodes.splice(at+1,0,...options);inserted++}
 for(const n of nodes)visit(n?.children);
}
visit(ui.document);
assert.equal(inserted,1);
const key={$get:[{$data:keys},{$input:'input.op'}]};
plan.value={$branch:[{$present:key},{
 target:{$get:[{$input:'ui'},'configuration','display','account','labels']},
 key,value:{$input:'input.value'}
},plan.value]};
fn.layouts=[layout()];
const parts=lib.drivers.controller;
const index=parts.findIndex(p=>typeof p==='string'&&p.includes('of display.switches'));
assert.ok(index>=0);
parts[index]=parts[index].replace('[key,id,button,label]','[key,id,button]').replace('txt(button,label+', 'txt(button,display.labels[key]+');
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const call=await boot(host,wasmBytes,assets);
const r=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!r.isError,r.structuredContent.code);
assert.equal(r.structuredContent.releaseReady,false);
parse(r.structuredContent.bundle.assets['/manager-app.js'].bodyText,{ecmaVersion:'latest',sourceType:'module'});
const child=pack(r.structuredContent.bundle);
assert.ok(child.length<8388608);
writeFileSync('build/account-labels.json',child);
console.log(hash(child),child.length);
