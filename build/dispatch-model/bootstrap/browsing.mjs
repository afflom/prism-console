// Move the decisions of the home screen, the app drawer, the explorer and the
// browser into the source model under runtime.browsing: layouts, texts, limits,
// addresses, stored names, requests and the checks before an app is shown. The
// new functions are in src/browsing-*.js. The compiler refuses any other rules.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {marker,field,projection,fixed} from '../verifier/browsing.mjs';
import {changer} from './handoff-review.mjs';
import {shortLocals} from './local-names.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
export const compact=name=>shortLocals(local('src/browsing-'+name+'.js').replaceAll(/\n */g,'')).text;
// [first function, text after the last one, the functions in between, file]
const ranges=[
 ['function renderHome(','const streamTypes=',['renderHome','renderDockPinned','savePersonalPins','mergePersonalPrisms','syncPersonalPrismsIntoDrawer','mkDrawerCard','renderDrawer','openDrawer','closeDrawer'],'home'],
 ['function normalizeTypedItem(','/* Source Model Kappa: ',['normalizeTypedItem','extractStreamEntities','subscribeSource','renderMediaStage','activeMediaEl','syncMediaSession','renderExplorer','extractUorUris','mkUorBtn'],'streams'],
 ['function renderValNode(',null,['renderValNode','renderBrowserSurface','openBrowserUri','resolveOmniboxUri','openPersonalAppStage','stepPersonalAppEvent'],'reader']
];
export function changeBrowsing(parts){
 for(const [start,stop,names,file] of ranges){
  const fits=parts.map((p,i)=>[p,i]).filter(([p])=>typeof p==='string'&&p.includes(start));
  assert.equal(fits.length,1,start);
  const [text,i]=fits[0],a=text.indexOf(start);
  let b=stop?text.indexOf(stop,a):-1;
  if(!stop){
   const last=text.indexOf('async function '+names.at(-1)+'(',a),next=text.slice(last+1).search(/\}\s*(?:async )?(?:function|const|let) [A-Za-z]\w*/);
   for(let at=last+next+2;at>0&&b<0;at=text.indexOf('}',at)+1){try{parse(text.slice(last,at),{ecmaVersion:'latest',sourceType:'module'});b=at}catch{}}
  }
  assert.ok(b>a&&text.split(start).length===2,start);
  assert.deepEqual(parse(text.slice(a,b),{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>n.id?.name??n.declarations[0].id.name),names);
  const next=compact(file);
  if(file==='home')parts.splice(i,1,text.slice(0,a)+next+'const browse=',marker,';'+text.slice(b));
  else parts[i]=text.slice(0,a)+next+text.slice(b);
 }
 return parts;
}
export function installBrowsing(source,lib,host){
 assert.ok(source.runtime.interactionRules&&!source.runtime.browsing);
 const model=JSON.parse(local('models/browsing.json'));
 source.runtime.browsing=model;
 changeBrowsing(lib.drivers.controller);
 const change=changer(source,lib,host);let passed=0;
 change('compiler.assetDocuments',output=>(function visit(x){
  if(!x||typeof x!=='object')return;
  if(x.signingJourney&&x.partitionPlan){x.browsing=projection;passed++;return}
  Object.values(x).forEach(visit);
 })(output));
 assert.equal(passed,1);
 change('compiler.controller',output=>{
  let branch=output.value.$map.select.$branch;
  while(branch[0].$equal?.[1]!=='@prism:surfaceBindings@')branch=(branch[0].$equal?.[0]?.$type?branch[1]:branch[2]).$branch;
  branch[2]={$branch:[{$equal:[{$input:'piece'},marker]},field,branch[2]]};
  const checks=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  checks.splice(-3,0,fixed(host.blake3Hex(Buffer.from(canonical(model)))));
 });
}
