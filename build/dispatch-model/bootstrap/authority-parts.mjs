import assert from 'node:assert/strict';

// A chunk ending in the middle of a public authority looks like an
// unrelated personal namespace to a verifier reading that chunk alone.
export function installAuthorityParts(source,lib){
 const {files}=source.graph.authoring.partitions;
 const path='/manager-app.js';
 assert.ok(!files.some(f=>f.path===path));
 files.push({path,steps:[{op:'utf8'},{op:'token',prefix:'uor://',alphabet:'abcdefghijklmnopqrstuvwxyz0123456789._-'}]});
 const parts=lib.drivers.controller;
 const offset=parts.findIndex(p=>typeof p==='string'&&p.includes('function stageParts('));
 const marker="else throw Error('Unknown release boundary');";
 assert.equal(parts[offset].split(marker).length,2);
 // Include the prefix itself in the indivisible span. Read across the
 // tentative boundary so a short prefix cannot hide a longer name.
 const code=`else if(step.op==='token'){
   const {prefix,alphabet}=step;
   let k=end;
   while(k>start&&alphabet.includes(String.fromCharCode(bytes[k-1]).toLowerCase()))k--;
   for(let i=Math.max(start,k-prefix.length);i<end;i++){
     let j=0;
     while(j<prefix.length&&String.fromCharCode(bytes[i+j]).toLowerCase()===prefix[j])j++;
     if(j!==prefix.length)continue;
     let stop=i+j;
     while(stop<bytes.length&&alphabet.includes(String.fromCharCode(bytes[stop]).toLowerCase()))stop++;
     if(stop>end){end=i;break}
   }
 }`;
 parts[offset]=parts[offset].replace(marker,code.replace(/\n */g,'')+marker);
}
