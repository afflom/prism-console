import assert from 'node:assert/strict';

export async function checkShell(fetch,origin,bytes,pin,ledger){
 const {assets}=JSON.parse(bytes);
 const cache='public, max-age=0';
 for(const path of ['/','/index.html','/manager-app.js','/brand-theme.css',
   '/manifest.webmanifest','/favicon.ico','/catalog/uor-foundation.json']){
   const response=await fetch(new Request(origin+path)),h=response.headers;
   assert.equal(response.status,200,path);
   assert.equal(h.get('cache-control'),cache,path);
   assert.equal(h.get('x-prism-installation'),pin);
   if(ledger)assert.equal(h.get('x-prism-ledger'),ledger);
   assert.ok(!h.has('vary')&&!h.has('set-cookie'));
   const asset=assets[path==='/'?'/index.html':path];
   assert.equal(h.get('content-type'),asset.contentType);
   assert.ok(Buffer.from(await response.arrayBuffer()).equals(Buffer.from(asset.bodyText)));
 }
 // The selected bundle contains the catalog binary. A dynamic lookup
 // must never substitute different bytes or a remote fallback for it.
 for(const [path,asset] of Object.entries(assets).filter(([path])=>path.startsWith('/media/'))){
   for(const method of ['GET','HEAD']){
     const response=await fetch(new Request(origin+path,{method})),h=response.headers;
     assert.equal(response.status,200);
     assert.equal(h.get('content-type'),asset.contentType);
     assert.equal(h.get('cache-control'),'no-store');
     assert.equal(h.get('x-prism-installation'),pin);
     if(ledger)assert.equal(h.get('x-prism-ledger'),ledger);
     const expected=method==='HEAD'?Buffer.alloc(0):Buffer.from(asset.bodyBase64,'base64');
     assert.ok(Buffer.from(await response.arrayBuffer()).equals(expected));
   }
 }
 for(const [path,init] of [['/sw.js'],['/mcp-manifest.json'],['/?preview=1'],['/',{method:'HEAD'}],
   ...[{cookie:'fixture=1'},{authorization:'Bearer fixture'},{range:'bytes=0-1'},{'x-uor-draft-key':'fixture'}]
     .map(headers=>['/manager-app.js',{headers}])]){
   const response=await fetch(new Request(origin+path,init));
   assert.equal(response.status,200);
   assert.equal(response.headers.get('cache-control'),ledger?'no-cache':'no-store');
 }
}
