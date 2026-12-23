// Real gateway authorizations with disposable keys, no approved successor.
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {join} from 'node:path';
import {successorAccess} from '../publisher/reviewed-successor.mjs';
import {bearer} from './reader-session.mjs';
const {withDisposableWorkspace}=await import(join(process.argv[2],'tests/disposable-workspace.mjs'));
const actors=['maintainer','contributor','revoked'].map(role=>{
 const account='uor://'+role,key=generateKeyPairSync('ed25519').privateKey.export({format:'jwk'});
 return {account,key,certificate:{subject:account,issuer:'uor://uor.foundation',publicKey:{raw:key.x},
   role:role==='contributor'?role:'maintainer',revoked:role==='revoked'}};
});
await withDisposableWorkspace(async session=>{
 const {installed}=session,slot={fetch:session.fetch};
 const {origin}=session.model,{ledgerSha256}=installed.ledger;
 assert.match(ledgerSha256,/^[a-f0-9]{64}$/);
 const request=(actor,headers={})=>new Request(origin+'/reviewed-successor',{method:'POST',
   headers:{origin,'content-type':'application/json',...actor?{authorization:'Bearer '+bearer(actor)}:{},...headers}});
 const check=(req,pin=ledgerSha256)=>successorAccess(req,{slot,origin,ledgerSha256:pin});
 assert.equal(await check(request(actors[0])),true);
 for(const actor of [null,...actors.slice(1)])assert.equal(await check(request(actor)),false);
 assert.equal(await check(request(actors[0]),'0'.repeat(64)),false);
 assert.equal(await check(request(actors[0],{origin:'https://elsewhere.test'})),false);
 assert.equal((await slot.fetch(request(actors[0]))).ok,false);
 console.log('Active maintainer only. Anonymous, contributor, revoked, foreign origin, different ledger and absent approval refused.');
},undefined,actors.map(({certificate})=>({certificate})));
