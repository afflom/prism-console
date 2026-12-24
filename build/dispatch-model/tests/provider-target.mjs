// Check the supplied installation without sending account or provider data.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');

export async function providerTarget({origin,bytes,candidate,ledger,send=fetch}){
 const site=new URL(origin);
 const local=['127.0.0.1','localhost','[::1]'].includes(site.hostname);
 assert.ok(origin===site.origin&&(site.protocol==='https:'||local&&site.protocol==='http:')&&
   site.hostname.replace(/\.$/,'')!=='prism.uor.foundation'&&!site.hostname.endsWith('.'),'Expected an isolated origin');
 assert.equal(sha(bytes),candidate,'Wrong provider bundle');
 assert.match(ledger,/^[a-f0-9]{64}$/);
 assert.notEqual(ledger,candidate);
 const image=JSON.parse(bytes);
 const init={cache:'no-store',redirect:'error',credentials:'omit'};
 const page=await send(origin+'/',init);
 assert.equal(page.status,200);
 assert.equal(page.headers.get('x-prism-installation'),candidate);
 assert.equal(sha(Buffer.from(await page.arrayBuffer())),sha(image.assets['/index.html'].bodyText),'Unexpected account page');
 for(const [name,extra] of [['get_workspace',{}],['who_am_i',{authorization:'Bearer invalid'}]]){
   const reply=await send(origin+'/mcp',{...init,method:'POST',headers:{'content-type':'application/json',...extra},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:{}}})});
   assert.equal(reply.headers.get('x-prism-installation'),candidate,'MCP installation unavailable or changed');
   assert.equal(reply.headers.get('x-prism-ledger'),ledger,'Wrong provider ledger');
   if(name==='who_am_i'&&reply.status===401)continue;
   assert.equal(reply.status,200,'MCP authorization unavailable');
   const data=(await reply.json()).result?.structuredContent;
   if(name==='get_workspace')assert.equal(data?.version,JSON.parse(image.assets['/artifacts/prism-workspace-source.json'].bodyText).version);
   else assert.equal(data?.authenticated,false,'Invalid credential must not authenticate');
 }
}
