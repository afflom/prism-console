// Verify that the emitted verdicts refer to the checks we inspect, even
// when the compiler's local variable is no longer spelled "checks".
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {extractProtocolChecks,sha256} from '../verifier/capability-transcript.mjs';
const file='/artifacts/prism-workspace-source.json';
for(const [image,pin] of [
 ['short-scopes','317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584'],
 ['measurement-combined','b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547'],
 ['selection-measurement-combined-short','fe8d04ec7eafbc39189e390a46f4011831a6631c3149b2797d229544a2a55600'],
 ['edge-calls','378ec355e89e3c733bc616e11cfff44bc0ecbb9e707fb81eee28e28298673408'],
 ['lexical','4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc']
]){
 const bytes=readFileSync('build/'+image+'.json');
 assert.equal(sha256(bytes),pin);
 const bundle=JSON.parse(bytes);
 const source=JSON.parse(bundle.assets[file].bodyText);
 const block=source.runtime.services['protocol.replay'].output.$let;
 const name=block.at(-1).checks.$input;
 assert.equal(name,image==='short-scopes'?'checks':'d');
 const expected=extractProtocolChecks(bundle);
 assert.equal(expected.ids.length,11);
 function inspect(change){
   const copy=structuredClone(block),result=copy.at(-1);
   change(copy,result,copy.find(([key])=>key===name));
   source.runtime.services['protocol.replay'].output.$let=copy;
   bundle.assets[file].bodyText=JSON.stringify(source);
   return extractProtocolChecks(bundle);
 }
 const renamed=inspect((rows,out,binding)=>{
   binding[0]='newName';
   for(const ref of [out.checks,out.replayedChecksPassed.$count.from,out.allPassed.$every.from])ref.$input='newName';
 });
 assert.deepEqual(renamed.checks,expected.checks);
 assert.notEqual(renamed.serviceDigest,expected.serviceDigest);
 const faults=[
   (rows,out,binding)=>rows.unshift(structuredClone(binding)),
   (rows,out,binding)=>binding[0]='unused',
   (rows,out)=>delete out.checks,
   (rows,out)=>out.checks.$input='other',
   (rows,out)=>out.replayedChecksPassed.$count.from.$input='other',
   (rows,out)=>out.allPassed.$every.from.$input='other',
   (rows,out,binding)=>binding[1].pop(),
   (rows,out,binding)=>binding[1][0].id=binding[1][1].id
 ];
 for(const change of faults)assert.throws(()=>inspect(change),assert.AssertionError);
 console.log(image,expected.ids.length,'checks, rename preserved rules,',faults.length,'refusals');
}
