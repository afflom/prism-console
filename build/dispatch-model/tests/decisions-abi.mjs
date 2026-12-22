import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadHost,sourcePath} from './runtime.mjs';
import assert from 'node:assert/strict';
const doc=JSON.parse(readFileSync('build/decisions-seed.json'));
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel,readMethod,bodylessMethod,draftWrite,userInfoMethod,previewMethod,workspaceFailure};');
const model=()=>[sourcePath,'/artifacts/prism-runtime-library.json'].map(p=>JSON.parse(doc.assets[p].bodyText));
const op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const wat=op('print',Buffer.from(doc.wasmBase64,'base64')).toString();
import {edits,bootstrap} from './decisions-inputs.mjs';
import {createHash} from 'node:crypto';
import Ajv from 'ajv';
assert.equal(createHash('sha256').update(JSON.stringify(doc)).digest('hex'),bootstrap);
const methods={readMethod:['GET','HEAD'],previewMethod:['GET','HEAD'],bodylessMethod:['GET','HEAD','OPTIONS'],
 userInfoMethod:['GET','POST'],draftWrite:['put','patch_graph','put_artifact']};
const samples=['GET','POST','HEAD','OPTIONS','PUT','DELETE','PATCH','TRACE','get','put','patch_graph','put_artifact','get_artifact','',null,undefined,'__proto__',{},401,403,404,'401'];
for(const value of samples){
 for(const [method,list] of Object.entries(methods))assert.equal(host[method](value),list.includes(value));
 assert.equal(host.workspaceFailure(value),[401,403].includes(value)?'WORKSPACE_ACCESS_DENIED':'WORKSPACE_CALL_FAILED');
}
console.log(samples.length*6,'edge decisions');
const schema=name=>JSON.parse(doc.assets['/mcp-manifest.json'].bodyText).tools.find(t=>t.name===name).inputSchema;
const valid=edits[0],refuse=[
 ...['','-bad',' 1','constructor','prototype','prism-settings','prism-profile','Core','a'.repeat(49),'__proto__','x\n','x);','https://example.com',{},0,null].map(value=>({...valid,value})),
 ...['assets','slot','layouts','dependencies','authority','service','path'].map(key=>({...valid,[key]:true})),
 {...valid,control:'drawer.none'}];
for(const item of [schema('prism_compile').then.properties.context.properties.edits.items,schema('prism_workspace_draft').properties.edits.items]){
 const validate=new Ajv({strict:false}).compile(item);
 for(const intent of edits)assert.ok(validate(intent),JSON.stringify(validate.errors).slice(0,130));
 for(const intent of refuse)assert.equal(validate(intent),false,JSON.stringify(intent));
}
const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "install" (func 827)))');
const key=(value,group='core')=>({op:'defineProjection',value,control:'drawer.'+group});
for(const portable of [false,true]){
 const env=host.createHostEnv(),mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
 const [s,l]=model(),args=[env.alloc(s),env.alloc(l)];
 const call=e=>env.get(instance.exports.install(...args,env.alloc(e)));
 const original=JSON.stringify([s,l]),invalid={error:'INVALID_PROJECTION_CONTRACT'},stale={error:'STALE_PROJECTION_TARGET'};
 for(const intent of refuse)assert.deepEqual(call(intent),invalid,JSON.stringify(intent));
 assert.deepEqual(call(key('prism-compiler','tools')),stale);
 assert.deepEqual(call(key('unknown','apps')),stale);
 assert.ok(original===JSON.stringify([s,l]));
 const ok={value:true};
 const change=e=>{
  assert.deepEqual(call(e),ok);
  assert.equal(s.library,'blake3:'+host.blake3Hex(Buffer.from(JSON.stringify(l))));
 };
 change(key('future-prism'));
 change(key('future-prism','tools'));
 assert.deepEqual(l.drivers.drawer.cases.at(-1),{match:'future-prism',result:'tools'});
 change(key('future-prism','apps'));
 assert.ok(original===JSON.stringify([s,l]));
 for(const e of edits)change(e);
 const child=JSON.parse(readFileSync('build/decisions-child.json'));
 assert.ok(JSON.stringify(l)===child.assets['/artifacts/prism-runtime-library.json'].bodyText);
 assert.ok(JSON.stringify(s)===child.assets[sourcePath].bodyText);
 // Ensure that the control dispatcher preserves the previous editor.
 change({op:'defineProjection',control:'measure.services',value:'Count compiler'});
 assert.equal(l.kernel.functions.at(-1).service,'compiler.measure.Count');
 const full=l.drivers.drawer.cases;
 while(full.length<64)full.push({match:'app-'+full.length,result:'tools'});
 const snapshot=JSON.stringify([s,l]);
 assert.deepEqual(call(key('overflow')),stale);
 assert.ok(snapshot===JSON.stringify([s,l]));
 console.log(portable?'portable':'native',refuse.length+3,'refusals, new rule, reassignment, exact reset, two edits and prior editor');
}

// Compare just the pure grouping functions. The old classifier comes from the
// preceding bundle and the new ones from the installed and edited renderer.
import {parse} from 'acorn';
import {runInNewContext} from 'node:vm';
function functions(bundle,names){
 const script=bundle.assets['/manager-app.js'].bodyText;
 const rows=parse(script,{ecmaVersion:'latest',sourceType:'module'}).body
  .filter(x=>x.type==='FunctionDeclaration'&&names.includes(x.id.name));
 assert.equal(rows.length,names.length);
 return runInNewContext(rows.map(x=>script.slice(x.start,x.end)).join('\n')+'\n({'+names.join(',')+'})',{},
   {contextCodeGeneration:{strings:false,wasm:false},timeout:500});
}
const older=readFileSync('build/measure-child.json');
assert.equal(createHash('sha256').update(older).digest('hex'),'9b65a21bc41550750aa1efaad8217dad0c3c88df8c1eead56535c017d0a67bb0');
const original=functions(JSON.parse(older),['prismGroupOf']);
const active=functions(doc,['prismGroupOf','drawerJourney','drawerCapability']);
const updated=functions(JSON.parse(readFileSync('build/decisions-child.json')),['prismGroupOf']);
let count=0;
for(const id of [...model()[1].drivers.drawer.cases.map(r=>r.match),'future-app',undefined,0,null,'constructor','__proto__'])
 for(const personal of [true,false])for(const group of [undefined,'core','personal','tools','apps','']){
  const p={id,personal,group},initial=original.prismGroupOf(p);
  assert.equal(active.prismGroupOf(p),initial);
  const moved=!personal&&!group&&edits.some(e=>e.value===id);
  assert.equal(updated.prismGroupOf(p),moved?'core':initial);
  count++;
 }
for(const mode of ['app-stage','stage',undefined,null,0,'']){
 assert.equal(active.drawerJourney(mode),mode==='app-stage'?'J-28-personal-prism-app-launch':'J-03-hiding-app-drawer');
 assert.equal(active.drawerCapability(mode),mode==='app-stage'?'prism_render_media|prism_run_app':'none');
}
console.log(count,'browser comparisons and 12 launch metadata checks');
