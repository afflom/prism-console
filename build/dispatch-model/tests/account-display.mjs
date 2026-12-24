import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {chromium} from 'playwright';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import account from '../models/account-display.json' with {type:'json'};
const sha=x=>createHash('sha256').update(x).digest('hex');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const ids=[...account.avatars.flat(),...account.switches.flatMap(x=>x.slice(1,3)),
 ...account.choices.flatMap(([,prefixes,options])=>prefixes.flatMap(p=>options.map(o=>p+o))),
 ...account.toggles.map(x=>x[1]),account.fontScale,'pdrawer-status-badge','pdrawer-display-name',
 'pdrawer-handle','pdrawer-lock-btn','noti-profile-status-dot'];
async function observe(name,change=false){
 const raw=readFileSync('build/'+name+'.json'),bundle=JSON.parse(raw);
 const code=bundle.assets['/manager-app.js'].bodyText;
 const functions=parse(code,{ecmaVersion:'latest',sourceType:'module'}).body.filter(n=>
   ['roleLabel','renderAvatarWidgets','syncQuickControls'].includes(n.id?.name)||
   ['ROLES','el','txt'].includes(n.declarations?.[0]?.id.name));
 assert.equal(functions.length,6);
 const page=await browser.newPage();
 await page.route('**/*',r=>r.abort());
 // Keep the generated DOM and config. Run only the six emitted declarations
 // with synthetic session state and no local credentials or network.
 await page.evaluate(html=>{
   const doc=new DOMParser().parseFromString(html,'text/html');
   document.body.replaceChildren(...doc.body.childNodes);
   if(!document.getElementById('uor-model'))document.body.append(doc.getElementById('uor-model'));
 },bundle.assets['/index.html'].bodyText);
 const actual=await page.evaluate(()=>JSON.parse(document.getElementById('uor-model').textContent).display.account);
 if(name==='account-display')assert.deepEqual(actual,account);
 await page.addScriptTag({content:"const config=JSON.parse(document.getElementById('uor-model').textContent);let state;"+
   functions.map(n=>code.slice(n.start,n.end)).join('\n')});
 const rows=await page.evaluate(({ids,change})=>{
   if(change)config.display.account.switches[0][3]='<b>quiet</b>';
   const rows=[];
   for(let i=0;i<48;i++){
     state={sessionLocked:i%3===0,custody:{publicKeyRaw:'local'},custodyUnissued:i%3===1,
       issuance:{role:['maintainer','operator','member','contributor'][i%4],certificate:{subject:'uor://sample'}},
       profile:{displayName:'Example',avatarDataUrl:i%2?'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==':''},
       dnd:!!(i&1),muteStreams:!!(i&2),channels:{streams:!!(i&4),updates:!!(i&8),assistants:!!(i&16)},
       themeMode:['light','dark','auto'][i%3],presence:['available','focus','dnd'][i%3],
       contrast:i%2?'high':'standard',motion:i%2?'standard':'reduced',fontScale:i%2?'large':'standard'};
     renderAvatarWidgets();
     syncQuickControls();
     rows.push(ids.map(id=>{
       const element=document.getElementById(id);
       if(!element)throw Error(id);
       return [element.outerHTML,element.value??null];
     }));
   }
   return rows;
 },{ids,change});
 await page.close();
 return {rows,sha256:sha(raw),counts:runtimeReview(bundle).decisions.counts};
}
try{
 if(process.argv.includes('--labels')){
   const parent=await observe('account-display'),before=await observe('account-labels');
   const after=await observe('account-labels-native');
   const graphical=JSON.parse(readFileSync('build/account-labels-browser.json'));
   assert.equal(graphical.image,before.sha256);
   assert.deepEqual(before.rows,parent.rows);
   assert.ok(readFileSync('build/account-labels-native.json').equals(readFileSync('build/account-labels-portable.json')));
   const changes=new Map(account.switches.map(([, ,id,label],i)=>[id,[label,graphical.edits[i].value]]));
   for(const [i,row] of before.rows.entries())for(const [j,[html,value]] of row.entries()){
     const change=changes.get(ids[j]);
     let expected=html;
     if(change){
       const [from,to]=change.map(x=>x.replaceAll('&','&amp;'));
       expected=html.replace(from,to);
       assert.notEqual(expected,html);
     }
     assert.deepEqual(after.rows[i][j],[expected,value]);
   }
   const report={scope:'Offline account editor and synthetic rendering',...graphical,
    counts:{parent:parent.counts,editor:before.counts,edited:after.counts},nativeAndPortable:after.sha256,states:before.rows.length,ids,changed:[...changes.keys()]};
   writeFileSync('build/account-labels-review.json',JSON.stringify(report,null,2)+'\n');
   console.log(report);
 }else{
 const base=await observe('publisher-combined-view'),next=await observe('account-display');
 assert.equal(base.sha256,'dc37ea013f4ced337c78c79717ce95154e64f56db7994d28936bce71bb581703');
 assert.equal(next.sha256,'4d739dc40a6b704d4cc558471c05401a86ba19aac89bbdf47c43335af5a8b8ea');
 assert.deepEqual(next.rows,base.rows);
 const altered=await observe('account-display',true);
 for(const [i,row] of altered.rows.entries())for(const [j,item] of row.entries()){
   if(ids[j]==='set-dnd-btn')assert.match(item[0],/&lt;b&gt;quiet&lt;\/b&gt;/);
   else assert.deepEqual(item,next.rows[i][j]);
 }
 const report={scope:'Chromium render functions with synthetic state',chromium:browser.version(),
  parent:base.sha256,child:next.sha256,states:next.rows.length,ids,observationsSha256:sha(JSON.stringify(next.rows)),
  changedOnly:'set-dnd-btn',before:base.counts,after:next.counts};
 writeFileSync('build/account-display-review.json',JSON.stringify(report,null,2)+'\n');
 console.log(report);
 }
}finally{await browser.close()}
