// J-33 across two processes. This process holds the human account key and
// publishes signed account records. The contributor agent is a separate process
// using the MCP SDK (mcp-delegation-client.mjs) with a key it created itself.
// Accounts, keys and the ledger are disposable. No publisher is contacted.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {grantStorage} from './grant-store.mjs';
import {account,delegationJourney} from './mcp-delegation-journey.mjs';
import {bundleSha256,capturedPosts,coldWorker,manifest} from './mcp-delegation-worker.mjs';
import {reviewDelegation} from '../verifier/mcp-delegation.mjs';

async function journey(portable){
 const {storage,tmp}=grantStorage(),worker={},suffix=portable?'-portable':'';
 try{return await delegationJourney({engine:portable?'portable':'native',manifest,worker,
   alice:account('j33-owner'+suffix),bob:account('j33-unrelated'+suffix),
   restart:async()=>{worker.current=await coldWorker(portable,storage)},writes:()=>capturedPosts.length})
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
const results=[];
for(const portable of [false,true])results.push(await journey(portable));
const sdk=JSON.parse(fs.readFileSync('node_modules/@modelcontextprotocol/sdk/package.json')).version;
const report={type:'prism.mcp-delegation.review.v1',bundleSha256,client:{name:'@modelcontextprotocol/sdk',version:sdk,separateProcess:true},
 scope:'Isolated workers, disposable accounts and a fixture ledger. No hosted publisher was contacted.',results};
const review=reviewDelegation(report);
// The reviewer must notice each kind of missing or weakened observation.
const caught=[];
for(const [name,change] of Object.entries({
 'unverified identity':r=>{r.identity.delegated.authenticated=false},
 'wider scope':r=>{r.identity.delegated.authorizedResources.push(r.unrelated+'/*')},
 'human key':r=>{r.agentKey=r.accountKey},
 'claimed owner':r=>{r.identity.claimedOwner.uri=r.account},
 'lost edit':r=>{r.allowed.ownerReadback.exact=false},
 'cross-account read':r=>{r.unrelated.readWorkspace.status=200},
 'denied write recorded':r=>{r.unrelated.writeDraft.ledgerWrites=1},
 'self promotion':r=>{r.administrative.promoteSelf.refused=false},
 'changed agents':r=>{r.administrative.agentsUnchanged=false},
 'open session after revocation':r=>{r.revoked.openSession.edit.status=200},
 'reconnected agent':r=>{r.revoked.reconnected.whoAmI.authenticated=true},
 'replayed bearer':r=>{r.revoked.replayedBearer.read.refused=false},
 'refreshed session':r=>{if(r.revoked.oauthRefresh.status===200)r.revoked.oauthRefresh.whoAmI.authenticated=true;else r.revoked.oauthRefresh.status=200},
 'locked-out account':r=>{r.accountAfterRevocation.saved=false},
 'missing engine':(r,all)=>{all.pop()}
})){
 const copy=structuredClone(report);change(copy.results[0],copy.results);
 assert.throws(()=>reviewDelegation(copy),undefined,name);caught.push(name);
}
const output={...report,review:{...review,mutationsCaught:caught}};
fs.writeFileSync('build/mcp-delegation-report.json',JSON.stringify(output,null,2)+'\n');
if(process.argv.includes('--print'))console.log(JSON.stringify(output,null,2));
console.log('J-33 agent delegation passed on',results.map(r=>r.engine).join(' and '),'engines with MCP SDK',sdk+'.',caught.length,'altered reports rejected.');
