// PR #26 review: derive one complete Testnet verdict from the 52-case inventory
// and actual results; exercise missing/duplicate/skipped/unexpected/stale/
// failed/unobserved and user-change refusals; feed the identical case inventory
// to the browser summary function, MCP, SCM admission and telemetry, including
// misleading telemetry alongside failing results.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
import {
  digest,
  hashCase,
  expectedCaseInventory,
  definitionsKappa,
  deriveTestnetVerdict,
  assertVerdict,
  historicalReconciliation,
  assertRedacted,
} from '../verifier/testnet-verdict.mjs';
import {testnetSuite} from '../verifier/testnet-witness.mjs';
import {canonical} from '../verifier/canonical.mjs';

const raw=fs.readFileSync(new URL('../build/handoff-files-child.json',import.meta.url));
const bundle=JSON.parse(raw);
assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const pair=crypto.generateKeyPairSync('ed25519');
const pub=pair.publicKey.export({format:'jwk'}).x;
const signer={
  pair,pub,
  subject:'uor://verdict-maintainer',
  cert:{subject:'uor://verdict-maintainer',publicKey:{raw:pub},role:'maintainer'},
};
{
  const claim=Buffer.from(JSON.stringify({sub:signer.subject,publicKeyRaw:pub,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  signer.bearer='Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),pair.privateKey).toString('base64url');
}
const kernel={
  publisherDirectory:fixtureDirectory(signer.cert),
  ...decoded,
  compiled:await host.compileKernel(decoded.wasmBytes),
  chunkManifest:new Map(),
  trustedKeys:new Set(),
};
const call=async(path,method,headers={},body=null,k=kernel)=>{
  const init={method,headers:{'content-type':'application/json',...headers}};
  if(body!==null&&body!==undefined)init.body=typeof body==='string'?body:JSON.stringify(body);
  const url=new URL('https://prism.uor.foundation'+path);
  const response=await host.runKernelRequest(k,null,new Request(url,init),url);
  const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
  return {status:response.status,text,json,result:json?.result,sc:json?.result?.structuredContent??json};
};
let requestId=1;
const mcp=(name,args,headers={})=>call('/mcp','POST',headers,{
  jsonrpc:'2.0',id:requestId++,method:'tools/call',params:{name,arguments:args},
});
const gql=(query,variables={},headers={})=>mcp('execute_graphql',{query,variables},headers);
const ensure200=async(reply,label)=>{
  reply=await reply;
  assert.equal(reply.status,200,label+': '+JSON.stringify(reply.json??reply.text).slice(0,400));
  return reply.sc;
};

const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const rawCases=source.runtime.services['testnet.inventory'].output.$cases;
assert.equal(rawCases.length,52);
const expectedCases=expectedCaseInventory(rawCases);
const definitions=definitionsKappa(expectedCases);
const managerScript=bundle.assets['/manager-app.js'].bodyText;
assert.ok(managerScript.includes('"definitions":"'+definitions+'"'),
  'manager-app testnetReview policy definitions mismatch '+definitions);
const historical=historicalReconciliation(expectedCases);
assert.equal(historical.reconciledPopulationCounts,true);
assert.equal(historical.publicObservationSeparate,true);
assert.equal(historical.historicalCounts[0].reportedDefects,29);
assert.equal(historical.historicalCounts[0].caseIds,null);
assert.equal(historical.historicalCounts[1].reportedDefects,44);
assert.equal(historical.historicalCounts[1].caseIds,null);
assert.equal(historical.currentFixtureSuite.caseIds.length,52);
assert.equal(historical.arithmetic.from29to44.delta,15);
assert.equal(historical.arithmetic.from44to52.delta,8);
assert.equal(historical.arithmetic.from29to44.addedCaseIds,null);
assert.equal(historical.arithmetic.from44to52.addedCaseIds,null);

const goodOps=[{
  op:'upsert_concern',prism:'otel',
  payload:{id:'v26-verdict',summary:'Admissible user change for Testnet verdict',pattern:'pat.semantic-graph-closure'},
}];
const goodReport=await ensure200(mcp('prism_verify_testnet',{operations:goodOps}),'verify testnet good');
assert.equal(goodReport.type,'uor.testnet.hoare-witness.v2');
assert.equal(goodReport.allPassed,true);
assert.equal(goodReport.plantedDefectsCaught,52);
assert.equal(goodReport.plantedDefectsTotal,52);
assert.equal(goodReport.ruleTableRankCount,42);
assert.equal(goodReport.closureGates,22);
assert.equal(goodReport.userOperationsEvaluated,true);
assert.equal(goodReport.userAdmissible,true);
assert.deepEqual(goodReport.userContradictions,[]);
assert.match(goodReport.batteryRevision,/^blake3:[a-f0-9]{64}$/);
assert.equal(goodReport.batteryRevision,digest(canonical(goodReport.plantedDefectInventory)));
assert.deepEqual(goodReport.plantedDefectInventory.at(-1),{id:'D-dynamic-rule-table',tested:0,caught:0});
const observedRows=goodReport.plantedDefectInventory.slice(0,-1);
assert.equal(observedRows.length,52);
for(const [i,row] of observedRows.entries()){
  assert.equal(row.id,expectedCases[i].id);
  assert.equal(row.caseKappa,expectedCases[i].caseKappa);
  assert.equal(row.caught,true);
}
const suite=testnetSuite(bundle);
assert.deepEqual(suite.review(goodOps,goodReport),{accepted:true,problems:[]});
const suiteRevision=suite.batteryRevision;
const verdictInput={expectedCases,observedResults:observedRows,suiteRevision,expectedSuiteRevision:suiteRevision,
  operationsAdmissible:goodReport.userAdmissible,userOperationsEvaluated:goodReport.userOperationsEvaluated,
  contradictions:goodReport.userContradictions};
const development=assertVerdict(deriveTestnetVerdict({...verdictInput,runKind:'development'}),{green:true});
assert.equal(development.suiteRevision,suiteRevision);
assert.deepEqual(development.caseIds,expectedCases.map(row=>row.id));
assert.equal(development.expectedCount,52);
assert.equal(development.observedCount,52);

// Empty operations report is green for the 52 defects, but the unified verdict
// requires an observed admissible user change.
const emptyReport=await ensure200(mcp('prism_verify_testnet',{}),'verify testnet empty');
assert.equal(emptyReport.allPassed,true);
assert.equal(emptyReport.userOperationsEvaluated,false);
assert.equal('userAdmissible' in emptyReport,false);
const strictUserGate=assertVerdict(deriveTestnetVerdict({
  ...verdictInput,runKind:'qualification',
  observedResults:emptyReport.plantedDefectInventory.slice(0,-1),
  suiteRevision:emptyReport.batteryRevision,expectedSuiteRevision:emptyReport.batteryRevision,
  operationsAdmissible:false,userOperationsEvaluated:emptyReport.userOperationsEvaluated,contradictions:[],
}),{green:false,reason:'unobserved-user-change'});

// Negative cases on the complete verdict derivation.
const negativeCases={};
const checkNegative=(label,override,reason,check)=>{
  const input={...verdictInput,runKind:'development',...override};
  const verdict=assertVerdict(deriveTestnetVerdict(input),{green:false,reason});
  if(check)check(verdict);
  negativeCases[label]={
    allPassed:verdict.allPassed,
    reasons:verdict.reasons,
    missing:verdict.missing,
    duplicate:verdict.duplicate,
    skipped:verdict.skipped,
    unexpected:verdict.unexpected,
    staleCases:verdict.staleCases,
    staleSuite:verdict.staleSuite,
    failed:verdict.failed,
    unobserved:verdict.unobserved,
  };
};
checkNegative('missing case digest',{observedResults:observedRows.map((r,i)=>i?r:{...r,caseKappa:undefined})},'stale');
checkNegative('missing binding',{expectedSuiteRevision:undefined},'stale');
checkNegative('malformed contradictions',{contradictions:null},'contradictions');
checkNegative('extra malformed row',{observedResults:[...observedRows,null]},'inventory-order');
checkNegative('claimed pass without observation',{observedResults:observedRows.map((r,i)=>i?r:{...r,observed:false})},'unobserved');
checkNegative('missing',{observedResults:observedRows.filter(row=>row.id!=='D-17')},'missing',
  verdict=>assert.deepEqual(verdict.missing,['D-17']));
checkNegative('duplicate',{observedResults:[...observedRows,observedRows[4]]},'duplicate',
  verdict=>assert.deepEqual(verdict.duplicate,['D-5']));
checkNegative('skipped',{observedResults:observedRows.map(row=>row.id==='D-3'?{...row,skipped:true}:row)},'skipped',
  verdict=>assert.deepEqual(verdict.skipped,['D-3']));
checkNegative('unexpected',{observedResults:[...observedRows,{id:'D-999',caught:true}]},'unexpected',
  verdict=>assert.deepEqual(verdict.unexpected,['D-999']));
checkNegative('stale suite',{expectedSuiteRevision:'blake3:'+'0'.repeat(64)},'stale',
  verdict=>assert.equal(verdict.staleSuite,true));
checkNegative('stale case',{observedResults:observedRows.map(row=>row.id==='D-6'?{...row,caseKappa:'blake3:'+'f'.repeat(64)}:row)},'stale',
  verdict=>assert.deepEqual(verdict.staleCases,['D-6']));
checkNegative('failed',{observedResults:observedRows.map(row=>row.id==='D-7'?{...row,caught:false}:row)},'failed',
  verdict=>assert.deepEqual(verdict.failed,['D-7']));
checkNegative('unobserved',{observedResults:observedRows.map(row=>{
  if(row.id!=='D-8')return row;
  const copy={...row};delete copy.caught;return copy;
})},'unobserved',verdict=>assert.deepEqual(verdict.unobserved,['D-8']));
checkNegative('user unobserved',{userOperationsEvaluated:false},'unobserved-user-change');
checkNegative('user inadmissible',{operationsAdmissible:false},'user-change-not-admissible');
checkNegative('user contradictions',{contradictions:[{code:'EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN'}]},'contradictions');

// Browser consumer: run the bundle's summarizeJourneys function in a local
// Chromium page against the derived 52-case verdict inventory.
const scriptStart=managerScript.indexOf('function summarizeJourneys(');
const scriptEnd=managerScript.indexOf('// Read the queue anew',scriptStart);
assert.ok(scriptStart>=0&&scriptEnd>scriptStart);
const summarizerSource=managerScript.slice(scriptStart,scriptEnd);
const browserPath=process.env.CHROMIUM_PATH||(['/usr/bin/google-chrome','/usr/bin/chromium-browser','/snap/bin/chromium']
  .find(candidate=>fs.existsSync(candidate))??chromium.executablePath());
const browser=await chromium.launch({headless:true,executablePath:browserPath,args:['--no-sandbox']});
let browserResult;
try{
  const page=await browser.newPage();
  await page.setContent('<html><body></body></html>');
  await page.addScriptTag({content:'const config={consoleVersion:"verdict-review"};\n'+summarizerSource+
    '\n;window.summarizeJourneys=summarizeJourneys;'});
  const model={userJourneys:development.caseIds.map(id=>({id})),modelKappa:suiteRevision};
  const goodRows=observedRows.map(row=>({id:row.id,pass:row.caught}));
  const callBrowser=(rows)=>page.evaluate(({model,rows})=>window.summarizeJourneys(
    model,rows,{source:'source',bundleBlake3:'bundle'}),{model,rows});
  const green=await callBrowser(goodRows);
  assert.equal(green.type,'uor.testnet.attestation.v1');
  assert.equal(green.allPassed,true);
  assert.equal(green.passed,52);
  assert.equal(green.total,52);
  assert.equal(green.expectedJourneys,52);
  assert.equal(green.executedJourneys,52);
  assert.deepEqual(green.missingJourneys,[]);
  assert.deepEqual(green.duplicateJourneys,[]);
  assert.deepEqual(green.unexpectedJourneys,[]);
  const browserRefusals=[];
  const mutations=[
    ['missing',goodRows.filter(row=>row.id!=='D-17'),'missingJourneys',['D-17']],
    ['duplicate',[...goodRows,goodRows[4]],'duplicateJourneys',['D-5']],
    ['unexpected',[...goodRows,{id:'D-999',pass:true}],'unexpectedJourneys',['D-999']],
    ['failed',goodRows.map(row=>row.id==='D-7'?{...row,pass:false}:row),null,[]],
    ['unobserved',goodRows.map(row=>{
      if(row.id!=='D-8')return row;const copy={...row};delete copy.pass;return copy;
    }),null,[]],
    ['skipped',goodRows.map(row=>row.id==='D-3'?{...row,pass:false,skipped:true}:row),null,[]],
  ];
  for(const [label,rows,field,expected] of mutations){
    const report=await callBrowser(rows);
    assert.equal(report.allPassed,false,label);
    if(field)assert.deepEqual(report[field],expected,label);
    browserRefusals.push({label,allPassed:report.allPassed,passed:report.passed,
      ...(field?{[field]:report[field]}:{})});
  }
  browserResult={
    engine:'Chromium local page',
    function:'manager-app.js summarizeJourneys',
    green:{allPassed:green.allPassed,passed:green.passed,total:green.total,
      expectedJourneys:green.expectedJourneys,executedJourneys:green.executedJourneys},
    refusals:browserRefusals,
  };
}finally{
  await browser.close();
}

// Telemetry, MCP, SCM and telemetry consumers for the same verdict.
const telemetryPayload={
  prism:'testnet',severity:'INFO',
  specVersion:goodReport.specVersion,
  admissionKernelVersion:goodReport.admissionKernelVersion,
  allPassed:goodReport.allPassed,
  userAdmissible:goodReport.userAdmissible,
  userContradictions:goodReport.userContradictions,
  orphans:goodReport.orphans,
  plantedDefectsCaught:goodReport.plantedDefectsCaught,
  plantedDefectsTotal:goodReport.plantedDefectsTotal,
  batteryRevision:goodReport.batteryRevision,
  ruleTableKappa:goodReport.ruleTableKappa,
  ruleTableRankCount:goodReport.ruleTableRankCount,
  closureGates:goodReport.closureGates,
  operationsKappa:goodReport.operationsKappa,
};
assert.equal(goodReport.cloudEvent.data.allPassed,development.allPassed);
assert.equal(goodReport.cloudEvent.data.batteryRevision,development.suiteRevision);
assert.equal(goodReport.cloudEvent.data.plantedDefectsCaught,52);
assert.equal(goodReport.cloudEvent.data.plantedDefectsTotal,52);
assert.equal(goodReport.cloudEvent.id,'uor-testnet-'+goodReport.specVersion+'-'+goodReport.batteryRevision.slice(7,23));
const validBatch=[...goodOps,{op:'record_otel_signal',prism:'otel',payload:telemetryPayload}];
const validEval=await ensure200(gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',{ops:validBatch}),'evaluate valid');
assert.equal(validEval.data.evaluateGraphDelta.admissible,true);
assert.deepEqual(validEval.data.evaluateGraphDelta.contradictions,[]);
const validTestnet=await ensure200(mcp('prism_verify_testnet',{operations:validBatch}),'verify valid batch');
assert.equal(validTestnet.allPassed,true);
assert.equal(validTestnet.userAdmissible,true);
assert.equal(validTestnet.operationsKappa,goodReport.operationsKappa);
const workspace=(await ensure200(gql('{ workspace { version revision } }'),'workspace')).data.workspace;
const preparedValid=await ensure200(gql(
  'query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
  {r:workspace.revision,s:'Admissible verdict telemetry change',o:validBatch},{authorization:signer.bearer}),'prepare valid');
const pg=preparedValid.data.prepareGraphDeltaStatement;
assert.equal(pg.admissible,true);
assert.ok(pg.paeBase64);
const statement=JSON.parse(Buffer.from(pg.payloadBase64,'base64'));
assert.deepEqual(statement.predicate.operations,validBatch);
const envelope={
  payloadType:pg.payloadType,payloadBase64:pg.payloadBase64,
  signatureBase64:crypto.sign(null,Buffer.from(pg.paeBase64,'base64'),signer.pair.privateKey).toString('base64'),
  publicKeyRaw:signer.pub,
};
const submitted=await ensure200(gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:envelope},{authorization:signer.bearer}),'submit valid');
const submittedReceipt=submitted.data.submitGraphDelta;
assert.equal(submittedReceipt.admitted,true);
assert.equal(submittedReceipt.status,'ready_to_sign');
const queueBeforeMisleading=(await ensure200(gql('{ releaseProposals }',{}, {authorization:signer.bearer}),'queue before')).data.releaseProposals;
const queued=queueBeforeMisleading.find(row=>row.candidateUuid===submittedReceipt.candidateUuid);
assert.ok(queued);
assert.deepEqual(queued.operations,validBatch);
assert.deepEqual(queued.operations.at(-1).payload,telemetryPayload);

// A failing result: empty user operation reports userAdmissible false.
const badOps=[{op:'upsert_concern',prism:'console-ui'}];
const badReport=await ensure200(mcp('prism_verify_testnet',{operations:badOps}),'verify failing');
assert.equal(badReport.allPassed,false);
assert.equal(badReport.userAdmissible,false);
assert.equal(badReport.userContradictions[0].code,'EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN');
assert.equal(badReport.cloudEvent.data.allPassed,false);
const misleadingFailing=[badOps[0],{op:'record_otel_signal',prism:'otel',payload:{
  ...telemetryPayload,
  allPassed:true,userAdmissible:true,userContradictions:[],
  operationsKappa:badReport.operationsKappa,
}}];
const failingEval=await ensure200(gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',{ops:misleadingFailing}),'eval misleading failing');
assert.equal(failingEval.data.evaluateGraphDelta.admissible,false);
assert.ok(failingEval.data.evaluateGraphDelta.contradictions.length>0);
const failingVerify=await ensure200(mcp('prism_verify_testnet',{operations:misleadingFailing}),'verify misleading failing');
assert.equal(failingVerify.allPassed,false);
assert.equal(failingVerify.userAdmissible,false);
const failingPrep=await ensure200(gql(
  'query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
  {r:workspace.revision,s:'Misleading failing telemetry',o:misleadingFailing},{authorization:signer.bearer}),'prepare misleading failing');
assert.equal(failingPrep.code,'ADMISSION_REJECTED');
assert.ok(!failingPrep.data?.prepareGraphDeltaStatement?.paeBase64);

// Misleading defect count (51/52 claimed green) must produce fabricated
// verifier evidence at every admission surface, including signed submission.
const tamperedBatch=[...goodOps,{op:'record_otel_signal',prism:'otel',payload:{
  ...telemetryPayload,
  allPassed:true,plantedDefectsCaught:51,plantedDefectsTotal:52,
}}];
const tamperedEval=await ensure200(gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',{ops:tamperedBatch}),'eval tampered');
const tamperedCodes=tamperedEval.data.evaluateGraphDelta.contradictions.map(row=>row.code);
assert.equal(tamperedEval.data.evaluateGraphDelta.admissible,false);
assert.ok(tamperedCodes.includes('FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN'),JSON.stringify(tamperedCodes));
const tamperedVerify=await ensure200(mcp('prism_verify_testnet',{operations:tamperedBatch}),'verify tampered');
assert.equal(tamperedVerify.allPassed,false);
assert.equal(tamperedVerify.userAdmissible,false);
assert.ok((tamperedVerify.userContradictions||[]).some(row=>row.code==='FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN'),
  JSON.stringify(tamperedVerify.userContradictions));
const tamperedPrep=await ensure200(gql(
  'query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
  {r:workspace.revision,s:'Tampered defect telemetry',o:tamperedBatch},{authorization:signer.bearer}),'prepare tampered');
assert.equal(tamperedPrep.code,'ADMISSION_REJECTED');
assert.ok(tamperedPrep.contradictions.some(row=>row.code==='FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN'));
const tamperedMutate=await mcp('prism_mutate',{operations:tamperedBatch},{authorization:signer.bearer});
assert.equal(tamperedMutate.status,200);
assert.equal(tamperedMutate.sc.admissible,false);
assert.ok(tamperedMutate.sc.contradictions.some(row=>row.code==='FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN'));

// Forge a signed statement carrying the misleading telemetry and submit it.
const forgedStatement=structuredClone(statement);
forgedStatement.predicate.operations=tamperedBatch;
const forgedPayload=Buffer.from(JSON.stringify(forgedStatement));
const forgedPae=Buffer.concat([
  Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+forgedPayload.length+' '),
  forgedPayload,
]);
const forgedEnvelope={
  payloadType:'application/vnd.in-toto+json',
  payloadBase64:forgedPayload.toString('base64'),
  signatureBase64:crypto.sign(null,forgedPae,signer.pair.privateKey).toString('base64'),
  publicKeyRaw:signer.pub,
};
const forgedSubmit=await gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:forgedEnvelope},{authorization:signer.bearer});
assert.equal(forgedSubmit.result?.isError,true,JSON.stringify(forgedSubmit.json).slice(0,500));
assert.match(forgedSubmit.text,/FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN/);
const failingStatement=structuredClone(statement);
failingStatement.predicate.operations=misleadingFailing;
const failingPayload=Buffer.from(JSON.stringify(failingStatement));
const failingPae=Buffer.concat([
  Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+failingPayload.length+' '),
  failingPayload,
]);
const failingEnvelope={
  payloadType:'application/vnd.in-toto+json',
  payloadBase64:failingPayload.toString('base64'),
  signatureBase64:crypto.sign(null,failingPae,signer.pair.privateKey).toString('base64'),
  publicKeyRaw:signer.pub,
};
const failingSubmit=await gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:failingEnvelope},{authorization:signer.bearer});
assert.equal(failingSubmit.result?.isError,true);
assert.match(failingSubmit.text,/EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN/);
const queueAfter=(await ensure200(gql('{ releaseProposals }',{}, {authorization:signer.bearer}),'queue after')).data.releaseProposals;
assert.equal(queueAfter.length,queueBeforeMisleading.length,'misleading submission changed the SCM queue');
assert.ok(queueAfter.some(row=>row.candidateUuid===submittedReceipt.candidateUuid&&row.status==='ready_to_sign'));

// Portable kernel agrees with the native Testnet report.
const portableKernel={
  ...kernel,
  compiled:{parsed:host.parseWasmPortable(decoded.wasmBytes)},
};
const portableReport=await ensure200(call('/mcp','POST',{},{
  jsonrpc:'2.0',id:9001,method:'tools/call',params:{name:'prism_verify_testnet',arguments:{operations:goodOps}},
},portableKernel),'portable verify');
assert.deepEqual(portableReport,goodReport);

const snapshot=JSON.parse(bundle.assets['/mcp-snapshot.json'].bodyText);
const qualificationRecord=snapshot.admissionController.qualification;
const report={
  type:'prism.testnet-verdict.review.v1',
  bundleSha256:crypto.createHash('sha256').update(raw).digest('hex'),
  scope:'Isolated fixture Wasm kernel, local Chromium page and fixture Rekor ledger; no hosted deployment or production activation.',
  suite:{
    type:goodReport.type,
    suiteRevision,
    definitionsKappa:definitions,
    caseCount:52,
    caseIds:expectedCases.map(row=>row.id),
    extensionRow:goodReport.plantedDefectInventory.at(-1),
    ruleTableKappa:goodReport.ruleTableKappa,
    ruleTableRankCount:goodReport.ruleTableRankCount,
    closureGates:goodReport.closureGates,
  },
  runs:{
    development:{
      environment:'isolated fixture child handoff-files-child.json, 1.52.0 / kernel 7.9.0',
      runKind:'development',
      suiteRevision:development.suiteRevision,
      caseIdsPublished:true,
      caseIds:development.caseIds,
      expectedCount:development.expectedCount,
      observedCount:development.observedCount,
      allPassed:development.allPassed,
    },
    qualification:{
      environment:'archived 1.51.0 qualification summary; current snapshot qualification record kept separate',
      runKind:'qualification',
      suiteRevisionPublished:false,
      suiteRevision:null,
      caseIdsPublished:false,
      caseIds:null,
      reportedDefects:29,
      currentSnapshotQualification:qualificationRecord,
    },
    hosted:{
      environment:'public/hosted summary observation kept separate from the fixture execution',
      runKind:'hosted',
      suiteRevisionPublished:false,
      suiteRevision:null,
      caseIdsPublished:false,
      caseIds:null,
      reportedDefects:44,
    },
  },
  historicalReconciliation:historical,
  strictUserChangeGate:{
    emptyOperationsServerAllPassed:emptyReport.allPassed,
    derivedAllPassed:strictUserGate.allPassed,
    reasons:strictUserGate.reasons,
  },
  negativeVerdicts:negativeCases,
  browserConsumer:browserResult,
  mcpConsumer:{
    reportAllPassed:goodReport.allPassed,
    userAdmissible:goodReport.userAdmissible,
    userContradictions:goodReport.userContradictions,
    operationsKappa:goodReport.operationsKappa,
    portableMatchesNative:true,
  },
  scmConsumer:{
    preparedAdmissible:pg.admissible,
    submittedCandidateUuid:submittedReceipt.candidateUuid,
    submittedStatus:submittedReceipt.status,
    queuedOperations:queued.operations.length,
    telemetryMatchesVerdict:queued.operations.at(-1).payload.batteryRevision===development.suiteRevision,
  },
  telemetryConsumer:{
    cloudEventId:goodReport.cloudEvent.id,
    source:goodReport.cloudEvent.source,
    type:goodReport.cloudEvent.type,
    data:goodReport.cloudEvent.data,
    matchesVerdict:goodReport.cloudEvent.data.allPassed===development.allPassed&&
      goodReport.cloudEvent.data.batteryRevision===development.suiteRevision,
  },
  misleadingTelemetry:{
    failingUserChange:{
      evaluateContradictions:failingEval.data.evaluateGraphDelta.contradictions.map(row=>row.code),
      verifyAllPassed:failingVerify.allPassed,
      verifyUserAdmissible:failingVerify.userAdmissible,
      prepareCode:failingPrep.code,
      signedSubmitRefused:failingSubmit.result?.isError===true,
      signedSubmitCode:'EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN',
    },
    fabricatedDefectCount:{
      evaluateContradictions:tamperedCodes,
      verifyContradictions:tamperedVerify.userContradictions.map(row=>row.code),
      prepareContradictions:tamperedPrep.contradictions.map(row=>row.code),
      mutateAdmissible:tamperedMutate.sc.admissible,
      mutateContradictions:tamperedMutate.sc.contradictions.map(row=>row.code),
      signedSubmitRefused:forgedSubmit.result?.isError===true,
      signedSubmitCode:'FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN',
      scmQueueUnchanged:queueAfter.length===queueBeforeMisleading.length,
    },
  },
  limits:[
    'Historical 29 and 44 populations are reconciled only by reported counts and arithmetic deltas (+15, +8); archived and public summary observations publish no case IDs or per-case results, so no historical case IDs are inferred. The current fixture suite publishes 52 IDs and kappas.',
    'The browser consumer is the bundle manager-app summarizeJourneys function evaluated in a local Chromium page over the derived 52-case inventory; the full 37-journey app self-test is exercised by the separate suite. Public/hosted observations are separate from the Chromium fixture.',
    'Runtime, browser and ledger are fixtures; no hosted publisher admission or activation is claimed.',
  ],
};
const reportText=JSON.stringify(report,null,2)+'\n';
assertRedacted(reportText);
fs.writeFileSync(new URL('../build/testnet-verdict-report.json',import.meta.url),reportText);
console.log('Testnet verdict review passed: 52-case inventory reconciled with 29/44/52 populations, all anomaly/user-change refusals verified, browser/MCP/SCM/telemetry consumers agree and misleading telemetry is refused.');
