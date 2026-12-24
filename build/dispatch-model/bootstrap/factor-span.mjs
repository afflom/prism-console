import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';

// Give both lookups the same table. Keep type and length checks ahead
// of the lookup, and keep the original error and unsigned result.
export function factorSpan(source,lib,host){
 const key='compiler.spanCharacter',plan=source.runtime.services[key];
 const fn=lib.kernel.functions.find(f=>f.service===key);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
 assert.deepEqual(fn.layouts,[layout()]);
 const {checks,unsigned}=plan.output;
 assert.deepEqual(Object.keys(plan.output),['checks','unsigned']);
 assert.equal(checks.length,1);
 const lookup=checks[0].unless.$all[2].$equal[0].$type;
 assert.deepEqual(lookup,unsigned);
 const table=unsigned.$get[0];
 assert.deepEqual(table,{$data:Object.fromEntries(Array.from({length:128},(_,i)=>['ascii:'+String.fromCharCode(i),i]))});
 lookup.$get[0]=unsigned.$get[0]={$input:'ascii'};
 plan.output={bindings:[['ascii',table]],checks,unsigned};
 fn.layouts=[layout()];
}
