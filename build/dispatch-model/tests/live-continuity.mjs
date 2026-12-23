// Check the generated MJ-38 transport guard separately from the real
// checkpoint run. Failed transports must stop before any flow is created.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as sameRecord} from 'node:util';
import {parse} from 'acorn';
// Pass another image and its digest to run the same checks there.
const [file='build/live-continuity.json',digest='f56572cc5832b59025a2b8aa775ba4114bddc4f30558223336acc49a60ae38a6']=process.argv.slice(2);
const raw=readFileSync(file);
assert.equal(createHash('sha256').update(raw).digest('hex'),digest);
const {assets}=JSON.parse(raw),script=assets['/manager-app.js'].bodyText;
const journey=JSON.parse(assets['/artifacts/console-ui-model.json'].bodyText).userJourneys.find(j=>j.id==='MJ-38');
const {body}=parse(script,{ecmaVersion:'latest',sourceType:'module'});
const node=body.find(n=>n.id?.name==='observeJourney');
const observe=Function('fetch','sameRecord','checkedParent','proposalHead',script.slice(node.start,node.end)+';return observeJourney');
const installed={revision:'a'.repeat(64),version:'1.52.0'};
const promoted={revision:'b'.repeat(64),version:'1.53.0'};
async function run(workspace,head,peer,expected){
 const requests=[];
 const post=async(path,request)=>{
   requests.push(path);
   assert.equal(request.credentials,'omit');
   const input=JSON.parse(request.body),data={workspace};
   if(path==='/graphql')return Response.json({data});
   if(input.params.name!=='execute_graphql')return Response.json({}, {status:503});
   return Response.json({jsonrpc:'2.0',id:input.id,result:{structuredContent:{data:{workspace:peer}}}});
 };
 const action=observe(post,sameRecord,(row,parent)=>sameRecord(row,promoted)&&sameRecord(parent,installed),()=>head);
 const result=await action(journey,installed);
 assert.equal(result.pass,false);
 assert.deepEqual(requests,expected);
 assert.equal(result.evidence.steps.length,expected.length-1);
}
for(const workspace of [installed,promoted]){
 await run(workspace,workspace,workspace,['/graphql','/mcp','/mcp']);
 await run(workspace,workspace,{...workspace,revision:'x'},['/graphql','/mcp']);
}
await run(promoted,installed,promoted,['/graphql']);
await run({...promoted,version:'1.55.0'},promoted,promoted,['/graphql']);
await run({...promoted,revision:installed.revision},promoted,promoted,['/graphql']);
console.log('Compared workspace and flow request order in seven transport controls');

// Exercise the statement inventory independently of the bundle digest.
const {verifyServedSuccessor}=await import('../verifier/served-successor.mjs');
const verify=text=>verifyServedSuccessor(parse(text,{ecmaVersion:'latest',sourceType:'module'}),text,true,true);
assert.equal(verify(script),true);
for(const name of ['releaseReview','signAndPromoteProposal','requireCurrentReview','signAndPublishPersonalDraft',
 'recordPersonalCommit','observePersonal','checkedParent','observeHandoff']){
 const start=body.find(n=>n.id?.name===name).body.start+1;
 assert.throws(()=>verify(script.slice(0,start)+' '+script.slice(start)),/Changed successor declaration/);
}
const {verifyEdgeConsumer}=await import('../verifier/release-selection.mjs');
const edge=assets['/artifacts/edge-translator-shim.js'].bodyText;
function checkBound(text){
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const node=tree.body.find(n=>n.id?.name==='runKernelRequest');
 const sha256=createHash('sha256').update(text.slice(node.start,node.end)).digest('hex');
 const name='runKernelRequest';
 verifyEdgeConsumer({edgeCalls:{},releaseSelection:{}},[{entry:name,callbacks:[{name,sha256}]}],tree,text);
}
checkBound(edge);
assert.throws(()=>checkBound(edge.replace('MAX_REQUEST_STEPS=48','MAX_REQUEST_STEPS=49')),/Changed request budget/);
assert.throws(()=>checkBound(edge.replace('step<MAX_REQUEST_STEPS','step<48')),/Changed edge call consumer/);
console.log('Refused eight changed statements and two altered request limits');
