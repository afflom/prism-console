import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
// Compare emitted navigation and rendering in Chromium. Resolve the two
// GraphQL requests in controlled order, with no network or user keys.
// This is a differential diagnostic. It reports stale results separately.
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const observations=[];
try{
for(const [image,pin] of [['issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536'],['browsing-order','aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4']]){
 const bytes=readFileSync('build/'+image+'.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pin);
 const {assets}=JSON.parse(bytes),text=assets['/manager-app.js'].bodyText;
 const browse=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.browsing;
 const {body}=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const {display,openRoutes}=JSON.parse(assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
 const config={display,openRoutes};
 assert.ok(text.includes('const browse='+JSON.stringify(browse)+';'));
 const functions=['renderBrowserSurface','browseIs','browseView','browseNode','journeyView','browseSpecs',
   'extractUorUris','mkUorBtn','browseLinks','browseVisit','browseCards','renderValNode','bindButtonData',
   'openBrowserUri','mkEl','browseText','journeyText','journeyIs','handoffRule','sameRecord','canonJsonStr','graphValue','browseFirst',
   ...browse.flows?['browseFlow','browseRecord','browseMake']:[]];
 const code=functions.map(name=>{const n=body.find(n=>n.id?.name===name);assert.ok(n,name);return text.slice(n.start,n.end)}).join('\n');
 const page=await browser.newPage();
 await page.route('**/*',r=>r.abort());
 const result=await page.evaluate(async({code,browse,config})=>{
   const state={browser:{history:[],cursor:-1},places:[]};
   const ids=browse.browser,bindRow=(node,row)=>node.dataset.bound=row;
   const nodes=Object.fromEntries(['stage','url','proof','pill'].map(k=>[ids[k],document.body.appendChild(document.createElement(k==='url'?'input':'div'))]));
   const el=k=>nodes[k],txt=(id,text)=>el(id).textContent=text;
   const pending={},gql=(_,{u})=>new Promise((resolve,reject)=>pending[u]={resolve,reject}),browseKey=async()=>({options:{}});

   const open=eval(code+'\nopenBrowserUri');
   const result=[];
   for(const mode of ['ordered','late','error']){
     const a='uor://a',b='uor://b';
     const start=async uri=>{
       delete pending[uri];
       const done=open(uri,true,null,false);
       await new Promise(r=>setTimeout(r,0));
       if(!pending[uri])throw Error('No request for '+uri);
       return {done};
     };
     const end=async (uri,request,error=false)=>{
       if(error)pending[uri].reject(Error('late'));
       else pending[uri].resolve({resolveResource:{uri,kind:'test',title:'Document '+uri.slice(-1)}});
       await request.done;
     };
     const one=await start(a),two=await start(b);
     if(mode==='ordered')await end(a,one);
     await end(b,two);
     if(mode!=='ordered')await end(a,one,mode==='error');
     result.push({mode,address:el(ids.url).value,doc:state.browser.doc.uri,
       proof:JSON.parse(el(ids.proof).textContent).uri,visible:el(ids.stage).textContent,
       error:state.browser.doc.summary??null});
   }
   return result;
 },{code,browse,config});
 await page.close();
 const current=row=>row.address==='uor://b'&&row.doc===row.address&&row.proof===row.address&&
   row.visible.includes('Document b')&&row.error===null;
 assert.ok(current(result[0]),'Ordered navigation failed');
 const stale=result.filter(row=>!current(row));
 console.log(JSON.stringify({image,stale,currentOnEveryResponse:!stale.length}));
 observations.push(result);
}
assert.deepEqual(observations[1],observations[0],'Navigation changed between builds');
}finally{await browser.close()}
