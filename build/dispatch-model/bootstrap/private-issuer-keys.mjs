import assert from 'node:assert/strict';

// In the shared build, the private issuer owns a separate discovery route.
// Only the original stable route combines namespace and issuer keys.
export function separatePrivateIssuerKeys(lib){
 const parts=lib.drivers.edgeHost;
 const before='return oidcJson({keys:[...r.keys,...m.map(k=>k.jwk)]});';
 const pair=parts[2].split(before);
 assert.equal(pair.length,2,'Expected exactly one shared issuer key response');
 parts[2]=pair.join('return oidcJson({keys:installation?m.map(({jwk:{key_ops,ext,...jwk}})=>jwk):[...r.keys,...m.map(k=>k.jwk)]});');
}
