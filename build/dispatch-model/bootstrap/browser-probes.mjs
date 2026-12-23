// Move what the in-page self-test asks, sends, looks up and says into the
// source model under runtime.browserProbes. The named ports stay the only way
// to the network, storage and page. The editable measurements still pick a port
// by name and can't add a request, because the compiler refuses other rules.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {marker,field,projection,fixed} from '../verifier/browser-probes.mjs';
import {changer} from './handoff-review.mjs';
import {shortLocals} from './local-names.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const names=['browserSamples','evaluateBrowserProbe','intentFaults','applyIntentFaults','runInPrismTestnet'];
export function changeProbes(parts){
 const start='function browserSamples(',at=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(start)?[i]:[]);
 assert.equal(at.length,1);
 const text=parts[at[0]],from=text.indexOf(start),old=text.slice(from),tree=parse(old,{ecmaVersion:'latest',sourceType:'module'});
 assert.deepEqual(tree.body.slice(0,names.length).map(n=>n.id?.name),names);
 // The interpreter of the measurements was reviewed in tests/browser-checks.mjs. Keep it as it is.
 const project=tree.body[0].body.body.find(n=>n.id?.name==='project');
 const reader=old.slice(project.start,project.end).replaceAll('project(','probeProject(');
 const code=local('src/browser-samples.js').replace('@project@',()=>reader);
 parts.splice(at[0],1,text.slice(0,from)+'const probes=',marker,';'+shortLocals(code.replaceAll(/\n */g,'')).text+old.slice(tree.body[names.length-1].end));
 return parts;
}
export function installBrowserProbes(source,lib,host){
 assert.ok(source.runtime.browsing&&!source.runtime.browserProbes);
 const model=JSON.parse(local('models/browser-probes.json'));
 source.runtime.browserProbes=model;
 changeProbes(lib.drivers.controller);
 const change=changer(source,lib,host);let passed=0;
 change('compiler.assetDocuments',output=>(function visit(x){
  if(!x||typeof x!=='object')return;
  if(x.signingJourney&&x.partitionPlan){x.browserProbes=projection;passed++;return}
  Object.values(x).forEach(visit);
 })(output));
 assert.equal(passed,1);
 change('compiler.controller',output=>{
  let branch=output.value.$map.select.$branch;
  while(branch[0].$equal?.[1]!=='@prism:surfaceBindings@')branch=(branch[0].$equal?.[0]?.$type?branch[1]:branch[2]).$branch;
  branch[2]={$branch:[{$equal:[{$input:'piece'},marker]},field,branch[2]]};
  output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.splice(2,0,fixed(host.blake3Hex(Buffer.from(canonical(model)))));
 });
}
