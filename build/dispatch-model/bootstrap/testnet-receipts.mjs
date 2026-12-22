// A named Testnet reader can require that its own sealed event is visible.
import {installation} from './release-install.mjs';
import {installation as parent} from '../tests/range-operators-inputs.mjs';

const {source,rules,links,change,finish}=await installation('range-operators','testnet-receipts',parent,[759,760,762]);
const read='response.readDrafts',get=(...$get)=>({$get}),branch=(...$branch)=>({$branch});
const cursor=get({$context:'edge.appArgs'},'expectedRevision');
const supplied={$present:cursor},behind='TESTNET_INDEX_BEHIND';
const failure=code=>({$transition:[{mode:'ready'},{$observe:['error',{code}]}]});
const lookup=rules['response.drafts'].output.$branch;
links[759].dependencies.push('syntax.revisionUuid');
const empty=lookup[1].$let.at(-1).$branch[1].$branch;
empty[1]=branch(supplied,failure(behind),empty[1]);
lookup[1]=branch({$all:[supplied,{$not:{$project:['syntax.revisionUuid',cursor]}}]},failure('INVALID_TESTNET_CURSOR'),lookup[1]);

const events=rules[read].output.$branch[1].$let.at(-1).$branch[1].$let;
// Check after owner filtering and unsealing, before replay. Both accepted and
// rejected writes are observations. An unrelated ledger UUID proves neither.
const visible={$some:{from:{$input:'events'},as:'event',where:{$equal:[get({$input:'event'},'rekorUuid'),cursor]}}};
const replay=events.splice(1);
events.push(branch({$all:[supplied,{$not:visible}]},{error:behind},{$let:replay}));
const result=rules['response.open'].output.$let.at(-1).$branch[1].$branch;
result[1]=branch({$equal:[get({$input:'saved'},'error'),behind]},failure(behind),result[1]);

const draft=source.models['/mcp-manifest.json'].tools.find(t=>t.name==='prism_workspace_draft');
draft.inputSchema.properties.kind.description+=' On list of testnet-instances, expectedRevision can be a private Testnet command receipt UUID. TESTNET_INDEX_BEHIND means retry the read before acting.';

change("const refresh=async()=>{\n   const registry=await draft({action:'list',kind:'testnet-instances'});",
`const refresh=async expectedRevision=>{
   let registry;
   try{registry=await draft({action:'list',kind:'testnet-instances',...(expectedRevision?{expectedRevision}:{})});}
   catch(error){
     if(error.message==='TESTNET_INDEX_BEHIND')throw Error('The Testnet index has not reached the command receipt. Refresh to retry.');
     throw error;
   }`);
change("const registry=await refresh(),find=view=>view?.instances.find(row=>row.name===name);",
`const find=view=>view?.instances.find(row=>row.name===name);
 const identity=await refresh();
 const receiptKey='prism.testnet.receipt.'+identity.owner;
 const cursor=sessionStorage.getItem(receiptKey)??(snapshot?.owner===identity.owner?find(snapshot)?.head:undefined);
 const registry=cursor?await refresh(cursor):identity;
 if(registry.owner!==identity.owner)throw Error('Refresh after switching accounts.');`);
change("const updated=await refresh(),head=find(updated);",
`sessionStorage.setItem(receiptKey,receipt.rekorUuid);
   const updated=await refresh(receipt.rekorUuid),head=find(updated);
   if(updated.owner!==registry.owner)throw Error('Refresh after switching accounts.');`);
change("if(current?.state!=='Running')",`if(snapshot&&(snapshot.owner!==registry.owner||find(snapshot)?.head!==current?.head)){
   show(registry);throw Error('The Testnet head changed. Review it before running.');
 }
 if(current?.state!=='Running')`);
await finish('The Testnet head changed. Review it before running.');
