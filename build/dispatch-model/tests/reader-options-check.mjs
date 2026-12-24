import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readerOptions} from './reader-options.mjs';
const images=['--combined-flows','--combined-ports'];
assert.deepEqual(readerOptions(images,true,[]),{image:null,compiler:false});
for(const image of images){
 for(const args of [[image,'--compiler'],['--compiler',image]]){
  assert.deepEqual(readerOptions(images,true,args),{image,compiler:true});
 }
}
assert.throws(()=>readerOptions(images,false,['--compiler']),/Unknown reader option/);
assert.throws(()=>readerOptions(images,true,['--compiler','--compiler']),/Unknown reader option/);
let refused=0;
for(const file of ['installed-intents','browsing-overlap','reader-inventory','reader-display','reader-flow','stage-commit']){
 const flag=file==='stage-commit'?'--combined-ports':'--combined-flows';
 const other=file==='stage-commit'?'--stage-ports':file==='reader-flow'?flag:'--combined-ports';
 for(const args of [['--combined-flow'],[flag,flag],[flag,other]]){
  const result=spawnSync(process.execPath,['tests/'+file+'.mjs',...args],{encoding:'utf8'});
  assert.equal(result.status,1,file);
  assert.match(result.stderr,args.length===1?/Error: Unknown reader option --combined-flow\n/:/Error: Choose one reader image,/);
  refused++;
 }
}
console.log(refused,'invalid reader selections refused');
