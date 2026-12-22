import assert from 'node:assert/strict';
import fs from 'node:fs';
// These reports are produced by distinct test processes. Snapshot them before
// either standards worker starts. Each worker gets independent parsed values.
export function captureFixtures(read=fs.readFileSync){
 const names=['passkey-report','issuer-report','navigation-report','stage-envelope'];
 function collect(name){
  try{return read('build/'+name+'.json','utf8')}
  catch(e){if(e.code==='ENOENT')return undefined;throw e}
 }
 const sources=new Map(names.map(name=>[name,collect(name)]));
 return {
  load(name){
   assert.ok(sources.has(name));
   const value=sources.get(name);
   return value===undefined?undefined:JSON.parse(value);
  },
  verify(){
   for(const [name,bytes] of sources){
    assert.ok(collect(name)===bytes,'Standards fixture changed during observation: '+name);
   }
  }
 };
}
