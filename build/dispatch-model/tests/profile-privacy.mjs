import assert from 'node:assert/strict';
import {createHash,randomUUID,createPublicKey,verify} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
const raw=readFileSync('build/profile-privacy.json'),doc=JSON.parse(raw);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const origin='https://prism.uor.foundation';
const cold=async()=>({...decoded,publisherDirectory:fixtureDirectory(),compiled:await host.compileKernel(decoded.wasmBytes)});
let kernel=await cold();
const request=(path,init)=>host.runKernelRequest(kernel,null,new Request(origin+path,init),new URL(origin+path));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const errors=[],matrix=[],discovery={};
let signatures=0;
const secret='bio-'+randomUUID(),contact='uor://private-'+randomUUID(),publicText='visible-'+randomUUID();
const noPrivate=text=>{
  for(const value of [secret,contact])assert.ok(!text.includes(value),'Private value escaped');
};
async function session(enroll){
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(12000);
  const actor={page,by:id=>page.locator('#'+id)};
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
    const r=route.request(),u=new URL(r.url());
    if(u.origin!==origin)return route.abort();
    if(u.pathname==='/mcp'||u.pathname==='/graphql'){
      const req=r.postDataJSON();
      const args=req.params?.arguments;
      if(actor.fail&&args?.query?.includes('updateUserAccount(')){
        actor.fail=false;
        return route.fulfill({status:503,body:'{}',contentType:'application/json'});
      }
      const reply=await request(u.pathname,{method:r.method(),headers:r.headers(),body:r.postData()});
      const text=await reply.text();
      const data=JSON.parse(text).result?.structuredContent?.data;
      if(data?.userAccount?.account&&r.headers().authorization)actor.auth=r.headers().authorization;
      if(data?.registerUserAccount?.enrolled)actor.subject=data.registerUserAccount.subject;
      if(data?.prepareAccountUpdateStatement)actor.prepared=data.prepareAccountUpdateStatement;
      if(data?.updateUserAccount?.updated){
        const d=args.variables.d;
        assert.equal(d.payloadBase64,actor.prepared.payloadBase64);
        const key=createPublicKey({format:'jwk',key:{crv:'Ed25519',kty:'OKP',x:d.publicKeyRaw}});
        assert.ok(verify(null,Buffer.from(actor.prepared.paeBase64,'base64'),key,Buffer.from(d.signatureBase64,'base64')));
        signatures++;
        actor.updated=(actor.updated??0)+1;
      }
      return route.fulfill({status:reply.status,contentType:'application/json',body:text});
    }
    const asset=decoded.assets.get(u.pathname==='/'?'/index.html':u.pathname);
    if(!asset)return route.fulfill({status:404,body:'{}'});
    return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
  });
  await page.goto(origin+'/#home');
  if(enroll){
    const {by}=actor;
    const handle='test-'+randomUUID().slice(0,8);
    await by('home-start-onboarding-btn').click();
    await by('onb-handle-input').fill(handle);
    await by('onb-check-handle-btn').click();
    await page.waitForFunction(()=>document.getElementById('onb-handle-status').textContent.includes('is available'));
    await by('onb-create-account-btn').press('Enter');
    await page.locator('#onb-tab-2[aria-selected=true]').waitFor();
    assert.equal(actor.subject,'uor://'+handle);
    await page.reload();
    for(let i=0;!actor.auth&&i<100;i++)await page.waitForTimeout(100);
    assert.ok(actor.auth);
  }
  return actor;
}
async function read(actor,uri,viaBrowser,direct=false){
  const query='query($u:String!){resolveResource(uri:$u)}';
  const init={method:'POST',headers:{'content-type':'application/json',...(actor.auth?{authorization:actor.auth}:{})},
    body:JSON.stringify({jsonrpc:'2.0',id:31,method:'tools/call',params:direct?{name:'resolve_resource',arguments:{uri}}:{name:'execute_graphql',arguments:{query,variables:{u:uri}}}})};
  const text=viaBrowser?await actor.page.evaluate(async init=>(await fetch('/mcp',init)).text(),init):
    await (await request('/mcp',init)).text();
  noPrivate(text);
  const rpc=JSON.parse(text);
  if(rpc.error)assert.equal(rpc.error.code,-32003);
  return direct?rpc.result?.structuredContent:rpc.result?.structuredContent?.data?.resolveResource;
}
try{
  const owner=await session(true),member=await session(true),guest=await session(false);
  assert.notEqual(owner.subject,member.subject);
  const {page,by}=owner,uri=owner.subject+'/profile';
  const compare=async visibility=>{
    for(const [reader,actor] of Object.entries({owner,member,guest})){
      const projection=await read(actor,uri,false);
      assert.deepEqual(await read(actor,uri,true),projection);
      const tool=await read(actor,uri,false,true);

      assert.deepEqual(tool,projection);
      if(reader==='owner')assert.ok(projection?.sealed&&projection.publicKeyRaw);
      else if(visibility!=='everyone')assert.ok(!projection);
      else for(const k of ['contacts','organizations','publicKeyRaw','onboardingProgress','sealed'])assert.ok(!Object.hasOwn(projection,k),k);
      if(visibility==='everyone')assert.equal(projection.bio,publicText);
      const back=actor.page.url();
      await actor.page.goto(origin+'/#home');
      await actor.by('home-address-input').fill(uri);
      await actor.by('home-address-submit').click();
      const hero=actor.page.locator('#browser-stage .reader-hero');
      await hero.waitFor();
      const rendered=await hero.innerText();
      noPrivate(rendered);
      const kind=await hero.locator('.pill').first().textContent();
      console.log(reader,visibility,kind);
      assert.equal(rendered.includes(publicText),visibility==='everyone');
      assert.equal(kind,projection?.kind??'ResolutionError');
      await actor.page.goto(back);
      matrix.push({visibility,reader,kind,fields:Object.keys(projection??{}).sort()});
    }
  };
  await page.goto(origin+'/#profile');
  await by('prof-contact-input').fill(contact);
  await by('prof-contact-btn').click();
  await by('prof-contact-list').getByText(contact).waitFor();
  await page.goto(origin+'/#onboarding');
  await by('onb-tab-2').click();
  await by('onb-bio-input').fill(publicText);
  await by('onb-visibility-select').selectOption('everyone');
  await by('onb-save-profile-btn').click();
  await page.waitForFunction(()=>/published/i.test(document.getElementById('onb-profile-status').textContent));
  await compare('everyone');
  await by('onb-tab-2').click();
  await by('onb-bio-input').fill(secret);
  await by('onb-visibility-select').selectOption('private');
  await by('onb-save-profile-btn').click();
  await page.locator('#onb-tab-3[aria-selected=true]').waitFor();
  assert.equal(owner.updated,2);
  const recover=async()=>{
    await page.evaluate(()=>{localStorage.clear();sessionStorage.clear()});
    kernel=await cold();
    await page.goto(origin+'/#profile');await page.reload();
    await page.waitForFunction(bio=>document.getElementById('prof-bio-input').value===bio,secret);
    await by('prof-contact-list').getByText(contact).waitFor();
    assert.equal(await by('prof-visibility-select').inputValue(),'private');
  };
  await recover();
  await compare('private');
  const posts=capturedPosts.length;
  owner.fail=true;
  await by('prof-bio-input').fill('Uncommitted');
  await by('prof-save-btn').click();
  await page.waitForFunction(bio=>document.getElementById('prof-bio-input').value===bio,secret);
  assert.equal(owner.fail,false);assert.equal(capturedPosts.length,posts);
  await recover();
  for(const item of capturedPosts){
    const encoded=Buffer.from(item.spec.content.envelope.payload,'base64').toString();
    noPrivate(Buffer.from(encoded,'base64').toString());
  }
  for(const path of ['/mcp-snapshot.json','/mcp-manifest.json','/proposals.json','/.well-known/oauth-authorization-server']){
    const res=await request(path,{method:'GET'});
    const text=await res.text();noPrivate(text);
    assert.ok(!text.includes(publicText));
    assert.equal(res.status,path==='/proposals.json'?401:200);
    discovery[path]=res.status;
  }
  assert.deepEqual(errors,[]);assert.equal(signatures,2);
  writeFileSync('build/profile-privacy-report.json',JSON.stringify({journey:'J-31',sha256:createHash('sha256').update(raw).digest('hex'),
    engine:browser.version(),signatures,discovery,matrix,updates:owner.updated,restores:2,failedWritePreserved:true},null,2)+'\n');
}finally{await browser.close()}
