// Exercise the real publisher with the signed records from the Chromium run.
// Disposable accounts exist only in the isolated receiver's directory.
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {reconstructParent151} from '../verifier/publisher-rehearsal.mjs';
import {selectServingBytes} from '../verifier/serving-gate.mjs';
import {bindSigningPlan,openReleasePublisher} from '../publisher/release-entry.mjs';
import {connect} from '../publisher/signing-action.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const decode=envelope=>JSON.parse(Buffer.from(envelope.payloadBase64,'base64'));
export async function switchReview({origin,plan,s,raw,receipt}){
 const {h,request,directory,transport}=s,submitted=[];
 const archive=reconstructParent151(),archiveSha256=sha(archive);
 const bytes=Buffer.from(JSON.stringify(plan));
 const signing=bindSigningPlan(bytes,sha(bytes));
 const parent={archive,policy:{directory:h.directory,route:{mode:'archive',archiveSha256}}};
 let state={...parent,signing},audit;
 const start=()=>openReleasePublisher({origin,snapshot:()=>state,onServed:row=>audit=row});
 const publisher=start();
 // An active reviewer in a separate directory is not a 1.51.0 account.
 // Verify the archived publisher cannot authenticate this synthetic key.
 const privateKey=await webcrypto.subtle.importKey('jwk',h.maintainerJwk(),'Ed25519',false,['sign']);
 const who=async fetch=>(await connect({origin,custody:{privateKey,publicKeyRaw:h.servingKey},fetch:(url,init)=>fetch(new Request(url,init))}).gql('{ whoAmI }')).whoAmI;
 assert.equal((await who(publisher.fetch)).authenticated,false);
 assert.equal((await who(h.fetch)).role,'maintainer');
 console.log('Archived publisher refused the disposable identity, isolated receiver verified it');
 // Use the isolated MCP receiver throughout signing. Only the page, plan
 // and action come from the publisher. Never retry a failed signature.
 const fetch=req=>new URL(req.url).pathname==='/mcp'?h.fetch(req):publisher.fetch(req);
 return {submitted,fetch,async review(actual){
   const made=[...h.rekorDb.keys()].filter(id=>!transport.lookup.has(id)&&!submitted.includes(id)).map(id=>receipt(h,id).envelope);
   const byKind=Object.groupBy(made,e=>decode(e).predicateType.split('/').at(-2));
   assert.equal(submitted.length,plan.groups.length);
   const records=plan.groups.flatMap(g=>g.records);
   for(const [k,n] of Object.entries({'uorc-chunk':records.length-1,'edge-kernel-head':1,'release-approval':1,'channel-promotion':1})){
     assert.equal(byKind[k]?.length,n,k);
   }
   const statements=new Map(made.map(e=>[sha(canonical(decode(e))),e]));
   const active=new Map(records.map(r=>[r.artifactUuid,statements.get(r.statementSha256)]));
   const queued=id=>({candidateUuid:id,submissionUuid:id,candidate:receipt(h,id).envelope,approvals:[]});
   const id=submitted.at(-1);
   const queue={...queued(id),approvals:byKind['release-approval'],promotion:byKind['channel-promotion'][0]};
   const detached={companions:submitted.slice(0,-1).map(queued),active,resolverKeys:new Set(plan.signers)};
   const review={request,candidateUuid:id,bundleSha256:plan.bundleSha256};
   const route={mode:'reviewed',archiveSha256,candidateUuid:id,parentRevision:plan.parent.revision,
     version:plan.version,revision:plan.revision,releaseKappa:plan.groups.at(-1).releaseKappa,
     inventorySha256:sha(canonical(request.stagedArtifacts)),compactInventorySha256:sha(transport.bytes)};
   const policy={route,review,directory,required:1,transport,detached};
   const get=(worker,path='/')=>worker.fetch(new Request(origin+path));
   const root='/release-signing/'+sha(readFileSync(new URL('../publisher/signing-action.mjs',import.meta.url)))+'/'+sha(bytes)+'/';
   const old=await get(publisher);
   assert.equal(old.headers.get('x-prism-installation'),archiveSha256);
   assert.ok((await old.text()).includes(root+'action.mjs'));
   const services=process.argv.includes('--publisher-identity')
     ?await (await import('./publisher-switch-identity.mjs')).switchIdentity({
       origin,installation:plan.bundleSha256,directory,key:h.servingKey,privateKey,
       namespace:JSON.parse(raw).assets['/.well-known/jwks.json'].bodyText})
     :undefined;
   try{
     const next={archive,candidate:raw,policy,queue,...(services?{identity:services.identity}:{})};
     state={...next,queue:{...queue,promotion:undefined}};
     assert.equal((await get(publisher)).status,503);
     if(services){
       for(const path of [services.authorize,'/.well-known/jwks.json','/oauth/identity/jwks.json']){
         assert.equal((await get(publisher,path)).status,503);
       }
     }
     assert.equal(sha(selectServingBytes(policy,archive,raw,queue)),plan.bundleSha256);
     state=next;
     const bundle=JSON.parse(raw),assets=Object.fromEntries(Object.entries(bundle.assets).map(([path,a])=>
       [path,sha(Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8'))]));
     for(const worker of [publisher,start()]){
       const response=await get(worker);
       assert.equal(response.status,200);
       assert.equal(response.headers.get('x-prism-installation'),plan.bundleSha256);
       assert.equal(sha(Buffer.from(await response.arrayBuffer())),assets['/index.html']);
       assert.deepEqual(audit,{installation:plan.bundleSha256,kernelSha256:bundle.manifest.sha256,assets});
       assert.equal((await get(worker,root+'plan.json')).status,404);
       assert.equal((await get(worker,root+'action.mjs')).status,404);
       if(services)await services.active(worker);
     }
     if(services){
       // Withdrawing the optional issuer must not change the selected
       // installation or break the browser's authenticated GraphQL path.
       state={...next,identity:undefined};
       await services.graph(publisher);
       state=next;
     }
     const rpc=await start().fetch(new Request(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
       body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})}));
     assert.equal(rpc.status,200);
     assert.equal(rpc.headers.get('x-prism-installation'),plan.bundleSha256);
     const tools=(await rpc.json()).result.tools;
     const actions=tools.find(t=>t.name==='prism_workspace_draft').inputSchema.properties.action.enum;
     assert.ok(tools.find(t=>t.name==='prism_compile').inputSchema.properties.action.enum.includes('rebuild_workspace'));
     for(const name of ['save_revision','open_revision','build_revision','preview_revision','run_testnet']){
       assert.ok(actions.includes(name),name);
     }
     state=parent;
     for(const worker of [publisher,start()]){
       const response=await get(worker);
       assert.equal(response.headers.get('x-prism-installation'),archiveSha256);
       if(services)await services.archived(worker,archiveSha256);
       assert.equal(sha(Buffer.from(await response.arrayBuffer())),sha(Buffer.from(JSON.parse(archive).assets['/index.html'].bodyBase64,'base64')));
       assert.equal((await get(worker,root+'plan.json')).status,404);
     }
     if(services)console.log('Verified account and admission parity, consent, issuer key publication and removal on warm and cold publisher routes');
     console.log('Verified publisher promotion, warm and cold asset maps, retirement and rollback');
     assert.deepEqual(actual.assets,assets);
     assert.equal(actual.kernelSha256,bundle.manifest.sha256);
   }finally{services?.close()}
 }};
}
