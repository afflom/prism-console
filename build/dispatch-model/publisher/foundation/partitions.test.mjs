// Offline tests only. The real signed host issues, rotates and checks grants.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createPublicKey,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,mkdtempSync,renameSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {openRuntime} from './runtime.mjs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {initialize} from './storage.mjs';
import {layoutDigest,openPartitions} from './partitions.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const checked=(path,digest)=>{
 const bytes=readFileSync(new URL('../cloudflare/'+path,import.meta.url));
 assert.equal(sha(bytes),digest);
 return bytes;
};
const bytes=checked('worker/shim52.mjs','0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const {publisherHost}=await import('data:text/javascript;base64,'+bytes.toString('base64'));
const {PRIVATE_DIRECTORY,ISSUER:issuer}=publisherHost(null);
const {session,expiry,width}=issuer.grants.session.storage;
const origin=issuer.discovery.issuer;
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'prism-keyed-'));
 const databases=[0,1].map(i=>{
   const databasePath=join(dir,i+'.sqlite');
   return {databasePath,databaseId:initialize({databasePath})};
 });
 const pin=layoutDigest(issuer,databases);
 const opened=[];
 t.after(async()=>{
   for(const db of opened)await db.close();
   rmSync(dir,{recursive:true,force:true});
 });
 const runtimeConfig={hostPath:fileURLToPath(new URL('../cloudflare/worker/shim52.mjs',import.meta.url)),
   directoryPath:join(dir,'directory.json'),layout:{databases,pin}};
 return {databases,runtimeConfig,start:async()=>{
   const service=await openRuntime(runtimeConfig);
   opened.push(service);
   return service;
 },open:async(spec=databases)=>{
   const db=await openPartitions({issuer,databases:spec,pin});
   opened.push(db);
   return db;
 }};
}

test('independent progress, one callback, local expiry and fail-closed layout',async t=>{
 const {open,databases,runtimeConfig}=fixture(t);
 await assert.rejects(openRuntime({...runtimeConfig,...databases[0]}));
 await assert.rejects(openRuntime({...runtimeConfig,layout:null}));
 await assert.rejects(openRuntime({...runtimeConfig,layout:{databases}}));
 const missing=join(runtimeConfig.directoryPath+'-missing');
 await assert.rejects(openRuntime({...runtimeConfig,layout:{...runtimeConfig.layout,databases:[
   {...databases[0],databasePath:missing},databases[1]]}}));
 assert.equal(existsSync(missing),false);
 const db=await open(),run=db.storage.transaction;
 const a=session+'0'.repeat(64),b=session+'f'.repeat(64);
 const expired=expiry+'0'.repeat(width)+':';
 const range={prefix:expiry,end:expiry+'9'.repeat(width),limit:issuer.grants.sweep};
 const hold=Promise.withResolvers(),entered=Promise.withResolvers();
 const pending=run(async tx=>{
   await tx.get(a);entered.resolve();await hold.promise;
   tx.put(a,'retained');tx.put(expired+a,a);
 });
 await entered.promise;
 try{
   await run(tx=>{tx.put(b,'other');tx.put(expired+b,b)},b);
 }finally{hold.resolve()}
 await pending;
 let calls=0;
 await assert.rejects(run(async tx=>{
   calls++;
   await tx.get(a);
   tx.delete(a);
   tx.put(expired+b,b);
 }));
 assert.equal(calls,1);
 await assert.rejects(run(tx=>tx.put(a,'no-read')));
 await assert.rejects(run(tx=>tx.get('unknown')));
 await assert.rejects(run(tx=>tx.get(a),b));
 await assert.rejects(run(async tx=>{await tx.get(a);tx.put(expired+b,a)}));
 await assert.rejects(run(async tx=>{await tx.get(a);tx.list({...range,limit:-1})}));
 let escaped;
 await run(async tx=>{
   escaped=tx;
   assert.equal(await tx.get(a),'retained');
   assert.deepEqual([...tx.list(range)],[[expired+a,a]]);
 });
 assert.throws(()=>escaped.delete(a));
 await db.close();
 await assert.rejects(run(tx=>tx.get(a)));
 await assert.rejects(open(databases.slice(1)));
 await assert.rejects(open(databases.toReversed()));
 const reopened=await open();
 assert.equal(await reopened.storage.transaction(tx=>tx.get(b)),'other');
 const [x,y]=databases.map(d=>d.databasePath);
 renameSync(x,x+'.old');renameSync(y,x);renameSync(x+'.old',y);
 await assert.rejects(reopened.storage.transaction(tx=>tx.get(a)));
 await reopened.close();
 await assert.rejects(open());
});

function offline(t){
 const rows=JSON.parse(checked('verification/public-log.json','a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14'));
 const client=JSON.parse(checked('verification/oauth-client-test.json','091b4939e4344d7c288a2a4b56e7bd418ecf2c5bc5ec1ee9c197fb0e659535cd'));
 const decode=b=>JSON.parse(Buffer.from(b,'base64')),index=new Map();
 let key;
 for(const [id,row] of Object.entries(rows)){
   const entry=decode(row.attestation.data);
   for(const sub of entry.subject)index.set(sub.digest.sha256,[id]);
   if(entry.predicateType.endsWith('/edge-kernel-head/v1')){
     const sig=decode(row.body).spec.content.envelope.signatures[0];
     key=createPublicKey(Buffer.from(sig.publicKey,'base64')).export({format:'jwk'}).x;
   }
 }
 const tag=sha('uor://uor/containers#pure-kappa-ledger-v1');
 index.set(tag,['3f28651b144fe93c'+tag]);
 t.mock.method(globalThis,'fetch',async(input,options)=>{
   const request=new Request(input,options),url=new URL(request.url);
   if(url.href===client.client_id)return Response.json(client);
   if(['dns.google','cloudflare-dns.com'].includes(url.hostname))
     return Response.json({Answer:url.searchParams.get('name')==='_uor.prism.uor.foundation'?[{data:'v=uor1; auth=ed25519:'+key}]:[]});
   if(url.hostname==='rekor.sigstore.dev'&&request.method==='POST'){
     const body=await request.json();
     if(url.pathname==='/api/v1/index/retrieve')return Response.json(index.get(body.hash.slice(7))||[]);
     if(url.pathname==='/api/v1/log/entries/retrieve')
       return Response.json(body.entryUUIDs.filter(id=>rows[id]).map(id=>({[id]:rows[id]})));
   }
   return new Response(null,{status:404});
 });
 return client;
}

test('signed guest retains session across restart, rotates once and observes revocation',async t=>{
 const {client_id,redirect_uris:[redirect_uri]}=offline(t);
 const {open,start,databases,runtimeConfig}=fixture(t);
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x;
 const publisher=issuer.publisher,subject='uor://partition-check';
 const verifier=randomBytes(45).toString('base64url');
 const resource=origin+issuer.grants.resource,iat=Math.floor(Date.now()/1000);
 const payload=Buffer.from(JSON.stringify({client_id,redirect_uri,scope:'uor:read',publicKeyRaw,
   sub:subject,iat,exp:iat+86400,refresh_exp:iat+2592000,jti:randomBytes(16).toString('hex'),
   aud:resource,pkce_s256:createHash('sha256').update(verifier).digest('base64url')})).toString('base64url');
 const code='uor_code1.'+payload+'.'+sign(null,Buffer.from('uor1.'+payload),privateKey).toString('base64url');
 const certificate={issuer:publisher,subject,role:'maintainer',publicKey:{raw:publicKeyRaw},revoked:false};
 const publishFixture=()=>{
   const {directoryPath}=runtimeConfig;
   writeFileSync(directoryPath+'.next',JSON.stringify({type:PRIVATE_DIRECTORY.type,
     publisher,issuedCertificates:[{certificate}]}),{mode:0o600,flag:'wx'});
   renameSync(directoryPath+'.next',directoryPath);
 };
 publishFixture();
 const invoke=(db,path,init)=>db.fetch(new Request(origin+path,init));
 const token=(db,fields)=>invoke(db,issuer.grants.endpoint,{method:'POST',headers:{
   'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id,resource,...fields})});
 const redeem=db=>token(db,{grant_type:'authorization_code',redirect_uri,code,code_verifier:verifier});
 const who=(db,access)=>invoke(db,issuer.grants.resource,{method:'POST',
   headers:{authorization:'Bearer '+access,'content-type':'application/json'},
   body:JSON.stringify({jsonrpc:'2.0',id:7,method:'tools/call',params:{name:'who_am_i',arguments:{}}})});
 const race=async(fn,stores)=>{
   const results=await Promise.all(stores.map(fn));
   assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);
   return results.find(r=>r.status===200).json();
 };
 const stores=[await start(),await start()];
 const audit=await open();
 // Exercise the host's actual sweep on an expired row in the selected partition.
 const old=session+sha(payload).slice(0,8)+'0'.repeat(56);
 await audit.storage.transaction(async tx=>{
   await tx.get(old);tx.put(old,'{}');tx.put(expiry+'0'.repeat(width)+':'+old,old);
 });
 const first=await race(redeem,stores);
 assert.equal(await audit.storage.transaction(tx=>tx.get(old)),undefined);
 await Promise.all([...stores,audit].map(db=>db.close()));
 const resumed=[await start(),await start()];
 assert.equal((await redeem(resumed[0])).status,400);
 const identity=async access=>(await (await who(resumed[0],access)).json()).result.structuredContent;
 assert.equal((await identity(first.access_token)).uri,subject);
 const rotated=await race(db=>token(db,{grant_type:'refresh_token',refresh_token:first.refresh_token}),resumed);
 assert.equal((await who(resumed[0],first.access_token)).status,401);
 assert.equal((await identity(rotated.access_token)).isMaintainer,true);
 // Disabling an unrelated partition cannot interrupt this session.
 const selected=parseInt(sha(payload).slice(0,8),16)%databases.length;
 const other=databases[1-selected].databasePath;
 renameSync(other,other+'.offline');
 assert.equal((await identity(rotated.access_token)).isMaintainer,true);
 certificate.revoked=true;
 publishFixture();
 assert.equal((await identity(rotated.access_token)).isMaintainer,false);
 const primary=databases[selected].databasePath;
 renameSync(other+'.offline',other);
 renameSync(primary,primary+'.offline');
 assert.equal((await who(resumed[0],rotated.access_token)).status,503);
 assert.equal(existsSync(primary),false);
});
