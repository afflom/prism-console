import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {readerActions,readerDigests,stagePorts} from '../verifier/browsing.mjs';
import {changer} from './handoff-review.mjs';
const sha=data=>createHash('sha256').update(data).digest('hex');

export function installReaderActions(source,lib,host){
 const {runtime}=source,parts=lib.drivers.controller;
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
 assert.equal(digest(runtime.browsing),stagePorts.compiled);
 const next=structuredClone(runtime.browsing);
 const {reader}=next;
 reader.actions=JSON.parse(readFileSync(new URL('../models/reader-actions.json',import.meta.url)));
 reader.tabs={start:reader.tabs.start};
 delete reader.launch;
 const prefix='function renderBrowserSurface(';
 const hits=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(prefix)?[i]:[]);
 assert.equal(hits.length,1);
 const [i]=hits,text=parts[i],start=text.indexOf(prefix);
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 const original=text.slice(start,end);
 assert.equal(sha(original),readerDigests.renderBrowserSurface);
 const a=original.indexOf('if(l===s[e.tabs.launch])');
 const b=original.indexOf('const g={},t=browseView(',a);
 assert.ok(a>0&&b>a);
 // Leave the nested display projections byte-identical.
 const choose=[
  "const j=h.appStage;let action;",
  "for(const rule of e.actions){",
  "if(s[rule.tab]!==l||rule.when&&!browseIs(rule.when,{app:j,uri:a}))continue;",
  "action=rule.action;break;}",
  "if(action==='launch'){void openPersonalAppStage(a,b);return;}",
  "if(action==='stage'){"
 ].join('');
 const updated=original.slice(0,a)+choose+original.slice(b)
  .replace('if(l===s[e.tabs.json])',"if(action==='source')")
  .replace('if(l===s[e.tabs.references])',"if(action==='links')");
 assert.deepEqual({rules:sha(canonical(next)),compiled:digest(next),display:sha(updated)},readerActions);
 parts[i]=text.slice(0,start)+updated+text.slice(end);
 changer(source,lib,host)('compiler.controller',output=>{
  const guard=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(guard[1],stagePorts.compiled);
  guard[1]=digest(next);
 });
 return ()=>{runtime.browsing=next};
}
