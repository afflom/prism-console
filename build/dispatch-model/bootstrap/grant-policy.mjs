import {grantPolicy} from '../verifier/grant-policy.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {sections,fixed,helpers} from '../verifier/issuer-pages.mjs';
import {changer} from './handoff-review.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
export function installGrantPolicy(source,lib,host){
 const {issuer}=source.runtime,parts=lib.drivers.edgeHost;
 assert.ok(!Object.hasOwn(issuer.grants,'session'));
 const next={...issuer.grants,session:JSON.parse(readFileSync(new URL('../models/grant-policy.json',import.meta.url)))};
 const pins={rules:sha(canonical(Object.fromEntries(sections.map(name=>[name,name==='grants'?next:issuer[name]])))),helpers:{}};
 function change(name,edits){
  const text=parts[2],prefix='async function '+name+'(',start=text.indexOf(prefix);
  assert.ok(start>=0&&start===text.lastIndexOf(prefix));
  const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
  let body=text.slice(start,end);
  assert.equal(sha(body),new Map(helpers).get(name),name);
  for(const [from,to,count=1] of edits){
   assert.equal(body.split(from).length,count+1,from);
   body=body.replaceAll(from,to);
  }
  pins.helpers[name]=sha(body);
  parts[2]=text.slice(0,start)+body+text.slice(end);
 }
 change('transactGrant',[
  ['const a=c.issuerBinding','const a=c.issuerBinding,policy=ISSUER.grants.session,store=policy.storage'],
  ["'Missing publisher storage'",'store.missing'],
  ["'oauth-session:'",'store.session'],
  ["'present'",'policy.actions.read'],
  ["'oauth-expiry:'",'store.expiry'],
  ['padStart(12','padStart(store.width',2]
 ]);
 // Keep the exact bearer grammar, canonical encoding and signature checks in the adapter.
 change('openGrant',[
  ['rules=ISSUER.grants,','rules=ISSUER.grants,policy=rules.session,format=policy.format,errors=policy.errors,'],
  ['slice(7)','slice(format.prefix.length)'],
  ['claims?.pkce_s256','claims?.[policy.binding]'],
  ['parts.length!==5','parts.length!==format.segments',2],
  ['parts[4]','parts[format.signature]',2],
  ['parts[3]','parts[format.payload]',2],
  ['parts.slice(0,4)','parts.slice(0,format.signature)'],
  ['parts.slice(0,3)','parts.slice(0,format.payload)'],
  ["'Bearer '",'format.prefix'],
  ["'POST'",'policy.method',2],
  ["'present'",'policy.actions.read'],
  ["'rotate'",'policy.actions.refresh'],
  ["'code'",'policy.actions.issue'],
  ["'grant_type'",'policy.type',2],
  ["'refresh_token'",'policy.refresh',3],
  ["'uor_rt1'",'format.refresh'],
  ...Object.entries(next.session.errors).map(([key,args])=>[
   'issuerFailure('+args.map(v=>typeof v==='string'?"'"+v+"'":v).join(',')+')',
   'issuerFailure(...errors.'+key+')',({request:5,grant:3})[key]??1])
 ]);
 const digest=model=>host.blake3Hex(Buffer.from(canonical(model)));
 changer(source,lib,host)('compiler.edgeHost',output=>{
  const gates=output.checks.filter(c=>c.error==='INVALID_ISSUER_POLICY');
  assert.equal(gates.length,1);
  const checks=gates[0].unless.$all;
  assert.deepEqual(checks.at(-3),fixed('grants',digest(issuer.grants)));
  checks[checks.length-3]=fixed('grants',digest(next));
  pins.guard=sha(canonical(gates));
 });
 assert.deepEqual(pins,grantPolicy);
 return ()=>{issuer.grants=next};
}
