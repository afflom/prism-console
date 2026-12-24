import {installNamespaceRefresh} from './namespace-refresh.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse,parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {orderDigests,streamCollection,stageCommit,stageDigests} from '../verifier/browsing.mjs';
import {shortLocals} from './local-names.mjs';
import {changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sha=data=>createHash('sha256').update(data).digest('hex');
export function installStageCommit(source,lib,host){
 installNamespaceRefresh(source,lib);
 const {runtime}=source,parts=lib.drivers.controller;
 const next=structuredClone(runtime.browsing);
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
 assert.equal(digest(next),streamCollection.compiled);
 const {commit,check,step}=JSON.parse(local('models/stage-commit.json'));
 next.stage.commit=commit;
 Object.assign(next.flows,{check,step});
 const replacement=shortLocals(local('src/stage-commit.js').replaceAll(/\n */g,'')).text;
 assert.equal(digest(next),stageCommit.compiled);
 assert.equal(sha(canonical(next)),stageCommit.rules);
 const found={};
 for(const node of parse(replacement,{ecmaVersion:'latest'}).body){
  const name=node.id.name,prefix='async function '+name+'(';
  const indexes=parts.flatMap((part,i)=>typeof part==='string'&&part.includes(prefix)?[i]:[]);
  assert.equal(indexes.length,1);
  const [index]=indexes,text=parts[index],start=text.indexOf(prefix);
  assert.equal(start,text.lastIndexOf(prefix));
  const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
  assert.equal(sha(text.slice(start,end)),orderDigests[name]);
  const body=replacement.slice(node.start,node.end);
  found[name]=sha(body);
  parts[index]=text.slice(0,start)+body+text.slice(end);
 }
 assert.deepEqual(found,stageDigests);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(equal[1],streamCollection.compiled);
  equal[1]=stageCommit.compiled;
 });
 return ()=>{runtime.browsing=next};
}
