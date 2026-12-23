// Move the 17 workflow functions in src/journey-readback.js
// (recordAccountAction group) into runtime.journeyReadback ({flows, flowWrites})
// on combined-browser (72effce9) without touching 72effce9 or releaseReview.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {compiled,fixed,marker} from '../verifier/journey-readback.mjs';
import {controllerProjection} from './controller-projection.mjs';
import {shortLocals} from './local-names.mjs';

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

export function installReadbackFlows(source,lib,host){
 const old=source.runtime.journeyReadback;
 assert.ok(old&&!Object.hasOwn(old,'flows'));
 const {flows,flowWrites}=JSON.parse(file('models/readback-flows.json'));
 const model={...old,flows,flowWrites};
 const hash=m=>host.blake3Hex(Buffer.from(canonical(m)));
 const {change}=controllerProjection(source,lib,host);
 const checkIndex=source.runtime.browserProbes?3:2;
 change('compiler.controller',output=>{
  const guards=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  assert.deepEqual(guards[checkIndex],fixed(compiled));
  guards[checkIndex]=fixed(hash(model));
 });
 const parts=lib.drivers.controller,i=parts.indexOf(marker)+1;
 assert.ok(i>0);
 const raw=file('src/readback-flows.js');
 assert.ok(!raw.includes('RegExp'),'Staging refuses a pattern that is made at run time');
 const compact=shortLocals(raw.replace(/^ *\/\/.*\n/gm,'').replaceAll(/\n */g,'')).text;
 const recDecl='function recordAccountAction(';
 const recEnd='async function observeAccount(';
 assert.equal(compact.split(recDecl).length,2);
 assert.equal(compact.split(recEnd).length,2);
 const recStart=compact.indexOf(recDecl),recStop=compact.indexOf(recEnd);
 const recBlock=compact.slice(recStart,recStop);
 const mainBlock='let stageObservation=null;const handoffActions=new Map();'+compact.slice(0,recStart)+compact.slice(recStop);

 const text=parts[i];
 const a=text.indexOf('function recordAccountAction(');
 const b=text.indexOf('function readbackRule(',a);
 const c=text.indexOf('async function readbackReport(',b);
 const d=text.indexOf('function releaseReview(',c);
 assert.ok(a>0&&b>a&&c>b&&d>c,'Readback boundaries not found');
 assert.ok(text.slice(0,a).includes('const accountPage='));
 assert.ok(text.slice(b,c).includes('function readbackCall('));
 parts[i]=text.slice(0,a)+recBlock+text.slice(b,c)+mainBlock+text.slice(d);
 return ()=>{source.runtime.journeyReadback=model};
}
