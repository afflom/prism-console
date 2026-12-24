import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {defaultCompiled,defaultHelpers,fixed,readbackContext} from '../verifier/journey-readback.mjs';
import {changer} from './handoff-review.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
export function installReadbackContext(source,lib,host){
 const old=source.runtime.journeyReadback;
 const digest=v=>host.blake3Hex(Buffer.from(canonical(v)));
 assert.equal(digest(old),defaultCompiled);
 const next={...old,context:JSON.parse(readFileSync(new URL('../models/readback-context.json',import.meta.url)))};
 const parts=lib.drivers.controller,head='function readbackIs(';
 const hits=parts.flatMap((s,i)=>typeof s==='string'&&s.includes(head)?[i]:[]);
 assert.equal(hits.length,1);
 const [index]=hits,text=parts[index],start=text.indexOf(head);
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 const original=text.slice(start,end);
 assert.equal(sha(original),new Map(defaultHelpers).get('readbackIs'));
 // Reserved values always replace caller fields. Take one fresh snapshot
 // per evaluation and keep the existing short-circuit predicate unchanged.
 const body=original.replace('const b={...c,config,terms:readback.terms,active:privateIdentity()};',
  'const b={...c},ports={configuration:config,journeyTerms:readback.terms,privateIdentity:privateIdentity()};'+
  'for(const [key,port] of Object.entries(readback.context)){if(!Object.hasOwn(ports,port)||key==="__proto__")throw Error("Unknown readback binding");b[key]=ports[port]}');
 assert.notEqual(body,original);
 const pins={rules:sha(canonical(next)),compiled:digest(next),consumer:sha(body)};
 assert.deepEqual(pins,readbackContext);
 parts[index]=text.slice(0,start)+body+text.slice(end);
 changer(source,lib,host)('compiler.controller',output=>{
  const checks=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  const at=source.runtime.browserProbes?3:2;
  assert.deepEqual(checks[at],fixed(defaultCompiled));
  checks[at]=fixed(pins.compiled);
 });
 return ()=>{source.runtime.journeyReadback=next};
}
