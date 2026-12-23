import {generateKeyPairSync,createHash,randomBytes,sign} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {fixtureDirectory} from './runtime.mjs';
import {slotProbe} from './slot-probe.mjs';
import {origin as bridge,publisherResolver} from './publisher-resolver.mjs';
const origin=process.argv.includes('--alternate')?'https://review.test':bridge;
const variant=process.argv.includes('--alternate')?'alternate':process.argv.includes('--peer')?'peer':'oauth';
const control=process.argv.includes('--legacy-control');
const root=process.argv[2],read=name=>readFileSync(join(root,name));
const raw=read('publisher-testnet.json');
const {authorization:model}=JSON.parse(read('publisher-installation-request.json'));
const accounts=['alpha','beta'].map(name=>{
 const pair=generateKeyPairSync('ed25519');
 return {sub:'uor://fixture-'+name,publicKeyRaw:pair.publicKey.export({format:'jwk'}).x,privateKey:pair.privateKey};
});
const env={PRISM_DIRECTORY:fixtureDirectory(...accounts.map(a=>({subject:a.sub,publicKey:{raw:a.publicKeyRaw},role:'contributor'})))};
const key={...generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}),kid:'fixture'};
const binding={...model,key};
const dir=mkdtempSync(join(tmpdir(),'oauth-'));
const resolver=await publisherResolver(raw,async()=>{throw Error('External request')},false,undefined,false,undefined,control?'review':variant);
const paths=['/.well-known/oauth-protected-resource','/.well-known/oauth-protected-resource/mcp',
 '/.well-known/oauth-authorization-server','/oauth/client-metadata.json','/oauth-protected-resource.json',
 '/oauth-authorization-server.json','/.well-known/jwks.json'];
const {clientId:client_id,redirectUri:redirect_uri,resource}=model??{};
const tokens=[];
try{
 const probe=await slotProbe(root,dir,origin,raw,control?true:variant);
 if(control){
   for(let n=0;n<2;n++){
     const slot=probe.connection();
     try{
       for(const path of paths.slice(0,6)){
         const res=await slot.send(path,{},env);
         assert.equal(res.status,200);
         assert.ok((await res.text()).includes('https://prism.uor.foundation'));
       }
     }finally{await slot.close()}
   }
   assert.equal(probe.writes(),0);
   console.log('Legacy control confirmed stable references on both opens');
 }else{
 const {openSlot}=await import(pathToFileURL(resolve(root,'slot.mjs')));
 for(const field of ['clientId','resource','redirectUri','origin']){
   await assert.rejects(openSlot({origin,authorization:{...binding,[field]:'https://prism.uor.foundation'}}),/Invalid authorization binding/);
 }
 await assert.rejects(openSlot({origin:'https://prism.uor.foundation',authorization:binding}),/Wrong authorization origin/);

 for(const authorization of [undefined,binding,binding]){
   const slot=probe.connection(authorization);
   const send=(path,init={})=>slot.send(path,init,env);
   try{
     const docs=[];
     for(const path of paths){
       const res=await send(path);
       assert.equal(res.status,authorization?200:503,path);
       if(authorization)assert.equal(res.headers.get('x-prism-ledger'),probe.ledgerSha256,path);
       const doc=await res.json();
       assert.ok(!JSON.stringify(doc).includes('prism.uor.foundation'));
       docs.push(doc);
     }
     assert.equal((await send('/.well-known/openid-configuration')).status,503);
     if(!authorization){
       for(const path of ['/oauth/authorize','/oauth/token'])assert.equal((await send(path)).status,503);
       continue;
     }
     for(const i of [0,1,4]){
       assert.equal(docs[i].resource,origin+'/mcp');
       assert.deepEqual(docs[i].authorization_servers,[origin]);
     }
     for(const i of [2,5]){
       assert.equal(docs[i].issuer,origin);
       assert.equal(docs[i].authorization_endpoint,origin+'/oauth/authorize');
       assert.equal(docs[i].token_endpoint,origin+'/oauth/token');
       assert.equal(docs[i].jwks_uri,origin+'/.well-known/jwks.json');
     }
     assert.equal(docs[6].keys[0].x,key.x);
     assert.equal(docs[3].client_id,client_id);
     assert.deepEqual(docs[3].redirect_uris,[redirect_uri]);
     console.log('discovery',probe.evidence.slotOpens);
     for(const [i,a] of accounts.entries()){
       if(!tokens[i]){
         const code_verifier=randomBytes(48).toString('base64url');
         const code_challenge=createHash('sha256').update(code_verifier).digest('base64url');
         const params={response_type:'code',code_challenge_method:'S256',code_challenge,client_id,redirect_uri,resource,scope:'uor:read',state:'fixture'};
         const foreign=await send('/oauth/authorize?'+new URLSearchParams({...params,resource:'https://prism.uor.foundation/mcp'}),{headers:{accept:'application/json'}});
         assert.equal(foreign.status,400);
         const auth=await send('/oauth/authorize?'+new URLSearchParams(params),{headers:{accept:'application/json'}});
         assert.equal(auth.status,200);
         assert.equal((await auth.json()).verified,true);
         const iat=Math.floor(Date.now()/1000);
         const claims={sub:a.sub,publicKeyRaw:a.publicKeyRaw,aud:resource,client_id,redirect_uri,scope:'uor:read',iat,exp:iat+86400,refresh_exp:iat+2592000,pkce_s256:code_challenge};
         const payload=Buffer.from(JSON.stringify(claims)).toString('base64url');
         const code='uor_code1.'+payload+'.'+sign(null,Buffer.from('uor1.'+payload),a.privateKey).toString('base64url');
         const exchange=()=>send('/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
           body:new URLSearchParams({grant_type:'authorization_code',client_id,redirect_uri,resource,code_verifier,code}).toString()});
         const res=await exchange();
         assert.equal(res.status,200,'token exchange');
         tokens.push((await res.json()).access_token);
         assert.equal((await exchange()).status,400);
       }
       const response=await send('/mcp',{method:'POST',headers:{authorization:'Bearer '+tokens[i],'content-type':'application/json'},
         body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}})});
       assert.equal(response.status,200);
       const identity=(await response.json()).result.structuredContent;
       assert.equal(identity.authenticated,true);
       assert.equal(identity.uri,a.sub);
     }
   }finally{await slot.close()}
 }
 assert.equal(probe.writes(),0);
 assert.deepEqual(resolver.unknown,[]);
 assert.equal(probe.evidence.ledgerHeaders,4);
 assert.equal(new Set(tokens).size,2);
 const report={scope:'Isolated OAuth fixture only',image:JSON.parse(read('publisher-installation-request.json')).imageSha256,
   ...probe.evidence,discoveryPaths:paths,disabledRefusals:9,wrongBindings:5,accountSubjects:2,replayRefusals:2,
   stableResourceRefusals:2,ledgerWrites:probe.writes(),liveChatGPTVerified:false};
 writeFileSync('build/slot-'+variant+'-report.json',JSON.stringify(report,null,2)+'\n');
 console.log(report);
 }
}finally{rmSync(dir,{recursive:true,force:true})}
