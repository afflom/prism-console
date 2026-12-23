import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,cpSync,writeFileSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Worker} from 'node:worker_threads';
import {randomBytes,createHash,generateKeyPairSync,sign} from 'node:crypto';
import {fixtureDirectory} from './runtime.mjs';
import {publisherResolver,origin} from './publisher-resolver.mjs';
import {pinnedImage,images} from '../verifier/publisher-images.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const review=process.argv.includes('--studio-review');
assert.equal(pinnedImage,images.testnet[1]);
const dir=mkdtempSync(join(tmpdir(),'slot-')),pkg=join(dir,'package');
try{
 cpSync(resolve(process.argv[2]),pkg,{recursive:true});
 const root=pathToFileURL(pkg+'/').href,read=name=>readFileSync(join(pkg,name));
 const raw=read('publisher-testnet.json');
 const manifest=read('SHA256SUMS');
 assert.equal(sha(manifest),review?'112b7e2915bbf7d9028b97151b28a53ae594c47aacccc8440d4d2470d6ce1f7f':'6d4f63efd243b6b1d592ae5d4107a4a3c0d1c74b9b9a5ee155d02e8ba35bfd99');
 for(const row of manifest.toString().trim().split('\n')){
   const [hash,name]=row.split('  ');
   assert.equal(sha(read(name)),hash);
 }
 const spec=JSON.parse(read('publisher-installation-request.json'));
 assert.equal(sha(read('recovery-1.51.0.json')),spec.recovery.imageSha256);
 const {openStorage,initialize}=await import(root+'storage.mjs');
 const database=join(dir,'private.sqlite'),ledgerSha256=sha(randomBytes(32));
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x,subject='uor://slot-fixture';
 const directory=fixtureDirectory({subject,role:'maintainer',publicKey:{raw:publicKeyRaw}});
 const options={origin,database,ledgerSha256,directory};
 const draftKey=randomBytes(32).toString('base64url');
 function request(args){
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url');
   return {method:'POST',headers:{authorization,'x-uor-draft-key':draftKey,'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:7,method:'tools/call',params:{name:'prism_workspace_draft',arguments:args}})};
 }
 let bypass=0;
 const resolver=await publisherResolver(raw,async()=>{bypass++;throw Error('Unexpected resolver write')},false,undefined,false,undefined,review?'review':false);
 assert.equal(resolver.summary.chunks,spec.partCount);
 assert.equal(resolver.summary.orderedReferencesSha256,spec.orderedReferencesSha256);
 function cold(messages,overrides={}){
   return new Promise((resolve,reject)=>{
     const worker=new Worker(new URL('./slot-cold.mjs',import.meta.url),{workerData:{root,options:{...options,...overrides},messages}});
     let result;
     worker.on('message',async data=>{
       if(data.failure)return reject(Error(data.failure));
       if(data.results){result=data.results;return}
       try{
         const response=await fetch(data.url,{method:data.method,body:data.body});
         worker.postMessage({id:data.id,status:response.status,headers:Object.fromEntries(response.headers),
           body:response.body?new Uint8Array(await response.arrayBuffer()):null});
       }catch(e){reject(e);await worker.terminate()}
     });
     worker.on('error',reject);
     worker.on('exit',code=>code||!result?reject(Error('Slot failed to start')):resolve(result));
   });
 }
 assert.throws(()=>openStorage(database,ledgerSha256));
 initialize(database,ledgerSha256);
 assert.throws(()=>initialize(database,ledgerSha256));
 assert.throws(()=>openStorage(database,sha('other')));
 await assert.rejects(cold([],{origin:'https://prism.uor.foundation'}),/mismatch/);
 await assert.rejects(cold([],{ledgerSha256:sha('unknown')}),/Invalid private storage/);
 const db=openStorage(database,ledgerSha256);
 const once=()=>db.storage.transaction(async tx=>{
   if(await tx.get('spent'))return false;
   await tx.put('spent','1');return true;
 });
 assert.deepEqual(await Promise.all([once(),once()]),[true,false]);
 await assert.rejects(db.storage.transaction(async tx=>{await tx.delete('spent');throw Error('interrupted')}),/interrupted/);
 const probe=(path,headers={},body)=>db.service.fetch(new Request('https://ledger.invalid'+path,
  {method:body?'POST':'GET',headers:{'x-prism-ledger':ledgerSha256,...headers},body}));
 assert.equal((await probe('/identity',{'x-prism-ledger':sha('other')})).status,403);
 assert.equal((await probe('/identity',{authorization:'forbidden'})).status,403);
 assert.equal((await probe('/api/v1/log/entries',{},'{}')).status,400);
 await db.storage.transaction(async tx=>{
   await tx.put('expiry:01','spent');
   await tx.put('expiry:02','active');
   const stale=await tx.list({prefix:'expiry:',end:'expiry:02',limit:32});
   assert.deepEqual([...stale],[['expiry:01','spent']]);
   await tx.delete('expiry:01');
 });
 const tag=sha('fixture-subject');
 const payload=Buffer.from(JSON.stringify({_type:'https://in-toto.io/Statement/v1',
   subject:[{name:'fixture',digest:{sha256:tag}}],predicateType:'urn:fixture',predicate:{}}));
 const encoded=data=>Buffer.from(data).toString('base64');
 const pae=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' '),payload]);
 const signature={keyid:publicKeyRaw,sig:encoded(encoded(sign(null,pae,privateKey))),
   publicKey:encoded(publicKey.export({type:'spki',format:'pem'}))};
 const put=(change={},headers={})=>probe('/api/v1/log/entries',headers,JSON.stringify({spec:{content:{envelope:{
   payload:encoded(encoded(payload)),payloadType:'application/vnd.in-toto+json',signatures:[{...signature,...change}]}}}}));
 const index=async()=>await (await probe('/api/v1/index/retrieve',{},JSON.stringify({hash:'sha256:'+tag}))).json();
 assert.equal((await put({sig:encoded(encoded(Buffer.alloc(64)))})).status,400);
 assert.equal((await put({keyid:'other'})).status,400);
 assert.equal((await put({},{'x-prism-ledger':sha('other')})).status,403);
 assert.deepEqual(await index(),[]);
 const [one,two]=await Promise.all([put(),put()]);
 assert.equal(one.status,201);
 assert.equal(two.status,201);
 assert.deepEqual(await one.json(),await two.json());
 assert.deepEqual(await index(),['3f28651b144fe93c'+sha(payload)]);
 await db.close();
 const draftId='cold-draft',list=()=>request({action:'list'});
 const [saved]=await cold([request({action:'put',kind:'note',visibility:'private',draftId,operations:[{note:'offline'}]})]);
 assert.ok(saved.stored&&saved.sealed);
 const check=async()=>{
   const [readback]=await cold([list()]);
   assert.equal(readback.drafts.length,1);
   assert.equal(readback.drafts[0].draftId,draftId);
   assert.equal(readback.drafts[0].rekorUuid,saved.rekorUuid);
   const store=openStorage(database,ledgerSha256);
   assert.equal(await store.storage.transaction(tx=>tx.get('spent')),'1');
   await store.close();
 };
 await check();
 const snapshot=join(dir,'snapshot');
 copyFileSync(database,snapshot);
 writeFileSync(database,'interrupted');
 await assert.rejects(cold([list()]));
 copyFileSync(snapshot,database);
 await check();
 assert.deepEqual(resolver.unknown,[]);
 assert.equal(bypass,0);
 const report={scope:'Offline signed resolver, disposable directory and private SQLite storage',node:process.version,
   manifestSha256:sha(manifest),requestSha256:sha(read('publisher-installation-request.json')),
   parts:resolver.summary.chunks,orderedReferencesSha256:resolver.summary.orderedReferencesSha256,
   imageSha256:sha(raw),recoverySha256:spec.recovery.imageSha256,ledgerBypasses:bypass,
   observations:['cold sealed draft','cold list','failed closed on damaged storage','restored draft and spent record',
     'atomic single redemption','rollback','idempotent signed append','mismatched ledger refused','altered signatures refused',
     'stable origin refused','isolated issuer unavailable'],hostedInstallationVerified:false};
 writeFileSync(review?'build/slot-review-574.json':'build/slot-review-report.json',JSON.stringify(report,null,2)+'\n');
 console.log('Cold verified',sha(manifest));
}finally{rmSync(dir,{recursive:true,force:true})}
