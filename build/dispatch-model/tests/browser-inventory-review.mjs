import {reviewGrants} from '../verifier/grants-review.mjs';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {input,output,reviewedChild} from './migration-inputs.mjs';
import {checkInventory,checkSession,compareOutcomes} from '../verifier/browser-inventory-review.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
const bytes=readFileSync(input);
assert.equal(sha(bytes),reviewedChild);
const bundle=JSON.parse(bytes),dir=output+'/';
const graph=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).userJourneys;
const policy=JSON.parse(readFileSync('verifier/policy.json'));
checkInventory(graph,policy.browser);
const observed=new Map(),suites={},files=new Map();
for(const suite of ['browser','offline','admission','grants','onboarding','personal','flow-journey','studio','navigation','handoff']){
  if(!existsSync(dir+suite+'.run')){suites[suite]='not run';continue}
  const run=JSON.parse(readFileSync(dir+suite+'.run'));
  assert.equal(run.suite,suite);assert.equal(run.bundleSha256,reviewedChild);
  suites[suite]=run.status===0?'passed':'failed';
  if(run.status!==0)continue;
  for(const {name,sha256} of run.reports){
    assert.ok(/^[\w-]+\.json$/.test(name)&&!files.has(name));
    const raw=readFileSync(dir+name);
    assert.equal(sha(raw),sha256);
    const data=JSON.parse(raw);
    assert.equal(data.bundleSha256,reviewedChild,name);
    files.set(name,{data,sha256});
    if(name==='protocol-handoff.json')continue;
    for(const row of data.observations??(data.id?[data]:[])){
      assert.ok(!observed.has(row.id)&&policy.browser.includes(row.id),row.id);
      observed.set(row.id,{row,receipt:sha256,suite});
    }
  }
}
const grants=files.get('grants-report.json')?.data;
if(grants)reviewGrants(bundle,reviewedChild,graph,grants);
const session=files.get('session-journeys.json')?.data;
checkSession(graph,session,reviewedChild);
const {data:personal,sha256}=files.get('personal-report.json');
const handoff=personal.diagnostic.handoff;
assert.deepEqual(handoff.evidence.steps,[{step:'draft',private:true,durable:true},
  {step:'revision',parentMatches:true,rebased:true},{step:'queue',sameOperations:true},{step:'dismiss',absent:true}]);
assert.equal(handoff.pass,true);
observed.set(handoff.id,{row:handoff,receipt:sha256,suite:'personal'});
const flow=files.get('flow-report.json').data;
assert.deepEqual(flow.sent,flow.restored);assert.ok(flow.elapsed>3000);
assert.equal(flow.tamper,'FLOW_CHECKPOINT_SEAL_MISMATCH');
const integrity=files.get('probe-integrity.json').data;
assert.ok(integrity.changedModelRefused&&integrity.rejected>=137);
const partial=files.get('protocol-handoff.json');
if(partial){
  const [draft,release]=partial.data.diagnostics;
  assert.ok(draft.pass&&!release.pass);
  const verifiedDraft=partial.data.observations.find(x=>x.id===draft.id);
  assert.equal(verifiedDraft.dismissed,true);
  observed.set(draft.id,{row:verifiedDraft,suite:'handoff',receipt:partial.sha256});
  const row=partial.data.observations.find(x=>x.id===release.id);
  observed.set(row.id,{row,suite:'handoff',receipt:partial.sha256});
}
const gaps=new Map([
 ['J-29-zero-host-web-agent-release-handoff','Complete bundle and kernel-head staging has no publisher receipt.'],
 ['J-32-onboarding-oidc-link-and-verify','Token verification used a provider fixture.'],
 ['J-28-multi-account-oidc-and-chatgpt-mcp-auth','The isolated identity provider cannot attest to live ChatGPT authorization.'],
 ['J-33-onboarding-assistant-connect','Delegation used disposable identities. Live assistant reconnection remains unverified.'],
 ['J-24-race-free-causal-consistency-and-preview','Promotion stopped before deployment in the fixture.']
]);
const outcomes=graph.map(({id,steps,postcondition})=>{
  const {row,receipt,suite}=observed.get(id)??{};
  const sessionPassed=session.rows.some(r=>r.id===id&&r.pass);
  const controls=row?.steps??(row===flow?['/graphql','execute_graphql','prism_flow_run']:[]);
  const results=steps.map(control=>({control,observed:controls.includes(control)}));
  const reason=gaps.get(id)??(!row?'No independent report.':!sessionPassed?'No passing session readback.':
    results.some(x=>!x.observed)?'Missing step evidence.':undefined);
  return {id,suite,status:reason?'incomplete':'observed',reason,sessionPassed,postcondition,steps:results,receipt};
});
compareOutcomes(graph,outcomes);
const refused=[];
function refuse(label,run){assert.throws(run,assert.AssertionError);refused.push(label)}
refuse('removed',()=>checkInventory(graph.slice(1),policy.browser));
refuse('substituted',()=>checkInventory([graph[1],...graph.slice(1)],policy.browser));
refuse('missing result',()=>checkSession(graph,{...session,rows:session.rows.slice(1)},reviewedChild));
refuse('duplicate',()=>checkSession(graph,{...session,rows:[...session.rows,session.rows[0]]},reviewedChild));
refuse('wrong candidate',()=>checkSession(graph,{...session,bundleSha256:'0'.repeat(64)},reviewedChild));
const broken=structuredClone(session);broken.rows[0].pass=false;
refuse('failed postcondition',()=>checkSession(graph,broken,reviewedChild));
const changed=structuredClone(graph);changed[0].postcondition='Always succeeds';
refuse('changed postcondition',()=>checkInventory(changed,policy.browser));
if(grants){
 const altered=structuredClone(grants);
 altered.versions[1]=true;
 refuse('minor treated as patch',()=>reviewGrants(bundle,reviewedChild,graph,altered));
 if(grants.patchRule)refuse('missing operator rule',()=>reviewGrants(bundle,reviewedChild,graph,{...grants,patchRule:undefined}));
}
const runner=await chromium.launch({executablePath:process.env.CHROMIUM});
const engine=runner.version();await runner.close();
const ids=status=>outcomes.filter(x=>x.status===status).map(x=>x.id);
const report={bundleSha256:reviewedChild,environment:{engine,node:process.version,platform:process.platform,ledger:'fixture'},
  expected:policy.browser,baseline:policy.browser.slice(0,28),additional:policy.browser.slice(28),
  observed:ids('observed'),incomplete:ids('incomplete'),sessionPassed:session.rows.map(x=>x.id),
  suites,refused,probeRejections:integrity.rejected,outcomes,releaseReady:false};
writeFileSync(dir+'inventory.json',JSON.stringify(report,null,2)+'\n');
console.log('Incomplete',report.incomplete);
if((report.incomplete.length||Object.values(suites).some(s=>s!=='passed'))&&!process.argv.includes('--diagnostic'))process.exitCode=1;
