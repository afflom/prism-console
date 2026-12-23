import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fixtureBinding} from './rehearsal-ledger.mjs';
// Disposable rehearsal only. Never widen the production runtime review.
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
import {verifyHandleBrowser} from '../verifier/handle-browser.mjs';
import {identityPart,verifyIdentityBrowser} from '../verifier/identity-browser.mjs';
import {readTestnetOrigin} from '../verifier/testnet-origin.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const sha=raw=>createHash('sha256').update(raw).digest('hex');
const originPin='4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90';
const edge='/artifacts/edge-translator-shim.js',browser='/manager-app.js';
const read=(image,path)=>JSON.parse(image.assets[path].bodyText);
const guard=source=>source.runtime.services['compiler.edgeHost'].output.checks.filter(c=>c.error==='INVALID_INTEROP_POLICY');
function inspect(text,name,policy){
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const declarations=tree.body.flatMap(n=>n.declarations||[]).filter(d=>d.id.name===name);
 assert.equal(declarations.length,1,name);
 const {start,end}=declarations[0].init;
 assert.equal(text.slice(start,end),JSON.stringify(policy),name);
 if(name==='identityPolicy'){
   verifyIdentityBrowser(tree,text,policy);
   return;
 }
 return [...(policy.peerAddress?['peerAddress']:[]),'projectionActor','projectionBytes','projectionRequest'].map(id=>{
   const nodes=tree.body.filter(n=>n.id?.name===id);
   assert.equal(nodes.length,1,id);
   return text.slice(nodes[0].start,nodes[0].end);
 });
}
export function isolatedIdentity(path){
 const raw=readFileSync(path);
 const parents=new Map([
   ['a90056ef051ab03a53e33dc0205b828d2eca73d1da6a374061d7b86a26a400b7',['live-version','4381b08108de40760763a26e5b04432b5764419dddb11b37ee9278ce1cee71ba']],
   ['f1095ed2cb20b8abfb2ff5639e04a0f4ab3cf7648b831dc36e190f77e8eac7c1',['issuer-browser-checks','5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757']],
   ['63210fd15e75860c1b3439d6b317f3e6baca447b6e789ad8c2887fa1545a7b49',['issuer-browser-checks','5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757']],
   ['2faa484a3e616e00663b091d00703b9699f6c54285b4ad62c8771f8632c1d520',['issuer-registration','d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56']],
   ['97d445f62fa89fe761693df4287424f01e9924524571e674145fe7bd732c62bb',['issuer-requests','493f4ccdb15df8adb865e6ff8ceef0baf6f517ef04a2ab473e2efef14062453e']],
   ['ad5d42da0af0023104c988e5ae0f1c3a6fc1f2835ff94f5d3fcee07971a1cd1c',['transaction-editor','263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e']],
   ['7aed16fbc0b612dfc280ce97622bcde83b25beca3faad01ebc23d7e727593c6d',
    ['handoff-transaction','1b67562fdfb03ce257154b2e1ae71c517302b4833ea36176a16c2531d5a600b1']],
   ['a54154f225e101dd7f3d33eb2ca72dfb6fa66358766c0c25bd15e1c8ebfd3a27',
    ['custody-commit','cc6c9f96b9987a6790b932ae95aa2777bd2d8461bf5466dd1c90a7b9ed77163e']],
   ['f440024de065d4c773976c57ec93d99ff8003e053c5681081b61035b6ca86dd2',
    ['peer-address','760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65']],
   ['bc92b613bd00f0468b122da0e476d741ca1d4003d95ed5408566c22f7f276951',
    ['identity-browser','398d347aa93b5d06d0267db416c1855e2b5f94f21ad8af137a85faf676461449']],
   ['9de86d5cdcd97990484b010545d31aa02bd75be8677eb9974561fb69f0768b27',
    ['handle-browser','fcbc698585dca99b1952f0257a6666efd80722f675c971a809c5585b90d3cac6']]
 ]);
 const entry=parents.get(sha(raw));
 assert.ok(entry,'Unreviewed isolated workspace');
 const [stem,digest]=entry,base=readFileSync('build/'+stem+'.json');
 assert.equal(sha(base),digest);
 const model=readFileSync('tests/replay-bound-origin.json');
 const {peerAudience}=readTestnetOrigin(model,originPin);
 const image=JSON.parse(raw),parent=JSON.parse(base);
 const original=read(parent,sourcePath),source=read(image,sourcePath);
 const production=original.runtime.interop,policy={...production,audience:peerAudience};
 assert.deepEqual(source.runtime.interop,policy);
 const expected=guard(original);
 assert.equal(expected.length,1);
 const projection=expected[0].unless.$all.at(-1).$equal[1].$canonical;
 const own=name=>({[name]:{$get:[{$input:'peer'},name]}});
 assert.deepEqual(projection,{...production,...own('maxAgeSeconds'),...production.exchange?{...own('exchange'),...own('decisions')}:{}});
 projection.audience=peerAudience;
 assert.deepEqual(guard(source),expected);
 const {drivers}=read(image,'/artifacts/prism-runtime-library.json');
 assert.throws(()=>identityPart(source,drivers),/Unreviewed identity policy/);
 assert.throws(()=>runtimeReview(image),/Unreviewed identity policy/);
 // Check the same marker and extraction against the production model in memory.
 assert.deepEqual(identityPart({runtime:{...source.runtime,interop:production}},drivers),[JSON.stringify(production)]);
 if(['custody-commit','handoff-transaction','transaction-editor','issuer-requests','issuer-registration','issuer-browser-checks','live-version'].includes(stem)){
   const script=image.assets[browser].bodyText;
   assert.equal(verifyHandleBrowser(parse(script,{ecmaVersion:'latest',sourceType:'module'}),script),true);
 }
 inspect(image.assets[browser].bodyText,'identityPolicy',policy);
 assert.deepEqual(inspect(image.assets[edge].bodyText,'INTEROP',policy),inspect(parent.assets[edge].bodyText,'INTEROP',production));
 return image;
}

export async function withLedger(kernel,run){
 const dir=mkdtempSync(join(tmpdir(),'identity-ledger-'));
 const counts={probes:0,reads:0,writes:0};
 try{
   const {env,close}=fixtureBinding(dir,'identity',kernel.publisherDirectory,counts);
   try{
     kernel.workspaceLedger=env.PRISM_WORKSPACE_LEDGER;
     kernel.ledgerId=env.PRISM_LEDGER_ID;
     await run();
     assert.equal(counts.writes,1);
     assert.ok(counts.reads>0);
     console.log('Isolated ledger',counts);
   }finally{close()}
 }finally{rmSync(dir,{recursive:true,force:true})}
}
