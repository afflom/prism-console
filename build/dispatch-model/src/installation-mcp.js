// Per-installation MCP OAuth binding helpers, inlined inside publisherHost.
// Never derives installationOrigin or authorization policy from requests.
let installationAuthorization=null;
function validateInstallationAuthorization(raw,origin){
 if(raw===undefined||raw===null)return null;
 if(typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid installation authorization');
 const {origin:authOrigin,resource,clientId,redirectUri,client,jwks}=raw;
 if(authOrigin!==origin||resource!==origin+'/mcp'||clientId!==origin+'/oauth/client-metadata.json'||
    redirectUri!==origin+'/oauth/callback')throw Error('Invalid installation authorization');
 if(!client||typeof client!=='object'||Array.isArray(client)||
    client.client_id!==clientId||client.client_uri!==origin||
    !Array.isArray(client.redirect_uris)||client.redirect_uris.length!==1||
    client.redirect_uris[0]!==redirectUri||client.token_endpoint_auth_method!=='none')
   throw Error('Invalid installation client metadata');
 if(!jwks||!Array.isArray(jwks.keys)||!jwks.keys.length)throw Error('Invalid installation jwks');
 const frozenKeys=jwks.keys.map(k=>{
   if(!k||typeof k!=='object'||k.kty!=='OKP'||k.crv!=='Ed25519'||
      typeof k.x!=='string'||!k.x.length||typeof k.kid!=='string'||!k.kid.length||
      Object.hasOwn(k,'d'))throw Error('Invalid installation jwk');
   return Object.freeze({...k,alg:'EdDSA',use:'sig'});
 });
 const stable='prism.uor.foundation';
 if(JSON.stringify({authOrigin,resource,clientId,redirectUri,client,keys:frozenKeys}).includes(stable))
   throw Error('Stable reference forbidden in private authorization');
 return Object.freeze({
   origin,resource,clientId,redirectUri,
   client:Object.freeze(structuredClone(client)),
   jwks:Object.freeze({keys:Object.freeze(frozenKeys)})
 });
}
function installationOauthModel(bundledBytes){
 if(!installationAuthorization)return null;
 const origin=installation.origin,stable='https://prism.uor.foundation';
 const raw=JSON.parse(TD.decode(bundledBytes));
 const rebind=value=>JSON.parse(JSON.stringify(value).replaceAll(stable,origin));
 const model={
   ...raw,
   authorizationServerMetadata:rebind(raw.authorizationServerMetadata),
   openidConfiguration:rebind(raw.openidConfiguration),
   protectedResourceMetadata:rebind(raw.protectedResourceMetadata),
   selfClientMetadata:structuredClone(installationAuthorization.client),
   jwks:structuredClone(installationAuthorization.jwks)
 };
 const bodyText=JSON.stringify(model),body=TE.encode(bodyText);
 return {ok:true,status:200,headers:{'content-type':'application/json'},bodyText,bodyBase64:bytesToB64(body)};
}
function checkInstallationBearer(claims,isPkce){
 if(!installation)return null;
 const origin=installation.origin;
 const rawAud=claims?.aud;
 const hasAud=rawAud!==undefined&&rawAud!==null&&rawAud!=='';
 const aud=typeof rawAud==='string'?rawAud.replace(/\/+$/,''):'';
 const matches=aud===origin+'/mcp'||aud===origin;
 if((isPkce||installationAuthorization)?!matches:(hasAud&&!matches)){
   const meta=origin+'/.well-known/oauth-protected-resource/mcp';
   return new Response(JSON.stringify({error:'invalid_token',error_description:'Token audience does not match installation'}),{
     status:401,
     headers:{
       'content-type':'application/json',
       'cache-control':'no-store',
       'www-authenticate':'Bearer error="invalid_token", resource_metadata="'+meta+'"'
     }
   });
 }
 return null;
}
