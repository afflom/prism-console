// Challenge the emitted J-24 readback before and after a graph promotion.
// The in-memory calls supply read results only. No proposal is signed here.
import assert from 'node:assert/strict';
import {isDeepStrictEqual as sameRecord} from 'node:util';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';

// Pass another image and its digest to run the same checks there.
const [file='build/live-approval.json',digest='130ee59016490023b5e9368ba547b38716b8026cca93d2afc765a3b01183601a']=process.argv.slice(2);
const raw=readFileSync(file);
assert.equal(createHash('sha256').update(raw).digest('hex'),digest);
const {assets}=JSON.parse(raw),text=assets['/manager-app.js'].bodyText;
const model=JSON.parse(assets['/artifacts/console-ui-model.json'].bodyText);
const journey=model.userJourneys.find(j=>j.id==='J-24-race-free-causal-consistency-and-preview');
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
const code=['checkedParent','observeReview'].map(name=>{
 const rows=tree.body.filter(n=>n.id?.name===name);
 assert.equal(rows.length,1);
 return text.slice(rows[0].start,rows[0].end);
}).join('\n');
const installed={revision:'1'.repeat(64),version:'1.52.0'};
const live={revision:'2'.repeat(64),version:'1.53.0'};
const candidateUuid='3'.repeat(80),candidateRevision='4'.repeat(64);
const approvalUuid='5'.repeat(80),releaseKappa='blake3:'+'6'.repeat(64);
const logIndex=43,operations=[{op:'upsert_concern',prism:'otel'}];
const releaseDigest=data=>'blake3:'+Buffer.from(blake3(data)).toString('hex');
const encode=new TextEncoder();
async function exercise({parent=live,change={},status='promoted',expected=parent.revision,stale=false,omit=false}={}){
 const targetVersion=parent===installed?'1.53.0':'1.54.0';
 const record={candidateUuid,candidateRevision,releaseKappa,targetVersion,operations,status:'approved_ready_to_promote',
   expectedRevision:expected,admission:{eligible:true,admissible:true,predecessorOk:true},approvals:[{approvalUuid,logIndex}]};
 const approval={candidateUuid,approvalUuid,logIndex,releaseKappa,parent:parent.revision,target:candidateRevision,targetVersion,
   operations:releaseDigest(encode.encode(canonical(operations)))};
 const promoted={candidateRevision:live.revision,targetVersion:live.version,status};
 let reads=0;
 const env={sameRecord,canonJsonStr:canonical,UOR_TE:encode,releaseDigest,
   proposalHead:async()=>reads++?{...parent,...change}:parent,
   proposalReview:()=>({graphTarget:v=>{assert.equal(v,live.version);return targetVersion}}),
   gql:async(query,vars,opts)=>{
     assert.equal(opts.requireAuth,true);
     assert.equal(query,'{ releaseProposals }');
     return {releaseProposals:omit?[]:[promoted]};
   },
   fetch:async(url,options)=>{
     assert.equal(options.credentials,'omit');
     assert.equal(options.cache,'no-store');
     if(url==='/graphql')return Response.json({data:{releaseProposals:[record]}});
     assert.equal(url,'/?candidate='+candidateUuid);
     return new Response('',{headers:{'cache-control':'private, no-store','x-uor-candidate-uuid':candidateUuid,
       'x-uor-candidate-revision':stale?installed.revision:candidateRevision}});
   }};
 const observe=Function(...Object.keys(env),code+';return observeReview')(...Object.values(env));
 return {row:await observe(journey,installed,approval),reads};
}
for(const parent of [installed,live]){
 const {row,reads}=await exercise({parent});
 assert.equal(row.pass,true,row.detail);
 assert.equal(reads,2);
 assert.deepEqual(row.evidence.steps.map(s=>s.step),journey.execution.checks);
 for(const change of [{revision:'7'.repeat(64)},{version:'1.53.1'}]){
   const moved=await exercise({parent,change});
   assert.equal(moved.reads,2);
   assert.equal(moved.row.pass,false);
   assert.equal(moved.row.detail,'Promotion confirmation changed');
 }
}
for(const options of [{expected:installed.revision},{status:'ready_to_sign'},{omit:true},{stale:true}]){
 assert.equal((await exercise(options)).row.pass,false);
}
console.log('Two preview parents verified. Four moved heads, stale preview, stale queue and two invalid histories refused.');
