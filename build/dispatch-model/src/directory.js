// The publisher supplies this binding to the active request. The released
// documents and untrusted HTTP request never participate in directory lookup.
const PRIVATE_DIRECTORY=__DIRECTORY_MODEL__;
class DirectoryUnavailable extends Error {
  constructor(){super('Publisher directory unavailable')}
}
function readDirectory(value) {
  const policy=PRIVATE_DIRECTORY;
  let doc=value;
  if(typeof value==='string'){
    try{doc=JSON.parse(value)}catch{throw new DirectoryUnavailable()}
  }
  if(doc?.type!==policy.type||doc.publisher!==policy.publisher||!Array.isArray(doc.issuedCertificates))
    throw new DirectoryUnavailable();
  const keys=new Set(),certificates=[];
  for(const entry of doc.issuedCertificates){
    const cert=entry?.certificate;
    if(!cert||!policy.issuers.includes(cert.issuer)||!policy.roles.includes(cert.role)||
       typeof cert.subject!=='string'||!/^uor:\/\/[a-z0-9][a-z0-9.-]*(?:\/agents\/[a-z0-9_-]+)?$/.test(cert.subject)||
       !/^[A-Za-z0-9_-]{43}$/.test(cert.publicKey?.raw)||keys.has(cert.publicKey.raw)||
       typeof cert.revoked!=='boolean')throw new DirectoryUnavailable();
    keys.add(cert.publicKey.raw);
    if(cert.revoked)continue;
    const {subject,issuer,role,revoked}=cert;
    const record={subject,issuer,role,revoked,publicKey:{raw:cert.publicKey.raw}};
    // Only an existing maintainer may use the legacy provider credential
    // lookup. Ordinary linked identities are resolved by the account ledger.
    if(role==='maintainer'&&cert.attestedClaims!==undefined){
      if(!Array.isArray(cert.attestedClaims))throw new DirectoryUnavailable();
      record.attestedClaims=cert.attestedClaims.filter(claim=>
        claim?.issuer==='https://accounts.google.com'&&typeof claim.subject==='string'&&claim.subject.length>0
      ).map(({issuer,subject})=>({issuer,subject}));
    }
    certificates.push({certificate:record});
  }
  return {issuedCertificates:certificates};
}
function directoryEffect(kernel){
  const bodyText=JSON.stringify(readDirectory(kernel?.publisherDirectory));
  return {ok:true,status:200,headers:{'content-type':'application/json','cache-control':'private, no-store'},bodyText};
}

// Resolve the caller separately from the issuer signature. This internal
// identity query carries only the original authorization header. It cannot
// inherit the capability being checked or invoke another capability request.
async function acceptsGrantee(effect,kernel,cidPath,authorization){
  const claims=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b64ToBytes(effect.text.split('.')[1],true)));
  const policy=PRIVATE_DIRECTORY.grants;
  if(claims.typ!==policy.type||typeof claims.sub!=='string'||!claims.sub)return false;
  if(claims.sub==='*'){
    return policy.wildcard==='stream'&&typeof claims.streamUri==='string'&&
      claims.streamUri.startsWith(claims.iss+'/')&&Array.isArray(claims.resources)&&
      claims.resources.every(uri=>typeof uri==='string'&&!uri.includes('/agents/'));
  }
  if(!authorization||policy.named!=='verified-subject')return false;
  const url=new URL('https://prism.uor.foundation/graphql');
  const req=new Request(url,{method:'POST',headers:{authorization,'content-type':'application/json'},
    body:JSON.stringify({query:'{ whoAmI }'})});
  const response=await runKernelRequest(kernel,cidPath,req,url);
  if(!response.ok)return false;
  const actor=(await response.json()).data?.whoAmI;
  return actor?.authenticated===true&&actor.uri===claims.sub;
}
