// Reuse the ordered stream bridge and pin one final controller projection.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {ownerDrawer,pinDigests,readerFlow,readerDigests,streamRoute,orderDigests} from '../verifier/browsing.mjs';
import {shortLocals} from './local-names.mjs';
import {changer} from './handoff-review.mjs';
import {installStreamRoute} from './stream-route.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sha=b=>createHash('sha256').update(b).digest('hex');
function display(old){
 // Keep the ten reviewed nested projections byte-for-byte intact.
 assert.equal(sha(old),orderDigests.renderBrowserSurface);
 const start=old.indexOf('entries(){'),end=old.indexOf('fields(){',start);
 assert.ok(start>0&&end>start);
 const entries=`entries(){
  for(const rule of e.cards){
   let rows;
   if(rule.from==='collection'){
    rows=k.collections.map(c=>b[c]).find(Array.isArray);
    if(!rows?.length)continue;
   }else if(rule.from==='specifications'){
    rows=browseSpecs(b);
    if(!rows)continue;
   }else throw Error(rule.from);
   return [browseCards(rule.view,rows,browse[rule.fields],n[rule.label],n[rule.title])];
  }
  return [];
 },`.replaceAll(/\n */g,'');
 return old.slice(0,start).replace('l===s.app','l===s[e.tabs.launch]')
  .replace('j?.uri!==a','browseIs(e.launch,{app:j,uri:a})')
  .replace('l===s.source','l===s[e.tabs.json]').replace('l===s.links','l===s[e.tabs.references]')+
  entries+old.slice(end);
}
export function installReaderFlow(source,lib,host){
 const {runtime}=source,base=runtime.browsing,parts=lib.drivers.controller;
 installStreamRoute(source,lib,host)();
 const next=runtime.browsing;
 runtime.browsing=base;
 const {reader,rules,resolve}=JSON.parse(local('models/reader-flow.json'));
 Object.assign(next.reader,reader);
 Object.assign(next.rules,rules);
 next.flows.resolve=resolve;
 const owner=parts.flatMap((part,i)=>typeof part==='string'&&part.includes('const drawerRequest=')?[i]:[]);
 assert.equal(owner.length,1);
 const [at]=owner,prior=parts[at],from=prior.indexOf('const drawerRequest='),to=prior.indexOf('function mergePersonalPrisms(',from);
 const drawer=prior.slice(from,to);
 assert.equal(sha(drawer),pinDigests.drawerRequest);
 const restore=local('src/owner-pins.js').replaceAll(/\n */g,'').slice('function '.length);
 const scoped=drawer.slice(0,drawer.indexOf('restore(signer){'))+restore+drawer.slice(drawer.indexOf(',session(locked)'));
 assert.equal(sha(scoped),ownerDrawer);
 parts[at]=prior.slice(0,from)+scoped+prior.slice(to);
 const start='function renderBrowserSurface(',end='async function openPersonalAppStage(';
 const hits=parts.flatMap((s,i)=>typeof s==='string'&&s.includes(start)?[i]:[]);
 assert.equal(hits.length,1);
 const [i]=hits,text=parts[i],a=text.indexOf(start),b=text.indexOf('async function openBrowserUri(',a),c=text.indexOf(end,b);
 assert.ok(a<b&&b<c);
 const after=display(text.slice(a,b))+shortLocals(local('src/reader-flow.js').replaceAll(/\n */g,'')).text;
 const hashes=Object.fromEntries(parse(after,{ecmaVersion:'latest'}).body.map(n=>[n.id.name,sha(after.slice(n.start,n.end))]));
 const rule={rules:sha(canonical(next)),compiled:host.blake3Hex(Buffer.from(canonical(next)))};
 assert.deepEqual(hashes,readerDigests);
 assert.deepEqual(rule,readerFlow);
 parts[i]=text.slice(0,a)+after+text.slice(c);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(equal[1],streamRoute.compiled);
  equal[1]=rule.compiled;
 });
 return ()=>{runtime.browsing=next};
}
