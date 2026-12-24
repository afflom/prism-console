import assert from 'node:assert/strict';
import {isDeepStrictEqual as sameRecord} from 'node:util';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';

// Pass another image and its digest to run the same checks there.
const [file='build/live-readback.json',digest='4550c7e6114eeabfa79b86367af5f1ea1d73f6f115a35b49e24f7734ebc0352c']=process.argv.slice(2);
const raw=readFileSync(file);
assert.equal(createHash('sha256').update(raw).digest('hex'),digest);
const app=JSON.parse(raw).assets['/manager-app.js'].bodyText;
const tree=parse(app,{ecmaVersion:'latest',sourceType:'module'}).body;
function fn(name){
 const nodes=tree.filter(n=>n.id?.name===name);
 assert.equal(nodes.length,1);
 return app.slice(nodes[0].start,nodes[0].end);
}
const installed={version:'1.52.0',revision:'a'.repeat(64)};
const promoted={version:'1.53.0',revision:'b'.repeat(64)};
const row={status:'promoted',targetVersion:promoted.version,candidateRevision:promoted.revision};
const action={owner:'holder',sealed:true,dismissed:true,initial:installed.revision,
 statement:{expectedRevision:promoted.revision,targetVersion:'1.54.0'}};
const journey={id:'J-26-durable-rekor-draft-scm-handoff',execution:{receipt:'graph',checks:['draft','revision','queue','dismiss']}};
let queue,workspace,actions;
const env={
 sameRecord,requireMatch:assert.ok,privateIdentity:()=>'holder',
 handoffActions:{get:key=>actions.get(key)},
 proposalHead:async()=>workspace,
 proposalReview:()=>({graphTarget:version=>({'1.52.0':'1.53.0','1.53.0':'1.54.0'})[version]}),
 gql:async(query,vars,opts)=>{
   assert.equal(query,'{ releaseProposals }');
   assert.equal(opts.requireAuth,true);
   return {releaseProposals:queue};
 },
 inspectHandoff:async(a,dismissed)=>assert.ok(dismissed&&a.dismissed)
};
const run=Function(...Object.keys(env),fn('checkedParent')+fn('observeHandoff')+';return observeHandoff')(...Object.values(env));
const reset=()=>{
 workspace=structuredClone(promoted);
 queue=[structuredClone(row)];
 actions=new Map([['graph',structuredClone(action)]]);
};
reset();
const result=await run(journey,installed);
assert.equal(result.pass,true);
assert.equal(result.evidence.steps[1].rebased,true);
const changes=[
 ()=>queue.length=0,()=>queue.push(row),()=>queue[0].status='ready_to_sign',
 ()=>queue[0].targetVersion='1.54.0',()=>queue[0].candidateRevision=installed.revision,
 ()=>workspace.revision=installed.revision,()=>workspace.version=installed.version,
 a=>a.statement.targetVersion='1.53.0',a=>a.sealed=false,a=>a.dismissed=false,
 a=>a.statement.expectedRevision=installed.revision
];
for(const change of changes){
 reset();
 change(actions.get('graph'));
 assert.equal((await run(journey,installed)).pass,false);
}
console.log('Promoted parent and rebased handoff verified, substitutions refused',changes.length);
