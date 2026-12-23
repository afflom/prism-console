// Move all 9 remaining workflow functions in runtime.accountSetup
// (src/account-progress.js & src/account-links.js) into declarative
// runtime.accountSetup ({flows, flowWrites}) on combined-browser (72effce9),
// leaving 72effce9, setupIs..progressMatches, copyTextWithFeedback,
// decodeJwtPayloadUnsafe, runCrossOsUserInteropCheck, and identityReceipt untouched.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {compiled,fixed,marker} from '../verifier/account-setup.mjs';
import {controllerProjection} from './controller-projection.mjs';
import {shortLocals} from './local-names.mjs';

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const read={ecmaVersion:'latest',sourceType:'module'};

export function installAccountSetupFlows(source,lib,host){
 const old=source.runtime.accountSetup;
 assert.ok(old&&!Object.hasOwn(old,'flows'));
 const {flows,flowWrites}=JSON.parse(file('models/account-setup-flows.json'));
 const model={...old,flows,flowWrites};
 const hash=m=>host.blake3Hex(Buffer.from(canonical(m)));
 const {change}=controllerProjection(source,lib,host);
 change('compiler.controller',output=>{
  const guards=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  const idx=source.runtime.browsing?-5:-4;
  assert.deepEqual(guards.at(idx),fixed(compiled));
  guards.splice(idx,1,fixed(hash(model)));
 });
 const parts=lib.drivers.controller;
 const i=parts.findIndex(p=>typeof p==='string'&&p.includes('function renderAccountProgress('));
 assert.ok(i>0,'Account setup workflow chunk not found');
 const raw=file('src/account-setup-flows.js');
 assert.ok(!raw.includes('RegExp'),'Staging refuses a pattern that is made at run time');
 const compact=shortLocals(raw.replace(/^ *\/\/.*\n/gm,'').replaceAll(/\n */g,'')).text;
 const split='async function getOidcLinkNonce(';
 assert.equal(compact.split(split).length,2);
 const splitAt=compact.indexOf(split);
 const mainBlock=compact.slice(0,splitAt);
 const linksBlock=compact.slice(splitAt);

 const text=parts[i];
 const startA=text.indexOf('function renderAccountProgress(');
 const endA=text.indexOf('async function copyTextWithFeedback(',startA);
 assert.ok(startA>0&&endA>startA,'Progress workflow block not found');
 const startB=text.indexOf(split,endA);
 assert.ok(startB>endA,'getOidcLinkNonce not found');
 const toggleStart=text.indexOf('async function toggleOnboardingSkip(',startB);
 assert.ok(toggleStart>startB,'toggleOnboardingSkip not found');
 const endB=parseExpressionAt(text,toggleStart,read).end;
 assert.ok(endB>toggleStart,'toggleOnboardingSkip end not found');

 const middle=text.slice(endA,startB);
 assert.ok(middle.includes('async function copyTextWithFeedback('));
 assert.ok(middle.includes('function decodeJwtPayloadUnsafe('));
 parts[i]=text.slice(0,startA)+mainBlock+middle+linksBlock+text.slice(endB);
 return ()=>{source.runtime.accountSetup=model};
}
