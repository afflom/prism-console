// Materialize owner-scoped Testnet heads from private ledger commands.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installation} from './release-install.mjs';

const base='163d43d81c2dfbd01a6bdcc018399dc65d83619d56fbbcff421d7922d91a7412';
const {rules,links,source,finish}=await installation('testnet-range','testnet-registry',base,[759,760,762]);
const kind='testnet-instances',eventKind='testnet-instance-event.v1';
const i=$input=>({$input}),c=$context=>({$context}),get=(...$get)=>({$get}),at=(...$item)=>({$item});
const eq=(...$equal)=>({$equal}),and=(...$all)=>({$all}),or=(...$any)=>({$any});
const branch=(...$branch)=>({$branch}),present=$present=>({$present}),not=$not=>({$not});
const size=$length=>({$length}),type=(v,t)=>eq({$type:v},t),append=(...$append)=>({$append});
const letIn=(...$let)=>({$let}),merge=(...$with)=>({$with});
const map=(from,as,select)=>({$map:{from,as,where:true,select}});
const filter=(from,as,where)=>({$filter:{from,as,where}});
const every=(from,as,where)=>({$every:{from,as,where}});
const reduce=(from,as,initial,select,where=true)=>({$reduce:{from,as,initial,select,where}});
const has=(value,values)=>or(...values.map(key=>eq(value,key)));
const gateway=value=>({$transition:[{mode:'ready'},{$observe:['gateway',value]}]});
const failure=code=>({$transition:[{mode:'ready'},{$observe:['error',{code}]}]});
const args=c('edge.appArgs'),requested=and(eq(get(args,'action'),'list'),eq(get(args,'kind'),kind));
const report=instances=>({type:'prism.testnet.registry.v1',owner:c('edge.lookupUri'),instances,source:'private-ledger-index'});
const key=x=>at({$keys:x},0);
const statuses=JSON.parse(readFileSync(new URL('../models/testnet-instance.json',import.meta.url)));
const transitions={};
for(const {from,event,to} of statuses.facets.uml.transitions)(transitions[from]??={})[event]=to;

// The ordinary draft inbox returns its most recent entries. For the registry,
// request every UUID from the caller's sealed index, in the ledger reader's
// normal batches. Carry the exact IDs to the readback before exposing heads.
const index=rules['response.drafts'];
const parts=get(i('reply'),'results'),privatePart=at(parts,1);
const validPart=p=>and(eq(get(p,'status'),200),{$project:['value.truthy',get(p,'ok')]});
const ids=i('ids'),id=i('id'),row=i('row');
links[759].changes.draftRevision=structuredClone(links[642].changes.draftRevision);
const uniqueIds={$indexBy:{from:ids,as:'id',where:true,key:id,select:true}};
const indexReply=letIn(['ids',{$observe:['parse',get(privatePart,'bodyText')]}],
  branch(and(eq(size(parts),2),validPart(privatePart),type(ids,'array'),
    every(ids,'id',and(type(id,'text'),{$atLeast:[size(id),64]},{$atLeast:[128,size(id)]})),
    eq(size({$keys:uniqueIds}),size(ids))),
    branch(eq(size(ids),0),gateway(report([])),{$transition:[{mode:'drafts',draftRevision:ids},
      {op:'batch',ops:{$project:['ledger.retrieveEntries',ids]}}]}),
    failure('TESTNET_PRIVATE_INDEX_UNAVAILABLE')));
index.output=branch(requested,indexReply,index.output);

// Retain the oldest valid successor of each head. The Rekor index does not
// promise retrieval order. Compare the ledger's full-width integration index.
const ledger=rules['response.readDrafts'],raw=ledger.output.$let[0][1].$map;
const unsealed=raw.select;
links[760].context.push('edge.appArgs','edge.draftRevision');
const item=i('item'),prior=i('prior'),record=i('record'),op=i('command');
const docHead=get(record,'rekorUuid'),name=get(record,'draftId'),prev=get(record,'expectedRevision');
const command=at(get(record,'operations'),0),action=get(op,'event'),selection=i('selection');
const history=get(prior,'history'),selected=get(prior,'selected'),state=get(prior,'state');
const next=get({$data:transitions},state,action);
const lastVersion={$sum:[size(history),-1]};
const restored=at(history,lastVersion);
const pointer=get(op,'reference'),bundle=get(op,'instance');
const referenceHead={$split:[pointer,'@',0]},referenceId={$split:[pointer,'@',1]};
const validRef=and(type(pointer,'text'),eq(size(referenceHead),69),{$prefix:[referenceHead,'edit-']},
  {$validDigest:['blake3',{$join:['blake3:',{$slice:[referenceHead,5,69]}]}]},
  {$project:['syntax.revisionUuid',referenceId]},eq(pointer,{$join:[referenceHead,'@',referenceId]}));
links[760].dependencies.push('syntax.revisionUuid');
const selecting=has(action,['provision','upgrade']),moving=has(action,['upgrade','rollback']);
const checked=and(eq(size(get(record,'operations')),1),type(op,'object'),
  branch(selecting,and(eq(size({$keys:op}),3),validRef,{$validDigest:['blake3',bundle]}),eq(size({$keys:op}),1)),
  eq(prev,get(prior,'head')),not(eq(state,'Retired')),
  or(and(eq(state,'Unprovisioned'),eq(action,'provision')),
     and(not(eq(state,'Unprovisioned')),or(present(next),
       and(eq(action,'upgrade'),not(eq(bundle,get(selected,'instance')))),
       and(eq(action,'rollback'),{$greater:[size(history),0]})))));
const accepted=merge(prior,{
  head:docHead,state:branch(eq(action,'provision'),'Provisioned',branch(moving,state,next)),
  selected:branch(selecting,selection,branch(eq(action,'rollback'),restored,selected)),
  history:branch(eq(action,'upgrade'),append(history,selected),branch(eq(action,'rollback'),
    filter(history,'version',{$greater:[lastVersion,i('version.index')]}),history))
});
const apply=letIn(['prior',i('record.current')],['command',command],['selection',{instance:bundle,reference:pointer}],
  branch(checked,accepted,merge(prior,{rejected:append(get(prior,'rejected'),docHead)})));
const sortable=and(eq(get(item,'owner'),c('edge.lookupUri')),eq(get(item,'sealed'),true),
  eq(get(item,'visibility'),'private'),eq(get(item,'kind'),eventKind));
const all=i('ordered'),before=i('entry.current'),entry=i('entry');
const earlier={$greater:[{$observe:['order',get(entry,'rekorLogIndex'),get(item,'rekorLogIndex')]},0]};
const sorted=reduce(i('events'),'entry',[],{$flatMap:{from:[filter(before,'item',earlier),[entry],
  filter(before,'item',not(earlier))],as:'group',select:i('group'),where:true}});
const names={$indexBy:{from:all,as:'item',where:true,key:get(item,'draftId'),select:true}};
const heads=map({$keys:names},'name',reduce(all,'record',{
  name:i('name'),state:'Unprovisioned',head:'new',history:[],rejected:[]
},apply,eq(name,i('name'))));
const expected=c('edge.draftRevision'),rows=i('rows');
const returned={$indexBy:{from:rows,as:'row',where:true,key:key(row),select:true}};
const view=letIn(['rows',raw.from],['received',returned],branch(and(
  eq(size(parts),size({$groups:[expected,10]})),every(parts,'part',validPart(i('part'))),
  eq(size(rows),size(expected)),eq(size({$keys:i('received')}),size(expected)),
  every(rows,'row',eq(size({$keys:row}),1)),every(expected,'id',present(get(i('received'),id)))),
  letIn(['events',filter(map(rows,'row',unsealed),'item',sortable)],['ordered',sorted],{instances:heads}),
  {error:'TESTNET_HISTORY_INCOMPLETE'}));
ledger.output=branch(requested,view,ledger.output);
const open=rules['response.open'],saved=i('saved');
open.output.$let.splice(1,open.output.$let.length-1,branch(requested,
  branch(present(get(saved,'error')),failure('TESTNET_HISTORY_INCOMPLETE'),gateway(report(get(saved,'instances')))),
  letIn(...open.output.$let.slice(1))));

const tool=source.models['/mcp-manifest.json'].tools.find(t=>t.name==='prism_workspace_draft');
tool.inputSchema.properties.kind.description='Use testnet-instances with list for private Testnet heads. Write a private testnet-instance-event.v1 with put. draftId names the instance, expectedRevision is its prior head (new for provision), and operations holds one event. provision and upgrade also take instance and reference in that event.';
await finish('Testnet instance could not be verified.');
