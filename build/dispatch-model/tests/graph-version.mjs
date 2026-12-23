import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {graphConsumer,graphVersionImage,grantVersionImage,versionSites} from '../verifier/graph-version.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {grantPolicyImage,combinedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {reviewConfig} from '../verifier/browser-release.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';

const sha=v=>createHash('sha256').update(v).digest('hex');
function fixture(name,pin){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),pin);
 const bundle=JSON.parse(bytes),source=JSON.parse(bundle.assets[sourcePath].bodyText);
 const text=bundle.assets['/manager-app.js'].bodyText;
 const nodes=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body;
 const part=name=>{
  const found=nodes.filter(n=>(n.id??n.declarations?.[0].id)?.name===name);
  assert.equal(found.length,1);
  return text.slice(found[0].start,found[0].end);
 };
 const code=part('releaseReview');
 const config=Function(part('reviewProtocol')+'return reviewProtocol;')();
 assert.deepEqual(config,reviewConfig(source));
 const open=Function('return '+code)();
 return {bundle,source,config,code,open:policy=>open({...config,policy},{},{})};
}
const joined=process.argv[2]==='--grant-version';
const parent=joined?fixture('grant-policy',grantPolicyImage):fixture('combined-enrollment',combinedEnrollmentImage);
const child=joined?fixture('grant-version',grantVersionImage):fixture('graph-version',graphVersionImage);
const edge='/artifacts/edge-translator-shim.js';
assert.deepEqual(child.bundle.assets[edge],parent.bundle.assets[edge]);
assert.equal(sha(child.code),graphConsumer);
const copy=structuredClone(child.config);
delete copy.policy.version;
assert.deepEqual(copy,parent.config);
const mutations=[v=>v.amount=2,v=>v.advance=0,v=>v.reset[0]=1,v=>v.components=2];
const compiler=process.argv[joined?3:2]==='--compiler';
assert.equal(process.argv.length,(compiler?3:2)+Number(joined));
if(compiler){
 const {bundle}=child,host=await loadHost(bundle.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 for(const edit of mutations){
  const source=structuredClone(child.source);
  edit(source.graph.authoring.releasePolicy.version);
  const inputs=new Map(assets);
  inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(source))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,inputs,portable);
   const reply=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(reply.isError,true);
   assert.equal(reply.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
  }
  console.log('Both engines refused',edit.toString());
 }
 process.exit(0);
}
const old=parent.open(parent.config.policy),next=child.open(child.config.policy);
const target=(review,version)=>{
 try{return review.graphTarget(version)}catch(e){return e.message}
};
const cases=[null,undefined,{},true,0,'','1.52.0','1.51.99','v1.53.0','1.53.0-alpha','1.9007199254740991.0','1.9007199254740992.0','1.2147483647.0'];
for(let n=0;n<3000;n++){
 const v=[n%8,n%197,n%31].join('.');
 cases.push(v,v+'\n','0'+v,v+'.0');
}
for(const v of cases)assert.equal(target(next,v),target(old,v));
assert.equal(next.graphTarget('1.52.0'),'1.53.0');
assert.equal(next.graphTarget('1.2147483647.0'),'1.2147483648.0');
assert.throws(()=>next.graphTarget('1.9007199254740991.0'),/Invalid version/);
for(const edit of mutations){
 const source=structuredClone(child.source);
 const policy=source.graph.authoring.releasePolicy;
 edit(policy.version);
 assert.throws(()=>reviewConfig(source),/Unreviewed version policy/);
 assert.notEqual(target(child.open(policy),'2.99.8'),'2.100.0');
}
const stale=structuredClone(child.source);
stale.runtime.services['compiler.controller']=parent.source.runtime.services['compiler.controller'];
assert.throws(()=>reviewConfig(stale),/Changed version guard/);
const marker='function graphTarget(version){';
const instrumented=Function('return '+child.code.replace(marker,marker+"throw Error('fallback');"))();
const {compare}=instrumented(child.config,{},{});
for(const route of ['scm','mcp']){
 const probe=(kind,version,targetVersion)=>compare(null,{kind,route,version,vars:{expectedRevision:'a'.repeat(64),targetVersion}});
 await assert.rejects(probe('kernel','1.51.0','1.52.0'),/Refresh the proposal parent/);
 await assert.rejects(probe('kernel','1.52.0'),/Version and release intent disagree/);
 await assert.rejects(probe('kernel','1.52.0','1.53.0'),/Reviewed changes are required/);
 await assert.rejects(probe('graph','1.52.0'),/fallback/);
}
console.log(cases.length,'same version outcomes. Both routes preserve explicit kernel targets.');
function inventory(bundle){
 const {callbacks,decisions}=runtimeReview(bundle);
 const reviewed=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 return {reviewed,rows:callbacks.modules.find(m=>m.path==='/manager-app.js').rows,open:decisions.counts.modelTargetCallbacks};
}
const after=inventory(child.bundle),before=inventory(parent.bundle);
assert.deepEqual(after.reviewed.filter(r=>!versionSites.some(site=>site[2]===r[3])),before.reviewed);
assert.equal(after.reviewed.length,before.reviewed.length+3);
assert.equal(after.open,before.open-3);
const page='/manager-app.js',tree=parse(child.bundle.assets[page].bodyText,{ecmaVersion:'latest',sourceType:'module',locations:true});
const check=primitiveReviewSnapshot(child.bundle),bare=structuredClone(after.rows);
for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
check(page,structuredClone(bare),tree);
for(const [entry,name,hash] of versionSites){
 for(const edit of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
  const rows=structuredClone(bare);
  const hit=rows.find(r=>r.entry===entry).callbacks.find(c=>c.sha256===hash);
  assert.equal(hit.name,name);
  edit(hit);
  assert.throws(()=>check(page,rows,tree),/Unreviewed host helper|Moved host helper/);
 }
}
console.log('Six owner and digest mutations refused.',after.reviewed.length,'reviewed',after.open,'open');
