import assert from 'node:assert/strict';
export function option(name){
 const values=process.argv.slice(2).filter(v=>v.startsWith('--'+name+'='));
 assert.ok(values.length<=1);
 if(values.length){
   const value=values[0].slice(name.length+3);
   assert.ok(value);
   return value;
 }
}
export const successor=option('successor');
const digest=option('image-pin');
if(successor)assert.match(digest,/^[a-f0-9]{64}$/);
else assert.equal(digest,undefined);
assert.ok([ '--clock-scopes','--call-scopes','--selection-scopes','--combined-scopes','--review-scopes','--edge-scopes','--short-scopes','--scopes'].filter(mode=>process.argv.includes(mode)).length<=(successor?0:1),'Select one scope image');
export const clockScopes=!!successor||process.argv.includes('--clock-scopes');
export const callScopes=clockScopes||process.argv.includes('--call-scopes');
export const selectionScopes=callScopes||process.argv.includes('--selection-scopes');
export const combinedScopes=selectionScopes||process.argv.includes('--combined-scopes');
export const reviewScopes=combinedScopes||process.argv.includes('--review-scopes');
export const shortScopes=reviewScopes||process.argv.includes('--short-scopes');
export const reportScope=successor?'review-'+digest:clockScopes?'clock':callScopes?'calls':selectionScopes?'selection':combinedScopes?'combined':reviewScopes?'lexical':shortScopes?'short':'scopes';
export const edgeScopes=process.argv.includes('--edge-scopes');
export const scoped=shortScopes||edgeScopes||process.argv.includes('--scopes');
export const scopePath=successor??(clockScopes?'build/stream-clock.json':callScopes?'build/edge-calls.json':selectionScopes?'build/selection-measurement-combined-short.json':combinedScopes?'build/measurement-combined.json':reviewScopes?'build/lexical.json':shortScopes?'build/short-scopes.json':edgeScopes?'build/compact-edge.json':'build/compact-browser.json');
export const scopePin=digest??(clockScopes?'cda5d6502ac2e4980410fe7c82489dbbd8a53d6d08344bcb6f11d575136aa99f':callScopes?'378ec355e89e3c733bc616e11cfff44bc0ecbb9e707fb81eee28e28298673408':selectionScopes?'fe8d04ec7eafbc39189e390a46f4011831a6631c3149b2797d229544a2a55600':combinedScopes?'b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547':reviewScopes?'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc':shortScopes?'317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584':edgeScopes?'96fe351c19f06f70c9a98da51c1882da7128461ffb28d739395531cd67823530':'5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d');
