import assert from 'node:assert/strict';
import {qualifyPublisher,negativeProbes} from '../verifier/publisher-readiness.mjs';

// Measured failures use the unmodified 1.52 host without one effect at a
// time. Metadata and receipt mutations are isolated counterexamples.
export async function checkPublisher(evaluate,sample,{missing,withoutTransactions,reset,otherOperations,extraBinding}){
 const run=patch=>qualifyPublisher(evaluate,{...sample,...patch});
 const baseline=await run({});
 assert.equal(baseline.admissible,true,'Working publisher bindings must qualify');
 const altered=structuredClone(sample.discovery);
 altered.grant_types_supported=altered.grant_types_supported.filter(v=>v!=='refresh_token');
 const defects={
   'missing-directory':{account:missing},
   'missing-transactions':{account:withoutTransactions.account,redemptions:withoutTransactions.redemptions},
   'oauth-metadata-drift':{discovery:altered},
   'undeclared-host-binding':{requestedBindings:extraBinding},
   'lost-state-after-restart':{replay:reset},
   'wrong-operations':{operations:otherOperations},
   'different-head':{head:Buffer.concat([sample.head,Buffer.from('\n')])},
   'empty-lookup':{lookupCount:0}
 };
 assert.deepEqual(Object.keys(defects),negativeProbes);
 for(const [name,patch] of Object.entries(defects))
   assert.equal((await run(patch)).admissible,false,name);
 return {scope:baseline.scope,head:baseline.context.head,operations:baseline.context.operationsKappa,
   observer:baseline.context.observer,refused:Object.keys(defects)};
}

// The extra read is planted in an isolated calling shim. Neither the released
// host nor its declarations are edited. Observe property access, never values.
export async function observeBindings(host,request,env,plant=false){
 const reads=new Set();
 const observed=new Proxy(env,{
   get(target,name,receiver){
     if(typeof name==='string')reads.add(name);
     return Reflect.get(target,name,receiver);
   }
 });
 if(plant)Reflect.get(observed,'PRISM_UNDECLARED_TEST_EFFECT');
 const reply=await host.fetch(request,observed);
 assert.equal(reply.status,200);
 assert.equal((await reply.json()).data.whoAmI.authenticated,false);
 return [...reads].sort();
}
