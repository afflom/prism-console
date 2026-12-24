// The same setter handles both lock paths. Its second effect must be paired
// with the corresponding display helper and the installed dispatcher.
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {sessionPinsImage,combinedBrowserImage,combinedSessionImage,browserOrderImage,displaySessionImage} from '../verifier/signing-journey.mjs';
import {usesDisplaySession} from '../verifier/driver-instructions.mjs';
import {matchBrowsingHelpers} from '../verifier/browsing.mjs';
import {matchInteractionHelpers} from '../verifier/interaction-rules.mjs';
import {sections} from '../verifier/driver-ports.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
function load(name,pin){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),pin);
 const bundle=JSON.parse(bytes),asset=p=>bundle.assets[p].bodyText;
 const source=JSON.parse(asset('/artifacts/prism-workspace-source.json'));
 const driver=source.runtime.services['compiler.driverModule'];
 return {bundle,source,driver,text:asset('/manager-app.js'),worker:sha(asset('/artifacts/edge-translator-shim.js'))};
}
const scoped=process.argv.includes('--session-pins'),combined=scoped||process.argv.includes('--combined-session');
const base=combined?load('combined-browser',combinedBrowserImage):load('browser-order',browserOrderImage);
const next=scoped?load('session-pins',sessionPinsImage):combined?load('combined-session',combinedSessionImage):load('display-session',displaySessionImage);
assert.equal(next.worker,base.worker);
assert.ok(!usesDisplaySession(base.driver)&&usesDisplaySession(next.driver));
const setter=d=>d.output.$let[0][1].$data.stateWrites.find(w=>w.name==='sessionLocked');
const restored=structuredClone(next.driver);
const write=setter(restored);
assert.deepEqual(write.rows.splice(5),[['reference',null,'drawerRequest'],['literal',null,'session'],
 ['property',[5,6]],['invokeOne',[7,3]],['perform',[8]],['sequence',[4,9]]]);
assert.equal(write.output,10);
write.output=4;
let hits=0;
(function visit(x){
 if(!x||typeof x!=='object')return;
 if(x.drawerRequest==='drawerRequest'){hits++;delete x.drawerRequest}
 Object.values(x).forEach(visit);
})(restored);
assert.equal(hits,1);
assert.deepEqual(restored,base.driver);
const {browsing,interactionRules}=next.source.runtime;
function check(text,driver){
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 matchBrowsingHelpers(tree,text,browsing,driver);
}
check(next.text,next.driver);
for(const [text,d] of [[base.text,next.driver],[next.text,base.driver],
 [next.text.replace('if(locked)this.enter()','if(!locked)this.enter()'),next.driver]]){
 assert.throws(()=>check(text,d),scoped&&text!==base.text?/Changed browsing helper savePersonalPins/:/Changed browsing helper drawerRequest/);
}
if(scoped){
 const old=load('combined-session',combinedSessionImage);
 const split=t=>[t.indexOf('function savePersonalPins('),t.indexOf('const drawerRequest='),t.indexOf('function mergePersonalPrisms(')];
 const [a,b,c]=split(next.text),[d,e,f]=split(old.text);
 assert.equal(sha(next.text.slice(0,a)+next.text.slice(c)),sha(old.text.slice(0,d)+old.text.slice(f)));
 assert.deepEqual(next.driver,old.driver);
 for(const text of [
  next.text.slice(0,a)+old.text.slice(d,e)+next.text.slice(b),
  next.text.slice(0,b)+old.text.slice(e,f)+next.text.slice(c),
  next.text.replace('keys.delete','keys.add'),
  next.text.replace('id.startsWith(prefix)','true')
 ])assert.throws(()=>check(text,next.driver),/Changed browsing helper/);
}
for(const change of [w=>w.output=4,w=>w.rows[6][2]='enter',w=>w.rows[10][1].reverse()]){
 const source=structuredClone(next.source),driver=source.runtime.services['compiler.driverModule'];
 change(setter(driver));
 assert.ok(!usesDisplaySession(driver));
 assert.throws(()=>sections(source),assert.AssertionError);
}
function review({bundle}){
 const {callbacks,decisions}=runtimeReview(bundle);
 const browser=callbacks.modules.find(m=>m.path==='/manager-app.js');
 const sites=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 return {sites,role:browser.rows.find(r=>r.entry==='roleLabel'),open:decisions.counts.modelTargetCallbacks};
}
const a=review(base),b=review(next);
assert.throws(()=>matchInteractionHelpers(a.role,interactionRules,next.driver),/Changed interaction helper/);
assert.throws(()=>matchInteractionHelpers(b.role,interactionRules,base.driver),/Changed interaction helper/);
assert.deepEqual(b.sites,a.sites);
assert.equal(b.open,a.open+(scoped?3:2));
console.log(b.sites.length,'existing reviews unchanged,',b.open,'open callbacks');
