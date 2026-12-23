import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {verifyProgressBrowser} from '../verifier/progress-browser.mjs';
import {sourcePath} from './runtime.mjs';
const bytes=readFileSync('build/progress-browser.json');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'70a6db96e7b252d434dce465c52b07983d093a59ab40f5d9f506389146cc8266');
const {assets}=JSON.parse(bytes);
const read=()=>JSON.parse(assets[sourcePath].bodyText);
const text=assets['/manager-app.js'].bodyText,source=read();
const tree=t=>parse(t,{ecmaVersion:'latest',sourceType:'module'});
const base=tree(text);
verifyProgressBrowser(source,base,text);
for(const [before,after] of [
 ['verified===p.verifiedSteps','true'],
 ['progressMatches(p,c,f?.skips)','true'],
 ['skips:a.account.onboardingSkips','skips:a.onboardingProgress.skippedSteps']
]){
 const next=text.replace(before,after);
 assert.notEqual(next,text);
 assert.throws(()=>verifyProgressBrowser(source,tree(next),next),/Changed progress consumer/);
}
for(const name of ['account.progress','account.visibleSections']){
 const next=read();
 next.runtime.services[name].output=false;
 assert.throws(()=>verifyProgressBrowser(next,base,text),/Changed progress calculation/);
}
for(const key of ['field','skip']){
 const next=read(),ui=next.models['/artifacts/console-ui-model.json'];
 ui.document=JSON.parse(JSON.stringify(ui.document).replace('"data-progress-'+key+'":"','"data-progress-'+key+'":"other-'));
 assert.throws(()=>verifyProgressBrowser(next,base,text),/Changed progress bindings/);
}
console.log('Refused three consumer, two service and two tab substitutions');
