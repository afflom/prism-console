import {edgeProbe,origin as stable} from './transport.mjs';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';

// Run independently of the browser reports. Only the public client metadata
// crosses the fixture boundary. Both keys and both grants are disposable.
export async function verifyGrants(hash,engine,origin=stable){
 const worker=edgeProbe(hash,false,false,engine,true,origin);
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x;
 const capture=fs.readFileSync('tests/chatgpt-client.json');
 const metadataSha256=createHash('sha256').update(capture).digest('hex');
 assert.equal(metadataSha256,'091b4939e4344d7c288a2a4b56e7bd418ecf2c5bc5ec1ee9c197fb0e659535cd');
 const other=JSON.parse(capture);
 assert.ok(other.token_endpoint_auth_methods_supported.includes('none'));
 const resource=origin+'/mcp',iat=1700000000;
 const at=offset=>worker.clock(iat+offset,publicKeyRaw);
 const clock=[0,3601,86401,2592001],profiles=[];
 try{
   const local=await (await worker.fetch(origin+'/oauth/client-metadata.json')).json();
   for(const client of [local,other]){
     at(0);
     const client_id=client.client_id,redirect_uri=client.redirect_uris[0],scope='uor:read';
     const verifier=randomBytes(45).toString('base64url');
     const code_challenge=createHash('sha256').update(verifier).digest('base64url');
     const parameters={client_id,redirect_uri,resource,scope,response_type:'code',code_challenge_method:'S256',code_challenge};
     const observations=[];
     const expect=async(name,request,expected)=>{
       const response=await request;
       const body=await response.json();
       assert.equal(response.status,expected,name+' for '+client_id+' returned '+response.status+' '+(body.error_description??body.error??''));
       observations.push([name,response.status]);
       return body;
     };
     const start=extra=>worker.fetch(origin+'/oauth/authorize?'+new URLSearchParams({...parameters,...extra}),{headers:{accept:'application/json'}});
     const accepted=await expect('metadata',start({}),200);
     assert.equal(accepted.client_id,client_id);
     assert.equal(accepted.token_endpoint_auth_method,'none');
     assert.equal(accepted.redirect_uri,redirect_uri);
     assert.equal(accepted.verified,true);
     await expect('changedRedirect',start({redirect_uri:redirect_uri+'/changed'}),400);
     for(const permission of ['uor:read','uor:mutate','uor:publish','uor:admin']){
       const ok=await expect(permission,start({scope:permission}),200);
       assert.equal(ok.scope,permission);
       await expect(permission+'-unknown',start({scope:permission+'-unknown'}),400);
     }
     const user={client_id,redirect_uri,scope,publicKeyRaw,sub:'uor://conformance',iat,exp:iat+86400,refresh_exp:iat+2592000,
       jti:randomBytes(16).toString('hex'),aud:resource,pkce_s256:code_challenge};
     const payload=Buffer.from(JSON.stringify(user)).toString('base64url');
     const signature=sign(null,Buffer.from('uor1.'+payload),privateKey).toString('base64url');
     const code='uor_code1.'+payload+'.'+signature;
     const issue=params=>worker.fetch(origin+'/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
       body:new URLSearchParams({client_id,resource,...params}).toString()});
     const redeem={grant_type:'authorization_code',redirect_uri,code,code_verifier:verifier};
     await expect('wrongVerifier',issue({...redeem,code_verifier:randomBytes(45).toString('base64url')}),400);
     await expect('unsupportedAuthentication',issue({...redeem,client_secret:'invalid'}),400);
     const session=await expect('redeem',issue(redeem),200);
     assert.equal(session.expires_in,86400);
     await expect('replayCode',issue(redeem),400);
     const call=(token,name='who_am_i',args={})=>worker.fetch(resource,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},
       body:JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:771,params:{name,arguments:args}})});
     const identity=async (label,token)=>{
       const result=await expect(label,call(token),200);
       const id=result.result?.structuredContent;
       assert.ok(id?.authenticated);assert.equal(id.uri,user.sub);
     };
     await identity('present',session.access_token);
     await expect('disallowWrite',call(session.access_token,'prism_workspace_draft',{action:'put'}),403);
     await expect('disallowGraphChange',call(session.access_token,'execute_graphql',{query:'mutation { updateUserAccount }'}),403);
     await expect('disallowDelegation',call(session.access_token,'prism_issue_capability_grant'),403);
     at(3601);
     await identity('oneHour',session.access_token);
     at(86401);
     await expect('expiredBearer',call(session.access_token),401);
     const refresh=token=>issue({grant_type:'refresh_token',refresh_token:token});
     const renewed=await expect('afterExpiry',refresh(session.refresh_token),200);
     assert.notEqual(session.refresh_token,renewed.refresh_token);
     assert.notEqual(session.access_token,renewed.access_token);
     await expect('spentRefresh',refresh(session.refresh_token),400);
     await identity('renewed',renewed.access_token);
     at(2592001);
     await expect('expiredRefresh',refresh(renewed.refresh_token),400);
     await expect('expiredSession',call(renewed.access_token),401);
     profiles.push({clientId:client_id,redirect:redirect_uri,observations});
   }
   return {type:'prism.oauth.lifecycle.v1',clock,metadataSha256,profiles,source:'Pinned public client metadata and isolated publisher storage',publisherVerified:false};
 }finally{worker.close()}
}
