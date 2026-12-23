// J-33 against a running installation, over the network. The reviewed request supplies the origin.
//
//   node tests/mcp-delegation-hosted.mjs \
//     --image <bundle.json> --request <installation-request.json> --receipt <receipt.json> \
//     --receipt-digest <file> --ledger-digest <file> --identities <identities.json> [--write <report.json>]
//
// Standard output is the report. tests/mcp-delegation-rehearsal.mjs runs this
// command against a local server; that report is refused as a publisher observation.
import assert from 'node:assert/strict';
import {createPrivateKey} from 'node:crypto';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {account,delegationJourney} from './mcp-delegation-journey.mjs';
import {reviewHostedDelegation} from '../verifier/mcp-delegation.mjs';
import {verifyReceipt} from '../verifier/publisher-receipt.mjs';
const network=globalThis.fetch,stable='prism.uor.foundation';
const inputs=['image','request','receipt','receipt-digest','ledger-digest','identities'];

export function target(address){
 assert.ok(address,'Missing --base-url');
 const url=new URL(address),host=url.hostname.replace(/\.+$/,'');
 assert.ok(host!==stable&&!host.endsWith('.'+stable),'The public stable host is not a Testnet');
 assert.equal(url.href,url.origin+'/','Give the origin only');
 const local=['127.0.0.1','localhost','[::1]'].includes(host);
 assert.ok(url.protocol==='https:'||local,'An installation is reached over https');
 return {base:url.origin,scope:local?'local-rehearsal':'publisher-testnet'};
}
export function configuration(option){
 const files={};
 for(const name of inputs){
   assert.ok(option(name),'Missing --'+name);
   files[name]=fs.readFileSync(option(name));
   assert.ok(files[name].length,'Empty --'+name);
 }
 const digest=name=>files[name].toString().trim();
 const installed=verifyReceipt({...files,receiptSha256:digest('receipt-digest'),ledgerSha256:digest('ledger-digest')});
 const where=target(option('base-url')??installed.origin);
 if(installed.origin)assert.equal(where.base,installed.origin,'Wrong installation origin');
 else assert.equal(where.scope,'local-rehearsal','Missing reviewed authorization');
 let people;try{people=JSON.parse(files.identities)}catch{throw Error('Identities are not JSON')} // the parser quotes its input
 const [alice,bob]=['account','unrelated'].map(name=>{
   const {handle,privateKey}=people[name]??{};
   assert.ok(/^[a-z0-9-]+$/.test(handle)&&privateKey?.crv==='Ed25519','Missing test identity '+name);
   return account(handle,createPrivateKey({key:privateKey,format:'jwk'}));
 });
 assert.ok(alice.handle!==bob.handle&&alice.publicKeyRaw!==bob.publicKeyRaw,'Two separate test identities are required');
 return {...where,installed,alice,bob,manifest:JSON.parse(JSON.parse(files.image).assets['/mcp-manifest.json'].bodyText),
   secrets:[...Object.values(people).map(p=>p.privateKey.d),alice.draftKey,bob.draftKey]};
}
// Carries each request to the installation. After one response from another
// ledger, nothing more is sent.
export function installation(base,ledgerSha256){
 const seen={checked:0,off:0,failure:null},hop=/^(host|connection|keep-alive|transfer-encoding|content-length|content-encoding|accept-encoding|sec-.*)$/;
 const carried=headers=>[...headers].filter(([name])=>!hop.test(name));
 return {seen,async current(request){
   if(seen.failure)throw seen.failure;
   if(target(base).scope==='publisher-testnet')assert.equal(new URL(request.url).origin,base);
   const {pathname,search}=new URL(request.url),body=Buffer.from(await request.arrayBuffer());
   try{
     const response=await network(base+pathname+search,{method:request.method,headers:carried(request.headers),redirect:'error',cache:'no-store',
       signal:AbortSignal.timeout(60000),...body.length?{body}:{}});
     seen.checked++;
     if(response.headers.get('x-prism-ledger')!==ledgerSha256){seen.off++;throw Error('Worker ledger differs from installation')}
     const bytes=await response.arrayBuffer();
     return new Response(bytes.byteLength?bytes:null,{status:response.status,headers:carried(response.headers)});
   }catch(error){throw seen.failure=error}
 }};
}
export async function hostedDelegation({base,scope,installed,alice,bob,manifest,secrets,browser}){
 const where=target(base);
 assert.equal(scope,where.scope);
 if(scope==='publisher-testnet'){
   assert.equal(base,installed.origin,'Wrong installation origin');
   assert.deepEqual(installed.authorization,{origin:base,clientId:base+'/oauth/client-metadata.json',
     resource:base+'/mcp',redirectUri:base+'/oauth/callback'},'Missing reviewed authorization');
 }
 const worker=installation(base,installed.ledger.ledgerSha256),{seen}=worker;
 worker.authorization=installed.authorization;
 let result;
 try{
   // The first request is anonymous and read-only. It checks the ledger before
   // any account record or bearer is sent.
   for(const person of [alice,bob]){
     const {checkHandleAvailability:handle}=await person.use(worker).gql('query($h:String!){checkHandleAvailability(handle:$h)}',{h:person.handle},false);
     assert.equal(handle.available,true,'Test identity '+person.handle+' is already used. Supply new ones');
   }
   result=await delegationJourney({engine:'network',manifest,alice,bob,worker,browser});
 }catch(error){throw seen.failure??error}
 const {version}=JSON.parse(fs.readFileSync('node_modules/@modelcontextprotocol/sdk/package.json'));
 const report={type:'prism.mcp-delegation.hosted.v1',scope,
   ...scope==='local-rehearsal'?{note:'Local server, fixture ledger and a simulated receipt. No publisher installation was contacted.'}:{},
   environment:{bundleSha256:installed.imageSha256,...scope==='publisher-testnet'?{ledger:installed.ledger}:{},responsesChecked:seen.checked,responsesOffLedger:seen.off},
   client:{name:'@modelcontextprotocol/sdk',version,separateProcess:true},result};
 reviewHostedDelegation(report,installed,scope);
 const text=JSON.stringify(report,null,2)+'\n';
 for(const secret of secrets)assert.ok(!text.includes(secret),'Report holds a secret');
 return text;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const option=name=>{const at=process.argv.indexOf('--'+name),value=at<0?undefined:process.argv[at+1];return value?.startsWith('--')?undefined:value};
 const text=await hostedDelegation(configuration(option));
 process.stdout.write(text);
 if(option('write'))fs.writeFileSync(option('write'),text);
 console.error('J-33 passed over the network. Scope: '+JSON.parse(text).scope+'.');
}
