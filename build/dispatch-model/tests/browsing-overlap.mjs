import {readerOptions} from './reader-options.mjs';
const {image:selection}=readerOptions(['--reader-media','--reader-owner','--reader-actions','--reader-reset','--reader-session','--ordered-readback', '--stage-commit', '--drawer-order', '--browser-order', '--stage-ports', '--reader-flow', '--combined-ports', '--combined-flows']);
import {readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,readerSessionImage,combinedPortsImage,combinedFlowsImage,stagePortsImage,readerFlowImage,browserOrderImage,orderedRefreshImage,namespaceRefresh,stageImage} from '../verifier/signing-journey.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
// Compare emitted navigation and rendering in Chromium. Resolve the two
// GraphQL requests in controlled order, with no network or user keys.
// The original pair must reproduce the bug, and both successors must
// preserve the last submitted request across every completion order.
import {matchBrowsingHelpers} from '../verifier/browsing.mjs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const sha=x=>createHash('sha256').update(x).digest('hex');
const observations=[];
try{
const images=[
 ['latest-navigation','7e3d14de5b98caa6b5a0ef841c596f64a3b1b36d697355d25f33d44d6a2993b0'],
 ['latest-order','0f1db844525f7511227ec4126d2afcd63ac8ea41847ed6488da2811d78318b90'],
 ['issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536'],['browsing-order','aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4']];
const joined=selection==='--ordered-readback';
if(joined)images.push(['ordered-readback','c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67']);
const staged=selection==='--stage-commit';
if(staged)images.push(['namespace-refresh',namespaceRefresh],['stage-commit',stageImage]);
const drawer=selection==='--drawer-order';
if(drawer)images.push(['drawer-order',orderedRefreshImage]);
const combined=selection==='--browser-order';
if(combined)images.push(['browser-order',browserOrderImage]);
const ports=selection==='--stage-ports';
const reader=ports||selection==='--reader-flow';
if(selection==='--reader-media')images.push(['reader-media',readerMediaImage]);
if(selection==='--reader-owner')images.push(['reader-owner',readerOwnerImage]);
if(selection==='--reader-actions')images.push(['reader-actions',readerActionsImage]);
if(selection==='--reader-reset')images.push(['reader-reset',readerResetImage]);
if(selection==='--reader-session')images.push(['reader-session',readerSessionImage]);
if(selection==='--combined-ports')images.push(['combined-ports',combinedPortsImage]);
if(selection==='--combined-flows')images.push(['combined-flows',combinedFlowsImage]);
if(ports)images.push(['stage-ports',stagePortsImage]);
if(reader)images.push(['reader-flow',readerFlowImage]);
for(const [image,pin] of images){
 const bytes=readFileSync('build/'+image+'.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pin);
 const {assets}=JSON.parse(bytes),text=assets['/manager-app.js'].bodyText;
 const {browsing:browse,services}=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
 const driver=services['compiler.driverModule'];
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const {body}=tree;
 matchBrowsingHelpers(tree,text,browse,driver);
 const guarded=['reader-media','reader-owner'].includes(image)||image==='reader-actions'||image==='reader-reset'||image==='reader-session'||image==='combined-ports'||image==='combined-flows'||image==='stage-ports'||image==='reader-flow'||image.startsWith('latest-')||['ordered-readback','namespace-refresh','stage-commit','drawer-order','browser-order'].includes(image);
 if(guarded){
   const changed=text.replaceAll(/openBrowserUri.active!==\w+/g,'false');
   assert.notEqual(sha(changed),sha(text));
   assert.throws(()=>matchBrowsingHelpers(parse(changed,{ecmaVersion:'latest',sourceType:'module'}),changed,browse,driver),browse.collection?/Missing navigation guard/:/Changed browsing helper/);
 }
 const {display,openRoutes}=JSON.parse(assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
 const config={display,openRoutes};
 assert.ok(text.includes('const browse='+JSON.stringify(browse)+';'));
 const functions=[...['reader-media','reader-owner'].includes(image)?['drawerRequest']:[],'renderBrowserSurface','browseIs','browseView','browseNode','journeyView','browseSpecs',
   'extractUorUris','mkUorBtn','browseLinks','browseVisit','browseCards','renderValNode','bindButtonData',
   'browseSigner','openBrowserUri','mkEl','browseText','journeyText','journeyIs','handoffRule','sameRecord','canonJsonStr','graphValue','browseFirst',
   ...browse.flows?['browseFlow','browseRecord','browseMake']:[]];
 const code=functions.map(name=>{const n=body.find(n=>(n.id?.name??n.declarations?.[0]?.id?.name)===name);assert.ok(n,name);return text.slice(n.start,n.end)}).join('\n');
 const page=await browser.newPage();
 await page.route('**/*',r=>r.abort());
 const result=await page.evaluate(async({code,browse,config})=>{
   const state={browser:{history:[],cursor:-1},places:[]};
   const ids=browse.browser,bindRow=(node,row)=>node.dataset.bound=row;
   const nodes=Object.fromEntries(['stage','url','proof','pill'].map(k=>[ids[k],document.body.appendChild(document.createElement(k==='url'?'input':'div'))]));
   const el=k=>nodes[k],txt=(id,text)=>el(id).textContent=text;
   const pending=[],gql=(_,{u})=>new Promise((resolve,reject)=>pending.push({u,resolve,reject})),browseKey=async()=>({options:{}});
   const open=eval(code+'\nopenBrowserUri');
   const snapshot=()=>({
     address:el(ids.url).value,doc:state.browser.doc,proof:el(ids.proof).textContent,
     visible:el(ids.stage).textContent,pill:el(ids.pill).textContent,
     history:[...state.browser.history],cursor:state.browser.cursor
   });
   const start=async uri=>{
     const done=open(uri,true,null,false);
     await new Promise(r=>setTimeout(r,0));
     const item=pending.shift();
     if(item?.u!==uri)throw Error('No request for '+uri);
     return {...item,done};
   };
   const end=async (request,title,error=false)=>{
     if(error)request.reject(Error(title));
     else request.resolve({resolveResource:{uri:request.u,kind:'test',title,kappa:title}});
     await request.done;
   };
   const rows=[];
   for(const addresses of [['a','b'],['a','a'],['a','b','a']]){
     for(const mode of ['early','late','error','current-error','given']){
       state.browser={history:[],cursor:-1};
       for(const node of Object.values(nodes))node.replaceChildren();
       const uris=addresses.map(x=>'uor://'+x),last=uris.at(-1);
       const older=[];
       for(const uri of uris.slice(0,-1))older.push(await start(uri));
       const current=mode==='given'?null:await start(last);
       let preserved=true;
       const finishOlder=async()=>{
         const before=JSON.stringify(snapshot());
         for(const req of older.toReversed()){
           await end(req,'Stale document',mode==='error');
           preserved&&=JSON.stringify(snapshot())===before;
         }
       };
       if(mode==='early')await finishOlder();
       if(current)await end(current,'Latest document',mode==='current-error');
       else await open(last,true,{uri:last,kind:'test',title:'Latest document',kappa:'Latest document'},false);
       if(mode!=='early')await finishOlder();
       rows.push({addresses,mode,preserved,...snapshot()});
     }
   }
   return rows;
 },{code,browse,config});
 await page.close();
 for(const row of result){
   const {mode,addresses,preserved,doc,proof,visible,address,history,cursor}=row;
   const last='uor://'+addresses.at(-1);
   assert.equal(address,last);
   if(!guarded){
     // Capture the regression even when the two URIs are identical.
     assert.equal(preserved,false,image+' '+mode);
     continue;
   }
   assert.ok(preserved,image+' '+mode+' '+addresses);
   assert.equal(doc.uri,last);
   if(mode==='current-error'){
     assert.equal(doc.summary,'Latest document');
     assert.deepEqual(history,[]);
     assert.equal(cursor,-1);
   }else{
     assert.equal(doc.title,'Latest document');
     assert.equal(JSON.parse(proof).uri,last);
     assert.equal(JSON.parse(proof).kappa,'Latest document');
     assert.ok(visible.includes('Latest document'));
     assert.deepEqual(history,[last]);
     assert.equal(cursor,0);
   }
 }
 console.log(image,result.length,'overlaps, stale updates',result.filter(row=>!row.preserved).length);
 observations.push(result);
}
assert.deepEqual(observations[0],observations[1],'Guarded builds differ');
assert.deepEqual(observations[2],observations[3],'Original builds differ');
if(staged||drawer||combined||reader)for(const result of observations.slice(joined?5:4))assert.deepEqual(result,observations[1],'Stage changes affected navigation');
if(joined)assert.deepEqual(observations[4],observations[1],'Readback changes affected navigation');
}finally{await browser.close()}
