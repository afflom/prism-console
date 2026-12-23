// Independently exercise the emitted review queue in Chromium. The only
// proposal source is an in-memory reply. Stop before any signature or write.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {chromium} from 'playwright';

const names=['proposalPage','queueControls','visibleProposals','reviewedProposal','signReviewedRow',
 'reviewDecision','cmpSemver','proposalLogIndex','actionableProposal','sameRecord','loadPlatformData',
 'journeyIs','journeyStep','journeyText','journeyView','graphValue','requireMatch','canonJsonStr',
 'handoffRule','patchNumber','patchSeries','bindButtonData'];
function emitted(file,pin){
 const raw=readFileSync('build/'+file+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const {assets}=JSON.parse(raw);
 const config=JSON.parse(assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
 const text=assets['/manager-app.js'].bodyText;
 const nodes=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>n.declaration??n);
 const code=names.map(name=>{
   const matches=nodes.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===name);
   assert.equal(matches.length,1,name);
   return text.slice(matches[0].start,matches[0].end);
 }).join('\n');
 const signing=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.signingJourney;
 assert.ok(text.includes('const signing='+JSON.stringify(signing)+';'));
 const {platform,proposals}=config.display;
 return {code,signing,config:{display:{platform:{queue:platform.queue},proposals},scmReview:config.scmReview}};
}
const input=emitted('combined-live','6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be');
for(const [name,pin] of [
 ['journey-readback','15a11c4a67960ac1aac53370b2c70d5e242188c40bab9ddb74c69fc7d39edde0'],
 ['combined-response','515d805dd84e15a9c847812a1dc30bbca80bd7c26a8c1a9afe200f41d53b0e7e'],
 ['account-transport','d9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d'],
 ['combined-account-views','5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8'],
 ['browser-probes','b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708']
])assert.deepEqual(emitted(name,pin),input);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{requests.push(r.request().url());return r.abort()});
 await page.setContent('<input id="scm-search"><input id="scm-validity-filter"><input id="scm-sort"><div id="scm-proposals-list"></div><div id="scm-sign-status"></div>');
 await page.evaluate(({code,signing,config})=>{
   const make=new Function('env',`"use strict";
     const {el,bindRow,state,signing,config,gql,signAndPromoteProposal}=env;
     const reviewProtocol={},refreshScmDrafts=async()=>{};
     let queueOffset=0,queueRequest=0,queueFilter='',filteredCount=0,renderedProposals=[];
     ${code}
     return {loadPlatformData,signReviewedRow,reviewedProposal,visibleProposals,reviewDecision,cmpSemver};`);
   const el=id=>document.getElementById(id);
   const state={custody:{publicKeyRaw:'one'},sessionLocked:false};
   const records=Array.from({length:27},(_,i)=>({
     status:'ready_to_sign',candidateUuid:'item-'+i,expectedRevision:'base',candidateRevision:'head-'+i,
     logIndex:i,summary:'Entry '+i,targetVersion:'1.'+(26-i)+'.0',operations:[{prism:'app',op:'edit',payload:{id:i}}],
     approvals:[],admission:{eligible:true,admissible:true,contradictions:[]}
   }));
   const env={el,signing,state,config,called:[],complete:false,
     gql:async query=>{
       if(query!==config.display.platform.queue.query)throw Error('Unexpected query');
       const reply={workspace:{revision:'base',version:'1.0.0'},releaseProposals:structuredClone(records)};
       if(env.onRead)await env.onRead(reply);
       return reply;
     },
     signAndPromoteProposal:async id=>{env.called.push(id)},
     bindRow(button,binding,{proposal}){
       if(binding!=='review')throw Error('Unexpected binding');
       button.dataset.testId=proposal.candidateUuid;
       button.addEventListener('click',async e=>{
         env.trusted=e.isTrusted;
         await api.signReviewedRow(e,proposal);
         env.complete=true;
       });
     }};
   const api=make(env);
   window.queue={env,api,records,reset:async()=>{
     el('scm-search').value=el('scm-validity-filter').value=el('scm-sort').value='';
     state.sessionLocked=false;state.custody.publicKeyRaw='one';
     env.complete=false;env.onRead=null;env.called=[];env.trusted=null;el('scm-sign-status').textContent='';
     await api.loadPlatformData();
   }};
 },input);
 const result=await page.evaluate(async()=>{
   const check=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify({a,b}))};
   const {api,env,records,reset}=queue;
   const ids=()=>api.visibleProposals().map(x=>x.logIndex);
   const row=()=>api.reviewedProposal()?.candidateUuid;
   const filter=id=>env.el('scm-'+id);
   const {signing,config}=env;
   const range=(from,n)=>Array.from({length:n},(_,i)=>from-i);
   await reset();
   check(ids(),range(26,12));check(row(),'item-26');
   const pages=()=>[...document.querySelectorAll('nav button')];
   check(pages().map(x=>[x.textContent,x.disabled]),[['Previous',true],['Next',false]]);
   const move=async d=>{pages()[d].click();await new Promise(r=>setTimeout(r,0))};
   await move(1);check(ids(),range(14,12));
   await move(1);check(ids(),range(2,3));check(pages().map(x=>x.disabled),[false,true]);
   await move(0);check(ids(),range(14,12));
   records.splice(5);await api.loadPlatformData();check(ids(),range(4,5));
   filter('sort').value='oldest';check(row(),undefined);await api.loadPlatformData();check(ids(),[0,1,2,3,4]);
   filter('search').value='eNtRy 2';check(row(),undefined);await api.loadPlatformData();check(ids(),[2]);
   filter('search').value='';filter('validity-filter').value='promoted';await api.loadPlatformData();check(ids(),[]);
   check(api.reviewedProposal('item-2'),null);
   await reset();
   for(const [x,y,expected] of [['2.0.0','1.20.0',1],['1.10.1','1.9.8',1],['1.2.3','1.2.4',-1],['1.0.0','1.0.0',0]])
     check(Math.sign(api.cmpSemver(x,y)),expected);
   const previous=structuredClone(signing.queue);
   signing.queue.orders={alternate:['version',-1]};
   signing.queue.order='alternate';
   signing.queue.filters={chosen:['is row.logIndex 3']};
   signing.queue.filter='chosen';signing.queue.pages=[['Earlier',-1],['Later',1]];
   config.scmReview.pageSize=2;await api.loadPlatformData();check(ids(),[3]);
   signing.queue.filters.chosen=['present row.candidateUuid'];await api.loadPlatformData();check(ids(),[0,1]);
   check(pages().map(x=>x.textContent),['Earlier','Later']);await move(1);check(ids(),[2,3]);
   signing.queue=previous;config.scmReview.pageSize=12;await reset();
   const test={...records[4],status:signing.terms.ready,approvals:[{approverUri:'a'},{approverUri:'a'}]};
   check(api.reviewDecision(test,2).promotable,false);
   test.approvals.push({approverUri:'b'});check(api.reviewDecision(test,2).promotable,true);
   for(const q of [0,-1,NaN,1.5,'1'])check(api.reviewDecision(test,q).promotable,false);
   for(const patch of [{blockers:['missing']},{admission:{eligible:true,admissible:false}}])
     check(api.reviewDecision({...test,...patch},2).blocked,true);
   env.state.lastProposals=structuredClone(env.state.lastProposals);
   env.state.lastProposals.at(-1).summary='changed';
   check(api.reviewedProposal('item-4'),null);
   await reset();
   let finish;
   env.onRead=reply=>new Promise(resolve=>{finish=()=>{reply.releaseProposals=[];resolve()}});
   const pending=api.loadPlatformData();
   env.onRead=null;
   await api.loadPlatformData();
   finish();await pending;
   check(ids(),range(4,5));
   return row();
 });
 assert.equal(result,'item-4');
 const tests=['unchanged','differentSigner','locked','removed','changed','parent','anotherPage','filter','failed','synthetic'];
 for(const test of tests){
   await page.evaluate(async test=>{
     const {env,reset}=queue;
     await reset();
     env.onRead=reply=>{
       const rows=reply.releaseProposals;
       if(test==='differentSigner')env.state.custody.publicKeyRaw='two';
       if(test==='locked')env.state.sessionLocked=true;
       if(test==='removed')rows.pop();
       if(test==='changed')rows.at(-1).operations[0].payload.id='other';
       if(test==='parent')reply.workspace.revision='another';
       if(test==='filter')env.el('scm-search').value='Entry 1';
       if(test==='anotherPage')for(let i=0;i<12;i++)rows.push({...rows[0],candidateUuid:'extra-'+i,logIndex:10+i});
       if(test==='failed')throw Error('refresh failed');
     };
   },test);
   const button=page.locator('[data-test-id="item-4"]');
   if(test==='synthetic')await button.evaluate(b=>b.click());
   else await button.click();
   await page.waitForFunction(()=>queue.env.complete);
   const observed=await page.evaluate(()=>({called:queue.env.called,trusted:queue.env.trusted,
     status:queue.env.el('scm-sign-status').textContent}));
   assert.equal(observed.trusted,test!=='synthetic',test);
   assert.deepEqual(observed.called,test==='unchanged'?['item-4']:[],test);
   if(test==='failed')assert.equal(observed.status,'refresh failed');
   else if(!['unchanged','synthetic'].includes(test))assert.match(observed.status,/Queue changed/,test);
 }
 assert.deepEqual(errors,[]);
 assert.deepEqual(requests,[]);
 console.log('Paging and filters checked, one current selection reached the recorder, nine refused. No requests or signatures.');
}finally{await browser.close()}
