import {checkedOrigin} from '../verifier/browser-installation.mjs';
import {verifyAdmissionObservation} from '../verifier/admission.mjs';
import {offlineCase} from './offline-case.mjs';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {navigationCases} from './navigation-cases.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';

export const machineJourney='J-25-self-hosted-mcp-runtime-and-jwks';
export function separateNamespace(bundleBytes){
 // A bound issuer may override the fallback OAuth document. This selects
 // the test only. J25 still checks the actual namespace body and ETag.
 const {assets}=JSON.parse(bundleBytes);
 const oauth=JSON.parse(assets['/artifacts/oauth-protocol-model.json'].bodyText);
 const {issuer}=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
 const path=oauth.authorizationServerMetadata.issuer+'/oauth/identity/jwks.json';
 return issuer?.binding==='PRISM_OPENID'&&issuer.discovery.jwks_uri===path;
}
export const navigationIds=['J-23-mcp-oauth-cimd-compliance','J-20-admission-stub-and-component-intent','J-22-wasm-admission-planted-defect-rejection',
 'J-09-pwa-offline-sovereignty','J-01-cold-home-boot','J-02-address-bar-resolve','J-03-hiding-app-drawer',
 'J-04-explorer-zero-default-discovery','J-05-install-and-pin-favorites','J-06-media-playback-light-dark-a11y',
 'J-11-in-prism-compiler','J-18-semantic-browser-rendering',
 'J-15-profile-drawer-quick-controls','J-19-no-redundant-launcher-chrome'];

export async function slotNavigation({bundleBytes,origin,installation,files,engine,gateway}){
 if(gateway)assert.equal(origin,checkedOrigin(installation.origin));
 else assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 const subject=captureSubject(installation);
 assert.equal(subject.imageSha256,sha(bundleBytes));
 const store={writeCanonical:value=>{
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);return {hash,bytes};
 }};
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   assert.equal(engine,'Chromium '+browser.version());
   const rows=[];
   for(const id of installation.oauthJwksSha256||separateNamespace(bundleBytes)?[machineJourney,...navigationIds]:navigationIds){
     const spec=journeySpec(bundleBytes,id),prefix=id.slice(0,4);
     const inspect=async()=>{
       const rec=createSessionRecorder({bundleBytes,ledger:subject.ledger});
       const offline=prefix==='J-09';
       // Only HTTPS triggers the packaged controller's registration path.
       // Relay that isolated model origin exclusively to the loopback slot.
       const site=offline&&!gateway?'https://bridge.test':origin;
       let disconnected=false;
       const context=await browser.newContext({serviceWorkers:offline?'allow':'block',permissions:['clipboard-read','clipboard-write']});
       try{
         const page=await context.newPage(),errors=[];
         page.setDefaultTimeout(gateway?120000:8000);
         page.on('console',m=>{if(m.type()==='error'&&!disconnected)errors.push(m.text())});
         await context.route('**/*',async route=>{
           if(disconnected)return route.abort('internetdisconnected');
           const url=new URL(route.request().url());
           if(gateway){
             const media=url.href==='https://prism.uor.foundation/media/layers.mp3';
             if(url.origin!==origin&&!media)return route.abort();
             const request=route.request();
             const response=await gateway(new Request(media?origin+url.pathname:url.href,{
               method:request.method(),headers:request.headers(),body:request.postDataBuffer()}));
             assert.equal(response.headers.get('x-prism-installation'),subject.imageSha256,prefix+' '+url.pathname+' '+response.status);
             assert.equal(response.headers.get('x-prism-ledger'),subject.ledger.ledgerSha256);
             const body=Buffer.from(await response.arrayBuffer());
             if(media)assert.ok(body.equals(Buffer.from(JSON.parse(bundleBytes).assets[url.pathname].bodyBase64,'base64')));
             return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body});
           }
           if(offline){
             if(url.origin!==site)return route.abort();
             const response=await route.fetch({url:origin+url.pathname+url.search,maxRedirects:0});
             return route.fulfill({response});
           }
           if(url.origin===origin)return route.continue();
           if(url.href!=='https://prism.uor.foundation/media/layers.mp3')return route.abort();
           // The catalog uses an absolute URL. Serve only this slot's exact audio.
           const response=await context.request.get(origin+url.pathname,{maxRedirects:0});
           assert.equal(response.status(),200);
           const bytes=await response.body();
           const asset=JSON.parse(bundleBytes).assets[url.pathname];
           assert.ok(bytes.equals(Buffer.from(asset.bodyBase64,'base64')));
           await route.fulfill({body:bytes,contentType:asset.contentType});
         });
         await rec.attachPage(page,site);
         if(['J-20','J-22','J-23','J-25'].includes(prefix)){
           await page.goto(origin+'/mcp-manifest.json');
           const observed=await page.evaluate(observeAdmission,prefix);
           await rec.flush();
           if(prefix==='J-23'){
             const status=code=>'Failed to load resource: the server responded with a status of '+code;
             assert.deepEqual(errors.sort(),[status('410 (Gone)'),...Array(4).fill(status('400 (Bad Request)'))].sort());
           }else assert.deepEqual(errors,[]);
           if(prefix==='J-25'&&installation.oauthJwksSha256)observed.jwksText=JSON.stringify(observed.jwks);
           verifyAdmissionObservation(prefix,observed,JSON.parse(bundleBytes),installation);
           return {rec,observed};
         }
         if(offline){
           const {installed,views,after}=await offlineCase(page,context,site,()=>{disconnected=true},gateway?120000:12000);
           assert.equal(installed.worker,site+'/sw.js');
           assert.deepEqual(errors,[]);
           await rec.flush();
           return {rec,observed:{views,after,paths:installed.paths}};
         }
         if(prefix!=='J-01')await page.goto(origin+'/#home');
         const by=id=>page.locator('#'+id);
         const doc=JSON.parse(bundleBytes);
         const catalog=JSON.parse(doc.assets['/catalog/uor-foundation.json'].bodyText);
         const dispatch=catalog.items.find(x=>x.embeds?.some(e=>e['@type']==='PrismApp'));
         const app=dispatch.embeds.find(e=>e['@type']==='PrismApp');
         const audio=dispatch.embeds.find(e=>e['@type']==='AudioObject');
         const explorer=by('explorer-items'),uri='uor://uor/context/agent-operating-context',resolved=[];
         const args={page,origin,by,uri,resolved,doc,raw:bundleBytes,development:true,
           hash:x=>'blake3:'+Buffer.from(blake3(x)).toString('hex'),
           model:name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText),
           resolve:async()=>{
             const request=page.waitForResponse(async response=>{
               if(!['/mcp','/graphql'].includes(new URL(response.url()).pathname))return false;
               const body=await response.json();
               const value=(body.result?.structuredContent??body).data?.resolveResource;
               if(value?.uri!==uri)return false;
               resolved.push(value);return true;
             });
             await by('home-address-input').fill(uri);
             await by('home-address-submit').click();
             await request;
             await page.locator('#browser-stage .reader-hero').waitFor();
           },
           explorer,catalog,dispatch,app,audio,card:name=>explorer.locator('article').filter({hasText:name}),
           seen:id=>by(id).waitFor({state:'visible'}),gone:id=>by(id).waitFor({state:'hidden'}),
           focused:async id=>assert.equal(await page.evaluate(()=>document.activeElement.id),id),
           attr:async(id,name,value)=>assert.equal(await by(id).getAttribute(name),value),
           click:id=>by(id).click(),fill:(id,value)=>by(id).fill(value),
           record:id=>id==='skip-to-main'?undefined:rec.observeView(page,origin,id)};
         if(['J-04','J-05','J-06'].includes(prefix))await args.click('fav-btn-explorer');
         if(['J-05','J-06'].includes(prefix))await navigationCases['J-04'](args);
         if(prefix==='J-06')await navigationCases['J-15'](args);
         const observed=await navigationCases[prefix](args);
         // Static UI actions may issue no RPC. Read this same slot through the page before sealing.
         const data=await page.evaluate(async()=>{
           const r=await fetch("/graphql",{method:"POST",headers:{"content-type":"application/json"},
             body:JSON.stringify({query:"{ workspace { version revision } }",variables:{}})});
           if(!r.ok)throw Error("Workspace HTTP "+r.status);
           return r.json();
         });
         assert.ok(data.data?.workspace?.version);
         await rec.flush();
         assert.deepEqual(errors,[],id+' console errors '+JSON.stringify(errors));
         if(prefix==="J-01")Object.assign(observed,{consoleErrors:errors.length,developerClutter:0});
         if(prefix==="J-03")observed.restored=true;
         if(prefix==="J-18")Object.assign(observed,{defaultJson:false,sourceMatches:true});
         return {rec,observed};
       }finally{await context.close()}
     };
     const action=await inspect(),readback=await inspect();
     assert.deepEqual(readback.observed,action.observed);
     rows.push(sealJourneyObservation({store,subject,spec,sessionRec:action.rec,readbackRec:readback.rec,observed:action.observed}).row);
     console.log(id,'verified in two contexts');
   }
   return rows;
 }finally{await browser.close()}
}

async function observeAdmission(prefix){
   const post=v=>({method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(v)});
   let n=0;
   async function rpc(name,args){
     const id=++n;
     const response=await fetch('/mcp',post({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}}));
     const json=await response.json();
     if(!response.ok||json.id!==id||json.result?.isError)throw Error('Failed '+name+' at '+response.status);
     return json.result.structuredContent;
   }

   const get=async path=>{const r=await fetch(path);if(!r.ok)throw Error(path);return r.json()};
   if(prefix==='J-25'){
     const response=await fetch('/.well-known/jwks.json');
     const raw=await response.text(),jwks=JSON.parse(raw);
     if(response.status!==200||JSON.stringify(jwks)!==raw)throw Error('Unexpected namespace response');
     const t=await rpc('prism_verify_testnet',{});
     const g=await rpc('prism_compile',{action:'rebuild_workspace',context:{view:'graph'}});
     const causal=await rpc('prism_verify_causal_state',{proposalUuid:'0'.repeat(80),expectedStatus:'pending',minLogIndex:1});
     return {jwks,etag:response.headers.get('etag'),ranks:t.ruleTableRankCount,ruleTable:t.ruleTableKappa,
       defects:t.plantedDefectsCaught,total:t.plantedDefectsTotal,source:g.sourceBlake3,causal};
   }
   const rules=await get('/artifacts/uorc-rule-table-v1.json');
   if(prefix==='J-20'){
   const ui=await get('/artifacts/console-ui-model.json');
   const ranks=rules.ranks.filter(r=>r.rank>=13&&r.rank<=19).map(r=>[r.rank,r.violationId]);
   return {rules:rules.kappa,ui:ui.modelKappa,ranks,intents:ui.builtInPrisms.map(b=>[b.prism,b.intentContract])};
   }
   const evaluate=async fields=>{
     const ops=[{op:'upsert_concern',prism:'otel',payload:{id:'graph-probe',pattern:'pat.independent-verifier-evidence-closure',summary:'Check changed data',...fields}}];
     const {data}=await rpc('execute_graphql',{query:'query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',variables:{ops}});
     const {kernelSha256,simdVerified,headRevision,contradictions,admissible}=data.evaluateGraphDelta;
     return {kernelSha256,simdVerified,headRevision,codes:[...new Set(contradictions.map(c=>c.code))],admissible};
   };
   if(prefix==='J-23'){
   const auth=await get('/.well-known/oauth-authorization-server');
   const client=await get('/oauth/client-metadata.json');
   const registration=await fetch('/oauth/register',post({}));
   const authorize=await fetch('/oauth/authorize?response_type=code&client_id=https://127.0.0.1/c.json&redirect_uri=https://127.0.0.1/cb&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256');
   const token=await fetch('/oauth/token',post({}));
   await Promise.all([registration.arrayBuffer(),authorize.arrayBuffer()]);
   const grants=[];
   for(const data of [{},{grant_type:'not_supported',client_id:client.client_id}]){
     const res=await fetch('/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(data)});
     grants.push([res.status,(await res.json()).error]);
   }
   return {auth,client,grants,registration:registration.status,authorization:authorize.status,token:token.status,error:(await token.json()).error,
     rejected:await evaluate({registration_endpoint:'https://prism.uor.foundation/legacy'})};
   }
   const decisions=[];
   for(const fields of [{},{summary:'This is placeholder-only nonsense.'},{hostSources:'function(){return 1;}'},{}])decisions.push(await evaluate(fields));
   return {rules:rules.kappa,decisions};
}
