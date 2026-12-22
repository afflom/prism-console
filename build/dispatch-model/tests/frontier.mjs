import assert from 'node:assert/strict';
import {frontier} from '../verifier/frontier.mjs';
const row=(slot,origin,calls,importedDependencies,host=[])=>({slot,origin,calls,host,importedDependencies,instructions:10});
const graph=[
 row(0,'model',[1,2],3),
 row(1,'application',[3]),
 row(2,'mixed',[],undefined,['clock']),
 row(3,'model',[4],2),
 row(4,'compiler',[1],undefined,['read']),
 row(5,'model',[],0,['write']),
 row(6,'model',[2],1)
];
const report=frontier(graph,{begin:0,alone:5});
assert.equal(report.total,70);
assert.equal(report.blockedInstructions,30);
assert.deepEqual(report.groups.map(g=>[g.members,g.affected,g.unblocked]),[[[1,4],2,[3]],[[2],2,[6]]]);
assert.deepEqual(report.exports.map(e=>[e.blocked,e.host]),[[[1,2,4],['clock','read']],[[],['write']]]);
graph[3].importedDependencies=0;
assert.throws(()=>frontier(graph,{}));
graph[1].calls=[7];
assert.throws(()=>frontier(graph,{}));
