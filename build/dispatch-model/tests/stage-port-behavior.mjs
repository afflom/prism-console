// Run the emitted callbacks against controlled replies. These in-memory
// edits test adapter behavior. They do not authorize changed source.
import assert from 'node:assert/strict';

export async function reviewStagePorts(child,open){
 const uri='uor://trial',model=child.model;
 const receipt={target:uri,sourceModelKappa:'k',outputBlake3:'digest'};
 const edits=new Set();
 async function replay(port,value,{address=uri,fail=false,missing=false,mismatch=false,change}={}){
  const m=structuredClone(model),config=structuredClone(child.config);
  const calls=[],location={},order=[];
  config.openRoutes.trial='trial-route';
  config.display.reader.tabs.trial='trial-tab';
  m.rules.always=['present uri'];
  m.rules.never=['present absent'];
  m.steps.deny=['denied','present absent'];
  m.records.alternate={marker:{other:true}};
  if(port){
   assert.ok(Object.hasOwn(m.stage.ports,port),port);
   assert.notDeepEqual(m.stage.ports[port],value);
   m.stage.ports[port]=value;
  }
  change?.(m);
  const t=open({...child,config,model:m},{
   location,
   mcpCall:async(method,{name,arguments:args})=>{
    calls.push({method,name,args});
    const payload=name===model.stage.render?
     {bodyText:'document',emissionReceipt:receipt,otherBody:'other',otherReceipt:{...receipt,target:'different'}}:
     {status:'executed',uri,modelKappa:mismatch?'different':'k',umlStateIndex:{start:0,reset:2},
      executionResult:{nextState:3,nextStateName:'three',otherState:4,otherName:'four'},
      otherResult:{nextState:5,nextStateName:'five'}};
    return {structuredContent:payload,alternate:{...payload,bodyText:'alternate'}};
   },
   gql:async(query,args)=>{
    calls.push({query,args});
    if(Object.hasOwn(args,'r')||query===model.queries.receipt){
     const reply={verified:!fail,sourceModelKappa:'k',computedContentBlake3:'digest'};
     return {verifyEmissionReceipt:reply,otherVerification:{...reply,verified:false}};
    }
    if(missing)throw Error('lookup unavailable');
    return {resolveResource:{uri},otherResolution:{uri,marker:true}};
   },
   verifyEmissionBeforeRender:()=>order.push('emission'),
   stageAction:()=>order.push('observe'),renderBrowserSurface:()=>order.push('show')
  });
  await t.launch(address);
  return {...t,calls,order,location,app:t.page.appStage};
 }
 const base=await replay();
 assert.deepEqual(base.order,['emission','show']);
 assert.equal(base.app.checkedMedia,true);
 assert.equal(base.app.html,'document');
 assert.equal(base.calls.length,4);
 const check=async(port,value,read,expected,options)=>{
  const original=options?await replay(null,null,options):base;
  const changed=await replay(port,value,options);
  assert.notDeepEqual(read(original),expected,port+' control');
  assert.deepEqual(read(changed),expected,port);
  edits.add(port);
 };
 await check('trim',false,t=>t.page.uri,' '+uri+' ',{address:' '+uri+' '});
 await check('skipEmpty',false,t=>t.page.uri,'',{address:''});
 await check('route','trial',t=>t.location.hash,'#trial-route');
 await check('tab','trial',t=>t.page.tab,'trial-tab');
 await check('method','trial',t=>t.calls[0].method,'trial');
 for(const [i,name] of ['render','start','resolve','confirm'].entries())
  await check(name,'alternate',t=>t.calls[i].args,{marker:true});
 await check('resolveQuery','receipt',t=>t.calls[2].query,model.queries.receipt);
 await check('receiptQuery','resolve',t=>t.calls[3].query,model.queries.resolve);
 await check('resolved','otherResolution',t=>t.page.doc.marker,true);
 await check('verified','otherVerification',t=>t.page.appStage,null);
 await check('content','alternate',t=>t.app.html,'alternate');
 await check('receipt','otherReceipt',t=>t.calls[3].args.r.target,'different');
 await check('body','otherBody',t=>t.calls[3].args.c,'other');
 await check('reuse','always',t=>t.calls.length,3);
 await check('compare','never',t=>t.app?.checkedMedia,false,{mismatch:true});
 await check('checked','never',t=>t.app.checkedMedia,false);
 await check('fallback','alternate',t=>t.page.doc,{marker:true},{missing:true});
 for(const port of ['mediaStep','comparisonStep','verificationStep'])
  await check(port,'deny',t=>t.effects.at(-1),'appError');
 await check('stage','alternate',t=>t.app,{marker:true});
 await check('wait','trial',t=>t.effects[0],'trial');
 await check('loaded','trial',t=>t.app.log[0],'trial');
 await check('pill','trial',t=>t.effects.at(-1),'trial');
 await check('error','trial',t=>t.effects.at(-1),'trial',{fail:true});
 const result=await replay('result','otherResult');
 await result.step('next');
 await base.step('next');
 assert.deepEqual([base.app.currentState,result.app.currentState],[3,5]);
 edits.add('result');
 assert.deepEqual([...edits].sort(),Object.keys(model.stage.ports).sort());
 const changed=await replay(null,null,{change:m=>{
  Object.assign(m.stage.commit.advance,{state:'otherState',name:'otherName',message:'advance-trial'});
  m.stage.commit.reset.message='reset-trial';
  m.limits.log=1;
  m.flows.step.splice(-2,2,'observe','show');
 }});
 await changed.step('next');
 assert.deepEqual([changed.app.currentState,changed.app.stateName,changed.app.log],[4,'four',['advance-trial']]);
 assert.deepEqual(base.order.slice(-2),['show','observe']);
 assert.deepEqual(changed.order.slice(-2),['observe','show']);
 await changed.step('unused',2);
 assert.deepEqual([changed.app.currentState,changed.app.stateName,changed.app.log],[2,'reset',['reset-trial']]);
 assert.deepEqual(changed.calls.at(-1).args,{uri,state:2});
 console.log(edits.size,'stage ports, state selection, event order and log limit checked');
}
