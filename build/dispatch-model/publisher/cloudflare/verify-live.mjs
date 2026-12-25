import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
const client=JSON.parse(readFileSync(new URL('./verification/oauth-client-test.json',import.meta.url)));
const origin='https://prism.uor.foundation';
const params=new URLSearchParams({client_id:client.client_id,redirect_uri:client.redirect_uris[0],response_type:'code',scope:'uor:read',resource:origin+'/mcp',state:randomBytes(24).toString('hex'),code_challenge_method:'S256',code_challenge:randomBytes(32).toString('base64url')});
const workspace={jsonrpc:'2.0',id:17,method:'tools/call',params:{name:'get_workspace',arguments:{}}};
for(const [name,path,body,check] of [
 ['Identity','/graphql',{query:'{ whoAmI }'},x=>x?.data?.whoAmI?.authenticated===false],
 ['Workspace','/mcp',workspace,x=>x?.result?.structuredContent?.channel==='stable'&&x.result.structuredContent.version==='1.52.0'],
 ['Consent','/oauth/authorize?'+params,null,x=>x.includes('Authorize access')&&x.includes(params.get('state'))&&x.includes('ksel')]
]){
 try{
   const res=await fetch(origin+path,{method:body?'POST':'GET',headers:body?{'content-type':'application/json',accept:'application/json'}:{accept:'text/html'},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(45000)});
   const text=await res.text();const ok=res.ok&&check(body?JSON.parse(text):text);console.log(name,res.status,ok?'PASS':text.includes('PUBLISHER_DIRECTORY_UNAVAILABLE')?'directory unavailable':'failed');
   if(!ok)process.exitCode=1;
 }catch{console.log(name,'request failed');process.exitCode=1}
}
console.log(process.exitCode?'Public checks incomplete.':'Public checks passed. A human reconnect is still required to verify authenticated access.');
