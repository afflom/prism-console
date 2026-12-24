import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {graphPolicy,graphGuard,graphConsumer} from '../verifier/graph-version.mjs';
import {digest} from '../verifier/lowering.mjs';
import {changer} from './handoff-review.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
export function installGraphVersion(source,lib,host){
 const policy=structuredClone(source.graph.authoring.releasePolicy);
 assert.equal(digest(policy),'fea78d0247dab994881bdf5b6ce293662aa09fb8727ba3a3a44980fd906ac170');
 policy.version=JSON.parse(readFileSync(new URL('../models/graph-version.json',import.meta.url)));
 const parts=lib.drivers.controller,head='function releaseReview(';
 const matches=parts.flatMap((s,i)=>typeof s==='string'&&s.includes(head)?[i]:[]);
 assert.equal(matches.length,1);
 const [index]=matches,text=parts[index],start=text.indexOf(head);
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 let body=text.slice(start,end);
 assert.equal(sha(body),'dd5019cc79ab6a6164123fd696adcf1681fdc25050f16b452c2737e64b1fa4a1');
 function change(from,to){
  assert.equal(body.split(from).length,2,from);
  body=body.replace(from,()=>to);
 }
 const begin=body.indexOf('const parse=s=>'),stop=body.indexOf('const a=parse(next)',begin);
 assert.ok(begin>0&&stop>begin);
 change(body.slice(begin,stop),`const rule=policy.version,parse=s=>{check(typeof s==='string',rule.invalid);const parts=s.split(rule.separator);check(parts.length===rule.components,rule.invalid);for(const part of parts)check(/^(0|[1-9]\\d*)$/.test(part)&&Number.isSafeInteger(Number(part)),rule.invalid);return parts.map(Number);};`);
 change("a[i]>b[i],'A successor version is required.'","a[i]>b[i],rule.required");
 change("const [major,minor]=version.split('.'); const next=major+'.'+(Number(minor)+1)+'.0';",
  "const rule=policy.version,parts=version.split(rule.separator);const next=[...parts.slice(0,rule.advance),Number(parts[rule.advance])+rule.amount,...rule.reset].join(rule.separator);");
 parts[index]=text.slice(0,start)+body+text.slice(end);
 assert.equal(digest(policy),graphPolicy);
 assert.equal(sha(body),graphConsumer);
 changer(source,lib,host)('compiler.controller',output=>{
  output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.splice(4,0,structuredClone(graphGuard));
 });
 return ()=>{source.graph.authoring.releasePolicy=policy};
}
