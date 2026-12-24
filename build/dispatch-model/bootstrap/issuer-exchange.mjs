// Move OIDC spent-code redemption, token exchange, and identity routing choices
// from redeemIdentityCode, exchangeIdentityCode, and identityRequest into
// runtime.issuer.exchange on shared-enrollment (5c182ab6), keeping all
// previously reviewed inner callbacks intact.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {helpers,sections,fixed} from '../verifier/issuer-pages.mjs';
import {changer} from './handoff-review.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
export const issuerExchangeModel=()=>JSON.parse(local('models/issuer-exchange.json'));

export function changeIssuerExchange(parts){
 const at=parts.flatMap((p,i)=>typeof p==='string'&&p.includes('function exchangeIdentityCode(')?[i]:[]);
 assert.equal(at.length,1);
 const prior=new Map(helpers);
 function replace(name,edits,isAsync=true){
  const text=parts[at[0]],prefix=(isAsync?'async ':'')+'function '+name+'(',start=text.indexOf(prefix);
  assert.ok(start>=0&&start===text.lastIndexOf(prefix),name);
  const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
  let body=text.slice(start,end);
  assert.equal(sha(body),prior.get(name),name);
  for(const [from,to] of edits){
   assert.equal(body.split(from).length,2,name+': '+from);
   body=body.replace(from,()=>to);
  }
  parts[at[0]]=text.slice(0,start)+body+text.slice(end);
  return sha(body);
 }
 return {
  redeemIdentityCode:replace('redeemIdentityCode',[
   ["const a='oidc-spent:'+await sha256Hex(d);",
    "const s=ISSUER.exchange.spent,a=s.spentPrefix+await sha256Hex(d);"],
   ["{prefix:'oidc-expiry:',end:'oidc-expiry:'+String(f+1).padStart(12,'0'),limit:ISSUER.grants.sweep}",
    "{prefix:s.expiryPrefix,end:s.expiryPrefix+String(f+1).padStart(s.padLength,s.padChar),limit:ISSUER.grants.sweep}"],
   ["'oidc-expiry:'+String(b).padStart(12,'0')+':'+a",
    "s.expiryPrefix+String(b).padStart(s.padLength,s.padChar)+':'+a"]
  ]),
  exchangeIdentityCode:replace('exchangeIdentityCode',[
   ["async function exchangeIdentityCode(f,l,m,h,n,o){",
    "async function exchangeIdentityCode(f,l,m,h,n,o){const ex=ISSUER.exchange.exchange,er=ex.errors;"],
   ["f.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded'||f.headers.has('authorization'))return issuerFailure('invalid_request');",
    "f.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!==ex.contentType||f.headers.has(ex.forbidHeader))return issuerFailure(er.invalidRequest);"],
   ["if(i.length>ISSUER.requests.maxBody)return issuerFailure('invalid_request');",
    "if(i.length>ISSUER.requests.maxBody)return issuerFailure(er.invalidRequest);"],
   ["if(!c||!c.code||!c.code_verifier||!/^[a-zA-Z0-9._~-]{43,128}$/.test(c.code_verifier))return issuerFailure('invalid_request');",
    "if(!c||!c.code||typeof c.code_verifier!=='string'||c.code_verifier.length<ex.verifier.min||c.code_verifier.length>ex.verifier.max||!spelledWith({length:c.code_verifier.length,characters:ex.verifier.characters},c.code_verifier))return issuerFailure(er.invalidRequest);"],
   ["return issuerFailure('unsupported_grant_type');",
    "return issuerFailure(er.unsupportedGrant);"],
   ["return issuerFailure('invalid_client');",
    "return issuerFailure(er.invalidClient);"],
   ["const q=()=>issuerFailure('invalid_grant');",
    "const q=()=>issuerFailure(er.invalidGrant);"],
   ["g.length!==3||g[0]!=='prism_oidc1'",
    "g.length!==ex.codeSegments||g[0]!==ex.codePrefix"],
   ["typeof b.jti!=='string'||!/^[a-zA-Z0-9_-]{43}$/.test(b.jti)",
    "!spelledWith(ex.jti,b.jti)"],
   ["crypto.subtle.digest('SHA-256',TE.encode(c.code_verifier))",
    "crypto.subtle.digest(ex.hashAlgorithm,TE.encode(c.code_verifier))"],
   ["Object.keys(r).length!==6+Number(b.nonce!==null)",
    "Object.keys(r).length!==ex.idKeys+Number(b.nonce!==null)"],
   ["p.scope!=='openid'",
    "p.scope!==ex.scope"],
   ["Object.keys(p).length!==9",
    "Object.keys(p).length!==ex.accessKeys"],
   ["issuerSign(w,'JWT',r)",
    "issuerSign(w,ex.idType,r)"],
   ["issuerSign(w,'at+jwt',p)",
    "issuerSign(w,ex.accessType,p)"],
   ["token_type:'Bearer',expires_in:ISSUER.sessionSeconds,scope:'openid'",
    "token_type:ex.tokenType,expires_in:ISSUER.sessionSeconds,scope:ex.scope"]
  ]),
  identityRequest:replace('identityRequest',[
   ["const d=ISSUER.discovery,a=e.issuerBinding;",
    "const d=ISSUER.discovery,a=e.issuerBinding,rq=ISSUER.exchange.request;"],
   ["const n=()=>issuerFailure('temporarily_unavailable',503);",
    "const n=()=>issuerFailure(rq.unavailableError,rq.unavailableStatus);"],
   ["if(b.method!=='GET')return issuerFailure('invalid_request',405);",
    "if(b.method!==rq.readMethod)return issuerFailure(rq.methodNotAllowedError,rq.methodNotAllowedStatus);"],
   ["if(f===d.authorization_endpoint&&b.method==='GET')",
    "if(f===d.authorization_endpoint&&b.method===rq.readMethod)"],
   ["if(f===d.token_endpoint&&b.method==='POST'&&!l.search)",
    "if(f===d.token_endpoint&&b.method===rq.tokenMethod&&!l.search)"],
   ["return issuerFailure('invalid_request');",
    "return issuerFailure(rq.invalidRequestError);"]
  ])
 };
}

export function installIssuerExchange(source,lib,host){
 const model=issuerExchangeModel(),{issuer}=source.runtime;
 assert.ok(!Object.hasOwn(issuer,'exchange'));
 changeIssuerExchange(lib.drivers.edgeHost);
 changer(source,lib,host)('compiler.edgeHost',output=>{
  const checks=output.checks.find(c=>c.error==='INVALID_ISSUER_POLICY').unless.$all;
  assert.deepEqual(checks[0].$equal[0],{$length:{$keys:{$input:'issuer'}}});
  assert.ok(checks[0].$equal[1]>=7+sections.length);
  checks[0].$equal[1]++;
  checks.splice(-1,0,fixed('exchange',host.blake3Hex(Buffer.from(canonical(model)))));
 });
 return ()=>{issuer.exchange=model};
}
