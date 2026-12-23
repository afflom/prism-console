import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
import {marker,fixed,compiled,rules} from '../verifier/account-control.mjs';
import {controllerProjection} from './controller-projection.mjs';
import {shortLocals} from './local-names.mjs';
const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
export function installAssistantRegistration(source,lib,host){
 const model=structuredClone(source.runtime.accountControl);
 assert.equal(sha(canonical({...model,photoPixels:160})),rules);
 const changes=JSON.parse(file('models/assistant-registration.json'));
 model.type=changes.type;
 Object.assign(model.steps,changes.steps);
 Object.assign(model.rules,changes.rules);
 const digest=host.blake3Hex(Buffer.from(canonical({...model,photoPixels:160})));
 controllerProjection(source,lib,host).change('compiler.controller',out=>{
   const checks=out.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
   assert.deepEqual(checks.at(-2),fixed(compiled));
   checks.splice(-2,1,fixed(digest));
 });
 const parts=lib.drivers.controller,at=parts.indexOf(marker)+1;
 assert.ok(at>0);
 const start='async function registerAssistantToAccount(',end='function setOnboardingStep(';
 const prior=file('src/account-control.js');
 const section=prior.slice(prior.indexOf(start),prior.indexOf(end));
 const generate=section.slice(section.indexOf('async function generateAndRegisterAgent('));
 // Account identity must survive the asynchronous key generation and export.
 const next=file('src/assistant-registration.js')+generate
   .replace('const {generated,',"const identity=privateIdentity();accountStep('unlocked',{identity});const {generated,")
   .replace('const upd=',"accountStep('same',{identity});const upd=")
   .replace('const owner=',"accountStep('same',{identity});const owner=");
 const compact=s=>shortLocals(s.replaceAll('\n','')).text;
 const old=compact(section);
 assert.equal(parts[at].split(old).length,2,'Unexpected assistant registration adapter');
 parts[at]=parts[at].replace(old,()=>compact(next));
 return ()=>{source.runtime.accountControl=model};
}
