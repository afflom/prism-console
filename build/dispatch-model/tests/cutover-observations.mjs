// Regression for the offline receiver. The positive control is constructed
// from the recorded endpoints and is never emitted as a release observation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {requireAuthorizedCutover} from '../verifier/serving-gate.mjs';

const history=JSON.parse(readFileSync(new URL('../../../docs/evidence/parent-chain.json',import.meta.url)));
const rows=history.snapshots.slice(-5);
function release({version,revision,kernel,assetMapSha256,assets}){
 return {version,revision,kernel,assetMapSha256,assets};
}
const old=release(rows[0]),next=release(rows[4]);
const check=observations=>requireAuthorizedCutover(observations,old,next);
assert.throws(()=>check(rows),/Serving changed before promotion/);
const control=rows.map((row,i)=>i===4?row:{...row,...old,source:'archive'});
check(control);
function refuse(change){
 const copy=structuredClone(control);
 change(copy);
 assert.throws(()=>check(copy),assert.AssertionError);
}
for(const [i,row] of control.entries()){
 refuse(a=>a.splice(i,1));
 refuse(a=>a.splice(i,0,row));
 refuse(a=>delete a[i].source);
 refuse(a=>a[i].source='unknown');
 refuse(a=>a[i].source=i===4?'archive':'resolved');
 refuse(a=>a[i].status=i===4?'ready_to_sign':'promoted');
 for(const field of ['version','revision','kernel','assetMapSha256','assets']){
   refuse(a=>a[i][field]=field==='assets'?row.assets+1:'changed');
 }
}
refuse(a=>a.reverse());
refuse(a=>a[2]={...rows[2],source:'archive'});
refuse(a=>Object.assign(a[4],old));
assert.throws(()=>check([rows[4]]),assert.AssertionError);
assert.throws(()=>check([]),assert.AssertionError);
console.log('Recorded early switch refused. Only the complete promotion-order control passed.');
