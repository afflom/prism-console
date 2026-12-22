// Repeat #36 against the integrated image without overwriting contributor inputs.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const expected=JSON.parse(readFileSync('../../docs/evidence/runtime-lineage.json'));
const source=readFileSync(process.argv[2]??'tests/self-generation-engines.mjs');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(source),'68bc1f8406496d49ec71b03125864b0b854b41701b82391ef4135d046c79ddbb','Unexpected generation test');
const dir=mkdtempSync('build/.lineage-');
try{
 for(const sub of ['build','tests','models'])mkdirSync(join(dir,sub));
 for(const path of ['tests/runtime.mjs','tests/chunk-policy-inputs.mjs','models/compiler-release-lineage.json'])
   copyFileSync(path,join(dir,path));
 writeFileSync(join(dir,'tests/self-generation-engines.mjs'),source);
 copyFileSync('build/runtime-integration.json',join(dir,'build/handoff-files-child.json'));
 for(const engine of ['native','portable']){
   execFileSync(process.execPath,['--max-old-space-size=2100','tests/self-generation-engines.mjs',engine],{cwd:dir,stdio:'inherit'});
   const observed=JSON.parse(readFileSync(join(dir,'build/self-generation-'+engine+'.json')));
   assert.deepEqual(observed,{engine,parentRefusals:expected.parentRefusals,generations:expected.generations});
 }
}finally{rmSync(dir,{recursive:true,force:true})}
