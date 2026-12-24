import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';

export function installIdentityObservations(source,lib,host){
 const rules=JSON.parse(readFileSync(new URL('../models/identity-observations.json',import.meta.url)));
 const key='compiler.edgeHost',plan=source.runtime.services[key];
 const fn=lib.kernel.functions.find(f=>f.service===key);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
 assert.deepEqual(fn.layouts,[layout()]);
 const expected=plan.output.checks.find(c=>c.error==='INVALID_INTEROP_POLICY').unless.$all.at(-1).$equal[1].$canonical;
 assert.deepEqual(expected,{...source.runtime.interop,maxAgeSeconds:{$get:[{$input:'peer'},'maxAgeSeconds']}});
 assert.ok(!expected.decisions);
 expected.decisions=rules;
 fn.layouts=[layout()];
 const parts=lib.drivers.controller;
 const i=parts.findIndex(p=>typeof p==='string'&&p.includes('async function runCrossOsUserInteropCheck()'));
 function edit(start,stop,value){
   const a=parts[i].indexOf(start),b=parts[i].indexOf(stop,a+start.length);
   assert.ok(a>=0&&b>a,start);
   parts[i]=parts[i].slice(0,a)+value.trim()+parts[i].slice(b);
 }
 edit('const k=Boolean(d&&e?.publicKeyRaw','try{const nonce=',`
 const k=identityFacts('keys',{key:d,account:e,profile:c});
 const f=identityFacts('account',{keys:k,account:e,subject:a,accountActive:!e?.revoked});
 const g=identityFacts('profile',{keys:k,profile:c,subject:a,uri:a+'/'+identityPolicy.profileView,profileActive:!c?.revoked});
 const b=peerRes?.resolveResource,h=nid?.resolveResource;const{kappa,...contract}=b||{};
 const j=identityFacts('contract',{namespace:h,contract,visible:Array.isArray(b?.intentContract?.views)&&b.intentContract.views.includes(identityPolicy.profileView),digest:releaseDigest(UOR_TE.encode(canonJsonStr(contract))),kappa});
 const holder=identityFacts('holder',{who,subject:a,local:j});
 let signedPeer=null,verdict=holder&&!(f&&g)?'failed':'incomplete';
 if(identityFacts('request',{holder,account:f,profile:g})){`);
 edit('if(r.nonce!==nonce','return p.observations.every',`
 if(!Array.isArray(r.statements)||!identityFacts('envelope',{
   receipt:r,nonce,hash,challenge:bytes(r.challenge,32),fresh:Number.isSafeInteger(t)&&t<=now,
   revision:typeof r.revision==='string'&&/^[a-f0-9]{64}$/.test(r.revision),
   remote:peerAddress(r.peer,p.peerAddress)&&r.peer.split('/')[2]!==p.local.split('/')[2],
   count:r.statements.length}))return false;`);
 edit('return type===p.type','});\n}',`
 return identityFacts('statement',{type,aud,ns,uri,expected:role==='peer'?r.peer:p[role],step,index:i,q,nonce,c,receipt:r,k,hash,v,status,
 valid:Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start<=t&&end>now&&end-start<=p.maxAgeSeconds});`);
 const anchor='function identityReceipt(';
 assert.ok(parts[i].includes(anchor));
 parts[i]=parts[i].replace(anchor,`function identityFacts(name,values){
 const policy=identityPolicy,rules=policy.decisions[name],facts={policy,...values};
 return Array.isArray(rules)&&rules.length>0&&rules.every(rule=>handoffRule(facts,rule));
}
`+anchor);
 return ()=>{source.runtime.interop.decisions=rules};
}
