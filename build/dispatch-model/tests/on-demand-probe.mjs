// Run #17 through the private adapter with a disposable operator.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {interruptAndRecover,checkExport} from './interrupted-activation.mjs';
import {materializedOperator} from '../publisher/adapter.mjs';
import {createWorkspace,startWorkspace,recoverWorkspace} from '../publisher/on-demand.mjs';

export function onDemandProbe(built,tmp,origin){
 const workspace=join(tmp,'workspace'),packageDirectory=built.root;
 const requestSha256=createHash('sha256').update(readFileSync(join(packageDirectory,'publisher-installation-request.json'))).digest('hex');
 const review={origin,imageSha256:built.imageSha256,requestSha256,packageManifestSha256:built.manifest};
 const pins=createWorkspace(workspace,{packageDirectory,review});
 const evidence={manifestSha256:built.manifest,slotOpens:0,ledgerHeaders:0,withdrawals:0,restores:0};
 let directory,verified;
 const pair=generateKeyPairSync('ed25519');
 const config={packageDirectory,review,modelBytes:readFileSync(join(packageDirectory,'..','origin.json')),
   authorizationKey:pair.publicKey.export({format:'jwk'}),
   authorize:bytes=>sign(null,bytes,pair.privateKey).toString('base64url'),
   bindings:()=>({directory,openid:{keys:built.keys}})};
 const adapter=materializedOperator(workspace,config);
 const operator={...adapter,
   async mount(...args){await adapter.mount(...args);evidence.slotOpens++},
   async withdraw(p){await adapter.withdraw(p);evidence.withdrawals++},
   restore(p,bytes){adapter.restore(p,bytes);evidence.restores++}
 };
 return {evidence,get verified(){return verified},ledgerSha256:pins.ledgerSha256,slotSha256:pins.slotSha256,
   writes(){
     const db=new DatabaseSync(join(workspace,'ledger.sqlite'),{readOnly:true});
     try{return db.prepare('SELECT COUNT(*) AS n FROM entries').get().n}finally{db.close()}
   },
   async retire(){
     await recoverWorkspace(workspace,operator,true);
     await assert.rejects(startWorkspace(workspace,operator),/Workspace retired/);
     assert.equal(evidence.withdrawals,evidence.slotOpens+2);
     assert.equal(evidence.restores,evidence.withdrawals);
   },
   connection(){
     let current,active;
     return {
       async close(){await (await current)?.stop()},
       async send(url,init,env){
         if(active!==env.PRISM_DIRECTORY){
           active=env.PRISM_DIRECTORY;
           const previous=current;
           const next=active;
           current=(async()=>{
             if(previous){
               // Fixture account issuance is private, before the lifecycle begins.
               const running=await previous;
               await running.gateway.reopen(next,1);
               return running;
             }
             directory=next;
             if(!verified)await interruptAndRecover(workspace,config,pins,operator);
             const live=await startWorkspace(workspace,operator);
             const {installed}=checkExport(workspace,config,pins);
             verified??=installed;
             assert.deepEqual(installed,verified);
             return live;
           })();
         }
         const {route}=await current;
         const response=await route.fetch(new Request(new URL(url,origin),init));
         if(url.pathname==='/mcp'){
           assert.equal(response.headers.get('x-prism-ledger'),pins.ledgerSha256);
           evidence.ledgerHeaders++;
         }
         return response;
       }
     };
   }
 };
}
