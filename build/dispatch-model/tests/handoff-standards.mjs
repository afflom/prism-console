// Compare the installed audit on the same controller before and after the
// numeric reader change, then with the publisher correction applied as well.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost,boot} from './runtime.mjs';
const rows=[];
const u='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN';
const pending=[u,u,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN'];
for(const [name,pin,broken] of [
 ['runtime-expanded','89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236',true],
 ['studio-handoff','6e22e12603411e93ac0a787d2b4b6f42de2c00018cd8a7a0917226c1f634f962',false],
 ['combined-handoff','1497af91cb96844fcb7557fe88d8a802af7667542dfcd2318e843d71c1b9728b',false]
]){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pin);
 const b=JSON.parse(bytes),h=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const d=await h.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
 for(const portable of [false,true]){
  const run=await boot(h,d.wasmBytes,d.assets,portable);
  const r=(await run({},'prism_verify_standards')).structuredContent;
  assert.equal(r.allPassed,false);
  assert.equal(r.consoleUiModelKappa,r.bundleManifestKappa);
  const codes=r.contradictions.map(c=>c.code);
  assert.deepEqual(codes,broken?[...pending,'UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN']:pending);
  if(broken)assert.match(r.contradictions.at(-1).message,/manager-app\.js failed JS audit/);
  rows.push({name,sha256:pin,engine:portable?'portable':'native',codes,allPassed:r.allPassed});
 }
}
writeFileSync('build/handoff-standards.json',JSON.stringify(rows,null,2)+'\n');
