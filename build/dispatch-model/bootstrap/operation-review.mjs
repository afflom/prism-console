import {operationReview,operationGuard} from '../verifier/operation-review.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {graphPolicy,graphGuard,graphConsumer} from '../verifier/graph-version.mjs';
import {digest} from '../verifier/lowering.mjs';
import {changer} from './handoff-review.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
export function installOperationReview(source,lib,host){
 const policy=structuredClone(source.graph.authoring.releasePolicy);
 assert.equal(digest(policy),graphPolicy);
 const model=JSON.parse(readFileSync(new URL('../models/operation-review.json',import.meta.url)));
 policy.review=model;
 const parts=lib.drivers.controller,head='function releaseReview(';
 const matches=parts.flatMap((s,i)=>typeof s==='string'&&s.includes(head)?[i]:[]);
 assert.equal(matches.length,1);
 const [index]=matches,text=parts[index],start=text.indexOf(head);
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 let body=text.slice(start,end);
 assert.equal(sha(body),graphConsumer);
 function edit(name,edits){
  const at=body.indexOf('function '+name+'(');
  assert.ok(at>=0);
  const stop=parseExpressionAt(body,at,{ecmaVersion:'latest'}).end;
  let code=body.slice(at,stop);
  for(const [from,to,count=1] of edits){
   assert.equal(code.split(from).length,count+1,from);
   code=code.replaceAll(from,to);
  }
  body=body.slice(0,at)+code+body.slice(stop);
 }
 edit('wire',[
  ['const text=','const {wire,errors}=policy.review,text='],
  ...Object.entries(model.wire).map(([key,field])=>['prepared.'+field,'prepared[wire.'+key+']']),
  ["'statement'",'wire.statement'],
  ["'"+model.errors.wire+"'",'errors.wire']
 ]);
 edit('checkOperations',[
  ['const ops=','const {digest:fieldName,minimumChanges,staging,evidence,errors}=policy.review,ops='],
  ['ops.length>1','ops.length>minimumChanges'],
  ["'operationsKappa'",'fieldName'],
  ["'none'",'staging.absent'],
  ["'verified'",'staging.required'],
  ['staged.length>1','staged.length>staging.minimumParts'],
  ['r.artifactUuid','r[staging.unique]'],
  ...Object.entries(model.evidence).map(([key,field])=>['tail.payload.'+field,'tail.payload[evidence.'+key+']',['count','bundle'].includes(key)?2:1]).reverse(),
  ...Object.entries(model.errors).filter(([key])=>key!=='wire').map(([key,message])=>["'"+message+"'",'errors.'+key])
 ]);
 parts[index]=text.slice(0,start)+body+text.slice(end);
 const pins={policy:digest(policy),consumer:sha(body)};
 assert.deepEqual(pins,operationReview);
 changer(source,lib,host)('compiler.controller',output=>{
  const checks=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  assert.deepEqual(checks[4],graphGuard);
  checks[4]=structuredClone(operationGuard);
 });
 return ()=>{source.graph.authoring.releasePolicy=policy};
}
