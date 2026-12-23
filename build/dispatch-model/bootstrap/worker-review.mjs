import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {rules,helpers,guard,compiled,workerReview} from '../verifier/edge-dispatch.mjs';
import {changer} from './handoff-review.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
export function installWorkerReview(source,lib,host){
 const next=structuredClone(source.runtime.edgeDispatch),parts=lib.drivers.edgeHost;
 assert.equal(sha(canonical(next)),rules);
 next.review=JSON.parse(readFileSync(new URL('../models/worker-review.json',import.meta.url)));
 const pins={rules:sha(canonical(next)),compiled:host.blake3Hex(Buffer.from(canonical(next))),helpers:{}};
 function change(name,edits){
  const text=parts[3],prefix='async function '+name+'(',start=text.indexOf(prefix);
  assert.ok(start>=0&&start===text.lastIndexOf(prefix));
  const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
  let body=text.slice(start,end);
  assert.equal(sha(body),new Map(helpers).get(name),name);
  for(const [from,to] of edits){
   assert.equal(body.split(from).length,2,from);
   body=body.replace(from,()=>to.replaceAll(/\n */g,''));
  }
  pins.helpers[name]=sha(body);
  parts[3]=text.slice(0,start)+body+text.slice(end);
 }
 change('serveGraphPreview',[
  ['c=edgeDispatch.preview,','c=edgeDispatch.preview,view=edgeDispatch.review.preview,'],
  ["method:'POST',headers:{'content-type':'application/json'}","method:view.method,headers:{'content-type':view.format}"],
  ['j?.workspace','j?.[view.record]'],['j.releaseProposals','j[view.list]'],
  ['p.exports.workspace_preview','p.exports[view.operation]'],
  ['d.candidateUuid','d[view.identity]'],
  ['spelledWith(c.revision,d.revision)','spelledWith(c.revision,d[view.revision])'],
  ['g[a.revision]=d.revision','g[a.revision]=d[view.revision]']
 ]);
 change('compareIsolated',[
  ['const {bundle:d}=a;', 'const {bundle:d}=a,review=edgeDispatch.review.comparison;for(const field of Object.keys(review.eligible))if(a[field]!==review.eligible[field])throw Error(review.failures.revision);'],
  ['a.generated!==true||a.releaseReady!==false||',''],
  ["Error('Changed revision')",'Error(review.failures.revision)'],
  ["Error('Changed revision asset')",'Error(review.failures.asset)'],
  ["Error('Missing revision asset')",'Error(review.failures.missing)'],
  ["Error('External reads omitted')",'Error(review.failures.unread)'],
  ['{candidate:await replayCall','{[review.isolated.candidate]:await replayCall'],
  ['{reference:r,candidate:p}','{[review.paired.reference]:r,[review.paired.candidate]:p}']
 ]);
 // Keep mandatory authorization, canonical key encoding, one-write ceiling,
 // reply verification and recovery checks in the transport.
 change('runWorkspaceFlow',[
  ['const e=workspaceProtocol,','const policy=edgeDispatch.review.flow,e=workspaceProtocol,'],
  ['!s.workspace_dispatch','!s[policy.dispatch]'],
  ["typeof k==='string'&&/^[A-Za-z0-9_-]{43}$/.test(k)",'spelledWith(policy.key,k)'],
  ['draftWrite(j.action)','draftWrite(j[policy.action])'],
  ["let x={phase:'start'}",'let x=structuredClone(policy.state)'],
  ['s.workspace_dispatch(P','s[policy.dispatch](P'],
  ["typeof s.workspace_permit!=='function'","typeof s[policy.permit]!=='function'"],
  ['s.workspace_permit(n.alloc','s[policy.permit](n.alloc'],
  ["const t={'content-type':'application/json'};", "const response=policy.responses[c.effect];if(!response)return a(b.channel);const t={'content-type':'application/json'};"],
  ['if(c.write&&J++)return a(b.write);','if(c.write&&(J>=policy.maximumWrites||J++))return a(b.write);'],
  ["if(c.effect==='sameTool'&&!i.ok)",'if(response.forwardFailure&&!i.ok)'],
  ['c.recover&&j.action===c.recover&&(', "c.recover&&j[policy.action]===c.recover&&(response.recover!=='recoveredPrivatePart'||"],
  ['c.write&&!l.result?.isError&&!committedPrivatePart(g,w)',"c.write&&!l.result?.isError&&(response.confirm!=='committedPrivatePart'||!committedPrivatePart(g,w))"]
 ]);
 assert.deepEqual(pins,workerReview);
 changer(source,lib,host)('compiler.edgeHost',output=>{
  const check=output.checks.at(-1);
  assert.equal(check.error,'INVALID_RELEASE_SELECTION');
  assert.deepEqual(check.unless.$all.at(-1),guard(compiled));
  check.unless.$all[check.unless.$all.length-1]=guard(pins.compiled);
 });
 return ()=>{source.runtime.edgeDispatch=next};
}
