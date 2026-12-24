import assert from 'node:assert/strict';

// Hold all three requests open. Reverse and fault the plan without
// changing the controller or authorizing a new compiler input.
export async function reviewPlan(child,open){
 const uri='uor://trial',tick=()=>new Promise(done=>setImmediate(done));
 async function start(change=()=>{}){
  const model=structuredClone(child.model),pending=new Map(),calls=[];
  change(model.stage.plan,model);
  function hold(name){
   calls.push(name);
   const task=Promise.withResolvers();
   pending.set(name,task);
   return task.promise;
  }
  const app=open({...child,model},{
   mcpCall:async(method,{name})=>hold(name===model.stage.render?'media':'exec'),
   gql:async(query,args)=>'r' in args?{verifyEmissionReceipt:{verified:true,sourceModelKappa:'k',computedContentBlake3:'digest'}}:hold('lookup')
  });
  const done=app.launch(uri);
  await tick();
  return {pending,calls,app,done};
 }
 const media={bodyText:uri,emissionReceipt:{target:uri,sourceModelKappa:'k',outputBlake3:'digest'}};
 const executed={status:'executed',uri,modelKappa:'k'};
 async function complete({pending,app,done},reply=executed,rendered=media){
  pending.get('lookup').reject(Error('missing'));
  pending.get('exec').resolve(reply);
  await tick();
  assert.ok(!app.page.appStage);
  pending.get('media').resolve(rendered);
  await done;
 }
 const base=await start();
 assert.deepEqual(base.calls,['media','exec','lookup']);
 await complete(base);
 assert.equal(base.app.page.appStage.checkedMedia,true);
 const faults=[
  {isError:true,structuredContent:{code:'REFUSED'}},
  {isError:true,structuredContent:executed},
  {...executed,uri:'uor://other'},
  {...executed,status:'refused'},
  {...executed,modelKappa:null}
 ];
 for(const reply of faults){
  const denied=await start();
  await complete(denied,reply);
  assert.ok(!denied.app.page.appStage);
  assert.equal(denied.app.effects.at(-1),child.model.stage.ports.error);
  assert.ok(!denied.app.effects.includes(uri));
 }
 const badMedia=await start();
 await complete(badMedia,executed,{isError:true,structuredContent:media});
 assert.ok(!badMedia.app.page.appStage);
 const before=structuredClone([base.app.page,base.app.effects]);
 for(const reply of [...faults,{...executed,modelKappa:'other'}]){
  for(const reset of [null,0]){
   const action=base.app.step('next',reset);
   await tick();
   base.pending.get('exec').resolve(reply);
   await assert.rejects(action,/Application execution refused/);
   assert.deepEqual([base.app.page,base.app.effects],before);
  }
 }
 console.log('Six launch refusals and twelve event/reset refusals preserved state and history');
 // Drive the served click listener and observe its notification sink.
 const notices=[];
 const code=['rowControls','flowRules','journeyText','graphValue','bindRow','rowEffect'].map(name=>{
  const hits=child.tree.body.filter(n=>child.pick(n)===name);
  assert.equal(hits.length,1,name);
  return child.text.slice(hits[0].start,hits[0].end);
 }).join('\n');
 const bind=Function('stepPersonalAppEvent','pushNotification',code+'\nreturn bindRow')(
  base.app.step,(topic,message)=>notices.push(message));
 for(const action of ['event','reset']){
  let click;
  bind({addEventListener(name,listener){assert.equal(name,'click');click=listener}},action,{name:'next'});
  const done=click({});
  await tick();
  base.pending.get('exec').resolve(faults[0]);
  await done;
  assert.ok(notices.at(-1).includes(child.model.stage.plan.refusal));
  assert.deepEqual([base.app.page,base.app.effects],before);
 }
 assert.equal(notices.length,2);
 const reversed=await start(plan=>plan.parallel.reverse());
 assert.deepEqual(reversed.calls,base.calls.slice(0,3).toReversed());
 await complete(reversed);
 assert.deepEqual(reversed.app.page,base.app.page);
 if(child.model.stage.commit.advance.transition){
  const original=base.app.page.appStage.exec;
  async function step(executionResult,reset=null){
   const task=base.app.step('next',reset);
   await tick();
   base.pending.get('exec').resolve({...executed,executionResult});
   await task;
  }
  for(const target of [-1,-2,null,undefined,NaN,0.5,'0',2**53]){
   await assert.rejects(step({nextState:target}),/next is unavailable/);
   assert.deepEqual([base.app.page,base.app.effects],before);
   assert.equal(base.app.page.appStage.exec,original);
  }
  await assert.rejects(step(undefined),/next is unavailable/);
  assert.deepEqual([base.app.page,base.app.effects],before);
  await step({nextState:1,nextStateName:'one'});
  assert.equal(base.app.page.appStage.currentState,1);
  await step({nextState:0,nextStateName:'zero'});
  assert.equal(base.app.page.appStage.currentState,0);
  await step({nextState:-1},0);
  assert.equal(base.app.page.appStage.currentState,0);
  console.log('Nine unavailable or invalid advances preserved execution and history, followed by valid one, zero and reset');
 }
 const strict=await start(plan=>delete plan.parallel[2].onError);
 await complete(strict);
 assert.ok(!strict.app.page.appStage);
 assert.equal(strict.app.effects.at(-1),child.model.stage.ports.error);
 for(const name of ['media','exec']){
  const failed=await start(plan=>plan.failure.message='wait');
  failed.pending.get(name).reject(Error(name));
  await failed.done;
  assert.equal(failed.app.effects.at(-1),child.model.stage.ports.wait);
  assert.ok(!failed.app.page.appStage);
 }
 const changed=await start(plan=>plan.event.then='advance');
 await complete(changed);
 const advance=changed.app.step('next',0);
 await tick();
 changed.pending.get('exec').resolve({...executed,executionResult:{nextState:7}});
 await advance;
 assert.equal(changed.app.page.appStage.currentState,7);
 const propagate=await start(plan=>plan.failure=null);
 propagate.pending.get('media').reject(Error('render failed'));
 await assert.rejects(propagate.done,/render failed/);
 const blank=await start((plan,model)=>{plan.start=plan.verify='empty';model.flows.empty=[]});
 await blank.done;
 assert.deepEqual(blank.app.page,{});
 assert.deepEqual(blank.app.effects,[]);
 const skipped=await start((plan,model)=>{plan.verify='empty';model.flows.empty=[]});
 assert.equal(skipped.app.page.uri,uri);
 assert.deepEqual(skipped.calls,[]);
 await skipped.done;
 console.log('Parallel start, reversed order, optional and required failures, reset override and empty verification checked');
}
