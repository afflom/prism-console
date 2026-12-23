// Dispatch the actual emitted visibility assignment after an explicit choice.
// Other profile fields and account transport are exercised by slot-onboarding.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {chromium} from 'playwright';
const sha=x=>createHash('sha256').update(x).digest('hex');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 for(const [file,digest,fixed] of [
   [process.argv[2],'b8160a9262c1143399ca4800c1548e92aeb99275c10914ac459c1198bc8150aa',false],
   ['build/profile-visibility.json','c20e5ee75a3d5b0e4c9d822d28be4d544ca39c08006cb75b3850fffb2af9745e',true]
 ]){
   const raw=readFileSync(file);
   assert.equal(sha(raw),digest);
   const code=JSON.parse(raw).assets['/manager-app.js'].bodyText;
   const ast=parse(code,{ecmaVersion:'latest',sourceType:'module'});
   const text=node=>code.slice(node.start,node.end);
   const functionBody=name=>ast.body.find(node=>node.id?.name===name).body.body;
   const wizard=functionBody('renderOnboardingWizard').find(s=>s.type==='IfStatement'&&text(s.test).includes('onb-visibility-select'));
   const profile=functionBody('renderProfileFields')[0];
   assert.equal(profile.type,'ForOfStatement');
   const setup=fixed?code.slice(code.indexOf('const pendingAudience='),code.indexOf('function renderOnboardingWizard')):'';
   for(const id of ['onb-visibility-select','prof-visibility-select']){
     const page=await browser.newPage({serviceWorkers:'block'});
     await page.setContent('<select id="'+id+'"><option>everyone</option><option>private</option></select>');
     await page.addScriptTag({content:`const state={profile:{visibility:'everyone'}},el=id=>document.getElementById(id);
       let owner='first';
       const privateIdentity=()=>owner;
       ${setup}
       window.refresh=(actor,value)=>{owner=actor;state.profile.visibility=value;${text(wizard)};${text(profile)}};`});
     const choose=page.locator('select');
     const refresh=(user,value)=>page.evaluate(([actor,v])=>window.refresh(actor,v),[user,value]);
     await refresh('first','everyone');
     await choose.selectOption('private');
     await refresh('first','everyone');
     assert.equal(await choose.inputValue(),fixed?'private':'everyone');
     await refresh('second','everyone');
     assert.equal(await choose.inputValue(),'everyone');
     await choose.selectOption('private');
     await refresh('second','private');
     await refresh('second','everyone');
     assert.equal(await choose.inputValue(),'everyone');
     await page.close();
   }
   console.log(digest.slice(0,8),fixed?'retained pending audience':'reproduced lost selection');
 }
}finally{await browser.close()}
