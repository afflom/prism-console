// Offline comparison of the emitted controllers under the second origin.
// All network traffic stays in the test page. The identities are synthetic.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {combinedModel} from '../bootstrap/combined-model.mjs';

const {origin}=combinedModel('tests/combined-review-origin.json','ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04');
const owner=process.argv.length===3&&process.argv[2]==='--reader-owner';
const reset=owner||process.argv.length===3&&process.argv[2]==='--reader-reset';
assert.ok(reset||process.argv.length===2);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 for(const [file,pin,protectedSession] of [
  ['combined-review','a05a62a710f8338e9d42bd22c498307e9e6d6ddd1ec62e81c4b3211cd1ebd782',false],
  ['session-review','ce175d47cd622ae26c44186b2ddee417a03706d4f7da9b597cffdbc85390e62a',true],
  ...reset?[['reset-review','4fb5dfd8e12b6176b3192b6d5f17fd741f22acf5b4bac029584b30a71ef5dc71',true]]:[],
  ...owner?[['owner-review','5cfacf62e63b419fbaa9e1bc5405b2d3ab6b7c1470e6fa4efc3c6106da813262',true]]:[]
 ]){
  const bytes=readFileSync('build/publisher-'+file+'.json');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),pin);
  const {assets}=JSON.parse(bytes);
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   const path=url.pathname==='/'?'/index.html':url.pathname;
   const asset=assets[path];
   if(!asset)return route.fulfill({json:{data:{}}});
   const body=path==='/manager-app.js'?asset.bodyText+'\nglobalThis.ownerChange='+ownerChange.toString()+';globalThis.duringKey='+duringKey.toString()+';globalThis.delayed='+delayed.toString()+';':
    asset.bodyText??Buffer.from(asset.bodyBase64,'base64');
   return route.fulfill({body,contentType:asset.contentType});
  });
  await page.goto(origin+'/#home');
  await page.waitForFunction(()=>typeof globalThis.delayed==='function');
  for(const mode of ['unchanged','subject','credential','return','relock']){
   for(const fail of [false,true]){
    const result=await page.evaluate(args=>globalThis.delayed(...args),[mode,fail]);
    const current=!protectedSession||mode==='unchanged';
    assert.deepEqual(result,[current,current&&!fail,current&&!fail],file+' '+mode+' fail='+fail);
   }
  }
  if(reset&&protectedSession){
   for(const mode of ['lock','switch','navigate','same']){
    const fixed=file!=='session-review';
    const result=await page.evaluate(mode=>globalThis.duringKey(mode),mode);
    assert.deepEqual(result,[!fixed||mode==='same',fixed&&['lock','switch'].includes(mode)],file+' '+mode);
   }
   console.log(file,'four pending key checks');
  }
  if(owner&&['reset-review','owner-review'].includes(file)){
   const corrected=file==='owner-review';
   for(const mode of ['startup','unauthorized','enroll','certificate','tab']){
    await page.reload();
    await page.waitForFunction(()=>globalThis.ownerChange);
    const result=await page.evaluate(mode=>globalThis.ownerChange(mode),mode);
    assert.deepEqual(result,['certificate','tab'].includes(mode)?corrected:[corrected,corrected],file+' '+mode);
   }
   console.log(file,'five changes without drawer refresh');
  }
  assert.deepEqual(errors,[]);
  console.log(file,'ten delayed replies checked');
  await page.close();
 }
}finally{await browser.close()}

async function delayed(mode,fail){
 const owner='uor://example',uri=owner+'/'+mode+'/'+Number(fail);
 const latch=Promise.withResolvers(),started=Promise.withResolvers();
 const select=subject=>{state.issuance={certificate:{subject}};drawerRequest.enter()};
 state.sessionLocked=false;
 state.custodyUnissued=false;
 state.custody={publicKeyRaw:owner,keyPair:{privateKey:true}};
 select(owner);
 deriveDraftKey=async()=>null;
 gql=async(_,args)=>{
  if(args?.u!==uri)return {};
  started.resolve();
  return latch.promise;
 };
 const work=openBrowserUri(uri,true,null,false);
 await Promise.race([started.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('No reader request')),5000))]);
 if(mode==='subject'||mode==='return')select(owner+'/agents/second');
 if(mode==='return')select(owner);
 if(mode==='credential')state.custody={publicKeyRaw:'other',keyPair:{privateKey:true}};
 if(mode==='relock'){
  state.sessionLocked=true;
  drawerRequest.enter();
  state.sessionLocked=false;
  drawerRequest.enter();
 }
 if(fail)latch.reject(Error('rejected '+uri));
 else latch.resolve({resolveResource:{uri,summary:'reply '+uri}});
 await work;
 const page=state.browser;
 return [page.doc?.uri===uri,page.history.includes(uri),el(browse.browser.stage).innerText.includes('reply '+uri)];
}

// Hold credential derivation until navigation or account state has changed.
async function duringKey(mode){
 const owner='uor://example',uri=owner+'/pending',prior=owner+'/prior';
 state.sessionLocked=false;
 state.custodyUnissued=false;
 state.custody={publicKeyRaw:owner,keyPair:{privateKey:true}};
 state.issuance={certificate:{subject:owner}};
 drawerRequest.enter();
 const page=state.browser,ids=browse.browser;
 const pending=Promise.withResolvers(),started=Promise.withResolvers();
 let sent=false;
 deriveDraftKey=()=>{started.resolve();return pending.promise};
 gql=async(_,args)=>{
  if(args?.u===uri)sent=true;
  return {resolveResource:{uri:args.u,summary:'synthetic'}};
 };
 await openBrowserUri(prior,true,{uri:prior,summary:'previous page'},false);
 const work=openBrowserUri(uri,true,null,false);
 await Promise.race([started.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('No key request')),5000))]);
 const loading=el(ids.stage).textContent;
 if(mode==='navigate')await openBrowserUri('uor://new',true,{uri:'uor://new'},false);
 else{
  if(mode==='lock')state.sessionLocked=true;
  if(mode==='switch')state.issuance={certificate:{subject:owner+'/agents/new'}};
  if(mode==='same')state.custody={...state.custody};
  drawerRequest.enter();
 }
 pending.resolve('synthetic');
 await work;
 return [sent,!page.doc&&!page.uri&&!page.history.length&&page.cursor===-1&&
  !el(ids.url).value&&!el(ids.proof).textContent&&!el(ids.pill).textContent&&
  !!el(ids.stage).textContent&&el(ids.stage).textContent!==loading];
}
async function ownerChange(mode){
 const page=state.browser,ids=browse.browser,owner='uor://example',uri=owner+'/pending',prior=owner+'/prior';
 state.sessionLocked=false;
 state.custodyUnissued=false;
 state.custody=mode==='startup'?null:{publicKeyRaw:owner,keyPair:{privateKey:true}};
 state.issuance=['startup','enroll','certificate'].includes(mode)?null:{certificate:{subject:owner}};
 drawerRequest.enter();
 deriveDraftKey=async()=>null;
 const latch=Promise.withResolvers(),started=Promise.withResolvers();
 gql=async(_,args)=>{
  if(args?.u!==uri)return {};
  started.resolve();
  return latch.promise;
 };
 const stage=el(ids.stage);
 await openBrowserUri(prior,true,{uri:prior,summary:'old page marker'},false);
 if(mode==='certificate'){
  state.issuance={certificate:{subject:owner}};
  drawerRequest.enter();
  return page.doc?.uri===prior&&page.history.includes(prior);
 }
 const work=openBrowserUri(uri,true,null,false);
 await Promise.race([started.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('No pending read')),5000))]);
 const loading=stage.textContent;
 if(mode==='tab'){
  page.tab=config.display.reader.tabs.source;
  renderBrowserSurface();
  const retained=stage.textContent.includes('old page marker');
  latch.resolve({resolveResource:{uri,summary:'fresh page'}});
  await work;
  return !retained&&page.doc?.uri===uri;
 }
 if(mode==='startup')state.custody={publicKeyRaw:owner,keyPair:{privateKey:true}};
 if(mode==='enroll')state.issuance={certificate:{subject:owner}};
 if(mode==='unauthorized')state.custodyUnissued=true;
 if(mode==='unauthorized')latch.reject(Error('Unauthorized'));
 else latch.resolve({resolveResource:{uri,summary:'stale'}});
 await work;
 const cleared=!page.doc&&!page.uri&&!page.history.length&&page.cursor===-1&&
  !el(ids.url).value&&!!stage.textContent&&stage.textContent!==loading;
 await openBrowserUri(prior,true,{uri:prior,summary:'new page'},false);
 drawerRequest.enter();
 return [cleared,page.doc?.uri===prior&&page.history.includes(prior)];
}
