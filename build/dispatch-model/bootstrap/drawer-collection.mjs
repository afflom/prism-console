import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {collection,ordered,marker} from '../verifier/browsing.mjs';
import {shortLocals} from './local-names.mjs';
import {changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
export function installDrawerCollection(source,lib,host){
 const {runtime}=source,parts=lib.drivers.controller;
 const next=structuredClone(runtime.browsing);
 assert.ok(!next.collection);
 next.collection=JSON.parse(local('models/drawer-collection.json'));
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
 assert.equal(digest(runtime.browsing),ordered.compiled);
 assert.equal(digest(next),collection.compiled);
 assert.equal(createHash('sha256').update(canonical(next)).digest('hex'),collection.rules);
 assert.ok(parts.includes(marker));
 const start='function savePersonalPins(',finish='function mkDrawerCard(';
 const indexes=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(start)?[i]:[]);
 assert.equal(indexes.length,1);
 const [at]=indexes,text=parts[at],a=text.indexOf(start),b=text.indexOf(finish,a);
 assert.ok(b>a);
 const names=s=>parse(s,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>n.id?.name??n.declarations[0].id.name);
 assert.deepEqual(names(text.slice(a,b)),['savePersonalPins','mergePersonalPrisms','syncPersonalPrismsIntoDrawer']);
 const replacement=shortLocals(local('src/drawer-collection.js').replace(/^ *\/\/.*\n/gm,'').replaceAll(/\n */g,'')).text;
 parts[at]=text.slice(0,a)+replacement+text.slice(b);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(equal[1],ordered.compiled);
  equal[1]=digest(next);
 });
 return ()=>{runtime.browsing=next};
}
