// Exercise the actual emitted guard. A matching checkpoint must still reach
// the operation and receipt checks. It must never produce a signature alone.
import assert from 'node:assert/strict';
import {parseExpressionAt} from 'acorn';
import {readFileSync} from 'node:fs';
import {sha} from '../verifier/hosted-browser.mjs';
const bytes=readFileSync('build/common-parent.json');
assert.equal(sha(bytes),'daad11ddc2f610a29ad5a5e14d082f3ef892b5777837dbcf095eaa9638c7e0c2');
const {assets}=JSON.parse(bytes);
const source=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText);
const app=assets['/manager-app.js'].bodyText;
function extract(name){
 const start=app.indexOf('function '+name+'(');
 assert.ok(start>0);
 return app.slice(start,parseExpressionAt(app,start,{ecmaVersion:'latest'}).end);
}
const policy=source.graph.authoring.releasePolicy;
const {version,revision,target}=policy.decision.checkpoint;
assert.equal(version,'1.51.0');
assert.equal(target,'1.52.0');
assert.equal(revision,'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f');
const candidate={baseVersion:target};
const review=Function('return '+extract('releaseReview'))()({candidate,policy},{},{});
const vars={expectedRevision:revision,targetVersion:target,operations:[]};
const compare=patch=>review.compare({},{route:'scm',kind:'kernel',version,vars,...patch});
await assert.rejects(compare({}),{message:policy.review.errors.changes});
for(const patch of [{version:'1.50.0'},{vars:{...vars,expectedRevision:'a'.repeat(64)}},{vars:{...vars,targetVersion:'1.53.0'}},{vars:{...vars,targetVersion:undefined}}])
 await assert.rejects(compare(patch),{message:policy.decision.errors.parent});
const {rules,flows}=source.runtime.journeyReadback;
const check=Function('graphValue','return '+extract('readbackRule'))((obj,path)=>path.split('.').reduce((o,k)=>o[k],obj));
const facts={candidate,head:{version,revision},proposal:vars,checkpoint:policy.decision.checkpoint};
assert.ok(JSON.stringify(flows.requireCurrentReview[3]).includes("'checkpointParent"));
const matches=data=>rules.checkpointParent.every(rule=>check(data,rule));
assert.ok(matches(facts));
for(const path of ['head.version','head.revision','candidate.baseVersion','proposal.targetVersion']){
 const changed=structuredClone(facts),[a,b]=path.split('.');
 changed[a][b]='other';
 assert.ok(!matches(changed));
}
console.log('Checkpoint reaches operation checks. Eight changed parent and target controls refused.');
