import {grantStorage} from './grant-store.mjs';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import fs from 'node:fs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
const origin='https://prism.uor.foundation',client_id=origin+'/oauth/client-metadata.json',redirect_uri=origin+'/oauth/callback',resource=origin+'/mcp';
const code_verifier='8x.~_'+'g'.repeat(60);
const code_challenge=createHash('sha256').update(code_verifier).digest('base64url');
const authorize={response_type:'code',code_challenge_method:'S256',code_challenge,client_id,redirect_uri,resource,scope:'uor:read',state:'</script><p>untrusted'};
const client={client_id,redirect_uris:[redirect_uri],token_endpoint_auth_method:'none'};
const pair=generateKeyPairSync('ed25519');
const publicKeyRaw=pair.publicKey.export({format:'jwk'}).x;
function grant(iat,extra={}){
 const claims={sub:'uor://test-agent',aud:resource,client_id,redirect_uri,scope:'uor:read',iat,exp:iat+86400,refresh_exp:iat+2592000,pkce_s256:code_challenge,publicKeyRaw,...extra};
 const payload=Buffer.from(JSON.stringify(claims)).toString('base64url');
 const signature=sign(null,Buffer.from('uor1.'+payload),pair.privateKey).toString('base64url');
 const code='uor_code1.'+payload+'.'+signature;
 const token='uor1.'+payload+'.'+signature+'.'+code_verifier;
 const refresh_token='uor_rt1.'+payload+'.'+signature+'.'+code_verifier;
 const form={grant_type:'authorization_code',client_id,redirect_uri,code,code_verifier,resource};
 return {claims,payload,signature,code,token,refresh_token,form};
}
export async function exerciseOAuth(){
 const doc=JSON.parse(fs.readFileSync('build/bundle.json'));
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {wasmBytes,assets}=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'test');
 for(const portable of [false,true]){
   const {storage,tmp,database}=grantStorage();
   try{
   const compiled=portable?{parsed:host.parseWasmPortable(wasmBytes)}:await host.compileKernel(wasmBytes);
   const publisherDirectory=fixtureDirectory({subject:'uor://test-agent',publicKey:{raw:publicKeyRaw}});
   const kernel={issuerBinding:{publisher:'uor://uor.foundation',storage},publisherDirectory,compiled,assets,chunkManifest:new Map(),trustedKeys:new Set()};
   const request=async(path,options={})=>{
     const url=new URL(origin+path);
     return host.runKernelRequest(kernel,null,new Request(url,options),url);
   };
   const start=(params,accept='application/json')=>request('/oauth/authorize?'+new URLSearchParams(params),{headers:{accept}});
   const html=await start(authorize,'text/html');
   const text=await html.text();
   assert.equal(html.status,200,text.slice(0,160));
   assert.match(html.headers.get('content-security-policy'),/frame-ancestors 'none'/);
   assert.equal(html.headers.get('cache-control'),'no-store');
   assert.ok(!text.includes(authorize.state));
   const model=JSON.parse(text.match(/id="model">([^<]+)<\/script>/)[1]);
   assert.equal(model.claims.state,authorize.state);
   assert.deepEqual(model.actions.map(x=>x.decision),['deny','approve']);
   const valid=await (await start(authorize)).json();
   assert.equal(valid.verified,true);assert.equal(valid.scope,authorize.scope);
   const exchange=form=>request('/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(form).toString()});
   const now=Math.floor(Date.now()/1000),g=grant(now);
   const response=await exchange(g.form),result=await response.json();
   assert.equal(response.status,200,result.error_description);
   assert.ok(result.access_token.startsWith('uor1.'+g.payload+'.'));
   assert.ok(result.refresh_token.startsWith('uor_rt1.'+g.payload+'.'));
   const who=async token=>request('/mcp',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:777,method:'tools/call',params:{name:'who_am_i',arguments:{}}})});
   const check=async token=>{
     const response=await who(token);
     assert.equal(response.status,200);
     const identity=(await response.json()).result.structuredContent;
     assert.equal(identity.authenticated,true);
     assert.equal(identity.uri,g.claims.sub);
   };
   await check(result.access_token);
   assert.equal((await exchange(g.form)).status,400);
   assert.equal((await who(g.token)).status,401);
   const rotate=refresh_token=>exchange({grant_type:'refresh_token',client_id,refresh_token,resource});
   const responses=await Promise.all([rotate(result.refresh_token),rotate(result.refresh_token)]);
   assert.deepEqual(responses.map(r=>r.status).sort(),[200,400]);
   const refresh=await responses.find(r=>r.ok).json();
   assert.notEqual(refresh.access_token,result.access_token);
   assert.notEqual(refresh.refresh_token,result.refresh_token);
   kernel.compiled=portable?await host.compileKernel(wasmBytes):{parsed:host.parseWasmPortable(wasmBytes)};
   assert.equal((await rotate(result.refresh_token)).status,400);
   assert.equal((await who(result.access_token)).status,401);
   await check(refresh.access_token);
   assert.equal((await rotate(refresh.refresh_token)).status,200);
   const persisted=fs.readFileSync(database);
   for(const secret of [g.payload,g.signature,code_verifier,refresh.access_token,refresh.refresh_token])
     assert.equal(persisted.includes(secret),false);
   kernel.compiled=compiled;
   for(const fields of [{code_challenge:code_challenge+'A'},{code_challenge_method:'plain'},{redirect_uri:redirect_uri+'/'}]){
     assert.equal((await start({...authorize,...fields})).status,400);
   }
   for(const fields of [{code_verifier:'Z'.repeat(64)},{code_verifier:'a'.repeat(42)},{code:g.code+'.'},
      {code:g.code.replace(g.signature,'A'.repeat(86))},{code:grant(now-86401).code},{code:grant(now+86400).code},
      {code:grant(now,{client_id:'https://different.invalid/client'}).code},{code:grant(now,{aud:'https://different.invalid'}).code}]){
      const rejected=await exchange({...g.form,...fields});
      assert.equal(rejected.status,400,Object.keys(fields)[0]);
   }
   }finally{fs.rmSync(tmp,{force:true,recursive:true})}
 }
 console.log('OAuth consent and signed exchanges checked on both engines with single-use codes, concurrent refresh, replay refusals and cold storage.');
}

export function oauthCases(functions,contracts){
 const answers={},contexts={};
 const add=(name,args,expected,context={})=>{
   const slot=functions.findIndex(row=>row.service===name);
   assert.ok(slot>0,name);
   (contracts[slot]??=[]).push(args);
   (contexts[slot]??=[]).push(context);
   (answers[slot]??=[]).push(typeof expected==='function'?expected:value=>assert.deepEqual(value,expected));
 };
 for(const text of ['',null,0,'1','123456','abc','65535','42\n','00','١٢٣']){
   add('syntax.oauthPort',[text],Number(typeof text==='string'&&/^[0-9]{1,5}$/.test(text)));
 }
 for(const text of [code_verifier,'g'.repeat(128),'g'.repeat(129),'g'.repeat(42),code_verifier+'=',code_verifier+'Δ',null,'']){
   add('syntax.pkceVerifier',[text],Number(typeof text==='string'&&/^[A-Za-z0-9_~.\-]{43,128}$/.test(text)));
 }
 for(const [input,id,uri,name] of [
   [client,client_id,redirect_uri,'accepted'],[client,client_id,null,'accepted'],[{},client_id,null,'client'],[null,null,null,'object'],
   [{...client,client_secret:null},client_id,null,'secret'],[{...client,client_secret_expires_at:0},client_id,null,'secret'],
   [{...client,token_endpoint_auth_method:'private_key_jwt'},client_id,null,'method'],[{...client,grant_types:[]},client_id,null,'grant_types'],
   [{...client,response_types:['token']},client_id,null,'response_types'],[{...client,redirect_uris:[]},client_id,null,'redirects'],
   [client,client_id,redirect_uri+'/','listed'],[client,client_id,redirect_uri+'#','scheme'],
   ...['http://localhost:8000/cb','http://127.0.0.1:9000','http://[::1]:8123/cb','http://localhost.other.invalid/','http://127.0.0.10/',
       'http://localhost:1000@other.invalid/','http://localhost:1000:1234/','http://local/'].map((uri,i)=>[{...client,redirect_uris:[uri]},client_id,uri,i<3?'accepted':'scheme'])
 ]){
   add('oauth.assessClient',[input,id,uri],name);
   add('oauth.checkClient',[null,input,id,uri],value=>{
     if(name==='accepted')assert.equal(value,null);
     else {assert.equal(value[0],['scheme','listed'].includes(name)?'invalid_redirect_uri':'invalid_client_metadata');assert.ok(value[1].length>5)}
   });
 }
 add('oauth.authorize',[authorize,client],value=>assert.equal(value.op,'consent'));
 add('oauth.authorize',[authorize,client],value=>assert.equal(JSON.parse(value.body).verified,true),{incoming:{headers:{accept:'application/json'}}});
 for(const changes of [{response_type:'token'},{redirect_uri:''},{code_challenge_method:'plain'},{code_challenge:'abc'},{resource:origin+'/not-mcp'}])
   add('oauth.authorize',[{...authorize,...changes},client],value=>assert.equal(value.status,400));
 const now=1700000000,g=grant(now),expected={op:'batch',ops:[
   {op:'sha256',text:code_verifier},{op:'ed25519_verify',publicKeyRaw,signatureBase64:g.signature,text:'uor1.'+g.payload,urlSafeSig:true}]};
 add('oauth.exchange',[g.form,client],expected);
 const renew={grant_type:'refresh_token',client_id,refresh_token:g.refresh_token,resource};
 add('oauth.exchange',[renew,client],expected,{refreshGrant:true});
 for(const item of [grant(now-86400).form,grant(now+1).form,{...g.form,code:g.code+'.'},{...g.form,code_verifier:'a'.repeat(40)},
    {...g.form,grant_type:'other'},{...g.form,redirect_uri:origin},{...g.form,resource:origin+'/elsewhere'}])
   add('oauth.exchange',[item,client],value=>assert.equal(value.status,400));
 const receipt={use:'code',access:'a'.repeat(64),refresh:'b'.repeat(64),iat:now,exp:now+86400,refresh_exp:now+2592000};
 const saved={access:receipt.access,refresh:receipt.refresh,expires:receipt.exp,ends:receipt.refresh_exp};
 const rotate={use:'rotate',access:'c'.repeat(64),refresh:'d'.repeat(64),presented:receipt.refresh};
 const read={use:'present',presented:receipt.access};
 for(const [request,prior,expected] of [
   [receipt,null,saved],[receipt,saved,null],[{...receipt,iat:now-91},null,null],[{...receipt,exp:now},null,null],
   [read,saved,{active:true}],[read,{...saved,expires:now},null],[read,null,null],[{...read,presented:receipt.refresh},saved,null],
   [rotate,saved,{...saved,access:rotate.access,refresh:rotate.refresh}],[rotate,null,null],[rotate,{...saved,ends:now},null],
   [{...rotate,refresh:receipt.refresh},saved,null],[{...rotate,presented:'wrong'},saved,null]
 ])add('oauth.session',[request,prior],expected);
 const readScope='uor:read',editScope='uor:mutate',publishScope='uor:publish',adminScope='uor:admin';
 const complete=[readScope,editScope,publishScope,adminScope].join(' ');
 for(const [scope,ok] of [[complete,true],[readScope,true],[editScope,true],[adminScope,true],[publishScope,true],[publishScope+' '+editScope,true],
   [null,false],[{},false],['',false],[readScope+' ',false],[' '+readScope,false],[readScope+'  '+adminScope,false],
   [readScope+' '+readScope,false],[complete+' '+readScope,false],['read',false],[adminScope+'s',false],['uor:READ',false]]){
   add('oauth.validScope',[scope],ok);
 }
 const rpc=(name,args)=>({method:'tools/call',params:{name,arguments:args}});
 for(const [scope,request,ok]of [[readScope,{method:'resources/list'},true],[publishScope,{method:'initialize'},true],[adminScope,{method:'resources/read'},false],
   [readScope,rpc('who_am_i'),true],[readScope,rpc('unknown'),false],[complete,rpc('unknown'),false],[complete,{},false],
   [readScope,rpc('prism_mutate'),false],[editScope,rpc('prism_mutate'),true],
   [readScope,rpc('prism_workspace_draft',{action:'build_revision'}),true],[readScope,rpc('prism_workspace_draft',{action:'put_artifact'}),false],
   [editScope,rpc('prism_workspace_draft',{action:'save_revision'}),true],[readScope,rpc('prism_agent_message',{action:'inbox'}),true],
   [readScope,rpc('prism_agent_message',{action:'send'}),false],[adminScope,rpc('prism_issue_capability_grant'),true],
   [readScope,rpc('prism_issue_capability_grant'),false],['uor:reader',rpc('who_am_i'),false]]){
   add('oauth.permits',[scope,request],ok);
 }
 for(const [scope,query,ok]of [[readScope,'{ whoAmI }',true],[readScope,'mutation{updateUserAccount}',false],
   [editScope,'mutation { updateUserAccount }',true],[editScope,'mutation { deployApprovedRelease }',false],
   [publishScope,'mutation { submitGraphDelta }',true],[publishScope,'mutation { submitGraphDelta deployApprovedRelease }',false],
   [adminScope,'mutation { deployApprovedRelease }',true],[complete,'mutation { submitGraphDelta deployApprovedRelease }',true],
   [readScope,'mutation{unknown}',false],[readScope,null,false]]){
   add('oauth.permits',[scope,rpc('execute_graphql',{query})],ok);
 }
 const browser=JSON.parse(fs.readFileSync('tests/chatgpt-client.json'));
 add('oauth.assessClient',[browser,browser.client_id,browser.redirect_uris[0]],'accepted');
 add('oauth.assessClient',[{...browser,token_endpoint_auth_methods_supported:['private_key_jwt']},browser.client_id,null],'method');
 return {answers,contexts};
}
