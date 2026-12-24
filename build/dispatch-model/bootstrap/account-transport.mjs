import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {marker} from '../verifier/account-control.mjs';
import {viewGuard} from '../verifier/account-views.mjs';
import {controllerProjection} from './controller-projection.mjs';
import {shortLocals} from './local-names.mjs';
const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

export function installAccountTransport(source,lib,host){
 const old=source.runtime.accountControl;
 assert.equal(old.type,'prism.account.control.v3');
 const model={...old,type:'prism.account.control.v4',transport:JSON.parse(file('models/account-transport.json'))};
 const hash=m=>host.blake3Hex(Buffer.from(canonical(m)));
 const {change}=controllerProjection(source,lib,host);
 change('compiler.controller',output=>{
   const guards=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
   assert.deepEqual(guards.at(-2),viewGuard(hash(old)));
   guards.splice(-2,1,viewGuard(hash(model)));
 });
 const parts=lib.drivers.controller,i=parts.indexOf(marker)+1;
 assert.ok(i>0);
 const prior=file('src/account-control.js'),compact=s=>shortLocals(s.replaceAll('\n','')).text;
 const block=compact(prior.slice(prior.indexOf('async function delegatedQuery('),prior.indexOf('async function readOwnAccount(')));
 assert.equal(parts[i].split(block).length,2,'Changed delegated query');
 parts[i]=parts[i].replace(block,()=>compact(file('src/account-transport.js')));
 return ()=>{source.runtime.accountControl=model};
}
