// Compare independent MCP and GraphQL observations on both evaluator engines.
// Provider and publisher authentication are separate release evidence.
import assert from 'node:assert/strict';
export const clientFixtureSha256='091b4939e4344d7c288a2a4b56e7bd418ecf2c5bc5ec1ee9c197fb0e659535cd';

const ids=['client.document','client.loopback','client.secret','resource.origin','issuer.binding','runtime.accepted',
 'runtime.externalRejected','media.accepted','media.noRefusalRejected','manifest.coverage','observer.coverage'];
const cases=[['client fixture',[]],['missing',['client.document']],['identifier',['client.document']],
 ['secret',['client.document']],['issuer',['issuer.binding']]];
export function reviewCapabilityVectors(report,subject,clientSha256){
 assert.ok(report,'independent capability observations required');
 assert.equal(report.bundleSha256,subject.bundleSha256,'capability observations describe another bundle');
 assert.equal(report.kernelSha256,subject.kernelSha256,'capability observations describe another kernel');
 assert.equal(report.clientSha256,clientSha256,'different client metadata');
 assert.equal(report.scope,'Isolated metadata fixture and candidate vectors');
 assert.deepEqual(report.engines.map(e=>e.engine),['native','portable']);
 const baseline=report.engines[0].cases[0].mcp.checks;
 assert.deepEqual(baseline.map(([id])=>id),ids);
 const failed=baseline.filter(([,pass])=>pass===false).map(([id])=>id);
 for(const engine of report.engines){
   assert.deepEqual(engine.cases.map(row=>row.label),cases.map(([label])=>label));
   for(const [index,[label,additional]] of cases.entries()){
     const absent=new Set([...failed,...additional]);
     const expected={checks:ids.map(id=>[id,!absent.has(id)]),allPassed:absent.size===0,passed:ids.length-absent.size,fetched:label!=='missing'};
     const observed=engine.cases[index];
     assert.deepEqual(observed.mcp,expected,engine.engine+' MCP '+label);
     assert.deepEqual(observed.graphql,expected,engine.engine+' GraphQL '+label);
   }
 }
 return {checks:ids.length,passed:ids.length-failed.length,failed,negativeCases:cases.length-1,
   transports:['MCP','GraphQL'],engines:report.engines.map(e=>e.engine)};
}
