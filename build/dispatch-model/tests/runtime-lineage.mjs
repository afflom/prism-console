import {scoped,scopePath,scopePin,reportScope} from './scope-image.mjs';
// Repeat #36 against the integrated image without overwriting contributor inputs.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const expected=JSON.parse(readFileSync('../../docs/evidence/runtime-lineage.json'));
const expanded=process.argv.includes('--expanded');
const source=readFileSync(process.argv[2]??'tests/self-generation-engines.mjs');
const sha=x=>createHash('sha256').update(x).digest('hex');
const runners=[
 '68bc1f8406496d49ec71b03125864b0b854b41701b82391ef4135d046c79ddbb',
 'feba889df11049f78a3756af0fe0aa96675ea6e838c2c84aab1faf048ff7b844'
];
assert.ok(runners.includes(sha(source)),'Unexpected generation test');
const dir=mkdtempSync('build/.lineage-');
try{
 for(const sub of ['build','tests','models'])mkdirSync(join(dir,sub));
 for(const path of ['tests/runtime.mjs','tests/chunk-policy-inputs.mjs','tests/chunk-policy-authoring.mjs','models/compiler-release-lineage.json'])
   copyFileSync(path,join(dir,path));
 writeFileSync(join(dir,'tests/self-generation-engines.mjs'),source);
 const image=scoped?scopePath:expanded?'build/runtime-expanded.json':'build/runtime-integration.json';
 copyFileSync(image,join(dir,'build/handoff-files-child.json'));
 if(scoped)assert.equal(sha(readFileSync(image)),scopePin);
 if(expanded)assert.equal(sha(readFileSync(image)),'89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236');
 for(const engine of ['native','portable']){
   execFileSync(process.execPath,['--max-old-space-size=2100','tests/self-generation-engines.mjs',engine],{cwd:dir,stdio:'inherit'});
   const observed=JSON.parse(readFileSync(join(dir,'build/self-generation-'+engine+'.json')));
   if((expanded||scoped)&&engine==='native'){
     // The newer image changes all artifact digests. The chunk policy and
     // refused parent operations must remain identical to the prior review.
     for(const [i,g] of observed.generations.entries()){
       for(const key of ['bundleSha256','kernelSha256'])expected.generations[i][key]=g[key];
     }
     assert.equal(expected.generations[0].bundleSha256,sha(readFileSync(image)));
     assert.equal(new Set(expected.generations.map(g=>g.bundleSha256)).size,3);
   }
   assert.deepEqual(observed,{engine,parentRefusals:expected.parentRefusals,generations:expected.generations});
 }
 if(expanded||scoped)writeFileSync(scoped?'build/'+reportScope+'-lineage.json':'build/expanded-lineage.json',JSON.stringify(expected,null,2)+'\n');
}finally{rmSync(dir,{recursive:true,force:true})}
