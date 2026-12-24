// Move what the worker decided in its own text into runtime.edgeDispatch: the
// order in which a request is offered to the handlers, the effects of a replay,
// the refusals of a tool call, the preview panel, and the worker's own answers.
// The compiler accepts only the reviewed rules.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {field,guard} from '../verifier/edge-dispatch.mjs';
import {changer} from './handoff-review.mjs';
import {shortLocals} from './local-names.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const read=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'}).body;
const nameOf=n=>n.type==='ExportDefaultDeclaration'?'default':n.id?.name;
export function changeDispatch(parts){
 const code=local('src/edge-dispatch.js').replace(/^ *\/\/.*\n/gm,'').replaceAll(/\n */g,'');
 assert.ok(!code.includes('RegExp'),'Staging refuses a pattern that is made at run time');
 // Here arguments is only ever a field of a tool call, never the list of a function.
 assert.ok(!code.includes('callFields')&&!/[^.\w]arguments(?!:)/.test(code));
 const text=shortLocals(code.replaceAll('arguments','callFields')).text.replaceAll('callFields','arguments'),made=new Map(read(text).map(n=>[nameOf(n),text.slice(n.start,n.end)]));
 const old=parts[3],lead='const interop=null',body=read(lead+old).filter(n=>n.start>=lead.length);
 // Each new function stands behind the one that calls it first.
 const after={serveGraphPreview:['spelledWith','dispatchFits','publicHost','replayEffect','replayCall'],runKernelRequest:['kernelAnswer'],renderBootstrapAnchorHtml:['serveEntry']};
 let out='',at=0;const left=new Set(made.keys()),take=name=>{assert.ok(left.delete(name),name);return made.get(name)};
 for(const n of body){
  const name=nameOf(n),behind=after[name]??[];if(!left.has(name)&&!behind.length)continue;
  const start=n.start-lead.length,end=n.end-lead.length;
  out+=old.slice(at,start)+(left.has(name)?take(name):old.slice(start,end))+behind.map(take).join('');at=end;
 }
 parts[3]=out+old.slice(at);
 assert.deepEqual([...left],[],'Missing worker function');
 return parts;
}
export function installEdgeDispatch(source,lib,host){
 const rules=JSON.parse(local('models/edge-dispatch.json'));
 assert.ok(!Object.hasOwn(source.runtime,'edgeDispatch'));
 changeDispatch(lib.drivers.edgeHost);
 changer(source,lib,host)('compiler.edgeHost',output=>{
  const check=output.checks.at(-1),tail=output.value.at(-1).$join;
  assert.equal(check.error,'INVALID_RELEASE_SELECTION');
  assert.deepEqual(tail.at(-1),{$at:[{$input:'pieces'},3]});
  check.unless={$all:[check.unless,guard(host.blake3Hex(Buffer.from(canonical(rules))))]};
  tail.splice(-1,0,';const edgeDispatch=',{$json:field});
 });
 source.runtime.edgeDispatch=rules;
}
