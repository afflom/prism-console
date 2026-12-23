import {sharedEditorImage} from '../verifier/proposal-decisions.mjs';
const sharedEditor=process.argv[2]==='--shared-editor';
// Independent checks on the emitted functions. Use a simulated reviewer and signer.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
import {choiceSites,editorChoicesImage,proposalEditorImage} from '../verifier/editor-choices.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {classifyCallbacks} from '../verifier/runtime-interface.mjs';

const integrated=process.argv[2]==='--proposal-editor';
const raw=readFileSync(sharedEditor?'build/shared-editor.json':integrated?'build/proposal-editor.json':'build/editor-choices.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),sharedEditor?sharedEditorImage:integrated?proposalEditorImage:editorChoicesImage);
const image=JSON.parse(raw),page='/manager-app.js',source=image.assets[page].bodyText;
const plan=JSON.parse(image.assets[sourcePath].bodyText).runtime.signingJourney;
const tree=parse(source,{sourceType:'module',ecmaVersion:'latest',locations:true});
const functions=tree.body.map(n=>n.declaration??n);
const code=['compileLiveBundlesInPrism','deskAct','deskValue','deskPut','journeyStep','journeyIs','handoffRule','graphValue','requireMatch'].map(name=>{
 const matches=functions.filter(n=>n.id?.name===name);
 assert.equal(matches.length,1,name);
 return source.slice(matches[0].start,matches[0].end);
}).join('\n');
let selected,identity,signs=0;
const head=()=>({version:3}),intent={release:'one'},prepared={envelope:'test'},proof={accepted:true};
const env={
 signing:plan,reviewProtocol:{},sameRecord:isDeepStrictEqual,privateIdentity:()=>identity,
 deskRun:(...args)=>args,proposalHead:head,
 proposalReview:()=>({authorize:(a,b,read,current,sign)=>{
  assert.equal(a,prepared);assert.equal(b,intent);assert.equal(read,head);
  selected();
  assert.deepEqual(current(),{...intent,vars:facts.vars,signer:facts.owner});
  return sign('fixture',proof);
 }}),
 signPaeB64:value=>{assert.equal(facts.proved,proof);signs++;return value}
};
const {compileLiveBundlesInPrism,deskAct,deskValue}=Function(...Object.keys(env),code+'\nreturn {compileLiveBundlesInPrism,deskAct,deskValue}')(...Object.values(env));
assert.deepEqual(await compileLiveBundlesInPrism(),['compile',{}]);
const edit={prism:'abc',op:'write',uri:'first',payload:{id:'one'}};
const others=[{...edit,prism:'xyz'},{...edit,op:'read'},{...edit,payload:{id:'two'}},{...edit,uri:'one',payload:{}}];
const rows=[edit,...others];
const match=(items,against)=>deskValue(['matching','items','against','desk.callbacks.edited'],{desk:plan,items,against});
assert.deepEqual(match(rows,[edit]),[edit,others[3]]);
assert.deepEqual(match(rows,[]),[]);
assert.deepEqual(match(rows,[others[1],others[1]]),[others[1]]);
assert.deepEqual(match([{prism:'a,b',op:'c'}],[{prism:'a',op:'b,c'}]),[]);
let facts;
for(const change of [()=>identity='other',()=>facts.selected='other',()=>facts.state.custody.publicKeyRaw='other',()=>delete facts.state.custody.keyPair.privateKey,()=>{}]){
 identity='alice';selected=change;
 facts={desk:plan,intent,vars:{id:1},owner:identity,selected:'draft',draft:'draft',signer:'key',state:{custody:{keyPair:{privateKey:true},publicKeyRaw:'key'}}};
 const result=deskAct('authorize',[prepared,intent,'intended','proved'],facts);
 if(identity==='alice'&&facts.selected==='draft'&&facts.state.custody.publicKeyRaw==='key'&&facts.state.custody.keyPair.privateKey){
  assert.equal(await result,'fixture');
 }else{
  await assert.rejects(result,/Draft or account changed/);
  assert.ok(!Object.hasOwn(facts,'proved'));assert.equal(signs,0);
 }
}
assert.equal(signs,1);
const snapshot=primitiveReviewSnapshot(image);
const original=classifyCallbacks(image).modules.find(m=>m.path===page).rows;
const group=rows=>rows.find(r=>r.entry==='rebuildWorkspace').callbacks;
const bare=structuredClone(original);
for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
assert.equal(choiceSites.length,7);
for(const [,name,hash,category,[owner]] of choiceSites){
 const find=rows=>group(rows).find(c=>c.sha256===hash);
 assert.equal(find(original).name,name);
 assert.deepEqual(find(original).reviewed,{owner,category});
 for(const change of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
  const rows=structuredClone(bare);
  change(find(rows));
  assert.throws(()=>snapshot(page,rows,tree),/Unreviewed host helper|Moved host helper/);
 }
}
console.log('Compile, edit matching, four stale refusals, proof before sign, and 14 site refusals passed');
