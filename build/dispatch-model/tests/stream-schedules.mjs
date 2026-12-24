// Check the installed subscriptions against an independent last-started
// oracle, including failures, not just the order of the final rows.
import assert from 'node:assert/strict';
import {sharedEnrollmentImage,streamIssuanceImage,streamRetryImage,streamSessionImage,cutoverImage,stageTransitionImage,readerSigningImage,readerFlowImage,streamRouteImage,combinedBrowserImage,displaySessionImage} from '../verifier/signing-journey.mjs';
import {load} from './stream-fixture.mjs';
const file='/catalog/uor-foundation.json',uri='uor://example/channel';
const query='query($u:String!){resolveResource(uri:$u)}';
function orders(indices){
 return indices.length?indices.flatMap(i=>orders(indices.filter(j=>j!==i)).map(rest=>[i,...rest])):[[]];
}
const schedules=orders([0,1,2,3]);
async function exercise(image,requests,order,failures){
 const {run,events,pending,state}=image.open(),calls=[];
 for(const [address,resource] of requests){
  calls.push(run('  '+address+'\n'));
  await Promise.resolve();
  const request=pending.at(-1).request;
  if(!resource&&image.model.stream.identity){
   assert.deepEqual(Object.keys(request[2]),['checkStream']);
   assert.equal(typeof request[2].checkStream,'function');
   assert.deepEqual(request,[query,{u:address},request[2]]);
  }else assert.deepEqual(request,resource?[resource]:[query,{u:address}]);
 }
 const active=new Set(requests.map(([address])=>address));
 const rows=[],effects=[];
 for(const i of order){
  const [address,resource]=requests[i],streamTitle='response '+i;
  const current=requests.findLastIndex(([a])=>a===address)===i;
  if(current)active.delete(address);
  if(failures&(1<<i)){
   const failure=new Error(streamTitle);
   pending[i].reject(failure);
   await assert.rejects(calls[i],err=>err===failure);
  }else{
   const doc={name:streamTitle,items:[]};
   pending[i].resolve(resource?doc:{resolveResource:doc});
   const row={streamTitle,sourceUri:address,entries:[]};
   assert.deepEqual(await calls[i],current?row:undefined);
   if(current){
    rows.unshift(row);
    effects.push(['store','uor.subscriptions.v1',[...rows]],
     ['notify','stream','Subscribed to '+streamTitle+' (0 items)'],['render']);
   }
  }
  assert.deepEqual(new Set(run.pending.keys()),active);
  assert.deepEqual(state.subscriptions,rows);
  assert.deepEqual(events,effects);
 }
 // A later retry must not inherit the old ticket or resurrect a failed row.
 const [address,resource]=requests[0],retry=run(address);
 await Promise.resolve();
 const doc={title:'retry',items:[]};
 pending[4].resolve(resource?doc:{resolveResource:doc});
 const row={streamTitle:'retry',sourceUri:address,entries:[]};
 assert.deepEqual(await retry,row);
 assert.deepEqual(state.subscriptions,[row,...rows.filter(x=>x.sourceUri!==address)]);
 assert.equal(run.pending.size,0);
}
const graph=[uri],catalog=['uor://uor.foundation',file],alias=['https://example.invalid'+file,file];
const direct=['https://example.invalid/feed','https://example.invalid/feed'];
const inputs=[[graph,graph,graph,graph],[direct,graph,direct,graph],[catalog,alias,catalog,alias],
 [graph,direct,catalog,graph]];
const inputsByFlag=new Map([
 ['--stream-issuance',[['stream-issuance',streamIssuanceImage]]],
 ['--shared-enrollment',[['shared-enrollment',sharedEnrollmentImage]]],
 ['--stream-retry',[['stream-retry',streamRetryImage]]],
 ['--stream-session',[['stream-session',streamSessionImage]]],
 ['--reader-flow',[['reader-flow',readerFlowImage]]],
 ['--stream-route',[['stream-route',streamRouteImage]]],
 ['--stream-lineage',[['reader-signing',readerSigningImage],['stage-transition',stageTransitionImage],['cutover',cutoverImage]]],
 [undefined,[['combined-browser',combinedBrowserImage],['display-session',displaySessionImage]]]
]);
assert.ok(process.argv.length<=3&&inputsByFlag.has(process.argv[2]),'Unknown schedule selection');
for(const [name,pin] of inputsByFlag.get(process.argv[2])){
 const image=load(name,pin);
 let count=0;
 for(const requests of inputs)for(const order of schedules)for(let failures=0;failures<16;failures++){
  await exercise(image,requests,order,failures);
  count++;
 }
 const changes=[
  model=>model.stream.latest=false,
  model=>model.stream.position='last',
  model=>model.stream.key='streamTitle',
  model=>model.stores.streams='wrong',
  model=>model.stream.event='wrong',
  model=>model.flows.subscribe.splice(3,2,'tell','store'),
  model=>model.sources.shift(),
  model=>model.queries.resolve='wrong'
 ];
 for(const change of changes){
  const model=structuredClone(image.model);
  change(model);
  const altered={model,open:()=>image.open(model)};
  await assert.rejects(exercise(altered,inputs[3],[0,1,2,3],0),assert.AssertionError);
 }
 console.log(name,count,'schedules and retries checked,',changes.length,'alterations detected');
}
