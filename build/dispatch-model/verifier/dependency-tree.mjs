// Use only built-ins until all third-party validator files match the locked installation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const sha=v=>createHash('sha256').update(v).digest('hex');
export function inventory(dir){
 const rows=[];
 const visit=prefix=>{
   const path=join(dir,prefix);
   const info=fs.lstatSync(path);
   if(info.isDirectory()){
     for(const name of fs.readdirSync(path).sort())visit(prefix?prefix+'/'+name:name);
   }else if(info.isSymbolicLink()){
     rows.push([prefix,'link',fs.readlinkSync(path)]);
   }else{
     assert.ok(info.isFile(),'Unexpected validator file type');
     rows.push([prefix,'file',sha(fs.readFileSync(path))]);
   }
 };
 assert.ok(fs.lstatSync(dir).isDirectory());
 visit('');
 return {entries:rows.length,digest:sha(JSON.stringify(rows))};
}
export function verifyDependencyTree(){
 const policy=JSON.parse(fs.readFileSync('verifier/policy.json')).dependencies;
 const lock=fs.readFileSync('package-lock.json');
 assert.equal(sha(lock),policy.lockSha256,'Unexpected verification lockfile');
 assert.equal(sha(fs.readFileSync('package.json')),policy.manifestSha256,'Unexpected verification manifest');
 for(const [path,spec] of Object.entries(JSON.parse(lock).packages)){
   if(!path)continue;
   assert.match(spec.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/,path);
   assert.ok(spec.resolved.startsWith('https://registry.npmjs.org/'),path);
 }
 const dir=fs.mkdtempSync('build/validator-reference-');
 try{
   for(const name of ['package.json','package-lock.json'])fs.copyFileSync(name,join(dir,name));
   execFileSync('npm',['ci','--offline','--ignore-scripts','--legacy-peer-deps','--no-audit','--no-fund','--include=dev'],{
      cwd:dir,stdio:'pipe',timeout:90000
   });
   const reference=inventory(join(dir,'node_modules'));
   assert.deepEqual(reference,policy.tree,'Unexpected locked validator tree');
   assert.deepEqual(inventory('node_modules'),reference,'Installed validator dependency mismatch');
   return policy;
 }finally{
   fs.rmSync(dir,{force:true,recursive:true});
 }
}
