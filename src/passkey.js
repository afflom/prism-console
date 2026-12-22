// Local, optional proof of device possession. It never creates a bearer token,
// changes a publisher role, signs a release or replaces the account key.
let deviceCheckBusy=false;
async function localPasskey(action,policy){
  requireMatch(!deviceCheckBusy,'A passkey check is in progress.');
  const {relyingParty:rpId,algorithm,verification,attestation,challengeBytes,timeoutMs}=policy;
  requireMatch(['register','verify'].includes(action)&&rpId==='prism.uor.foundation'&&location.origin==='https://'+rpId&&
    window===window.top&&algorithm===-7&&verification==='required'&&attestation==='none'&&challengeBytes===32&&
    Number.isSafeInteger(timeoutMs)&&timeoutMs>=15000&&timeoutMs<=120000,'Unsupported passkey policy.');
  requireMatch(window.PublicKeyCredential&&navigator.credentials,'Passkeys are unavailable in this browser.');
  const owner=state.issuance?.certificate?.subject,key=state.custody?.publicKeyRaw;
  const active=()=>requireMatch(key&&owner&&!state.sessionLocked&&state.custody?.publicKeyRaw===key&&
    state.issuance?.certificate?.subject===owner,'Unlock your enrolled account to use a passkey.');
  active();
  deviceCheckBusy=true;
  try{
    const identity=(await gql('{ whoAmI }',{}, {requireAuth:true}))?.whoAmI;
    requireMatch(identity?.authenticated===true&&identity.uri===owner&&identity.publicKeyRaw===key,'Account verification failed.');
    const digest=async data=>new Uint8Array(await crypto.subtle.digest('SHA-256',data));
    const user=await digest(UOR_TE.encode(JSON.stringify(['prism.passkey.v1',owner,key])));
    const slot='device-check:'+b64u(user),previous=await custodyGet(slot);
    const register=action==='register';
    requireMatch(register?!previous:!!previous,register?'A local passkey already exists. Choose Verify passkey.':'Register a passkey on this device first.');
    const rpHash=b64u(await digest(UOR_TE.encode(rpId)));
    const challenge=()=>crypto.getRandomValues(new Uint8Array(challengeBytes));
    function verifyClient(credential,nonce,creating){
      requireMatch(credential?.type==='public-key'&&credential.id===b64u(new Uint8Array(credential.rawId))&&
        credential.rawId.byteLength>0&&credential.rawId.byteLength<=1023,'Invalid credential identity.');
      const client=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(credential.response.clientDataJSON));
      requireMatch(client.type===(creating?'webauthn.create':'webauthn.get')&&client.origin===location.origin&&
        client.challenge===b64u(nonce)&&(client.crossOrigin===false||client.crossOrigin===undefined),'Invalid passkey challenge or origin.');
      const bytes=new Uint8Array(creating?credential.response.getAuthenticatorData():credential.response.authenticatorData);
      requireMatch(bytes.length>=37&&b64u(bytes.subarray(0,32))===rpHash&&(bytes[32]&5)===5&&
        Boolean(bytes[32]&64)===creating,'Authenticator or user verification failed.');
      if(creating){
        requireMatch(bytes.length>55+credential.rawId.byteLength&&new DataView(bytes.buffer).getUint16(53)===credential.rawId.byteLength&&
          b64u(bytes.slice(55,55+credential.rawId.byteLength))===credential.id,'Attested credential mismatch.');
      }
      return {bytes,count:new DataView(bytes.buffer).getUint32(33)};
    }
    let record=previous;
    if(register){
      const nonce=challenge();
      active();
      const credential=await navigator.credentials.create({publicKey:{challenge:nonce,timeout:timeoutMs,
        rp:{id:rpId,name:policy.name},user:{id:user,name:owner,displayName:owner},
        pubKeyCredParams:[{type:'public-key',alg:algorithm}],attestation,authenticatorSelection:{userVerification:verification}}});
      const {count}=verifyClient(credential,nonce,true);
      requireMatch(credential.response.getPublicKeyAlgorithm()===algorithm,'Unsupported credential algorithm.');
      const publicKey=credential.response.getPublicKey();
      requireMatch(publicKey?.byteLength>0,'The authenticator returned no public key.');
      record={id:credential.id,spki:b64u(new Uint8Array(publicKey)),count};
    }
    const nonce=challenge();
    active();
    const assertion=await navigator.credentials.get({publicKey:{rpId,timeout:timeoutMs,challenge:nonce,
      userVerification:verification,allowCredentials:[{type:'public-key',id:b64d(record.id)}]}});
    const {bytes,count}=verifyClient(assertion,nonce,false);
    const response=assertion.response;
    requireMatch(record.id===assertion.id&&(!response.userHandle||b64u(new Uint8Array(response.userHandle))===b64u(user)),
      'Passkey does not belong to this account.');
    requireMatch(count>record.count||count===0&&record.count===0,'Passkey counter did not advance.');
    const verifyKey=await crypto.subtle.importKey('spki',b64d(record.spki),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    const message=new Uint8Array(bytes.length+32);
    message.set(bytes);message.set(await digest(response.clientDataJSON),bytes.length);
    const signature=passkeySignature(new Uint8Array(response.signature));
    requireMatch(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},verifyKey,signature,message),'Passkey signature failed.');
    active();
    // Recheck the stored credential and counter in the same IndexedDB transaction.
    const db=await openCustodyDb();
    requireMatch(db,'Local custody unavailable.');
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys'),read=keys.get(slot);
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(Error('Local binding changed. Retry the check.'));
      read.onsuccess=()=>{
        try{
          active();
          if(register?read.result!==undefined:!sameRecord(read.result,previous))return tx.abort();
          keys.put({...record,count},slot);
        }catch{tx.abort()}
      };
    });
    active();
    return register?'Passkey registered and verified on this device.':'Passkey verified on this device.';
  }catch(error){
    if(error?.name==='NotAllowedError')throw Error('Passkey request cancelled or unavailable.');
    throw error;
  }finally{deviceCheckBusy=false}
}
// WebAuthn transmits a DER ECDSA signature. Web Crypto consumes fixed-width r and s.
function passkeySignature(der){
  const valid=ok=>requireMatch(ok,'Invalid authenticator signature encoding.');
  valid(der.length<=72&&der[0]===48&&der[1]===der.length-2);
  let at=2;
  const out=new Uint8Array(64);
  for(const end of [32,64]){
    valid(der[at++]===2);
    const size=der[at++];
    valid(size>=1&&size<=33&&at+size<=der.length&&der[at]<128);
    const start=at+(der[at]===0?1:0);
    valid(start===at||size>1&&der[start]>=128);
    at+=size;
    valid(at-start<=32);
    out.set(der.slice(start,at),end-(at-start));
  }
  valid(at===der.length);
  return out;
}
