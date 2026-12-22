import {cutSeed,statementSeed} from '../verifier/browser-release.mjs';
// Exercise the actual decision and envelope functions without any signer,
// ledger, credentials or network. Only add test exports to an in-memory copy.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost,sourcePath} from './runtime.mjs';
import {reviewCandidate,reviewDecision} from '../verifier/release-statements.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {routeSeed} from '../verifier/routes.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const cuts=process.argv.includes('--cuts'),browser=cuts||process.argv.includes('--browser');
const profile=cuts?'cuts':browser?'statements':'route';
const raw=readFileSync('build/'+profile+'-seed.json');
const installation=cuts?cutSeed:browser?statementSeed:routeSeed;
assert.equal(sha(raw),installation);
const doc=JSON.parse(raw),asset=k=>JSON.parse(doc.assets[k].bodyText);
const kernel=asset('/artifacts/prism-runtime-library.json').kernel;
const source=asset(sourcePath),namespace=source.graph.handoff.target;
const testBrowser=browser?(await import('./statement-browser.mjs')).statementBrowser(doc):null;
const base=source.parentRevision;
assert.match(base,/^[0-9a-f]{64}$/);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const wat=op('print',Buffer.from(doc.wasmBase64,'base64')).toString();
const exposed=['record.kappa','statement.envelope','release.approval','release.promotion','release.nextMinor'].map(k=>{
 const slot=kernel.functions.findIndex(f=>f.service===k);
 assert.ok(slot>=0);
 return '(export "'+k+'" (func '+(slot+kernel.imports.length)+'))';
});
const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+exposed.join('')+')');
async function check(portable){
 const env=host.createHostEnv();
 const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const instance=await host.instantiateKernel(mod,env.imports);
 env.attach(instance);
 const run=(key,...args)=>env.get(instance.exports[key](...args.map(env.alloc)));
 const targetVersion=run('release.nextMinor',source.version);
 assert.equal(targetVersion,'1.53.0');
 const summary='Independent local review · Δ',operations=[{op:'upsert_concern',prism:'otel',payload:{id:'trial',summary}}];
 const candidateRevision=sha(canonical({baseRevision:base,operations}));
 const core={type:'uor.graph.delta-candidate.v1',namespace,expectedRevision:base,targetVersion,summary,operations,candidateRevision};
 const record={predicate:{...core,releaseKappa:run('record.kappa',core)}};
 let refused=0,browserRefused=0;
 function envelope(kind,path,predicate){
   const e=run('statement.envelope',namespace,sha(namespace+'#pure-kappa-ledger-v1'),namespace+path,sha(canonical(predicate)),kind,predicate);
   const payload=Buffer.from(e.payloadBase64,'base64');
   assert.deepEqual(JSON.parse(payload),e.document);
   const header=Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' ');
   assert.ok(Buffer.concat([header,payload]).equals(Buffer.from(e.paeBase64,'base64')));
   return e;
 }
 function altered(statement,verify){
   for(const change of [
     x=>x.subject[0].digest.sha256='9'.repeat(64),x=>x.subject[1].digest.sha256='8'.repeat(64),
     x=>x.subject[0].name='uor://fixture',x=>x.subject[1].name+='/other',
     x=>x.subject.reverse(),x=>x.subject.push(x.subject[1]),x=>x.predicateType+='/other',x=>x.extra='unreviewed',
     x=>{x.predicate.targetVersion='99.0.0';x.subject[1].digest.sha256=sha(canonical(x.predicate))}
   ]){
     const bad=structuredClone(statement);change(bad);assert.throws(()=>verify(bad));refused++;
   }
 }
 const proposal=envelope('release-candidate','/release/'+record.predicate.releaseKappa,record.predicate);
 const verify=statement=>reviewCandidate(statement,namespace,base,operations,summary,targetVersion);
 const release=verify(proposal.document);
 altered(proposal.document,verify);
 record.uuid='3f28651b144fe93c'+sha(Buffer.from(proposal.payloadBase64,'base64'));
 for(const kind of ['approval','promotion']){
   const predicate=kind==='approval'?run('release.approval',record):run('release.promotion',record,base);
   const frame=envelope(kind==='approval'?'release-approval':'channel-promotion','/'+kind+'/'+record.uuid,predicate);
   const statement=frame.document;
   if(testBrowser)browserRefused+=await testBrowser(frame,{...release,expectedRevision:base,candidateUuid:record.uuid},kind);
   const review=value=>reviewDecision(value,kind,namespace,record.uuid,release,base);
   review(statement);altered(statement,review);
 }
 assert.equal(refused,27);
 if(browser)assert.equal(browserRefused,24);
 return {refused,...(browser?{browserRefused}:{}),reviewed:3,candidateRevision,releaseKappa:release.releaseKappa};
}
const native=await check(false);
globalThis.gc?.();
assert.deepEqual(await check(true),native);
writeFileSync(browser?'build/'+profile+'-review.json':'build/route-statements.json',JSON.stringify({installation,...native,engines:['native','portable'],
 scope:'Isolated Wasm functions with additional test exports. No signing or publication.'},null,2)+'\n');
console.log('Both engines reproduced 3 release statements and review rejected 27 altered records per engine.');
