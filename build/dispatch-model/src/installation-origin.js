// The publisher passes a reviewed HTTPS origin and private ledger together.
// Each instance owns its model objects and cache. No request selects them.
if(installation){
 const {origin,peerAudience,ledgerId,workspaceLedger:service,jwksPath}=installation;
 const site=new URL(origin);
 const discovery=ISSUER.discovery;
 if(site.protocol!=='https:'||site.origin!==origin||site.port||site.hostname.endsWith('.')||
    site.hostname.endsWith('.workers.dev')||origin===discovery.issuer||origin!==peerAudience||
    !/^[0-9a-f]{64}$/.test(ledgerId)||typeof service?.fetch!=='function'||
    jwksPath!=='/oauth/identity/jwks.json')throw Error('Invalid publisher installation');
 installation=Object.freeze({origin,ledgerId,workspaceLedger:service});
 for(const key of ['authorization_endpoint','token_endpoint','userinfo_endpoint']){
   const endpoint=new URL(discovery[key]);
   if(endpoint.origin!==discovery.issuer)throw Error('Issuer endpoint mismatch');
   discovery[key]=origin+endpoint.pathname;
 }
 discovery.issuer=origin;
 discovery.jwks_uri=origin+jwksPath;
 ISSUER.grants.routes.keys=jwksPath;
 INTEROP.audience=origin;
 PRIVATE_DIRECTORY.grants.identityUrl=origin+'/graphql';
}
