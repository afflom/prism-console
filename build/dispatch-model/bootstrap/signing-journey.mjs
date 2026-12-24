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
import {shape} from '../verifier/name-uses.mjs';
import {shortLocals} from './local-names.mjs';
import {addLimit,changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const pack=x=>Buffer.from(JSON.stringify(x)),hash=x=>createHash('sha256').update(x).digest('hex');
const input=$input=>({$input}),op='setWriteAttempts',[min,max]=limits;

// The code that this step replaces, as compared by tests/signing-journey.mjs.
// A size pass before this step may spell its local names differently.
const replaced='22a507d2695d11647ed753b6b0b142e2629add6a9ceb14ef9c4348883883e4c0';
// Add one more bounded number to the edit plan. Its size is limited, so every
// direct setting shares one table for its range, its model and its key.
function addWriteLimit(plan){
 const name=input('input.op'),value=input('input.value'),match={$equal:[name,op]},get=(...keys)=>({$get:keys}),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 plan.bindings.find(([key])=>key==='allowed')[1].$get[0].$data[op]=[];
 plan.checks.find(c=>c.error==='UNSUPPORTED_EDIT').unless.$all.find(c=>c.$let?.[0]?.[0]==='limitRange').$let[0][1].$get[0].$data[op]=[min,max];
 const decision=plan.value.$branch,other=plan.bindings.find(([key])=>key==='nonTextEdit')[1].$any;
 // Two lists say which operations set a value. Each is a map or a set of tests.
 for(const list of [decision[0].$any??[decision[0]],other]){
   const map=list.find(t=>t.$present?.$get?.[0].$data&&same(t.$present.$get[1],name))?.$present.$get[0].$data;
   if(map&&list!==decision[0].$any)map[op]=true;else list.push(match);
 }
 const models=[],visit=x=>{if(!x||typeof x!=='object')return;if(x.$data?.setDraftFrameLimit==='draftSigning')models.push(x.$data);Object.values(x).forEach(visit)};
 visit(decision[1]);
 let fields;
 if(models.length){
   const find=x=>{if(!x||typeof x!=='object')return;if(x.$data?.setDraftFrameLimit==='maxBytes')fields=x.$data;Object.values(x).forEach(find)};find(decision[1]);
   for(const model of models)model[op]='signingJourney';
   assert.ok(fields);fields[op]='attempts';return;
 }
 // Two joined limits come first, then the signing limit, then the rest.
 let at=decision[1].$branch;
 while(!same(at[0].$any?.[1],{$equal:[name,'setReviewPartLimit']}))at=at[2].$branch;
 const [limits,split,rest]=at,[refresh,release,review]=split.$branch,[draft,frame,fallback]=rest.$branch,table={},keys={};
 assert.deepEqual(limits.$any,[refresh,{$equal:[name,'setReviewPartLimit']}]);
 for(const [test,action] of [[refresh,release],[draft,frame],[match,{target:get(input('root'),'runtime','signingJourney'),key:'attempts',value}]]){
   const model=action.target.$get[2];assert.deepEqual(action,{target:get(input('root'),'runtime',model),key:action.key,value});
   table[test.$equal[1]]=model;keys[test.$equal[1]]=action.key;
 }
 assert.deepEqual(Object.keys(table),['setReleaseRefresh','setDraftFrameLimit',op]);
 const model=get({$data:table},name);
 at.splice(0,3,{$present:model},{target:get(input('root'),'runtime',model),key:get({$data:keys},name),value},{$branch:[limits.$any[1],review,fallback]});
}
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
 assert.equal(hash(shape(text.slice(start,end))),replaced,'The console code here is not the code that was compared');
 const slot='987654321',code=local('src/signing-journey.js').replace(marker,slot),dense=code.replaceAll('\n','');
 assert.equal(shape(dense),shape(code));
 const [head,tail,...more]=shortLocals(dense).text.split(slot);assert.ok(tail&&!more.length);
 parts.splice(at,1,text.slice(0,start)+head,marker,tail+text.slice(end));
 const change=changer(source,lib,host);
 addLimit(source,(service,apply)=>change(service,service==='compiler.editDecision'?addWriteLimit:apply),{op,label:`Tries for a signed write (${min}–${max})`,min,max,model:'signingJourney',key:'attempts',after:'setDraftFrameLimit'});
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
   // The compiler refuses any other rule set before it emits the console. A
   // service has eight checks at most, so this one joins the projection's.
   output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.push({$equal:[{$blake3:{$canonical:{$with:[field.$json,{attempts:model.attempts}]}}},host.blake3Hex(Buffer.from(canonical(model)))]});
 });
}

const option=name=>{const at=process.argv.indexOf(name);return at<0?null:process.argv[at+1]};
if(process.argv[1]===fileURLToPath(import.meta.url)){
 // --bundle takes a later integrated image. The default is the compared one.
 const raw=readFileSync(option('--bundle')??'build/release-selection.json');
 if(!option('--bundle'))assert.equal(hash(raw),JSON.parse(local('../../docs/evidence/release-selection-native.json')).after);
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
 writeFileSync(option('--out')??'build/signing-journey.json',child);
 console.log(hash(child),child.length,child.length-raw.length);
}
