import assert from 'node:assert/strict';
assert.ok(['--review-scopes','--edge-scopes','--short-scopes','--scopes'].filter(mode=>process.argv.includes(mode)).length<=1,'Select one scope image');
export const reviewScopes=process.argv.includes('--review-scopes');
export const shortScopes=reviewScopes||process.argv.includes('--short-scopes');
export const reportScope=reviewScopes?'lexical':shortScopes?'short':'scopes';
export const edgeScopes=process.argv.includes('--edge-scopes');
export const scoped=shortScopes||edgeScopes||process.argv.includes('--scopes');
export const scopePath=reviewScopes?'build/lexical.json':shortScopes?'build/short-scopes.json':edgeScopes?'build/compact-edge.json':'build/compact-browser.json';
export const scopePin=reviewScopes?'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc':shortScopes?'317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584':edgeScopes?'96fe351c19f06f70c9a98da51c1882da7128461ffb28d739395531cd67823530':'5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d';
