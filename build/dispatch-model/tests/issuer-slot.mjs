// Disposable issuer exercise. No private key material leaves this process.
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createHash,KeyObject} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {bindSlotPackage,modeledRequest,verifyModeledInstallation} from '../verifier/publisher-installation.mjs';
import {fixtureDirectory} from './runtime.mjs';
import {publisherResolver} from './publisher-resolver.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const shell=process.argv[3]==='--ownership-shell';
assert.ok(process.argv.length<=3||(shell&&process.argv.length===4));
const model=JSON.parse(readFileSync('tests/review-origin.json'));
const {origin}=model;
const makeKeys=async()=>({
 RS256:await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['sign','verify']),
 EdDSA:await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])
});
const keys=await makeKeys();
const clients=Object.keys(keys).map(algorithm=>({client_id:'client-'+algorithm,redirect_uri:'https://client.example.test/'+algorithm,algorithm}));
model.openid={keys:Object.entries(keys).map(([alg,pair])=>{
 const pub=KeyObject.from(pair.publicKey);
 return {...pub.export({format:'jwk'}),alg,kid:'issuer-'+sha(pub.export({format:'der',type:'spki'})),use:'sig'};
}),clients};
const dir=mkdtempSync(join(tmpdir(),'prism-issuer-'));
try{
 const root=join(dir,'package'),path=join(dir,'origin.json'),image=join(dir,'bundle.json');
 const modelBytes=Buffer.from(canonical(model)),modelSha256=sha(modelBytes);
 writeFileSync(path,modelBytes);
 const run=(cmd,...args)=>execFileSync(process.execPath,[cmd,...args],{encoding:'utf8'});
 run('bootstrap/isolated-oauth.mjs',shell?'--model-ownership':'--model',path,modelSha256,image);
 const bytes=readFileSync(image),imageSha256=sha(bytes);
 const spec=modeledRequest(bytes,modelBytes,{modelSha256,imageSha256});
 const requestSha256=sha(canonical(spec));
 run('bootstrap/package-slot.mjs',root,shell?'--model-shell':'--model',path,modelSha256,image,imageSha256,requestSha256);
 const {initialize}=await import(pathToFileURL(join(root,'storage.mjs')));
 const {openSlot}=await import(pathToFileURL(join(root,'slot.mjs')));
 const database=join(dir,'slot.sqlite'),ledgerSha256=sha('issuer-identity');
 initialize(database,ledgerSha256);
 await publisherResolver(bytes,async()=>{throw Error('External request')},false,undefined,false,undefined,{fixtureIssuer:imageSha256});
 const options={origin,database,ledgerSha256,directory:fixtureDirectory(),openid:{keys}};
 await assert.rejects(openSlot({...options,origin:'https://bridge.test'}),/Invalid isolated/);
 await assert.rejects(openSlot({...options,openid:null}),/Invalid isolated/);
 await assert.rejects(openSlot({...options,openid:{keys:await makeKeys()}}),/Invalid isolated/);
 const swapped={...keys,EdDSA:{...keys.EdDSA,privateKey:(await makeKeys()).EdDSA.privateKey}};
 await assert.rejects(openSlot({...options,openid:{keys:swapped}}),/Invalid isolated/);
 const receipt=Buffer.from(canonical({type:'prism.publisher.installation.v1',publisher:spec.publisher,
   scope:spec.scope,status:'installed',requestSha256,bundleSha256:imageSha256,entryPointSha256:spec.entryPointSha256,
   ledgerSha256,slotSha256:sha('slot'),recoveryReportSha256:sha('recovery')}));
 const verified=verifyModeledInstallation(bytes,modelBytes,{modelSha256,imageSha256,requestSha256},receipt,sha(receipt));
 // Fixture only. Fresh issuer keys change the package on each run.
 const installation=shell?bindSlotPackage(verified,requestSha256,{
   PRISM_SLOT_PIN:sha('slot'),PRISM_PACKAGE_DIR:root,
   PRISM_PACKAGE_PIN:sha(readFileSync(join(root,'SHA256SUMS')))
 }):verified;
 const assets=shell?JSON.parse(bytes).assets:null;
 const machine=process.argv[2]?await import(resolve(process.argv[2],'tests/machine-slot-replay.mjs')):null;
 const replay=machine&&await machine.prepareReplay(bytes,installation);
 for(let n=0;n<2;n++){
   const slot=await openSlot(options);
   try{
     if(replay)await replay(slot.fetch);
     if(shell){
       for(const path of ['/','/manager-app.js','/artifacts/console-ui-model.json','/artifacts/uorc-rule-table-v1.json','/media/layers.mp3']){
         const response=await slot.fetch(new Request(origin+path));
         assert.equal(response.status,200,path);
         if(path==='/'||path==='/manager-app.js')assert.equal(response.headers.get('cache-control'),'public, max-age=0');
         else assert.equal(response.headers.get('x-prism-ledger'),ledgerSha256);
         const asset=assets[path==='/'?'/index.html':path];
         const expected=asset.bodyText!==undefined?Buffer.from(asset.bodyText):Buffer.from(asset.bodyBase64,'base64');
         assert.ok(Buffer.from(await response.arrayBuffer()).equals(expected),path);
       }
       console.log('Five shell, model and media responses matched the issuer installation');
     }
     const get=async(path,init={})=>{
       const response=await slot.fetch(new Request(origin+path,init));
       assert.equal(response.status,200,path);
       assert.equal(response.headers.get('x-prism-ledger'),ledgerSha256,path);
       return response.json();
     };
     const rpc=await get('/mcp',{method:'POST',headers:{'content-type':'application/json'},
       body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'prism_compile',arguments:{action:'project_oauth'}}})});
     const projection=rpc.result.structuredContent;
     for(const [path,name] of [['/oauth-authorization-server.json','oauth-authorization-server'],
       ['/.well-known/openid-configuration','openid-configuration'],['/oauth-protected-resource.json','oauth-protected-resource'],
       ['/.well-known/jwks.json','jwks']])assert.deepEqual(await get(path),projection[name],path);
     assert.deepEqual(projection.jwks,{keys:model.openid.keys});
     assert.equal(projection['openid-configuration'].issuer,origin);
     assert.deepEqual(projection['openid-configuration'].scopes_supported,['openid']);
     console.log('Open',n+1,'four projected documents and five ledger headers');
   }finally{await slot.close()}
 }
 if(process.env.CHROMIUM){
   const {exerciseConsent}=await import("./issuer-slot-browser.mjs");
   const d=JSON.parse(JSON.parse(bytes).assets["/artifacts/oauth-protocol-model.json"].bodyText).openidConfiguration;
   await exerciseConsent(openSlot,options,clients,d);
 }
}finally{rmSync(dir,{recursive:true,force:true})}
