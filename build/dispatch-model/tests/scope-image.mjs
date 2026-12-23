export const edgeScopes=process.argv.includes('--edge-scopes');
export const scoped=edgeScopes||process.argv.includes('--scopes');
export const scopePath=edgeScopes?'build/compact-edge.json':'build/compact-browser.json';
export const scopePin=edgeScopes?'96fe351c19f06f70c9a98da51c1882da7128461ffb28d739395531cd67823530':'5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d';
