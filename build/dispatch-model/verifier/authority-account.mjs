// Same enrollment and DSSE validation for admission proofs and the issuer journal.
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
const sha=x=>createHash('sha256').update(x).digest('hex');
const humanUri=/^uor:\/\/[a-z0-9][a-z0-9.-]*$/;
function open(envelope,key){
 const {payloadType,payloadBase64,signatureBase64,publicKeyRaw}=envelope;
 assert.equal(payloadType,'application/vnd.in-toto+json');
 assert.equal(publicKeyRaw,key);
 assert.match(key,/^[\w-]{43}$/);
 const publicKey=createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x:key}});
 assert.equal(publicKey.export({format:'jwk'}).x,key);
 const payload=Buffer.from(payloadBase64,'base64'),signature=Buffer.from(signatureBase64,'base64');
 assert.equal(payload.toString('base64'),payloadBase64);
 assert.equal(signature.toString('base64'),signatureBase64);
 const pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+payload.length+' '),payload]);
 assert.ok(verify(null,pae,publicKey,signature),'Invalid DSSE signature');
 const statement=JSON.parse(payload);
 assert.ok(Buffer.from(JSON.stringify(statement)).equals(payload),'Ambiguous payload');
 return statement;
}

// Exact subject indexes from the signed account.statement model. Linked providers
// and agents are lookup indexes only. Neither is evidence of a human appointment.
function account(envelope,accountSha256){
 const key=envelope.publicKeyRaw;
 const statement=open(envelope,key),a=statement.predicate;
 assert.equal(sha(Buffer.from(envelope.payloadBase64,'base64')),accountSha256);
 assert.equal(a.type,'uor.user-account.v1');
 assert.equal(a.subject,'uor://'+a.handle);
 assert.match(a.subject,humanUri);
 assert.equal(a.publicKeyRaw,key);
 const index=(name,tag)=>({name,digest:{sha256:sha(tag)}});
 const subject=[index(a.subject+'/key','uor-account-pubkey-v1:'+key),
   index(a.subject,'uor-account-handle-v1:'+a.handle)];
 for(const link of a.linkedIdentities??[])if(link.verified===true&&link.issuer&&link.subject)
   subject.push(index(a.subject+'/oidc/'+link.subject,'uor-oidc-verified:v1:'+link.issuer+':'+link.subject));
 for(const agent of a.agents??[])if(agent.agentPublicKeyRaw)
   subject.push(index(a.subject+'/agents/'+(agent.agentAlias||'assistant'),'uor-account-pubkey-v1:'+agent.agentPublicKeyRaw));
 assert.deepEqual(statement,{_type:'https://in-toto.io/Statement/v1',subject,
   predicateType:'https://uor.foundation/predicates/user-account/v1',predicate:a});
 return {subject:a.subject,publicKeyRaw:key};
}

export {open as verifyEnvelope,account as verifyAccount};
