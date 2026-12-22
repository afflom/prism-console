import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {chromium} from 'playwright';
import {parse} from 'acorn';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {checkEvidenceCapacity} from './evidence-capacity.mjs';
const compact=process.argv.includes('--driver-instructions');
const profile=compact?'driver-instructions':'proposal-review';
const {installation,kernel}=await import('./'+profile+'-inputs.mjs');
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {reviewCandidate} from '../verifier/release-statements.mjs';
const read=name=>readFileSync('build/'+name+'-seed.json');
const raw=read(profile),bundle=JSON.parse(raw);
assert.equal(createHash('sha256').update(raw).digest('hex'),installation);
const assembly=verifyFormDistribution(raw,read('factor'),[],{bundle:installation,kernel},read(compact?'proposal-review':'machine-authoring'));
const script=bundle.assets['/manager-app.js'].bodyText;
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,kernel,0,new Set(),'fixture');
const graph=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const actor='uor://afflom',pair=generateKeyPairSync('ed25519'),publicKeyRaw=pair.publicKey.export({format:'jwk'}).x;
const claim='uor1.'+Buffer.from(JSON.stringify({sub:actor,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer '+claim+'.'+sign(null,Buffer.from(claim),pair.privateKey).toString('base64url');
const directory=fixtureDirectory({subject:actor,role:'maintainer',publicKey:{raw:publicKeyRaw}});
const op={op:'upsert_concern',prism:'otel',payload:{id:'proposal-review',summary:'Review the generated release statement',pattern:'pat.independent-verifier-evidence-closure'}};
const ok=r=>{assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,300));return r.structuredContent};
const outcomes=[],browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();
 await page.route('https://prism.uor.foundation/**',route=>route.fulfill({contentType:'text/html',body:'<html lang="en"></html>'}));
 await page.goto('https://prism.uor.foundation/');
 const nodes=parse(script,{ecmaVersion:'latest',sourceType:'module'}).body;
 const cryptoBlock=script.slice(script.indexOf('const UOR_TE'),script.indexOf('async function uorSha256Hex'));
 const names=['canonJsonStr','uorSha256Hex','sameRecord','requireMatch','releaseDigest','preparedStatement','graphPredicate'];
 const defs=nodes.filter(n=>(n.type==='FunctionDeclaration'&&names.includes(n.id.name))||
   (n.type==='VariableDeclaration'&&['reviewProtocol','b64d'].includes(n.declarations[0].id.name)));
 assert.equal(defs.length,names.length+2);
 await page.addScriptTag({content:cryptoBlock+'\n'+defs.map(n=>script.slice(n.start,n.end)).join('\n')});
 for(const portable of [false,true]){
   const call=await boot(host,decoded.wasmBytes,decoded.assets,portable,directory);
   const gql=async(query,variables={})=>ok(await call({query,variables},'execute_graphql','tools/call',{authorization})).data;
   const {workspace}=await gql('{workspace{revision version}}');
   const telemetry=ok(await call({operations:[op]},'prism_verify_testnet'));
   const contract=graph.graph.authoring.verification;
   const signal=structuredClone(contract.signal);
   for(const key of contract.telemetry)signal.payload[key]=telemetry[key];
   for(const explicit of [false,true]){
     const vars={expectedRevision:workspace.revision,summary:'Testnet proposal review',operations:[op,signal],...(explicit?{targetVersion:'1.53.1'}:{})};
     const q='query($r:String,$s:String,$o:JSON!'+(explicit?',$v:String':'')+'){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o'+(explicit?',targetVersion:$v':'')+')}';
     const prepared=(await gql(q,{r:vars.expectedRevision,s:vars.summary,o:vars.operations,...(explicit?{v:vars.targetVersion}:{})})).prepareGraphDeltaStatement;
     assert.ok(prepared?.paeBase64,'Missing prepared statement');
     const version=explicit?vars.targetVersion:'1.53.0';
     const statement=JSON.parse(Buffer.from(prepared.payloadBase64,'base64'));
     reviewCandidate(statement,graph.graph.handoff.target,vars.expectedRevision,vars.operations,vars.summary,version);
     const browserReview=(p,v,base)=>page.evaluate(async({p,v,base})=>graphPredicate(p,v,base),{p,v,base});
     assert.deepEqual(await browserReview(prepared,vars,workspace.version),statement.predicate);
     await assert.rejects(browserReview(prepared,{...vars,summary:'Other draft'},workspace.version),/differs/);
     if(!explicit)await assert.rejects(browserReview(prepared,vars,'1.51.0'),/Refresh/);
     outcomes.push({engine:portable?'portable':'native',explicit,targetVersion:version,releaseKappa:statement.predicate.releaseKappa});
   }
 }
 const rebuilt=ok(await (await boot(host,decoded.wasmBytes,decoded.assets))({action:'rebuild_workspace',context:{view:'bundle'}}));
 assert.equal(createHash('sha256').update(JSON.stringify(rebuilt.bundle)).digest('hex'),installation);
 assert.equal(rebuilt.releaseReady,false);assert.equal(capturedPosts.length,0);
 const capacity=compact?checkEvidenceCapacity(read('proposal-review'),raw):undefined;
 writeFileSync('build/'+profile+'-check.json',JSON.stringify({assembly,outcomes,capacity,coldRebuild:true,ledgerWrites:0,releaseReady:false},null,2)+'\n');
}finally{await browser.close();}
