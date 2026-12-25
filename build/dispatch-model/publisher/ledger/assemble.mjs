// Offline lowering of the active release's directory and grant effects.
// Only the emitted standard ES module runs at the translation boundary.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {installGenesis} from './genesis.mjs';
import {installMembership} from './membership.mjs';
import {installGrants} from './grants.mjs';

function replaceOne(text,anchor,code){
 assert.equal(text.split(anchor).length,2,'Unexpected release layout');
 return text.replace(anchor,()=>code);
}

// All projection calls originate inside currentMembership. Re-enter the
// original guest as a normal request with only the replay directory. A
// projectable actor must never extend the historical reviewer set.
async function ledgerProjection(kernel,cidPath,request,url,context){
 const root=await resolveLedgerGenesis(kernel,url);
 if(!root.available)throw new DirectoryUnavailable();
 const invoke=async({publisherDirectory,tool,args,publicRead})=>{
   const query=tool==='execute_graphql';
   if(!query&&!(tool==='prism_compile'&&args.action==='eval_rule'))throw new DirectoryUnavailable();
   const protocol=workspaceProtocol,target=new URL(protocol.endpoint,ISSUER.discovery.issuer);
   const headers=new Headers({'content-type':'application/json','accept':'application/json'});
   const auth=edgeDispatch.review.request.authorization;
   const actor=url.pathname===protocol.endpoint||url.pathname==='/graphql';
   // A public ledger read never needs an account or delegated credential.
   // The original request still goes through every guest authorization check.
   if(!publicRead&&actor&&query&&request.headers.has(auth))headers.set(auth,request.headers.get(auth));
   const rpc={jsonrpc:protocol.version,id:1,method:protocol.call,params:{name:tool,arguments:args}};
   const internal=new Request(target,{method:protocol.method,headers,body:JSON.stringify(rpc)});
   const reply=await runKernelRequest({...context,publisherDirectory},cidPath,internal,target);
   if(reply.status!==200)throw new DirectoryUnavailable();
   const message=await reply.json();
   if(message.id!==rpc.id||message.jsonrpc!==protocol.version||message.error||!message.result)throw new DirectoryUnavailable();
   return message.result;
 };
 return currentMembership({readActivation:()=>root,invoke});
}

async function ledgerDirectory(context){
 const state=ledgerRequests.get(context);
 if(!state)return context.publisherDirectory;
 try{
   const result=await (state.pending??=state.project());
   result.assertCurrent();
   state.assertCurrent=result.assertCurrent;
   return result.publisherDirectory;
 }catch{throw new DirectoryUnavailable()}
}

async function dispatchWithLedger(kernel,cidPath,request,url,env){
 const context={...kernel,publisherDirectory:env?.[PRIVATE_DIRECTORY.binding],
   issuerBinding:env?.[ISSUER.binding],identityPeer:env?.[INTEROP.binding]};
 // Explicit bindings (including malformed ones) retain their original semantics.
 if(context.publisherDirectory!==undefined||installation||url.origin!==ISSUER.discovery.issuer)
   return runKernelRequest(context,cidPath,request,url);
 const state={project:()=>ledgerProjection(kernel,cidPath,request,url,context)};
 ledgerRequests.set(context,state);
 try{
   const response=await runKernelRequest(context,cidPath,request,url);
   try{state.assertCurrent?.()}catch{
     const {status,headers,body}=edgeDispatch.unavailable;
     return new Response(JSON.stringify(body),{status,headers});
   }
   return response;
 }finally{ledgerRequests.delete(context)}
}

export function assemble(){
 const source=readFileSync(new URL('../cloudflare/worker/shim52.mjs',import.meta.url),'utf8');
 const code=installGrants(installMembership(installGenesis(source)));
 const dispatch='return await runKernelRequest({...c,publisherDirectory:r?.[PRIVATE_DIRECTORY.binding],issuerBinding:r?.[ISSUER.binding],identityPeer:r?.[INTEROP.binding]},F,n,f);';
 const effect='if(action==="directory")return directoryEffect(kernelOrAssets);';
 const entry='async function serveEntry(n,r){';
 const bridge=['const ledgerRequests=new WeakMap();',ledgerProjection,ledgerDirectory,dispatchWithLedger,entry].join('\n');
 let output=replaceOne(code,dispatch,'return await dispatchWithLedger(c,F,n,f,r);');
 output=replaceOne(output,effect,'if(action==="directory")return directoryEffect({publisherDirectory:await ledgerDirectory(kernelOrAssets)});');
 output=replaceOne(output,'const p=readDirectory(e.publisherDirectory);','const p=readDirectory(await ledgerDirectory(e));');
 output=replaceOne(output,entry,bridge);
 assert.doesNotMatch(output,/activateGenesis|exposeGenesisFixture|github\.com\/afflom\/prism-console|node:fs|node:crypto/);
 return output;
}

// Build-time selection only. There is no runtime switch or request flag.
// The released policy still validates every projected certificate. No
// external directory, even one shaped like a valid projection, is an input.
export function assembleLedgerOnly(){
 let source=assemble();
 source=replaceOne(source,'publisherDirectory:env?.[PRIVATE_DIRECTORY.binding],','');
 source=replaceOne(source,'// Explicit bindings (including malformed ones) retain their original semantics.',
   '// Detached and foreign installations cannot borrow stable replay authority.');
 source=replaceOne(source,'if(context.publisherDirectory!==undefined||installation||',
   'if(installation||');
 source=replaceOne(source,'if(!state)return context.publisherDirectory;',
   'if(!state)throw new DirectoryUnavailable();');

 // Internal calls need the approved historical reviewers before current
 // membership has been evaluated. Give only this invocation a private entry.
 source=replaceOne(source,
   'const reply=await runKernelRequest({...context,publisherDirectory},cidPath,internal,target);',
   `const replay={...context};
   root.assertCurrent();
   ledgerRequests.set(replay,{pending:{publisherDirectory,assertCurrent:root.assertCurrent}});
   let reply;
   try{reply=await runKernelRequest(replay,cidPath,internal,target)}
   finally{ledgerRequests.delete(replay)}
   root.assertCurrent();`);

 // Route both sides of isolated guest comparisons through the same lazy
 // read as the parent call. The context never enters guest inputs or outputs.
 const binding='publisherDirectory:f.publisherDirectory,';
 assert.equal(source.split(binding).length,5,'Unexpected isolated replay layout');
 source=source.replaceAll(binding,'ledgerContext:f,');
 source=replaceOne(source,'return directoryEffect(c);',
   'return directoryEffect({publisherDirectory:await ledgerDirectory(c.ledgerContext)});');
 assert.doesNotMatch(source,/PRIVATE_DIRECTORY\.binding|\b(?:context|f|e)\.publisherDirectory/);
 return source;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const module=assemble();
 assert.equal(module,assemble());
 if(process.argv[2])writeFileSync(process.argv[2],module,{flag:'wx'});
 console.log(createHash('sha256').update(module).digest('hex'));
}
