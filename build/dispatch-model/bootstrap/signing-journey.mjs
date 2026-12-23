// Move the signing, review queue and publishing decisions out of the browser
// controller. The model holds every request, check, message, card, sort order
// and retry rule. The remaining functions call Prism and apply those rules.
import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {marker,field,projection,limits} from '../verifier/signing-journey.mjs';
import {marker as handoffMarker} from '../verifier/handoff-review.mjs';
import {shortLocals} from './local-names.mjs';
import {addLimit,changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const pack=x=>Buffer.from(JSON.stringify(x)),hash=x=>createHash('sha256').update(x).digest('hex');
const input=$input=>({$input}),op='setWriteAttempts',[min,max]=limits;

// Decoded source and library in, edited in place. Install it after the handoff
// review, whose checks it uses.
export function installSigningJourney(source,lib,host){
 assert.ok(source.runtime.handoffReview&&!source.runtime.signingJourney);
 const model=JSON.parse(local('models/signing-journey.json')),selection=source.runtime.releaseSelection;
 // The console and the servers name the same package record.
 if(selection)assert.ok(model.staging.package.endsWith(selection.tags.package));
 source.runtime.signingJourney=model;
 const parts=lib.drivers.controller,from='async function waitForCausalWrite(',to='export async function loadPlatformData(';
 const at=parts.findIndex(p=>typeof p==='string'&&p.includes(from)),text=parts[at],start=text.indexOf(from),end=text.indexOf(to);
 assert.ok(end>start&&text.split(from).length===2);
 const prior=text.slice(start,end),read=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const kept=Object.fromEntries(read(prior).body.map(n=>[n.id?.name,prior.slice(n.start,n.end)]));
 // These six already hold no choice of their own, so they stay as they are.
 const slot='987654321',code=local('src/signing-journey.js').replace(/@(\w+)@/g,(_,name)=>kept[name]).replace(marker,slot),dense=code.replaceAll('\n','');
 const tree=text=>JSON.stringify(read(text),(k,v)=>['start','end'].includes(k)?undefined:v);
 assert.equal(tree(dense),tree(code));
 const [head,tail,...more]=shortLocals(dense).text.split(slot);assert.ok(tail&&!more.length);
 parts.splice(at,1,text.slice(0,start)+head,marker,tail+text.slice(end));
 const change=changer(source,lib,host);
 addLimit(source,change,{op,label:`Tries for a signed write (${min}–${max})`,min,max,model:'signingJourney',path:['retry'],key:'attempts',after:'setDraftFrameLimit'});
 let passed=0;
 change('compiler.assetDocuments',output=>(function visit(x){
   if(!x||typeof x!=='object')return;
   if(x.handoffReview&&x.partitionPlan){x.signingJourney=projection;passed++;return}
   Object.values(x).forEach(visit);
 })(output));
 assert.equal(passed,1);
 change('compiler.controller',output=>{
   let branch=output.value.$map.select.$branch;
   while(branch[0].$equal?.[1]!==handoffMarker)branch=(branch[0].$equal?.[0]?.$type?branch[1]:branch[2]).$branch;
   branch[2]={$branch:[{$equal:[input('piece'),marker]},field,branch[2]]};
   // The compiler refuses any other rule set before it emits the console.
   const rules=field.$json,retry={$get:[rules,'retry']};
const same={$equal:[{$blake3:{$canonical:{$with:[rules,{retry:{$with:[retry,{attempts:model.retry.attempts}]}}]}}},host.blake3Hex(Buffer.from(canonical(model)))]};
   // A service has eight checks at most, so this one joins the projection's.
   output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.push(same);
 });
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const raw=readFileSync('build/release-selection.json');
 assert.equal(hash(raw),JSON.parse(local('../../docs/evidence/release-selection-native.json')).after);
 const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
 const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 installSigningJourney(source,lib,host);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});assets.set(library,{body:pack(lib)});
 // The installed compiler emits the new kernel, which then projects its own
 // distribution, so the intermediate one is never served.
 const build=async kernel=>{
   const r=await (await boot(host,kernel,assets))({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,300));assert.equal(r.structuredContent.releaseReady,false);return r.structuredContent.bundle;
 };
 const first=await build(wasmBytes),bundle=await build(Buffer.from(first.wasmBase64,'base64'));
 assert.ok(first.wasmBase64===bundle.wasmBase64);
 parse(bundle.assets['/manager-app.js'].bodyText,{ecmaVersion:'latest',sourceType:'module'});
 const child=pack(bundle);assert.ok(child.length<8388608);
 writeFileSync('build/signing-journey.json',child);
 console.log(hash(child),child.length,child.length-raw.length);
}
