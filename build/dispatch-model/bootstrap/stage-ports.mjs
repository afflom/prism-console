import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse,parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {readerFlow,stageDigests,stagePorts,portDigests} from '../verifier/browsing.mjs';
import {shortLocals} from './local-names.mjs';
import {changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sha=data=>createHash('sha256').update(data).digest('hex');
export function installStagePorts(source,lib,host){
 const {runtime}=source,parts=lib.drivers.controller;
 const next=structuredClone(runtime.browsing);
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
 assert.equal(digest(next),readerFlow.compiled);
 const {ports,events,records,rules}=JSON.parse(local('models/stage-ports.json'));
 next.stage.ports=ports;
 for(const [key,value] of Object.entries(events))Object.assign(next.stage.commit[key],value);
 Object.assign(next.records,records);
 Object.assign(next.rules,rules);
 const replacement=shortLocals(local('src/stage-ports.js').replaceAll(/\n */g,'')).text;

 const found={};
 for(const node of parse(replacement,{ecmaVersion:'latest'}).body){
  const name=node.id.name,prefix='async function '+name+'(';
  const indexes=parts.flatMap((part,i)=>typeof part==='string'&&part.includes(prefix)?[i]:[]);
  assert.equal(indexes.length,1);
  const [index]=indexes,text=parts[index],start=text.indexOf(prefix);
  assert.equal(start,text.lastIndexOf(prefix));
  const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
  assert.equal(sha(text.slice(start,end)),stageDigests[name]);
  const body=replacement.slice(node.start,node.end);
  found[name]=sha(body);
  parts[index]=text.slice(0,start)+body+text.slice(end);
 }
 assert.deepEqual(found,portDigests);
 assert.equal(digest(next),stagePorts.compiled);
 assert.equal(sha(canonical(next)),stagePorts.rules);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(equal[1],readerFlow.compiled);
  equal[1]=stagePorts.compiled;
 });
 return ()=>{runtime.browsing=next};
}
