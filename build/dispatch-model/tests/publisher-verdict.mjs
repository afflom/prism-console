// Keep the historical refusal available for pre-declaration regressions.
// Neither the image nor its telemetry selects an evidence file name.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parent} from '../verifier/publisher-parent.mjs';

export function verifyRuntimePublisher(report){
 const read=name=>JSON.parse(readFileSync(new URL('../../../docs/evidence/'+name,import.meta.url)));
 const records=[read('runtime-publisher.json'),read('runtime-publisher-3a505032.json')];
 const matches=records.filter(r=>r.declarationSha256===report.declarationSha256);
 assert.equal(matches.length,1,'Obtain fresh publisher evaluation');
 const [publisher]=matches;
 assert.deepEqual([publisher.server,publisher.action,publisher.version,publisher.revision,publisher.channel],
  ['https://prism.uor.foundation/mcp','prism_compile eval_rule',parent.version,parent.revision,parent.channel],
  'Different publisher or stable parent');
 assert.equal(publisher.ruleRevision,report.ruleRevision,'Publisher evaluated a different rule table');
 assert.deepEqual(report.engines.map(e=>e.engine),['native','portable']);
 for(const engine of report.engines){
  assert.deepEqual(publisher.ranks,engine.ranks,'Publisher and local responses differ');
  assert.deepEqual(engine.ranks.map(r=>r.rank),[30,32]);
  assert.ok(engine.ranks.every(r=>r.counterexample.admissible===false));
 }
}
