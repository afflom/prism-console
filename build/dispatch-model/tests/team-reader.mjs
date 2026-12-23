// Offline comparison of the emitted controllers under the second origin.
// All network traffic stays in the test page. The identities are synthetic.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {combinedModel} from '../bootstrap/combined-model.mjs';

const {origin}=combinedModel('tests/combined-review-origin.json','ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 for(const [file,pin,protectedSession] of [
  ['combined-review','a05a62a710f8338e9d42bd22c498307e9e6d6ddd1ec62e81c4b3211cd1ebd782',false],
  ['session-review','ce175d47cd622ae26c44186b2ddee417a03706d4f7da9b597cffdbc85390e62a',true]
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
   const body=path==='/manager-app.js'?asset.bodyText+'\nglobalThis.delayed='+delayed.toString()+';':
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
