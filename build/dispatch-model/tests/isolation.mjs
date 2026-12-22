// Only emit aggregate counts. Account data, credentials and certificate fields
// stay inside the disposable browser and the local verification process.
import fs from 'node:fs';
import assert from 'node:assert/strict';
export async function isolation({origin,probe,graphql,doc,bundleSha256,assistantToken,subject,handle,secret,before,publicKeyRaw,forbidden}){
 const anonymous=[];
 for(const query of ['{ userAgents }','{ roleBindings }'])anonymous.push((await graphql(query)).status);
 const inbox=async authorization=>{
   const r=await probe.fetch(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json',...(authorization?{authorization}:{})},
     body:JSON.stringify({jsonrpc:'2.0',id:44,method:'resources/read',params:{uri:'uor://unrelated/agents/helper/inbox'}})});
   return r.status;
 };
 anonymous.push(await inbox());
 const cross=[forbidden.status,await inbox(assistantToken())];
 const routes=[];
 for(const path of ['/proposals.json','/mcp-snapshot.json']){
   const r=await probe.fetch(origin+path);
   const text=await r.text();
   const disclosed=[subject,handle,secret,before.publicKeyRaw,publicKeyRaw].filter(k=>text.includes(k)).length;
   routes.push({path,status:r.status,disclosed});
 }
 assert.deepEqual(anonymous,[401,401,401]);assert.deepEqual(cross,[403,403]);
 assert.ok(routes.every(r=>r.disclosed===0));
 const request=await probe.fetch(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
   jsonrpc:'2.0',id:45,method:'tools/call',params:{name:'prism_compile',arguments:{action:'rebuild_workspace',context:{view:'bundle'}}}
 })});
 const exposed=(await request.json()).result?.structuredContent?.bundle;
 assert.equal(exposed?.manifest?.sourceBlake3,doc.manifest.sourceBlake3);
 const model=JSON.parse(exposed.assets['/artifacts/prism-workspace-source.json'].bodyText);
 for(const obj of [exposed.assets,model.models,exposed.chunkManifest])assert.ok(!Object.hasOwn(obj,'/proposals.json'));
 assert.ok(!JSON.stringify(model).includes('"issuedCertificates":'));
 const identityLinks=Object.keys(exposed.assets).filter(p=>p==='/proposals.json');
 const inModel=Number(Object.hasOwn(model.models,'/proposals.json'));
 const report={bundleSha256,id:'J-26-zero-trust-user-isolation-and-threat-model',
   steps:['#account','/mcp#userAgents','/mcp#roleBindings','/mcp#resources/read','/proposals.json','/mcp-snapshot.json'],
   anonymous,cross,routes,revision:exposed.manifest.sourceBlake3,identityLinks:identityLinks.length,inModel};
 fs.writeFileSync('build/isolation-report.json',JSON.stringify(report,null,2)+'\n');
 console.log('Anonymous and cross-account refusals verified. Certificate associations in anonymous build',identityLinks.length);
}
