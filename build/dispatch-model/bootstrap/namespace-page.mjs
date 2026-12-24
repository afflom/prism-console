// Bind the release page to a modeled request, rows, projections and messages.
// Session ownership checks remain mandatory for every request and redraw.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {createHash} from 'node:crypto';
import {changer} from './handoff-review.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {compiled,helpers,namespacePage} from '../verifier/signing-flows.mjs';

export function installNamespacePage(source,lib,host){
 const {runtime}=source,parts=lib.drivers.controller;
 const sha=x=>createHash('sha256').update(x).digest('hex');
 const name='refreshPersonalNamespacePrisms',prefix='async function '+name+'(';
 const indices=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(prefix)?[i]:[]);
 assert.equal(indices.length,1);
 const [index]=indices,text=parts[index],start=text.indexOf(prefix);
 assert.equal(start,text.lastIndexOf(prefix));
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 const original=text.slice(start,end);
 assert.equal(sha(original),new Map(helpers).get(name));
 let body=original;
 for(const [from,to] of [
  ["const e=el('scm-personal-status')","const p=signing.personal,{scope}=browse.collection,e=el(scope.status)"],
  ["el('scm-personal-prisms-list')","el(scope.list)"],
  ['h?.preserveStatus','h?.[p.preserve]'],
  ["c('personalSignIn')",'c(p.signedOut)'],
  ["journeyAsk('prisms',","journeyAsk(p.request,"],
  ['Array.isArray(d.containers)?d.containers:[]','Array.isArray(d[p.rows])?d[p.rows]:[]'],
  ["c('personalList',",'c(p.success,'],
  ["journeyStep('entry',",'journeyStep(p.validate,'],
  ['signing.views.prism','signing.views[p.view]'],
  ['mergePersonalPrisms(a,undefined,ticket)','if(p.merge)mergePersonalPrisms(a,undefined,ticket)'],
  ["c('personalFailed',",'c(p.failure,']
 ]){
  assert.equal(body.split(from).length,2,from);
  body=body.replace(from,to);
 }
 parts[index]=text.slice(0,start)+body+text.slice(end);
 const next=structuredClone(runtime.signingJourney);
 assert.ok(!Object.hasOwn(next,'personal'));
 next.personal=JSON.parse(readFileSync(new URL('../models/namespace-page.json',import.meta.url)));
 const normalized=Buffer.from(canonical({...next,attempts:6}));
 const guard=host.blake3Hex(normalized);
 assert.equal(sha(normalized),namespacePage.rules);
 assert.equal(guard,namespacePage.compiled);
 assert.equal(sha(body),namespacePage.refresh);
 changer(source,lib,host)('compiler.controller',output=>{
  const matches=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.filter(c=>c.$equal?.[1]===compiled);
  assert.equal(matches.length,1);
  matches[0].$equal[1]=guard;
 });
 return ()=>{runtime.signingJourney=next};
}
