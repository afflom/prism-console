// Build twice in fresh directories and compare every byte to the reviewed
// output before executing the local, anonymous end-to-end checks.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
const run=(script,path)=>execFileSync(process.execPath,[fileURLToPath(new URL(script,import.meta.url)),path],
 {stdio:'inherit',timeout:60000});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const base=mkdtempSync(join(tmpdir(),'prism-recovery-'));
try{
 const first=join(base,'first'),second=join(base,'second');
 run('assemble.mjs',first);
 run('assemble.mjs',second);
 const manifest=readFileSync(join(first,'SHA256SUMS'));
 assert.equal(sha(manifest),'09efb1f2c2f33dc398a289e75db62b7f8a6b3b9e287fb587d2979e1a328a3e12');
 const names=['SHA256SUMS'];
 for(const row of manifest.toString().trim().split('\n')){
   const [expected,file]=row.split('  ');
   assert.equal(sha(readFileSync(join(first,file))),expected,file);
   names.push(file);
 }
 for(const directory of [first,second])assert.deepEqual(readdirSync(directory).sort(),names.sort());
 for(const name of names)assert.deepEqual(readFileSync(join(first,name)),readFileSync(join(second,name)),name);
 console.log('Both unsigned builds reproduced the reviewed digests.');
 run('checks.mjs',first);
}finally{rmSync(base,{recursive:true,force:true})}
