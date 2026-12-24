// Copy only deployment inputs. Never substitute an archive in the checkout.
import {cpSync,mkdtempSync,rmSync,symlinkSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const cwd=mkdtempSync(join(tmpdir(),'package-only-'));
try{
 for(const path of ['publisher','verifier','models','tests/peer-origin.json','tests/on-demand-cli.mjs','build/demand-local-1']){
   cpSync(path,join(cwd,path),{recursive:true});
 }
 symlinkSync(resolve('node_modules'),join(cwd,'node_modules'),'dir');
 assert.ok(!existsSync(join(cwd,'work')));
 execFileSync(process.execPath,['tests/on-demand-cli.mjs','--materialized','--package-only'],{cwd,stdio:'inherit'});
}finally{rmSync(cwd,{recursive:true,force:true})}
