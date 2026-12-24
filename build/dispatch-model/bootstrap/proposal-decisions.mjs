import {proposalDecisions,decisionGuard} from '../verifier/proposal-decisions.mjs';
import {operationReview,operationGuard} from '../verifier/operation-review.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {digest} from '../verifier/lowering.mjs';
import {changer} from './handoff-review.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
export function installProposalDecisions(source,lib,host){
 const policy=structuredClone(source.graph.authoring.releasePolicy);
 assert.equal(digest(policy),operationReview.policy);
 const model=JSON.parse(readFileSync(new URL('../models/proposal-decisions.json',import.meta.url)));
 policy.decision=model;
 const parts=lib.drivers.controller,head='function releaseReview(';
 const matches=parts.flatMap((s,i)=>typeof s==='string'&&s.includes(head)?[i]:[]);
 assert.equal(matches.length,1);
 const [index]=matches,text=parts[index],start=text.indexOf(head);
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 let body=text.slice(start,end);
 assert.equal(sha(body),operationReview.consumer);
 function edit(name,edits){
  const at=body.indexOf('async function '+name+'(');
  assert.ok(at>=0);
  const stop=parseExpressionAt(body,at,{ecmaVersion:'latest'}).end;
  let code=body.slice(at,stop);
  for(const [from,to,count=1] of edits){
   assert.equal(code.split(from).length,count+1,from);
   code=code.replaceAll(from,to);
  }
  body=body.slice(0,at)+code+body.slice(stop);
 }
 const errors=(...keys)=>keys.map(key=>["'"+model.errors[key]+"'",'decision.errors.'+key]);
 edit('compare',[
  ['const{route,kind','const decision=policy.decision,{route,kind'],
  ["'graph'",'decision.live'],
  ["'default'",'decision.versions.implicit'],
  ["'successor'",'decision.versions.explicit'],
  ["'stagedArtifacts'",'decision.artifacts'],
  ["'none'",'policy.review.staging.absent'],
  ...errors('route','parent','version','field','prepared')
 ]);
 edit('authorize',[
  ['const snapshot=', 'const decision=policy.decision,snapshot='],
  ['reply.paeBase64','reply[policy.review.wire.pae]'],
  ...errors('stale','receipt','draft')
 ]);
 edit('countersign',[
  ['const rule=', 'const decision=policy.decision,rule='],
  ['prepared.statement?', 'prepared[policy.review.wire.statement]?'],
  ['proposal.stagedArtifacts?', 'proposal[decision.artifacts]?'],
  ["'https://uor.foundation/predicates/'",'decision.predicate.prefix'],
  ["'/v1'",'decision.predicate.suffix'],
  ...errors('selection','content','predicate')
 ]);
 parts[index]=text.slice(0,start)+body+text.slice(end);
 const pins={policy:digest(policy),consumer:sha(body)};
 assert.deepEqual(pins,proposalDecisions);
 changer(source,lib,host)('compiler.controller',output=>{
  const checks=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  assert.deepEqual(checks[4],operationGuard);
  checks[4]=structuredClone(decisionGuard);
 });
 return ()=>{source.graph.authoring.releasePolicy=policy};
}
