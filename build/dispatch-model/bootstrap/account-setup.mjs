// Move the decisions of account setup into the source model under
// runtime.accountSetup: enrollment, reading the account back, signed updates,
// linked identities, the setup progress and copying. The new functions are in
// src/account-*.js and hold no request, name, text or rule. The compiler
// refuses any other rule set. It fits every image with the interaction reader.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {marker,field,projection,fixed} from '../verifier/account-setup.mjs';
import {changer} from './handoff-review.mjs';
import {shortLocals} from './local-names.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
export const compact=name=>shortLocals(local('src/'+name+'.js').replaceAll(/\n */g,'')).text;
export function changeSetup(parts){
 // [first function, the function after the last one, its replacement]
 for(const [start,stop,name] of [
  ['function normalizeHandleLocal(','const handlePolicy=','account-setup'],
  ['function renderAccountProgress(','function b64uD(','account-progress'],
  ['async function getOidcLinkNonce(','async function toggleOnboardingSkip(','account-links']
 ]){
  const fits=parts.map((p,i)=>[p,i]).filter(([p])=>typeof p==='string'&&p.includes(start));
  assert.equal(fits.length,1,start);
  const [text,i]=fits[0],a=text.indexOf(start),b=text.indexOf(stop,a);
  assert.ok(b>a&&text.split(start).length===2,stop);
  const next=compact(name)+'\n';
  if(name==='account-setup')parts.splice(i,1,text.slice(0,a)+'const setup=',marker,';'+next+text.slice(b));
  else parts[i]=text.slice(0,a)+next+text.slice(b);
 }
 return parts;
}
export function installAccountSetup(source,lib,host){
 assert.ok(source.runtime.accountControl&&!source.runtime.accountSetup);
 const model=JSON.parse(local('models/account-setup.json'));
 source.runtime.accountSetup=model;
 changeSetup(lib.drivers.controller);
 const change=changer(source,lib,host);let passed=0;
 change('compiler.assetDocuments',output=>(function visit(x){
  if(!x||typeof x!=='object')return;
  if(x.signingJourney&&x.partitionPlan){x.accountSetup=projection;passed++;return}
  Object.values(x).forEach(visit);
 })(output));
 assert.equal(passed,1);
 change('compiler.controller',output=>{
  let branch=output.value.$map.select.$branch;
  while(branch[0].$equal?.[1]!=='@prism:surfaceBindings@')branch=(branch[0].$equal?.[0]?.$type?branch[1]:branch[2]).$branch;
  branch[2]={$branch:[{$equal:[{$input:'piece'},marker]},field,branch[2]]};
  const checks=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  checks.splice(-3,0,fixed(host.blake3Hex(Buffer.from(canonical(model)))));
 });
}
