import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
import {browserOrder,streamDigests,streamRoute,routeDigest} from '../verifier/browsing.mjs';
import {shortLocals} from './local-names.mjs';
import {changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sha=data=>createHash('sha256').update(data).digest('hex');
export function installStreamRoute(source,lib,host){
 const {runtime}=source,parts=lib.drivers.controller;
 const next=structuredClone(runtime.browsing);
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
 assert.equal(digest(next),browserOrder.compiled);
 Object.assign(next.stream,JSON.parse(local('models/stream-route.json')));
 assert.equal(digest(next),streamRoute.compiled);
 assert.equal(sha(canonical(next)),streamRoute.rules);
 const start='async function subscribeSource(',end='function renderMediaStage(';
 const indexes=parts.flatMap((part,i)=>typeof part==='string'&&part.includes(start)?[i]:[]);
 assert.equal(indexes.length,1);
 const [index]=indexes,text=parts[index],a=text.indexOf(start),b=text.indexOf(end,a);
 assert.ok(b>a);
 assert.equal(sha(text.slice(a,b)),streamDigests.subscribeSource);
 const replacement=shortLocals(local('src/stream-route.js').replaceAll(/\n */g,'')).text;
 assert.equal(sha(replacement),routeDigest);
 parts[index]=text.slice(0,a)+replacement+text.slice(b);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(equal[1],browserOrder.compiled);
  equal[1]=streamRoute.compiled;
 });
 return ()=>{runtime.browsing=next};
}
