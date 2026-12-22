// Fast regression checks for the preview cache protocol. The separate
// preview-reuse suite checks real compiler outputs on both engines.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {createPreviewReuseCache, evaluatePreview} from '../verifier/preview-reuse.mjs';

const digest = value => 'blake3:' + Buffer.from(blake3(Buffer.from(canonical(value)))).toString('hex');
const sha = value => createHash('sha256').update(value).digest('hex');
const asset = value => ({bodyText: JSON.stringify(value)});
const source = {
  graph:{transport:{partBytes:65536}},
  runtime:{services:{a:{},b:{output:{$project:['a']}}}},
  models:{'/artifacts/console-ui-model.json':{interactions:[
    {target:'home',operation:'navigate',parameters:{route:'explorer'}}
  ]}}
};

function setup() {
  const calls = [];
  const options = {
    bundle:{
      manifest:{sourceBlake3:digest(source),sha256:sha('kernel')},
      wasmBase64:Buffer.from('kernel').toString('base64'),
      assets:{
        '/artifacts/prism-runtime-library.json':asset({kernel:{functions:[]}}),
        '/artifacts/prism-workspace-source.json':asset(source)
      }
    },
    view:'graph',cache:createPreviewReuseCache(),
    authority:{owner:'uor://a',role:'contributor',directoryDigest:'v1',publicKeyRaw:'fixture'},
    runCompile:async ({bundle,view,edits})=>{
      calls.push({view,edits});
      const baseSource=bundle.manifest.sourceBlake3;
      if(view==='graph')return {sourceBlake3:baseSource,graph:structuredClone(source.graph)};
      const resultSource=digest(edits);
      const checkpoint={operations:edits,resultSource};
      return {baseSource,graph:source.graph,sourceBlake3:resultSource,checkpoint,checkpointBlake3:digest(checkpoint),releaseReady:false};
    }
  };
  return {options,calls,run:patch=>evaluatePreview({...options,...patch})};
}

test('failure, missing output and error responses leave retry cold', async()=>{
  for(const bad of [()=>{throw Error('compile failed')},()=>null,()=>({isError:true}),()=>({generated:false}),()=>({})]){
    const {options,run,calls}=setup();
    const compile=options.runCompile;
    let fail=true;
    options.runCompile=req=>fail?bad():compile(req);
    await assert.rejects(run());
    assert.equal(options.cache.totalEntries(),0);
    fail=false;
    const retry=await run();
    assert.equal(retry.cacheHits,0);
    assert.equal(calls.length,1);
    const warm=await run();
    assert.equal(calls.length,1);
    assert.deepEqual(warm.compileResult,retry.compileResult);
  }
});

test('results and graph indexes cannot be mutated through returned objects',async()=>{
  const {run,calls}=setup();
  const cold=await run();
  cold.compileResult.graph.transport.partBytes=0;
  cold.graph.nodes.clear();
  const warm=await run();
  warm.compileResult.graph.transport.partBytes=1;
  const repeat=await run();
  assert.equal(calls.length,1);
  assert.equal(repeat.compileResult.graph.transport.partBytes,65536);
  assert.equal(repeat.reusedUnits,cold.totalUnits);
});

test('unknown edits, transport changes, release requests and explicit cold runs never reuse',async()=>{
  const {run,calls}=setup();
  await run();
  for(const patch of [
    {edits:[{op:'setPartBytes',value:131071}]},
    {view:'edit',edits:[{op:'unknown'}]}, {reuseEnabled:false},
    ...['bundle','component','receipt','handoff','artifact','other'].map(view=>({view}))
  ]){
    const before=calls.length;
    for(let i=0;i<2;i++){
      const r=await run(patch);
      assert.equal(r.cacheHits,0);
      assert.equal(r.forcedCold,true);
    }
    assert.equal(calls.length,before+2);
  }
  await assert.rejects(run({sourceOverride:source}),/uncompiled source/);
});

test('owner, authority, engine, actual compiler and full input bytes scope every result',async()=>{
  for(const mutate of [
    o=>{o.authority.role='operator'},o=>{o.authority.directoryDigest='v2'},
    o=>{o.authority.publicKeyRaw='new'},o=>{o.authority.owner='uor://b'},
    o=>{o.portable=true}, o=>{o.bundle.assets.extra=asset('extra')},
    o=>{o.bundle.assets['/artifacts/prism-runtime-library.json']=asset({kernel:{functions:[],pages:9}})},
    o=>{o.bundle.wasmBase64=Buffer.from('new').toString('base64');o.bundle.manifest.sha256=sha('new')},
    o=>{const f=o.runCompile;o.runCompile=req=>f(req)}
  ]){
    const {options,run,calls}=setup();
    await run();
    mutate(options);
    const result=await run();
    assert.equal(result.cacheHits,0);
    assert.equal(result.reusedUnits,0);
    assert.equal(calls.length,2);
  }
  const {options,run}=setup();
  await run();
  options.authority.revoked=true;
  await assert.rejects(run(),/REVOKED/);
  options.authority.revoked=false;
  options.bundle.wasmBase64=Buffer.from('changed').toString('base64');
  await assert.rejects(run(),/Kernel digest mismatch/);
});

test('only a matching checkpoint may replace the last good preview',async()=>{
  const {options,run,calls}=setup();
  const compile=options.runCompile;
  let corrupt=false;
  options.runCompile=async req=>{
    const output=await compile(req);
    if(corrupt)output.checkpoint.operations[0].value='other';
    return output;
  };
  const route=value=>({view:'edit',edits:[{op:'setRoute',control:'home',value}]});
  const cold=await run(route('testnet'));
  corrupt=true;
  await assert.rejects(run(route('settings')),assert.AssertionError);
  const retry=await run(route('testnet'));
  assert.deepEqual(retry.compileResult,cold.compileResult);
  assert.equal(calls.length,2);
});

test('clear removes a private workspace partition',async()=>{
  const {options,run}=setup();
  await run();
  assert.equal(options.cache.clear(options.authority.owner),true);
  assert.equal((await run()).cacheHits,0);
});

test('clearing a workspace during a compile prevents a late cache write',async()=>{
  const {options,run}=setup();
  const inFlight=run();
  options.cache.clear(options.authority.owner);
  await inFlight;
  assert.equal(options.cache.totalEntries(),0);
  assert.equal((await run()).cacheHits,0);
});
