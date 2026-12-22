// Compile named Testnet selection into the private ledger reader used by MCP
// and the browser. The caller can pin the head it reviewed independently of
// the receipt it requires the index to have observed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installation} from './release-install.mjs';
import {installation as parent} from '../tests/testnet-receipts-inputs.mjs';

const {source,rules,controller,change,finish}=await installation('testnet-receipts','testnet-selection',parent,[759,760,762]);
const args={$context:'edge.appArgs'},owner={$context:'edge.lookupUri'},row={$input:'selectedRow'};
const get=(...$get)=>({$get}),eq=(...$equal)=>({$equal}),all=(...$all)=>({$all}),branch=(...$branch)=>({$branch});
const present=$present=>({$present}),arg=key=>get(args,key),name=arg('draftId'),expected=arg('draftState');
const kind='testnet-run-selection',select=eq(arg('kind'),kind);
const readBoth=all(eq(arg('action'),'list'),{$any:[select,eq(arg('kind'),'testnet-instances')]});
const result=(type,payload)=>({$transition:[{mode:'ready'},{$observe:[type,payload]}]});
const fail=code=>result('error',{code});
const validText=value=>all(eq({$type:value},'text'),{$greater:[{$length:value},0]});
const valid=all(validText(name),branch(present(expected),all(eq({$type:expected},'object'),
 eq({$length:{$keys:expected}},2),validText(get(expected,'owner')),validText(get(expected,'head'))),true));
const lifecycle=JSON.parse(readFileSync(new URL('../models/testnet-instance.json',import.meta.url)));
const started=[...new Set(lifecycle.facets.uml.transitions.filter(t=>t.event==='start').map(t=>t.to))];
assert.deepEqual(started,['Running']);
const changed=all(present(expected),{$not:all(eq(get(expected,'owner'),owner),eq(get(expected,'head'),get(row,'head')))});
const selection=rows=>({$let:[['selectedRow',{$item:[{$filter:{from:rows,as:'candidate',where:eq(get({$input:'candidate'},'name'),name)}},0]}],
 branch(changed,fail('TESTNET_HEAD_CHANGED'),branch(eq(get(row,'state'),started[0]),
 result('gateway',{type:'prism.testnet.run-selection.v1',owner,name,head:get(row,'head'),instance:get(row,'selected','instance'),reference:get(row,'selected','reference')}),
 fail('TESTNET_NOT_RUNNING')))]});
const initial=rules['response.drafts'].output.$branch;
const empty=initial[1].$branch[2].$let.at(-1).$branch[1].$branch[1].$branch;
empty[2]=branch(select,selection([]),empty[2]);
initial[0]=readBoth;
initial[1]=branch(all(select,{$not:valid}),fail('INVALID_TESTNET_SELECTION'),initial[1]);
rules['response.readDrafts'].output.$branch[0]=readBoth;
const open=rules['response.open'].output.$let.at(-1).$branch;
open[0]=readBoth;
const reply=open[1].$branch;
reply[2]=branch(select,selection(get({$input:'saved'},'instances')),reply[2]);

const draft=source.models['/mcp-manifest.json'].tools.find(t=>t.name==='prism_workspace_draft');
draft.inputSchema.properties.kind.description+=' List testnet-run-selection with draftId to resolve a running private Testnet. Optionally pass draftState {owner,head} to require the reviewed selection, and expectedRevision to require an indexed receipt. Use the returned reference and instance to rebuild and verify.';

const start=controller[4].indexOf(" if(snapshot&&(snapshot.owner!==registry.owner");
const end=controller[4].indexOf(" const answer=await mcpCall('tools/call'",start);
assert.ok(start>=0&&end>start);
change(controller[4].slice(start,end),` const resolveRun=async (observed,expectedRevision)=>{
   try{
     return await draft({action:'list',kind:'testnet-run-selection',draftId:name,
       ...(observed?{draftState:observed}:{}),...(expectedRevision?{expectedRevision}:{})});
   }catch(error){
     if(error.message==='TESTNET_HEAD_CHANGED'){show(registry);throw Error('The Testnet head changed. Review it before running.');}
     if(error.message==='TESTNET_NOT_RUNNING')throw Error('Start this named Testnet before running it.');
     if(error.message==='TESTNET_INDEX_BEHIND')throw Error('The Testnet index has not reached the command receipt. Refresh to retry.');
     throw error;
   }
 };
 const observed=snapshot?{owner:snapshot.owner,head:find(snapshot)?.head??'new'}:undefined;
 const selection=await resolveRun(observed,cursor);
 if(selection.type!=='prism.testnet.run-selection.v1'||selection.name!==name||selection.owner!==registry.owner)
   throw Error('Testnet selection could not be verified.');
 const {instance,reference}=selection,revision=await check(reference);
 if(revision.bundleBlake3!==instance)throw Error('Reopened revision differs from the registered Testnet.');
 const confirmed=await resolveRun({owner:selection.owner,head:selection.head},selection.head);
 if(confirmed.head!==selection.head||confirmed.owner!==selection.owner||confirmed.name!==name||confirmed.type!==selection.type||
   confirmed.instance!==instance||confirmed.reference!==reference)throw Error('Testnet selection could not be verified.');
`);
change("show({name,head:current.head,...result})","show({name,head:selection.head,...result})");
await finish('Testnet selection could not be verified.');
