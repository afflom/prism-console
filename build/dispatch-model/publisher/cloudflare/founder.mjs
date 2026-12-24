// Public 1.52.0 head signer. Its signature alone confers no membership.
export const releaseSigner='nyW4avfiNU-wtYDZelb2wVDt0GsK4IJkrckW9pZnWSI';
// One-time administrative input. The generated host remains the directory validator.
export function foundingDirectory(host,subject,raw){
 const {PRIVATE_DIRECTORY:policy,readDirectory}=host;
 if(typeof subject!=='string'||!new RegExp(policy.subjectPattern).test(subject)||
    subject.includes('/agents/')||policy.issuers.includes(subject))
   throw Error('Use the enrolled human Prism subject URI.');
 if(typeof raw!=='string'||!/^[a-zA-Z0-9_-]{43}$/.test(raw)||
    Buffer.from(raw,'base64url').toString('base64url')!==raw||
    new Set(Buffer.from(raw,'base64url')).size<2)
   throw Error('Use the complete canonical Ed25519 publicKeyRaw value.');
 const certificate={subject,issuer:policy.publisher,publicKey:{raw},role:'maintainer',revoked:false};
 const doc={type:policy.type,publisher:policy.publisher,issuedCertificates:[{certificate}]};
 if(readDirectory(doc).issuedCertificates.length!==1)throw Error('Invalid founding appointment.');
 return doc;
}

export async function appoint(host,name,apply,ask){
 const subject=await ask([
   'Prism 1.52.0 release signer (public key only):',
   releaseSigner,
   'Check the complete public key against the enrolled account. Cancel if different.',
   'Enter only the enrolled human subject URI (uor://…) or press Enter to cancel: '
 ].join('\n'));
 if(!subject.trim())throw Error('Appointment cancelled. No upload attempted.');
 const doc=foundingDirectory(host,subject.trim(),releaseSigner);
 const cert=doc.issuedCertificates[0].certificate;
 if(apply){
   const expected='APPOINT '+cert.subject+' ON '+name;
   const answer=await ask([
     'First installation for the dedicated prism.uor.foundation Worker '+name+'.',
     'This grants ongoing maintainer authority for '+cert.issuer+' to '+cert.subject+'.',
     'Compare the ENTIRE enrolled public key with your trusted record:',
     cert.publicKey.raw,
     'Only proceed if you are authorized and no directory or earlier migration exists.',
     'Enter "'+expected+'" to deploy, or press Enter to cancel: '
   ].join('\n'));
   if(answer!==expected)throw Error('Appointment cancelled. No upload attempted.');
 }
 return doc;
}

// Read metadata only. Never assume that an unavailable or partly rolled-out
// deployment, or one with an existing namespace, is safe to initialize.
export function checkFirstInstall(query){
 const active=query(['deployments','status'])?.versions;
 const id=active?.[0]?.version_id;
 if(!Array.isArray(active)||active.length!==1||active[0]?.percentage!==100||
    typeof id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
   throw Error('Expected one fully deployed Worker version. No upload attempted.');
 const version=query(['versions','view',id]);
 if(version?.id!==id||version.migration_tag||version.metadata?.migration_tag||
    version.resources?.script?.migration_tag||version.resources?.script?.durable_object_class_names?.length||
    !Array.isArray(version.resources?.bindings)||version.resources.bindings.length)
   throw Error('Cannot verify a binding-free Worker. Preserve existing bindings and directory. No upload attempted.');
 return id;
}
