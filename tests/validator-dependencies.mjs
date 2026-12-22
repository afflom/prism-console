import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {inventory,verifyDependencyTree} from '../verifier/dependency-tree.mjs';
const observed=verifyDependencyTree();
const dir=fs.mkdtempSync('build/validator-fixture-');
try{
 const source=join(dir,'index.js'),link=join(dir,'entry'),extra=join(dir,'extra.js');
 fs.writeFileSync(source,'export const revision=1;');
 fs.writeFileSync(join(dir,'package.json'),'{"version":"1.0.0"}');
 fs.symlinkSync('index.js',link);
 const expected=inventory(dir);
 for(const mutate of [
   ()=>fs.appendFileSync(source,' '),
   ()=>fs.writeFileSync(extra,''),
   ()=>{fs.unlinkSync(link);fs.symlinkSync('extra.js',link)},
   ()=>fs.unlinkSync(source)
 ]){
   const previous=inventory(dir);
   mutate();
   assert.notDeepEqual(inventory(dir),previous);
   assert.notDeepEqual(inventory(dir),expected);
 }
 console.log(observed.tree.entries,'validator files and links verified against offline installation. Content, addition, link target and deletion mutations detected.');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
