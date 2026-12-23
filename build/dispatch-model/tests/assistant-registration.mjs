// Two tabs for the same account share a ledger but have separate page state.
// Run the served registration and signing path against the disposable MCP worker.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost} from './runtime.mjs';
import {resetLedger,capturedPosts} from './fixtures.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const key=()=>generateKeyPairSync('ed25519');
const pub=k=>k.publicKey.export({format:'jwk'}).x;
function consoleFor(bundle){
 const app=bundle.assets['/manager-app.js'].bodyText;
 const tree=parse(app,{ecmaVersion:'latest',sourceType:'module'});
 const functions=['registerAssistantToAccount','generateAndRegisterAgent','canonJsonStr','commitAccountUpdate','readOwnAccount','privateIdentity',
   'graphValue','journeyIs','journeyText','handoffRule','accountIs','accountStep','accountText','requireMatch','sameRecord'];
 const code=functions.map(name=>{
   const n=tree.body.find(n=>n.id?.name===name);
   assert.equal(n?.type,'FunctionDeclaration',name);
   return app.slice(n.start,n.end);
 }).join('\n');
 const decl=tree.body.find(n=>n.declarations?.[0].id.name==='accounts');
 assert.ok(decl);
 const make=new Function('env','const {state,gql,signPaeB64,accountMarker,pushNotification,crypto,b64u,b64e,URL,document}=env;'+
   'const ROLES={},loadExistingCustody=()=>{},loadConnectedAgents=()=>{},accountProgressReceipt=()=>{},'+
   'saveProfileLocal=()=>{},renderCustodySummary=()=>{},renderProfileFields=()=>{},renderOnboardingWizard=()=>{};'+
   app.slice(decl.start,decl.end)+'\n'+code+'\nreturn {register:registerAssistantToAccount,generate:generateAndRegisterAgent};');
 return env=>make({accountMarker:x=>sha(JSON.stringify(x)),b64u:x=>Buffer.from(x).toString('base64url'),
   b64e:x=>Buffer.from(x).toString('base64'),...env});
}
async function run(file,pin,portable,original){
 const bytes=readFileSync('build/'+file+'.json');
 assert.equal(sha(bytes),pin);
 const image=JSON.parse(bytes),tab=consoleFor(image),owner=key(),publicKeyRaw=pub(owner);
 const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
 resetLedger();
 const handle='assistant-review',subject='uor://'+handle;
 const signature=b64=>sign(null,Buffer.from(b64,'base64'),owner.privateKey).toString('base64');
 let send=await boot(host,wasmBytes,assets,portable);
 async function gql(query,variables={},auth){
   const payload='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const headers=auth?.requireAuth?{authorization:'Bearer '+payload+'.'+sign(null,Buffer.from(payload),owner.privateKey).toString('base64url')}:{};
   const r=await send({query,variables},'execute_graphql','tools/call',headers);
   assert.ok(!r.isError&&!r.structuredContent.errors,query);
   return r.structuredContent.data;
 }
 const {prepareAccountEnrollmentStatement:p}=await gql('query($h:String!,$k:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$k)}',{h:handle,k:publicKeyRaw});
 const enrolled=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:{payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw,signatureBase64:signature(p.paeBase64)}});
 assert.equal(enrolled.registerUserAccount.enrolled,true);
 const read=async()=>(await gql('{ userAccount }',{},{requireAuth:true})).userAccount.account;
 const initial=await read();
 assert.deepEqual(initial.agents,[]);
 function open(){
   const state={userAccount:structuredClone(initial),issuance:{certificate:{subject}},custody:{publicKeyRaw,keyPair:owner},profile:{}};
   const page={state,notices:[],downloads:0,queries:0};
   const transport=async(query,variables,auth)=>{
     page.queries++;
     const data=await gql(query,variables,auth);
     page.onReply?.(data);
     return data;
   };
   const crypto={subtle:{
     generateKey:async(...args)=>{
       const pair=await globalThis.crypto.subtle.generateKey(...args);
       page.onKey?.();
       return pair;
     },
     exportKey:(...args)=>globalThis.crypto.subtle.exportKey(...args)
   }};
   const URL={createObjectURL:()=>''},document={createElement:()=>({click(){page.downloads++}})};
   return Object.assign(page,tab({state,gql:transport,signPaeB64:signature,pushNotification:()=>page.notices.push('connected'),crypto,URL,document}));
 }
 const one=open(),two=open(),a=pub(key()),b=pub(key());
 await one.register('alpha',a,'contributor');
 const before=await read();
 assert.deepEqual(before.agents.map(x=>x.agentPublicKeyRaw),[a]);
 assert.deepEqual(two.state.userAccount.agents,[]);
 await two.register('beta',b,'operator');
 send=await boot(host,wasmBytes,assets,portable);
 const after=await read();
 assert.deepEqual(after.agents.map(x=>x.agentPublicKeyRaw),original?[b]:[a,b]);
 assert.equal(after.agents.at(-1).role,'operator');
 assert.equal(two.notices.length,1);
 if(!original){
   assert.deepEqual(after.agents[0],before.agents[0]);
   const stable=capturedPosts.length;
   for(const [name,raw] of [['alpha',pub(key())],['another',a]]){
     const other=open();
     await assert.rejects(other.register(name,raw,'contributor'),/assistant changed/);
     assert.deepEqual(other.notices,[]);
   }
   for(const [fault,error] of [
     [row=>{delete row.agents},/Reload your account/],
     [row=>{row.revoked=true},/Account changed/],
     [row=>{row.subject='uor://other'},/Account changed/],
     [(_,state)=>{state.sessionLocked=true},/Account changed/]
   ]){
     const other=open();
     other.onReply=data=>fault(data.userAccount.account,other.state);
     await assert.rejects(other.register('gamma',pub(key()),'operator'),error);
     assert.equal(other.queries,1);
     assert.deepEqual(other.notices,[]);
   }
   const switched=open();
   switched.onKey=()=>{switched.state.issuance.certificate.subject='uor://another'};
   await assert.rejects(switched.generate('gamma','operator'),/Account changed/);
   assert.equal(switched.downloads,0);
   assert.equal(switched.queries,0);
   assert.equal(capturedPosts.length,stable);
   assert.deepEqual((await read()).agents,after.agents);
   // A replacement the page actually saw stays possible.
   const c=pub(key());
   await two.register('beta',c,'contributor');
   assert.deepEqual((await read()).agents.map(x=>x.agentPublicKeyRaw),[a,c]);
   const user=open();
   const generated=await user.generate('delta','contributor');
   assert.equal(user.downloads,1);
   assert.deepEqual((await read()).agents.map(x=>x.agentPublicKeyRaw),[a,c,generated.pubRaw]);
   const damaged=open();
   damaged.onReply=data=>{if(data.updateUserAccount)data.updateUserAccount.account.agents.shift()};
   await assert.rejects(damaged.generate('epsilon','contributor'),/registration unconfirmed/);
   assert.equal(damaged.downloads,0);
   assert.deepEqual(damaged.notices,[]);
   assert.equal((await read()).agents.length,4,'damaged receipt follows a real write');
 }
 console.log(file,portable?'portable':'native',after.agents.map(x=>x.agentAlias).join(','));
}
for(const portable of [false,true]){
 await run('transaction-editor','263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e',portable,true);
 await run('assistant-registration','fa54bf64519aa05e8b8da02f3f96afeeff6dd18fb6952ad5df5052d95fe7c0dc',portable,false);
}
