// Reuse the deterministic transport and actual page/drawer functions.
import assert from 'node:assert/strict';
import {load,inspect} from './namespace-refresh.mjs';
import {browserOrderImage,orderedRefreshImage,namespaceRefresh} from '../verifier/signing-journey.mjs';
import {matchBrowsingHelpers,browsingPart,drawerOrderDigests} from '../verifier/browsing.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {parse} from 'acorn';
const parent=load('namespace-refresh',namespaceRefresh);
const joined=process.argv.includes('--browser-order');
const child=joined?load('browser-order',browserOrderImage):load('drawer-order',orderedRefreshImage);
const tick=()=>new Promise(done=>setImmediate(done));
function response(kind,uri){
 const containers=[{uri}];
 return kind==='page'?{containers}:{namespacePrisms:{containers}};
}
async function start(t,kind){
 const index=t.keys.length,p=t[kind]();
 t.keys[index].resolve('key');await tick();
 const reply=(kind==='page'?t.asks:t.syncs).at(-1);
 return async(uri,fail=false)=>{
  if(!fail)reply.resolve(response(kind,uri));
  else reply.reject(Error('failed read'));
  if(fail&&kind==='sync')await assert.rejects(p,/failed read/);
  else await p;
 };
}
async function pair(image,first,second,late,fail){
 const t=image.open();
 const older=await start(t,first),newer=await start(t,second);
 if(late)await newer('new',fail);
 await older('old');
 if(!late)await newer('new',fail);
 return t;
}
for(const first of ['page','sync'])for(const late of [false,true]){
 const second=first==='page'?'sync':'page';
 assert.deepEqual((await pair(parent,first,second,late,true)).drawer(),[]);
 for(const fail of [false,true]){
  const t=await pair(child,first,second,late,fail);
  assert.deepEqual(t.drawer(),[fail?'old':'new']);
  if(first==='page')assert.deepEqual(t.list,['old']);
  else assert.deepEqual(t.notes,[fail?'personalFailed':'personalList']);
 }
}
for(const late of [false,true])for(const fail of [false,true]){
 const t=await pair(child,'sync','sync',late,fail);
 assert.deepEqual(t.drawer(),[fail?'old':'new']);
}
for(const kind of ['page','sync'])for(const key of ['original','other',undefined]){
 const t=child.open();
 t.state.custody.publicKeyRaw='original';
 const finish=await start(t,kind);
 t.state.custody={keyPair:{privateKey:true},publicKeyRaw:key};
 await finish('valid');
 const expected=key==='original'?['valid']:[];
 assert.deepEqual(t.drawer(),expected);
 if(kind==='page')assert.deepEqual(t.list,expected);
}
for(const image of [parent,child]){
 const t=image.open(),finish=await start(t,'sync');
 await finish('uor://only/');
 const [app]=t.state.installedPrisms;
 assert.equal(app.name,image===parent?null:'');
 if(image===child)assert.equal(app.name.slice(0,1).toLowerCase(),'');
}
for(const image of [parent,child]){
 const t=image.open();
 t.state.installedPrisms=[{uri:'system'}];
 t.state.custody.publicKeyRaw='alice';
 const first=await start(t,'page');await first('alice-app');
 assert.deepEqual(t.drawer(),['system','alice-app']);
 assert.deepEqual(t.list,['alice-app']);
 assert.equal(t.status.textContent,'personalList');
 // The vault returns a new object for the same key. A failed read must
 // preserve that owner's previous success.
 await t.reload('alice');
 t.keys[1].resolve('alice');await tick();
 t.syncs[0].reject(Error('retry'));await tick();
 assert.deepEqual(t.drawer(),['system','alice-app']);
 assert.deepEqual(t.list,['alice-app']);
 t.renders.length=0;
 await t.reload('bob');
 t.openDrawer();
 const stale=image===parent;
 const expected=stale?['system','alice-app']:['system'];
 assert.deepEqual(t.drawer(),expected);
 assert.deepEqual(t.list,stale?['alice-app']:[]);
 assert.equal(t.status.textContent,stale?'personalList':'');
 assert.ok(t.renders.length);
 for(const painted of t.renders)assert.deepEqual(painted,expected);
 assert.equal(t.keys.length,4);
 t.keys[2].resolve('bob');t.keys[3].resolve('bob');await tick();
 assert.equal(t.syncs.length,stale?2:3);
 for(const reply of t.syncs.slice(1))reply.reject(Error('offline'));
 await tick();
 assert.deepEqual(t.drawer(),expected);
 const retry=await start(t,'sync');await retry('bob-app');
 assert.deepEqual(t.drawer(),['system','bob-app']);
 assert.deepEqual(t.list,stale?['alice-app']:[]);
 assert.equal(t.status.textContent,stale?'personalList':'');
}
console.log('Both page/sync orders, newer failures, reloaded keys and empty app names checked');
const {bundle}=child;
const source=JSON.parse(bundle.assets[sourcePath].bodyText);
const drivers=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).drivers;
const text=bundle.assets['/manager-app.js'].bodyText;
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
matchBrowsingHelpers(tree,text,source.runtime.browsing);
for(const name of Object.keys(drawerOrderDigests)){
 const n=tree.body.find(n=>(n.id?.name??n.declarations?.[0].id.name)===name);
 const changed=text.slice(0,n.end-1)+' '+text.slice(n.end-1);
 assert.throws(()=>matchBrowsingHelpers(parse(changed,{ecmaVersion:'latest',sourceType:'module'}),changed,source.runtime.browsing),/Changed browsing helper/);
}
browsingPart(source,drivers);
const changes=[m=>m.collection.order='start',m=>m.collection.credential='other',m=>delete m.records.personal.name.other];
const compiler=process.argv.includes('--compiler');
const host=compiler&&await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const kernel=compiler&&await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
for(const change of changes){
 const different=structuredClone(source);
 change(different.runtime.browsing);
 assert.throws(()=>browsingPart(different,drivers),/Unreviewed browsing rules/);
 if(compiler)for(const portable of [false,true]){
  const inputs=new Map(kernel.assets);
  inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(different))});
  const run=await boot(host,kernel.wasmBytes,inputs,portable);
  const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.equal(r.isError,true);
  assert.equal(r.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
 }
}
const before=inspect(parent),after=inspect(child);
assert.deepEqual(after.approvals,before.approvals);
assert.equal(after.open,before.open+(joined?5:1));
console.log(before.open,'open before,',after.open,'after');
console.log('Unchanged approvals, four changed helpers and three changed models refused',compiler?'on both engines':'by verifier');
