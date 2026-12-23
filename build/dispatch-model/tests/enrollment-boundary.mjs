// Trace the unbound 1.52.0 handoff before any credential or upload.
// No network, installation, signature or change to the declaration.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';

const raw=readFileSync('build/reader-signing.json');
const sha=data=>createHash('sha256').update(data).digest('hex');
assert.equal(sha(raw),'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0');
const {assets}=JSON.parse(raw);
const doc=name=>JSON.parse(assets['/artifacts/'+name+'.json'].bodyText);
const {runtime}=doc('prism-workspace-source');
const {workspaceEditor:desk,signingJourney:signing,handoffReview:handoffModel,services}=runtime;
const caps=doc('runtime-capabilities');
assert.equal(caps.hostToolchainRequired,false);
assert.equal(caps.inPrismRuntimeComplete,false);
assert.equal(caps.graphicalAuthoringOnly,false);
assert.equal(sha(assets['/artifacts/runtime-capabilities.json'].bodyText),
 'a6ba195aa2850eeb71aefb48fb12582520097d7dba3aad0e6f6843ca5a781672');
for(const [area,names] of Object.entries({
 enrollment:['account.enrollment','account.authenticate','account.verifiedIdentity'],
 authority:['namespace.authority','authority.canMaintain','authority.ownsKey'],
 delegation:['delegation.verify','agent.revisionAccess','agent.permit','agent.workspace'],
 resume:['draft.open','draft.seal','agent.stored'],
 generation:['compiler.emitProgram','compiler.portableTables','compiler.planeProgram','compiler.assembleImage'],
 submission:['compiler.handoff','release.prepareDelta','release.checkArtifacts','release.submit'],
 review:['release.review','release.approval','release.promotion']
})){
 for(const name of names)assert.ok(services[name],name);
 console.log(area,names.join(', '));
}
assert.deepEqual(desk.compiler,['prism_compile','rebuild_workspace']);
assert.ok(JSON.stringify(desk.flows.reopen).includes('open_revision'));
assert.ok(JSON.stringify(services['compiler.handoff']).includes('{"$get":[{"$input":"context"},"operations"]}'));
const text=assets['/manager-app.js'].bodyText,html=assets['/index.html'].bodyText;
assert.match(html,/Graph operations \(JSON array\)<input id="workspace-operations" type="text"/);
assert.equal(text.split('workspace-operations').length,2);
assert.ok(text.includes('{"field":"workspace-operations","fallback":""}'));
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
function emitted(name){
 const hits=tree.body.map(n=>n.declaration??n).filter(n=>(n.id?.name??n.declarations?.[0].id.name)===name);
 assert.equal(hits.length,1,name);
 return text.slice(hits[0].start,hits[0].end);
}
// Run the served editor instructions for the two input rows. The draft,
// its summary and the form preview are separate from these operations.
const env={desk,handoffModel,requireMatch:(ok,message)=>{if(!ok)throw Error(message)}};
const code=['graphValue','handoffRule','journeyIs','journeyText','deskStep','deskValue','reviewStep'].map(emitted).join('\n');
const {deskStep,deskValue,reviewStep}=Function(...Object.keys(env),code+'\nreturn {deskStep,deskValue,reviewStep}')(...Object.values(env));
const [,preview,describe,parseRow]=desk.flows.handoff;
assert.equal(preview.check,'drafted');
assert.equal(describe.check,'described');
assert.deepEqual(parseRow.let.operations,['parse','operations']);
function operations(value){
 const facts={summary:'Reviewed change',operations:value};
 for(const [name,expr] of Object.entries(describe.let))facts[name]=deskValue(expr,facts);
 deskStep(describe.check,facts);
 const batch=deskValue(parseRow.let.operations,facts);
 reviewStep('operations',{count:Array.isArray(batch)&&batch.length,supplied:0});
 return batch;
}
assert.throws(()=>operations(' '),/Enter a change summary and the graph operations/);
assert.throws(()=>operations('['),SyntaxError);
assert.throws(()=>operations('[]'),/Remove supplied Testnet telemetry/);
const batch=[{op:'upsert_concern',prism:'otel',payload:{id:'example'}}];
assert.deepEqual(operations(JSON.stringify(batch)),batch);
assert.ok(signing.flows.submitting.some(s=>s.check==='release'&&s.do==='stageRelease'));
assert.match(emitted('checkedGraphOperations'),/await attachSuccessor\(release,replayLedgers.get\(answer\)\)/);
assert.match(emitted('attachSuccessor'),/fetch\(policy.endpoint/);
assert.equal(handoffModel.successor.endpoint,'/reviewed-successor');
assert.equal(handoffModel.successor.ledgerHeader,'x-prism-ledger');
assert.deepEqual(Object.keys(assets).filter(k=>assets[k].bodyText?.includes('/reviewed-successor')).sort(),
 ['/artifacts/prism-workspace-source.json','/manager-app.js']);
for(const name of ['standards-conformance-witness','capability-conformance-transcript'])
 assert.equal(doc(name).allPassed,false);
console.log('Supplied operations passed the input guard only. Blank, malformed and empty input refused. Both evidence assets are pending.');
