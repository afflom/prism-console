import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {collection,orderDigests,streamCollection,streamDigests} from '../verifier/browsing.mjs';
import {shortLocals} from './local-names.mjs';
import {changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sha=data=>createHash('sha256').update(data).digest('hex');
const hashes=text=>Object.fromEntries(parse(text,{ecmaVersion:'latest'}).body.map(n=>[n.id.name,sha(text.slice(n.start,n.end))]));
export function installStreamCollection(source,lib,host){
 const {runtime}=source,parts=lib.drivers.controller;
 const next=structuredClone(runtime.browsing);
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
 assert.equal(digest(next),collection.compiled);
 const {stream,records}=JSON.parse(local('models/stream-collection.json'));
 Object.assign(next.stream,stream,{groups:[null,...next.nested]});
 delete next.nested;
 Object.assign(next.records,records);
 const start='function extractStreamEntities(',end='function renderMediaStage(';
 const indexes=parts.flatMap((part,i)=>typeof part==='string'&&part.includes(start)?[i]:[]);
 assert.equal(indexes.length,1);
 const [index]=indexes,text=parts[index],a=text.indexOf(start),b=text.indexOf(end,a);
 assert.ok(b>a);
 const {extractStreamEntities,subscribeSource}=orderDigests;
 assert.deepEqual(hashes(text.slice(a,b)),{extractStreamEntities,subscribeSource});
 const replacement=shortLocals(local('src/stream-collection.js').replaceAll(/\n */g,'')).text;
 assert.equal(digest(next),streamCollection.compiled);
 assert.equal(sha(canonical(next)),streamCollection.rules);
 assert.deepEqual(hashes(replacement),streamDigests);
 parts[index]=text.slice(0,a)+replacement+text.slice(b);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(equal[1],collection.compiled);
  equal[1]=streamCollection.compiled;
 });
 return ()=>{runtime.browsing=next};
}
