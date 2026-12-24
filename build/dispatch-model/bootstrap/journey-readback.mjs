// Move what the journey readbacks ask, require, note and say into the source
// model under runtime.journeyReadback: the account, namespace, app stage and
// SCM handoff readbacks, the workspace continuity probe, the review check and
// the counts of a report. releaseReview keeps its own model and stays as it is.
// The compiler refuses any other rule set.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {marker,field,projection,fixed,replaced} from '../verifier/journey-readback.mjs';
import {changer} from './handoff-review.mjs';
import {shortLocals} from './local-names.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const nameOf=n=>n.id?.name??n.declarations?.[0].id.name;
export function changeReadbacks(parts){
 const start='const accountPage=',at=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(start)?[i]:[]);
 assert.equal(at.length,1);
 const code=shortLocals(local('src/journey-readback.js').replace(/^ *\/\/.*\n/gm,'').replaceAll(/\n */g,'')).text,left=new Set(replaced);
 // Admission refuses a served script that makes a pattern at run time.
 assert.ok(!code.includes('RegExp'),'Runtime pattern in the readbacks');
 // The part ends just before a projected value.
 const text=parts[at[0]];assert.ok(text.endsWith('='));
 let out='',from=0;
 for(const n of parse(text+'0',{ecmaVersion:'latest',sourceType:'module'}).body){
  const name=nameOf(n);if(!left.has(name))continue;
  assert.ok(!n.declarations||n.declarations.length===1);
  left.delete(name);out+=text.slice(from,n.start);from=n.end;
  if(name==='accountPage')out+=marker;
 }
 assert.deepEqual([...left],[],'Missing readback function');
 const [before,after]=(out+text.slice(from)).split(marker);
 parts.splice(at[0],1,before+'const readback=',marker,';'+code+after);
 return parts;
}
export function installJourneyReadback(source,lib,host){
 assert.ok(source.runtime.browsing&&source.runtime.accountSetup&&!source.runtime.journeyReadback);
 const model=JSON.parse(local('models/journey-readback.json'));
 source.runtime.journeyReadback=model;
 changeReadbacks(lib.drivers.controller);
 const change=changer(source,lib,host);let passed=0;
 change('compiler.assetDocuments',output=>(function visit(x){
  if(!x||typeof x!=='object')return;
  if(x.signingJourney&&x.partitionPlan){x.journeyReadback=projection;passed++;return}
  Object.values(x).forEach(visit);
 })(output));
 assert.equal(passed,1);
 change('compiler.controller',output=>{
  let branch=output.value.$map.select.$branch;
  while(branch[0].$equal?.[1]!=='@prism:surfaceBindings@')branch=(branch[0].$equal?.[0]?.$type?branch[1]:branch[2]).$branch;
  branch[2]={$branch:[{$equal:[{$input:'piece'},marker]},field,branch[2]]};
  output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.splice(source.runtime.browserProbes?3:2,0,fixed(host.blake3Hex(Buffer.from(canonical(model)))));
 });
}
