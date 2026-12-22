// A lower bound on the serialized space required by checkStandardsCoverage.
// Count mandatory keys and values without manufacturing a passing witness.
import assert from 'node:assert/strict';
const maxBytes=8388607;
const escaped=text=>Buffer.byteLength(JSON.stringify(text))-2;
const stringToken=value=>escaped(JSON.stringify(value));
export function measureEvidenceCapacity(bundle){
 const total=Buffer.byteLength(JSON.stringify(bundle));
 const body=name=>bundle.assets['/artifacts/'+name+'.json'].bodyText;
 const pending=['standards-conformance-witness','capability-conformance-transcript'];
 let replaceable=0;
 for(const name of pending){
   const text=body(name);
   assert.equal(JSON.parse(text).type,'uor.verification-pending.v1');
   replaceable+=escaped(text);
 }
 const profiles=JSON.parse(body('standards-catalog')).standards;
 const keys=['standardId','validatorIntegrity','conformance','failedChecks','passedChecks','negativeChecks'];
 // Per row, braces, colons, commas and at least one digit for each count.
 const fixed=2+keys.length+keys.length-1+3+keys.reduce((n,key)=>n+stringToken(key),0)+stringToken('full');
 let minimumRowBytes=2+Math.max(0,profiles.length-1);
 for(const profile of profiles){
   assert.match(profile.validatorIntegrity,/^sha256:[0-9a-f]{64}$/);
   minimumRowBytes+=fixed+stringToken(profile.id)+stringToken(profile.validatorIntegrity);
 }
 const available=maxBytes-total+replaceable;
 return {bundleBytes:total,maximumBundleBytes:maxBytes,pendingBodiesEscapedBytes:replaceable,
   availableForBothBodiesBytes:available,profiles:profiles.length,minimumStandardsRowsBytes:minimumRowBytes,
   minimumShortfallBytes:Math.max(0,minimumRowBytes-available)};
}
