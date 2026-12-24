import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {rules,helpers,guard,compiled,workerReview,projectionReview,requestReview} from '../verifier/edge-dispatch.mjs';
import {changer} from './handoff-review.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
export function installProjectionReview(source,lib,host){
 return installWorkerReview(source,lib,host,true);
}
export function installRequestReview(source,lib,host){
 return installWorkerReview(source,lib,host,true,true);
}
export function installWorkerReview(source,lib,host,projection=false,request=false){
 const next=structuredClone(source.runtime.edgeDispatch),parts=lib.drivers.edgeHost;
 assert.equal(sha(canonical(next)),rules);
 next.review=JSON.parse(readFileSync(new URL('../models/worker-review.json',import.meta.url)));
 if(projection)next.review.projection=JSON.parse(readFileSync(new URL('../models/projection-review.json',import.meta.url)));
 if(request)next.review.request=JSON.parse(readFileSync(new URL('../models/request-review.json',import.meta.url)));
 const pins={rules:sha(canonical(next)),compiled:host.blake3Hex(Buffer.from(canonical(next))),helpers:{}};
 function change(name,edits){
  const text=parts[3],prefix='async function '+name+'(',start=text.indexOf(prefix);
  assert.ok(start>=0&&start===text.lastIndexOf(prefix));
  const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
  let body=text.slice(start,end);
  assert.equal(sha(body),new Map([...helpers,
   ['projectionActor','ab3e87e6b14c11c4d6f4d470deec1e1534ebc63f13b971756c4888fa09ea5e92'],
   ['projectionRequest','74299676fd597c1a19f2cc286f622517c23b8a26461ada1e5fb8ddad390dcdac']]).get(name),name);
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
 if(projection){
  change('projectionActor',[
   ["const i=(await c(INTEROP.holderQuery)).whoAmI,b=i?.uri;",`let b,e,a,key,g,d;
    for(const step of edgeDispatch.review.projection.actor){
     switch(step.read){
      case 'holderQuery':{
       const i=(await c(INTEROP[step.read]))[step.field];b=i?.[step.subject];`],
   ['const e=exchangeFacts','e=exchangeFacts'],
   [`const a=(await c(INTEROP.accountQuery)).userAccount?.account,key=a?.publicKeyRaw;const g=b+'/'+INTEROP.profileView,d=(await c(INTEROP.resourceQuery,{u:g})).resolveResource;`,
    `break;}
     case 'accountQuery':
      a=(await c(INTEROP[step.read]))[step.field]?.[step.record];key=a?.[step.key];break;
     case 'resourceQuery':
      g=b+'/'+INTEROP[step.view];d=(await c(INTEROP[step.read],{u:g}))[step.field];break;
     default:throw Error();}}
     const [,account,profile]=edgeDispatch.review.projection.actor;`],
   ['a?.revoked===undefined||a.revoked===false','a?.[account.revoked]===undefined||a[account.revoked]===account.active'],
   ['!d?.revoked','!d?.[profile.revoked]']
  ]);
  // Dispatch the checked protocol in order. Signature verification and both
  // actor reads remain mandatory. No reply is produced on an unknown step.
  change('projectionRequest',[
   ['const x=INTEROP.exchange','const plan=edgeDispatch.review.projection,x=INTEROP.exchange'],
   ["s=>d('missing',{missing:s})","s=>d(plan.missing.answer,{[plan.missing.field]:s})"],
   ["if(!a('call'",`let g,A,h,p,k,m,C,t,H,l;const w=[];
    try{for(const step of plan.steps){switch(step){
     case 'call':if(!a('call'`],
   ['if(!q?.startsWith',"break;case 'binding':if(!q?.startsWith"],
   ['try{const E=',"break;case 'body':{const E="],
   ['JSON.parse(E),g=', 'JSON.parse(E);g='],
   ['const h=f.peer?.uri;', "break;}case 'anchors':h=f.peer?.uri;"],
   ['const p=[...new Set','p=[...new Set'],
   ['const l={...await projectionActor',"break;case 'attest':{l={...await projectionActor"],
   ["peer:h},L=u();","peer:h};const L=u();"],
   ['const m=bytesToB64','m=bytesToB64'],['const C=await','C=await'],
   ['const t={challenge:m},w=[];','t={challenge:m};'],
   ["b==='peer'?",'b===plan.peer?'],
   ['next:at+1','next:at+plan.lookahead'],
   ['const I=await projectionActor(r,B,q),H=u();',"break;}case 'recheck':{const I=await projectionActor(r,B,q);H=u();"],
   ['next:H+1','next:H+plan.lookahead'],
   ["return d('verified',{nonce:g,challenge:m,peer:h,principal:C,revision:t.revision,statements:w.map",
    `break;}case 'reply':{const R=plan.reply;return d(R.answer,{[R.nonce]:g,[R.challenge]:m,[R.peer]:h,[R.principal]:C,[R.revision]:t.revision,[R.statements]:w.map`],
   ['verifiedAt:H});}catch','[R.time]:H});}default:throw Error();}}throw Error();}catch']
  ]);
 }
 if(request){
  // The model names the request protocol. Preserve the bounded loop,
  // existing signer, first batch item only and external call restrictions.
  change('runKernelRequest',[
   ['const r=String(g.method||"GET")','const policy=edgeDispatch.review.request,effects=policy.effects,r=String(g.method||policy.method)'],
   ['origin:"https://"+publicHost','origin:policy.scheme+publicHost'],
   ["Error('Unknown request step')",'Error(policy.errors.step)'],
   ['if(d?.header)i.headers.authorization=d.header','if(d?.[policy.grant.header])i.headers[policy.authorization]=d[policy.grant.header]'],
   ['f.edge_init(','f[policy.exports.begin]('],['f.edge_step(','f[policy.exports.advance]('],
   ["b?.op==='draft_anchor'",'b?.op===effects.anchor'],
   ["b?.op==='batch'&&b.ops?.[0]?.op==='draft_anchor'",'b?.op===effects.batch&&b.ops?.[0]?.op===effects.anchor'],
   ['Error("Null effect from edge kernel")','Error(policy.errors.empty)'],
   ['b.op==="consent"','b.op===effects.consent'],
   ['d?.use&&b.op==="respond"&&b.status===200','d?.[policy.grant.complete]&&b.op===effects.answer&&b.status===policy.grant.status'],
   ['if(b.op==="respond")','if(b.op===effects.answer)'],
   ['e||null,j.authorization','e||null,j[policy.authorization]'],
   ['Error("Effect step limit exceeded")','Error(policy.errors.budget)']
  ]);
 }
 assert.deepEqual(pins,request?requestReview:projection?projectionReview:workerReview);
 changer(source,lib,host)('compiler.edgeHost',output=>{
  const check=output.checks.at(-1);
  assert.equal(check.error,'INVALID_RELEASE_SELECTION');
  assert.deepEqual(check.unless.$all.at(-1),guard(compiled));
  check.unless.$all[check.unless.$all.length-1]=guard(pins.compiled);
 });
 return ()=>{source.runtime.edgeDispatch=next};
}
