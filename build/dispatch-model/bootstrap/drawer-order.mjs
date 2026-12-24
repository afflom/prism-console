import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse,parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {collection,collectionDigests,drawerOrder,drawerOrderDigests,stageCommit,browserOrder} from '../verifier/browsing.mjs';
import {refreshDigest,orderedRefreshDigest} from '../verifier/signing-journey.mjs';
import {shortLocals} from './local-names.mjs';
import {changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sha=text=>createHash('sha256').update(text).digest('hex');
const hashes=text=>Object.fromEntries(parse(text,{ecmaVersion:'latest'}).body.map(n=>[n.id?.name??n.declarations[0].id.name,sha(text.slice(n.start,n.end))]));
export function installDrawerOrder(source,lib,host){
 const {runtime}=source,parts=lib.drivers.controller;
 const next=structuredClone(runtime.browsing);
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
 const [parent,child]=next.stage.commit?[stageCommit,browserOrder]:[collection,drawerOrder];
 assert.equal(digest(next),parent.compiled);
 const {order,credential,scope,emptyName}=JSON.parse(local('models/drawer-order.json'));
 Object.assign(next.collection,{order,credential,scope});
 next.records.personal.name.other=emptyName;
 function locate(prefix){
  const hits=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(prefix)?[i]:[]);
  assert.equal(hits.length,1);
  const [i]=hits,t=parts[i],a=t.indexOf(prefix);
  assert.equal(a,t.lastIndexOf(prefix));
  return {i,t,a};
 }
 const {i,t,a}=locate('function savePersonalPins('),b=t.indexOf('function mkDrawerCard(',a);
 assert.ok(b>a);
 assert.deepEqual(hashes(t.slice(a,b)),collectionDigests);
 const replacement=shortLocals(local('src/drawer-order.js').replaceAll(/\n */g,'')).text;
 parts[i]=t.slice(0,a)+replacement+t.slice(b);
 const {i:index,t:text,a:start}=locate('async function refreshPersonalNamespacePrisms(');
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 const old=text.slice(start,end);
 assert.equal(sha(old),refreshDigest);
 const body=old.replace('if(!b)return [];','if(!b)return [];const ticket=drawerRequest.enter();')
  .replace('const ticket=refreshPersonalNamespacePrisms.active=drawerRequest={},custody=state.custody,','drawerRequest.page=ticket;const custody=state.custody,field=browse.collection.credential,raw=custody?.[field],')
  .replaceAll('refreshPersonalNamespacePrisms.active','drawerRequest.page')
  .replaceAll('state.custody!==custody','(raw?state.custody?.[field]!==raw:state.custody!==custody)')
  .replace('if(drawerRequest===ticket)mergePersonalPrisms(a);','mergePersonalPrisms(a,undefined,ticket);');
 parts[index]=text.slice(0,start)+body+text.slice(end);
 assert.equal(sha(body),orderedRefreshDigest);
 assert.deepEqual(hashes(replacement),drawerOrderDigests);
 assert.equal(sha(canonical(next)),child.rules);
 assert.equal(digest(next),child.compiled);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(equal[1],parent.compiled);
  equal[1]=digest(next);
 });
 return ()=>{runtime.browsing=next};
}
