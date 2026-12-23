import {readFileSync} from 'node:fs';
import {createHash,KeyObject} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
export async function disposableIssuer(){
 const model=JSON.parse(readFileSync(new URL('./peer-origin.json',import.meta.url)));
 const keys={
  RS256:await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['sign','verify']),
  EdDSA:await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])
 };
 const clients=Object.keys(keys).map(algorithm=>({client_id:'client-'+algorithm,redirect_uri:'https://client.example.test/'+algorithm,algorithm}));
 model.openid={jwksPath:'/oauth/identity/jwks.json',keys:Object.entries(keys).map(([alg,pair])=>{
  const pub=KeyObject.from(pair.publicKey);
  return {...pub.export({format:'jwk'}),alg,kid:'issuer-'+sha(pub.export({format:'der',type:'spki'})),use:'sig'};
 }),clients};
 return {model,keys};
}
