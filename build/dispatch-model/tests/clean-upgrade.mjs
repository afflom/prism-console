// Start this generation with an empty cache. No source compilation, patch
// script or local intermediate is allowed to supply a previous kernel.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const parent=path.resolve('..');
for(const name of ['dispatch-model']){
 const stage=path.join(parent,name);
 const dir=fs.mkdtempSync(path.join(parent,'recheck-'));
 try{
   for(const f of ['models','bootstrap'])fs.symlinkSync(path.join(stage,f),path.join(dir,f),'dir');
   fs.mkdirSync(path.join(dir,'build'));
   execFileSync(process.execPath,['bootstrap/upgrade.mjs'],{cwd:dir,stdio:'inherit'});
   for(const file of ['source.json','runtime.json','kernel.wasm','bundle.json','receipt.json','upgrade.json']){
     const read=folder=>fs.readFileSync(path.join(folder,'build',file));
     assert.ok(read(dir).equals(read(stage)),name+' '+file);
   }
   console.log(name,'clean source, library, kernel, bundle, receipt and transition matched');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
