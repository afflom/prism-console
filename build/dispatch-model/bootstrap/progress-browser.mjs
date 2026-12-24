import assert from 'node:assert/strict';

// Use the tab bindings already supplied by the UI model. Verified steps
// take precedence over skipped ones and can never count twice.
function progressMatches(p,tabs,skips){
 if(!p||p.totalSteps!==tabs.length||!Array.isArray(p.skippedSteps)||!Array.isArray(skips))return false;
 let verified=0,completed=0,index=0;
 for(const {dataset:{progressField:field,progressSkip:skip}} of tabs){
  if(typeof p[field]!=='boolean')return false;
  const omitted=skip&&skips.includes(skip);
  if(omitted&&p.skippedSteps[index++]!==skip)return false;
  if(p[field])verified++;
  if(p[field]||omitted)completed++;
 }
 return index===p.skippedSteps.length&&verified===p.verifiedSteps&&completed===p.completedSteps;
}
export function installProgressBrowser(source,lib){
 const parts=lib.drivers.controller;
 const name='function renderAccountProgress()';
 const i=parts.findIndex(p=>typeof p==='string'&&p.includes(name));
 const text=parts[i];
 const start=text.indexOf('const b=p&&p.totalSteps===c.length');
 const end=text.indexOf('const d=b?p.completedSteps:0',start);
 assert.ok(start>text.indexOf(name)&&end>start);
 const next=text.slice(0,start)+'const b=progressMatches(p,c,f?.skips);'+text.slice(end);
 const receipt='{owner:b,result:a.onboardingProgress}';
 assert.equal(next.split(receipt).length,2);
 parts[i]=next.replace(name,progressMatches.toString().replaceAll(/\n */g,'')+name)
   .replace(receipt,'{owner:b,result:a.onboardingProgress,skips:a.account.onboardingSkips??[]}');
}
