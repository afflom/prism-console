import {authorityRequests} from './authority-requests.mjs';
import {successor,clockScopes,callScopes,selectionScopes,combinedScopes,reviewScopes,shortScopes,scoped,scopePath,scopePin,reportScope} from './scope-image.mjs';
const expanded=process.argv.includes('--expanded');
const integrated=scoped||expanded||process.argv.includes('--runtime-integration');
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
import {previewPolicy} from './browser-draft.mjs';
import edits from '../models/compiler-service.json' with {type:'json'};

const seed=readFileSync(scoped?scopePath:expanded?'build/runtime-expanded.json':integrated?'build/runtime-integration.json':'build/handoff-files-seed.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(seed),scoped?scopePin:expanded?'89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236':integrated?'5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b':'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const base=JSON.parse(seed);
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  const errors=[],history=[];
  const authority=successor?authorityRequests(JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText)):{};
  const direct=process.argv.includes('--direct');
  if(direct)assert.ok(scoped);
  const bindings=direct||process.argv.includes('--bindings');
  let candidate,graphReply;
  const sent=[],models=new Map();
  function requestDigest(){
    if(shortScopes){
      // Compare the entire edit request sequence to the previous image.
      // Only substitute its expected source for this offline comparison.
      const expectedSource=combinedScopes?'blake3:a7d8444cf39bc5b889dff0509b7b6dcaede718c0f3747f41eb89bedcf67b7e54':'blake3:8db14c4013abce46798e32e23b9e341f9c59354bee946aea23313544787d3e79';
      const previous=JSON.parse(readFileSync('../../docs/evidence/'+(combinedScopes?'lexical-':'scopes-')+(direct?'fields':'bindings')+'.json'));
      const additions=successor?['setReleaseRefresh','setStudioOperation','setStreamKeepalive','setWriteAttempts','setAccountSelectionPolicy','setAccountGuestLabel',...Object.keys(authority)]:clockScopes?['setReleaseRefresh','setStudioOperation','setStreamKeepalive']:selectionScopes?['setReleaseRefresh','setStudioOperation']:combinedScopes?['setStudioOperation']:['setReviewPartLimit','setStudioPaths'];
      const retained=reviewScopes&&direct?sent.filter(ctx=>!additions.includes(ctx.edits[0].control)):sent;
      if(reviewScopes&&direct)assert.equal(sent.length-retained.length,additions.length);
      assert.equal(sha(JSON.stringify(retained.map(ctx=>({...ctx,expectedSource})))),previous.requestsSha256);
    }
    return sha(JSON.stringify(sent));
  }
  if(bindings)assert.ok(integrated);
  page.setDefaultTimeout(120000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const r=route.request(),url=new URL(r.url());
    if(url.origin!=='https://prism.uor.foundation')return route.abort();
    if(url.pathname==='/mcp'){
      const rpc=bindings?r.postDataJSON():null;
      const context=bindings&&rpc.params?.name==='prism_compile'&&rpc.params.arguments.action==='rebuild_workspace'&&rpc.params.arguments.context;
      if(context?.view==='edit'){
        sent.push(context);
        return route.fulfill({json:{jsonrpc:'2.0',id:rpc.id,result:{isError:true,structuredContent:{code:'BINDING_CAPTURED'}}}});
      }
      if(context?.view==='graph'&&graphReply)return route.fulfill({json:{...graphReply,id:rpc.id}});
      // Reuse identical read-only model requests within this clean page.
      const key=direct&&context?.view==='model'?JSON.stringify(context):null;
      if(key&&models.has(key))return route.fulfill({json:{...models.get(key),id:rpc.id}});
      const request=new Request(url,{method:r.method(),body:r.postData()??undefined,headers:r.headers()});
      const response=await host.runKernelRequest(kernel,null,request,url);
      const body=await response.text();
      if(context?.view==='graph')graphReply=JSON.parse(body);
      if(key&&response.status===200)models.set(key,JSON.parse(body));
      const result=JSON.parse(body).result?.structuredContent;
      if(result?.bundle&&result.generated){
        assert.equal(result.releaseReady,false);
        candidate=Buffer.from(JSON.stringify(result.bundle));
      }
      return route.fulfill({status:response.status,contentType:'application/json',body});
    }
    const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!asset)return route.fulfill({status:404,body:'{}'});
    return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
  });
  const {open,go}=await previewPolicy(page,kernel,true);
  const field=id=>page.locator('#workspace-'+id);
  const output=async()=>JSON.parse(await page.locator('#comp-output').textContent());
  if(direct){
    const {fields}=JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText).graph.authoring;
    const controls=Object.entries(fields).filter(([,spec])=>spec.edit);
    const attempts=[];
    for(const [control,spec] of controls){
      console.log(control);
      await field('target').selectOption(control);
      const value=({...authority,setStreamKeepalive:20000,setReleaseRefresh:120,setStudioOperation:'record_otel_signal',setReviewPartLimit:30000,setStudioPaths:'full',setDraftFrameLimit:65536,setAccountReads:3,setPartBytes:4096,setSurfaceFormat:'image/svg+xml',
        setRoute:'#testnet'})[spec.edit.op]??(spec.type==='integer'?2:'Observation');
      await field('value').fill(String(value));
      await field('preview').click();
      await page.waitForFunction(()=>document.getElementById('workspace-status').textContent.includes('BINDING_CAPTURED'));
      assert.equal(sent.length,history.length+1);
      const ctx=sent.at(-1);
      const edit={op:'submitForm',control,value:{text:String(value),selected:[],path:[],state:''}};
      assert.equal(ctx.expectedSource,base.manifest.sourceBlake3);
      assert.deepEqual(ctx.edits,[edit]);
      history.push(control);
      attempts.push(edit);
    }
    assert.deepEqual(errors,[]);
    writeFileSync('build/'+reportScope+'-fields.json',JSON.stringify({browser:browser.version(),bundleSha256:sha(seed),
      controls:history,edits:attempts,requestsSha256:requestDigest(),
      scope:'Chromium direct edit requests intercepted before compilation'},null,2)+'\n');
  }else if(bindings){
    // Exercise the actual DOM and request builder. Stop at the edit boundary.
    const declarations=JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText).graph.authoring.forms;
    const checkControls=rows=>assert.deepEqual(rows.map(ctx=>ctx.edits[0].control),Object.keys(declarations));
    for(const [control,spec] of Object.entries(declarations)){
      console.log(control);
      await field('target').selectOption(control);
      const preset=await field('target').locator('option:checked').getAttribute('data-edit');
      assert.deepEqual(preset?JSON.parse(preset):undefined,spec.preset,control);
      let selected=[],state='';
      if(spec.type==='record'){
        await field('field').locator('option').first().waitFor({state:'attached'});
        selected=await field('field').selectOption({index:0});
        state=await field('next-state').inputValue();
        assert.ok(selected[0]&&state);
      }
      const text=spec.preset?'':spec.type==='integer'?'1':'Probe';
      if(text)await field('value').fill(text);
      else assert.ok(await field('value').isHidden());
      await field('preview').click();
      await page.waitForFunction(()=>document.getElementById('workspace-status').textContent.includes('BINDING_CAPTURED'));
      assert.equal(sent.length,history.length+1);
      const ctx=sent.at(-1);
      assert.equal(ctx.expectedSource,base.manifest.sourceBlake3);
      assert.deepEqual(ctx.edits,[{op:'submitForm',control,value:{text,selected,path:[],state}}]);
      history.push(control);
    }
    assert.deepEqual(errors,[]);
    checkControls(sent);
    assert.throws(()=>checkControls(sent.filter(ctx=>ctx.edits[0].control!=='factorRecord')),assert.AssertionError);
    writeFileSync(scoped?'build/'+reportScope+'-bindings.json':expanded?'build/expanded-bindings.json':'build/runtime-bindings.json',JSON.stringify({browser:browser.version(),bundleSha256:sha(seed),controls:history,
      requestsSha256:requestDigest(),scope:'Chromium submitForm requests intercepted before compilation'},null,2)+'\n');
  }else{
    const forms=[
      ['defineCase/defineOperator/add','Arithmetic/Combine'],
      ['case/Arithmetic/Combine','Combine'],
      ['interface/preview_revision','RevisionSize',['draft.edits','draft.bytes']],
      ['derive/Combine/custom.RevisionSize','RevisionCost','draft.edits','draft.bytes'],
      ['require/minimum/custom.RevisionSize','NonemptyRevision','RevisionCost','number.one']
    ];
    for(const [control,text,first,second] of forms){
      console.log('Authoring',control);
      await field('target').selectOption(control);
      if(first)await field('field').selectOption(first);
      if(second)await field('next-state').selectOption(second);
      await field('value').fill(text);
      await go('preview',/^Previewed/);
      const preview=await output();
      assert.deepEqual(preview.operations,edits.slice(0,history.length+1));
      const hash=sha(candidate);
      await go('save',/^Saved private/);
      const reference=await field('draft').inputValue();
      candidate=null;
      await open();
      await field('draft').fill(reference);
      await go('restore',/^Restored/);
      assert.deepEqual(await output(),preview);
      assert.equal(sha(candidate),hash);
      history.push({control,hash});
    }
    assert.deepEqual(errors,[]);
    writeFileSync(expanded?'build/expanded-compiler-browser.json':integrated?'build/integrated-compiler-browser.json':'build/compiler-service-browser.json',JSON.stringify({browser:browser.version(),history},null,2)+'\n');
  }
}finally{await browser.close()}
