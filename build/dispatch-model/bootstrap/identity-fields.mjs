// Refuse a field that an identity rule does not define. The compiler reads
// domain, input and digest, and its earlier checks already refuse a rule that
// lacks one of them. So a rule with exactly three fields has only those three.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
export const service='compiler.workspaceCheck',error='INVALID_IDENTITY_RULE';
const rules={$get:[{$input:'root'},'graph','identityKeys']};
export const exactFields={$every:{from:{$keys:rules},as:'rule',where:{$equal:[{$length:{$keys:{$get:[rules,{$input:'rule'}]}}},3]}}};
export function requireExactFields(source,lib,host){
 const target=source.runtime.services[service],layout=()=>host.blake3Hex(Buffer.from(canonical(target)));
 const [fn,...others]=lib.kernel.functions.filter(f=>f.service===service);
 assert.equal(others.length,0);assert.deepEqual(fn.layouts,[layout()]);
 const checks=target.output.checks,last=checks.at(-1);
 // It has to run last: the three required fields are checked before it.
 assert.deepEqual(checks.slice(-5).map(c=>c.error),['INCOMPLETE_IDENTITY_RULES','IDENTITY_ABI_MISMATCH','UNSUPPORTED_IDENTITY_RULE','INVALID_IDENTITY_DOMAIN',error]);
 assert.ok(!JSON.stringify(target).includes('"rule"'));
 last.unless={$all:[last.unless,exactFields]};
 fn.layouts=[layout()];
}
