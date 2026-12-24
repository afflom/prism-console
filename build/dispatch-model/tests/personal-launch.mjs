import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {loadHost,fixtureDirectory} from './runtime.mjs';
import './fixtures.mjs';
import {combinedEnrollmentImage,enrollmentImage,cutoverImage,stageTransitionImage,stagePlanImage} from '../verifier/signing-journey.mjs';
const cutover=process.argv[2]==='--cutover';
const combined=process.argv[2]==='--combined-enrollment';
const enrollment=combined||process.argv[2]==='--enrollment';
const input=combined?'combined-enrollment':'enrollment';
const transition=enrollment||process.argv[2]==='--stage-transition';
const plan=cutover||transition||process.argv[2]==='--stage-plan';
assert.equal(process.argv.length,plan?3:2);
const raw=fs.readFileSync(enrollment?'build/'+input+'.json':cutover?'build/cutover.json':transition?'build/stage-transition.json':plan?'build/stage-plan.json':'build/personal-launch.json'),doc=JSON.parse(raw);
if(plan)assert.equal(createHash('sha256').update(raw).digest('hex'),combined?combinedEnrollmentImage:enrollment?enrollmentImage:cutover?cutoverImage:transition?stageTransitionImage:stagePlanImage);
const origin='https://prism.uor.foundation';
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const parsed=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const kernel={...parsed,compiled:await host.compileKernel(parsed.wasmBytes),publisherDirectory:fixtureDirectory()};
const probe={fetch:(url,init)=>host.runKernelRequest(kernel,null,new Request(url,init),new URL(url))};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const errors=[],transcript=[];
let runs=0,fault,compiled;
async function workspace(){
 const result=await probe.fetch(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:91,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ workspace { version revision } }'}}})});
 return (await result.json()).result.structuredContent.data.workspace;
}
const handle='prism-'+randomUUID().slice(0,8),subject='uor://'+handle;
let auth,account,draftKey,prepared,published,rendered,executed,receipt;
async function session(name){
 const context=await browser.newContext(),page=await context.newPage();
 page.setDefaultTimeout(16000);
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin!==origin||u.pathname==='/sw.js')return route.abort();
  const dynamic=(doc.manifest.previewParam&&u.searchParams.has(doc.manifest.previewParam))||r.method()!=='GET'||doc.manifest.dynamicPaths.includes(u.pathname)||doc.manifest.dynamicPrefixes.some(p=>u.pathname.startsWith(p));
  if(u.pathname!=='/mcp'&&u.pathname!=='/graphql'&&dynamic){
    const res=await probe.fetch(u,{method:r.method(),headers:r.headers(),body:r.postData()??undefined});
    return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
  }
  if(u.pathname==='/mcp'||u.pathname==='/graphql'){
    if(r.headers()['x-uor-draft-key'])draftKey=r.headers()['x-uor-draft-key'];
    const body=r.postDataJSON();
    const res=await probe.fetch(u,{method:r.method(),headers:r.headers(),body:r.postData()});
    const text=await res.text();
    const a=JSON.parse(text),data=a.result?.structuredContent?.data;
    if(data?.prepareNamespaceCommitStatement)prepared=data.prepareNamespaceCommitStatement;
    if(data?.publishNamespaceCommit)published=data.publishNamespaceCommit;
    if(data?.compilePrismWasm){
      compiled=data.compilePrismWasm;
      if(fault==='module'){
        compiled.wasmBase64=compiled.bodyBase64=compiled.wasmBase64.slice(0,-8)+'AQIDBAUG';
        fault=null;
      }
    }
    if(data?.verifyEmissionReceipt)receipt=data.verifyEmissionReceipt;
    if(body.params?.name==='prism_render_media'){
      rendered=a.result.structuredContent;
      if(fault==='body')rendered.bodyText+='changed';
      if(fault==='target')rendered.emissionReceipt.target=subject+'/prisms/elsewhere';
      if(fault==='model')rendered.emissionReceipt.sourceModelKappa='blake3:'+'0'.repeat(64);
      if(fault==='type')rendered.contentType='text/plain';
      if(['body','target','model','type'].includes(fault))fault=null;
    }
    if(body.params?.name==='prism_run_app')runs++;
    if(body.params?.name==='prism_run_app')executed=a.result?.structuredContent;
    if(plan&&body.params?.name==='prism_run_app'&&fault==='refused'){
      a.result={isError:true,structuredContent:{code:'REFUSED'}};
      fault=null;
    }
    transcript.push([body.params?.arguments?.query||body.params?.name||body.method,res.status,Object.keys(data||{})]);
    if(name==='owner'&&data?.registerUserAccount)account=data.registerUserAccount;
    if(name==='owner'&&r.headers().authorization&&data?.userAccount?.account?.subject===subject)auth=r.headers().authorization;
    return route.fulfill({status:res.status,contentType:'application/json',body:JSON.stringify(a)});
  }
  const a=doc.assets[u.pathname==='/'?'/index.html':u.pathname];
  return a?route.fulfill({contentType:a.contentType,body:a.bodyText??Buffer.from(a.bodyBase64,'base64')}):route.fulfill({status:404,body:'{}'});
 });
 await page.goto(origin+'/#home');
 return page;
}
const hdModel = {
  prism: "hyperdimensional-observation",
  title: "Hyperdimensional Observation",
  uri: subject+'/prisms/hyperdimensional-observation',
  operator: subject+'/prisms/hyperdimensional-observation/operator',
  version: "0.2.0",
  visibility: "private",
  facets: {
    humanStakeholder: { goal: "Observe high-dimensional concept spaces" },
    machineStakeholder: { goal: "Deterministic portable WASM state machine" },
    concerns: [{ id: "hdc-fidelity", title: "Maintain superposition fidelity" }],
    threats: [{ id: "cross-ns", control: "Private E2EE namespace isolation" }],
    opl: { objects: ["Vector"], processes: ["Bind"], links: [{ from: "Bind", to: "Vector", label: "produces" }] },
    uml: { initialState: "Unbound", states: ["Unbound", "Bound"], transitions: [...(transition?[{ from: "Bound", to: "Unbound", event: "release" }]:[]),{ from: "Unbound", to: "Bound", event: "bind" }] },
    authorization: { policy: "Private owner custody + E2EE draft key" },
    aesthetics: { tokenSet: "w3c.dtcg-1.0", lightCanvas: "oklch(0.972 0.007 84)", darkCanvas: "oklch(0.135 0.010 258)" },
    desiredState: { version: "0.2.0", inSpec: true },
    health: { invariant: "orphans == 0" },
    api: { transport: "https://prism.uor.foundation/mcp", uri: subject+'/prisms/hyperdimensional-observation' },
    standardsProfile: { implementationLevel: "full", conformanceStatus: "verified", catalogArtifact: "/artifacts/standards-catalog.json", standards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"], referencedStandards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"] },
  },
};
try{
 const before=await workspace();
 const page=await session('owner');
 const by=id=>page.locator('#'+id);
 await by('home-start-onboarding-btn').click();
 await by('onb-handle-input').fill(handle);
 await by('onb-check-handle-btn').click();
 await page.waitForFunction(()=>document.querySelector('#onb-handle-status').textContent.includes('is available'));
 await by('onb-create-account-btn').press('Enter');
 await by('onb-tab-2').and(page.locator('[aria-selected=true]')).waitFor();
 assert.equal(account.subject,subject);
 assert.equal(account.onboardingProgress.completedSteps,1);
 await by("onb-bio-input").fill("Private personal workspace");
 await by("onb-visibility-select").selectOption("private");
 await by("onb-save-profile-btn").click();
 await page.waitForFunction(()=>/published/i.test(document.querySelector("#onb-profile-status").textContent));
 await page.reload();
 await page.waitForFunction(h=>document.querySelector('#noti-custody-text').textContent.includes(h),handle);
 for(let i=0;!auth&&i<30;i++)await page.waitForTimeout(150);
 assert.ok(auth,'No authenticated account readback after reload');
 await page.goto(origin+'/#scm');
 await by('scm-scope-personal-btn').click();
 await by('scm-personal-refresh-btn').click();
 for(let i=0;!draftKey&&i<30;i++)await page.waitForTimeout(100);
 assert.ok(draftKey);
 const res=await probe.fetch(origin+'/mcp',{method:'POST',headers:{authorization:auth,'x-uor-draft-key':draftKey,'content-type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:33,method:'tools/call',params:{name:'prism_workspace_draft',arguments:{action:'put',draftId:'hd-v020',prismModel:hdModel,summary:'Personal Prism test'}}})});
 const sc=(await res.json()).result?.structuredContent;
 assert.equal(sc?.stored,true,sc?.code);
 assert.equal(sc.targetNamespace,subject);
 await by('scm-drafts-refresh-btn').click();
 const draft=by('scm-personal-drafts-list').locator('article').filter({hasText:'hd-v020'});
 await draft.waitFor();
 assert.equal(await draft.locator('select').inputValue(),'private');
 await draft.getByRole('button',{name:/Sign & Publish/}).click();
 await page.waitForFunction(()=>/Published|Publish failed/.test(document.querySelector('#scm-personal-status').textContent));
 assert.equal(prepared?.sealed,true);
 assert.equal(published?.published,true);
 assert.equal(published.uri,hdModel.uri);
 assert.equal(published.namespace,subject);assert.equal(published.sealed,true);
 assert.equal(published.visibility,'private');assert.equal(published.version,'0.2.0');
 assert.deepEqual(await workspace(),before);
 assert.ok(!transcript.some(([name])=>name.includes('submitGraphDelta')));
 await draft.waitFor({state:'detached'});
 await page.reload();await by('scm-scope-personal-btn').click();await by('scm-personal-refresh-btn').click();
 await by('scm-personal-prisms-list').locator('article').first().waitFor();
 await by('dock-drawer-toggle').click();
 const grid=by('drawer-personal-grid');
 await grid.getByRole('button',{name:'Pin',exact:true}).click();
 await by('drawer-close-btn').click();
 await by('dock-home-btn').click();
 assert.ok((await by('home-pinned-grid').textContent()).includes(hdModel.uri));
 const pinned=by('dock-pinned-slot').getByRole('button',{name:hdModel.prism});
 const stage=by('browser-stage'),frame=stage.locator('iframe');
 await page.evaluate(()=>sessionStorage.clear());await page.reload();
 await page.waitForFunction(h=>document.querySelector('#noti-custody-text').textContent.includes(h),handle);
 const routes={
   dock:()=>pinned.click(),
   home:()=>by('home-pinned-grid').getByRole('button',{name:'Open '+hdModel.prism}).click(),
   drawer:async()=>{
     await by('dock-drawer-toggle').click();
     await grid.getByRole('button',{name:'Open (Pinned)'}).click();
   },
   scm:async()=>{
     await page.goto(origin+'/#scm');
     await by('scm-scope-personal-btn').click();await by('scm-personal-refresh-btn').click();
     await by('scm-personal-prisms-list').getByRole('button',{name:'Open App'}).first().click();
   },
   reader:async()=>{
     await by('home-address-input').fill(hdModel.uri);
     await by('home-address-submit').click();
     await stage.getByRole('button',{name:'Open App'}).click();
   },
   appTab:async()=>{
     await by('home-address-input').fill(hdModel.uri);
     await by('home-address-submit').click();
     await stage.getByRole('button',{name:'Open App'}).waitFor();
     await by('browser-view-app').click();
   }
 };
 if(plan){
   const call=async(name,args)=>{
    const post=await probe.fetch(origin+'/mcp',{method:'POST',headers:{authorization:auth,'x-uor-draft-key':draftKey,'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args}})});
    const {result}=await post.json();
    assert.ok(result&&!result.isError);
    return result.structuredContent;
   };
   const {data}=await call('execute_graphql',{query:'query($u:String!){resolveResource(uri:$u)}',variables:{u:hdModel.uri}});
   assert.ok(data.resolveResource.prismModel);
   compiled=await call('prism_compile',{action:'compile_wasm',prismModel:data.resolveResource.prismModel});
   assert.equal(compiled.compiled,true);
   assert.equal(compiled.conforms,true);
 }
 const results=[];
 for(const [path,launch] of Object.entries(routes)){
   for(const test of plan?['refused','valid']:['body','target','model','type','module','valid']){
     console.log(path,test);
     await page.goto(origin+'/#home');
     if(plan){
       await page.reload();
       await page.waitForFunction(h=>document.querySelector('#noti-custody-text').textContent.includes(h),handle);
     }
     const prior=runs;
     fault=test;
     await launch();
     await page.waitForFunction(()=>document.querySelector('#browser-stage iframe')||
       document.querySelector('#browser-stage').innerText.includes('App Stage error:'));
     if(test!=='valid'){
       assert.equal(fault,null);
       assert.equal(await frame.count(),0);
       if(plan){
         assert.equal(runs,prior+1);
         assert.match(await stage.innerText(),/Application execution refused/);
         results.push({path,test,frames:0,executionRequests:1,refusalDisplayed:true});
         continue;
       }
       assert.equal(runs,prior);
       results.push({path,test,frames:0,executions:0});
       continue;
     }
     if(!await frame.count())throw Error((await stage.innerText()).slice(0,110));
     assert.equal(await frame.getAttribute('sandbox'),'');
     assert.equal(await frame.getAttribute('srcdoc'),rendered.bodyText);
     assert.equal(receipt.verified,true);
     assert.equal(receipt.computedContentBlake3,rendered.emissionReceipt.outputBlake3);
     assert.equal(rendered.modelKappa,published.modelKappa);
     assert.equal(executed.modelKappa,published.modelKappa);
     assert.equal(executed.uri,hdModel.uri);
     const wasm=Buffer.from(compiled.wasmBase64??compiled.bodyBase64,'base64');
     assert.equal(createHash('sha256').update(wasm).digest('hex'),executed.wasmSha256);
     assert.equal('blake3:'+host.blake3Hex(wasm),executed.emissionReceipt.outputBlake3);
     const initial=executed;
     if(plan&&path==='dock'){
       const initialFrame=await frame.getAttribute('srcdoc');
       for(const button of [/^bind$/i,/^reset/i]){
         const prior=await stage.innerText();
         const notices=await by('noti-feed').textContent();
         fault='refused';
         await stage.getByRole('button',{name:button}).click();
         await page.waitForFunction(text=>{
           const feed=document.querySelector('#noti-feed').textContent;
           return feed!==text&&feed.includes('Application execution refused');
         },notices);
         assert.equal(fault,null);
         assert.equal(await stage.innerText(),prior);
         assert.equal(await frame.getAttribute('srcdoc'),initialFrame);
       }
       console.log('Refused event and reset preserved stage and notified the owner');
     }
     if(transition){
       const prior=await stage.innerText(),previous=executed;
       const notices=await by('noti-feed').textContent();
       await stage.getByRole('button',{name:'release',exact:true}).click();
       await page.waitForFunction(text=>{
         const feed=document.querySelector('#noti-feed').textContent;
         return feed!==text&&feed.includes('release is unavailable in Unbound.');
       },notices,{timeout:5000});
       assert.notEqual(executed,previous);
       assert.equal(executed.status,'executed');
       assert.equal(executed.executionResult.nextState,-1);
       assert.equal(executed.executionResult.nextStateName,undefined);
       assert.equal(await stage.innerText(),prior);
       assert.equal(await frame.getAttribute('srcdoc'),rendered.bodyText);
     }
     await stage.getByRole('button',{name:'bind',exact:true}).click();
     await stage.getByText('State: Bound',{exact:true}).waitFor();
     assert.equal(executed.wasmSha256,initial.wasmSha256);
     assert.equal(executed.executionResult.nextStateName,'Bound');
     if(plan){
       await stage.getByRole('button',{name:/^reset/i}).click();
       await stage.getByText('State: Unbound',{exact:true}).waitFor();
       assert.equal(executed.wasmSha256,initial.wasmSha256);
     }
     if(transition){
       assert.equal(executed.executionResult.nextState,-1);
       console.log('Unavailable release preserved stage, bind succeeded and reset returned to zero');
     }
     results.push({path,test,...(transition?{unavailablePreserved:true}:{}),...(plan?{reset:true}:{}),frames:1,executionBytes:wasm.length,transition:'Unbound → Bound',
       receiptMatched:true,modelMatched:true,sandboxed:true});
   }
 }
 assert.deepEqual(errors,[]);
 fs.writeFileSync(enrollment?'build/'+input+'-launch-report.json':cutover?'build/cutover-launch-report.json':transition?'build/stage-transition-launch-report.json':plan?'build/stage-launch-report.json':'build/personal-launch-report.json',JSON.stringify({journey:'J-28',
   bundle:createHash('sha256').update(raw).digest('hex'),chromium:browser.version(),results},null,2)+'\n');
}finally{await browser.close()}
