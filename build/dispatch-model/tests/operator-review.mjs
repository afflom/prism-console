// Check the operator file, then run the reviewer stages from it. A local worker
// with its own made-up ledger stands in for the installation. No publisher is
// contacted.
// node --test tests/operator-review.mjs
// node --expose-gc --max-old-space-size=2400 tests/operator-review.mjs DIRECTORY STAGE
// The second form follows independent-review.mjs setup. DIRECTORY is a private
// directory outside the checkout. Run lineage and evidence, then save, then
// reopen and successor.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {fixtureDirectory} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {installation,load,manager,newKey,replay,reviewerSubject,root,sha,signWith,url,worker} from './independent-review-session.mjs';
import {openOperator,operatorInputs,operatorRun} from './independent-review-operator.mjs';
import {runStage} from './independent-review.mjs';

const origin='https://operator.test',ledgerSha256=sha('separate operator ledger');
const identity={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:sha('made-up receipt'),ledgerSha256};
const operatorFile=({owner,reviewer,directory,first,second,assembler,running,head},testnet)=>({type:'prism.review.operator.v1',origin,identity,directory,
 subject:reviewerSubject,root,release:manager,accounts:{owner,reviewer},references:{first,second,assembler},
 testnet:{name:testnet,head,instance:running.bundleBlake3}});
const [dir,stage]=process.argv.slice(2);
if(dir){
 const session=load('session'),file=join(dir,'operator.json'),posts=name=>join(dir,'posts-'+name+'.json');
 if(!fs.existsSync(file))fs.writeFileSync(file,JSON.stringify(operatorFile(session,'independent-review')),{mode:0o600,flag:'wx'});
 // The stand-in keeps the ledger. The stages know only the operator file.
 await replay(session.posts);
 for(const name of {save:['evidence'],reopen:['evidence','save'],successor:['lineage']}[stage]??[])await replay(JSON.parse(fs.readFileSync(posts(name))));
 const before=capturedPosts.length,installed=installation(stage==='successor'?manager:root),{transport}=await worker(installed,session.directory);
 let requests=0;
 const send=async(address,init)=>{
   assert.equal(address.href,origin+'/mcp');requests++;
   // This image knows only the stable address, so the stand-in maps the origin.
   const {body,status,headers}=await transport(url,init),own=new Headers(headers);
   own.set('x-prism-ledger',ledgerSha256);return new Response(body,{status,headers:own});
 };
 const run=operatorRun(file,send);assert.equal(run.signer,undefined);
 const args=[];
 if(stage==='save'){
   const {payloadType,payloadBase64,dssePaeBase64}=run.load('signing-request').signingRequest;args.push(join(dir,'envelope.json'));
   fs.writeFileSync(args[0],JSON.stringify({payloadType,payloadBase64,publicKeyRaw:session.signer.x,signatureBase64:signWith(session.signer,Buffer.from(dssePaeBase64,'base64')).toString('base64')}),{mode:0o600});
 }
 await runStage(stage,run,...args);
 const written=capturedPosts.slice(before);fs.writeFileSync(posts(stage),JSON.stringify(written),{mode:0o600});
 // Compare with what the fixture stage concluded about the same revisions.
 const same=(name,fields)=>{const [ours,theirs]=[run.load(name),load(name)];for(const field of fields)assert.deepEqual(ours[field],theirs[field],name+' '+field);return ours};
 const build=['trustedRoot','installation','baseSource','sourceBlake3','bundleSha256','returnedSha256','kernelSha256','component','operations','ancestorOperations','assets','reference','releaseReady'];
 if(stage==='lineage')assert.equal(same('lineage',build).ledgerWrites,written.length);
 if(stage==='successor'){assert.equal(same('successor',[...build,'testnet']).ledgerWrites,0);assert.equal(written.length,0)}
 if(stage==='evidence')assert.equal(run.load('signing-request').steps[0].ledgerWrites,written.length);
 if(stage==='save')assert.equal(run.load('evidence-session').steps[2].ledgerWrites,written.length);
 if(stage==='reopen'){same('evidence',['origin','signer','reopened']);assert.equal(written.length,0)}
 console.log('Finished',stage,'with',requests,'requests and',written.length,'ledger entries.');
}else{
 const owner={account:'uor://review-owner',key:newKey(),draftKey:newKey().x},reviewer={key:newKey(),draftKey:owner.draftKey},signer=newKey();
 const at=(prefix,n)=>prefix+'-'+sha(prefix+n)+'@'+sha('record'+n),valid=()=>structuredClone(operatorFile({owner,reviewer,
   directory:fixtureDirectory({subject:reviewerSubject,role:'maintainer',publicKey:{raw:signer.x}}),
   first:at('edit',1),second:at('edit',2),assembler:at('assembler',3),head:sha('head'),running:{bundleBlake3:'blake3:'+sha('instance')}},'review'));
 test('accepts complete operator inputs',()=>{
   const {release,testnet,signer}=operatorInputs(valid());
   assert.equal(release,manager);assert.equal(testnet.name,'review');assert.equal(signer,undefined);
   const signed=valid(),{x}=signed.accounts.reviewer.key;signed.accounts.reviewer={draftKey:owner.draftKey,key:{x},token:'signed-in'};
   assert.equal(operatorInputs(signed).reviewer.token,'signed-in');
 });
 for(const [name,change,reason] of [
   ['a signing key',v=>{v.signer=signer},/Unknown operator input signer/],
   ['a missing release',v=>{delete v.release},/Missing operator input release/],
   ['one digest for both generations',v=>{v.release=v.root},/strictly unequal/],
   ['another file type',v=>{v.type='prism.review.operator.v2'},/strictly equal/],
   ['a fixture identity',v=>{v.identity.kind='fixture'},assert.AssertionError],
   ['an unlisted reviewer',v=>{v.subject='uor://unlisted'},/must name one reviewer/],
   ['a revoked reviewer',v=>{v.directory.issuedCertificates[0].certificate.revoked=true},/revoked/],
   ['a contributor',v=>{v.directory.issuedCertificates[0].certificate.role='contributor'},/Only a maintainer/],
   ['a shared reviewer key',v=>{const [row]=v.directory.issuedCertificates;v.directory.issuedCertificates.push({...row,certificate:{...row.certificate,subject:'uor://other'}})},/Another subject has the reviewer key/],
   ['the owner as signer',v=>{v.directory.issuedCertificates[0].certificate.publicKey.raw=owner.key.x},/need separate keys/],
   ['the reader as owner',v=>{v.accounts.reviewer.key=owner.key},/need separate keys/],
   ['an account without a credential',v=>{delete v.accounts.reviewer.key.d},/access token or its private key/],
   ['a missing draft key',v=>{delete v.accounts.owner.draftKey},/Missing operator input draftKey/],
   ['a shortened reference',v=>{v.references.first=v.references.first.slice(0,40)},/full edit reference/],
   ['a reference of another kind',v=>{v.references.assembler=v.references.first},/full assembler reference/],
   ['a command option as a reference',v=>{v.references.second='--component'},/full edit reference/],
   ['a command option as a Testnet name',v=>{v.testnet.name='--component'},/Testnet name/],
   ['a shortened Testnet head',v=>{v.testnet.head=v.testnet.head.slice(0,16)},/Testnet head/]
 ])test('refuses '+name,()=>{const value=valid();change(value);assert.throws(()=>operatorInputs(value),reason)});
 test('reads only a private file outside the checkout',()=>{
   const temp=fs.mkdtempSync(join(tmpdir(),'prism-operator-')),file=join(temp,'operator.json'),inside='build/operator-review-check.json';
   try{
     fs.writeFileSync(file,JSON.stringify(valid()),{mode:0o600});
     const opened=openOperator(file);opened.store('note',{a:1});assert.deepEqual(opened.load('note'),{a:1});
     fs.writeFileSync(inside,JSON.stringify(valid()),{mode:0o600});
     assert.throws(()=>openOperator(inside),/outside the checkout/);
     if(process.platform!=='win32'){
       const link=join(temp,'link.json');fs.symlinkSync(fs.realpathSync(inside),link);
       assert.throws(()=>openOperator(link),/outside the checkout/);
       assert.equal(fs.statSync(join(temp,'independent-review-note.json')).mode&0o077,0);
       fs.chmodSync(file,0o644);assert.throws(()=>openOperator(file),/Only the operator may read/);
     }
   }finally{fs.rmSync(inside,{force:true});fs.rmSync(temp,{recursive:true,force:true})}
 });
 test('keeps operator files out of checkout directories beginning with two dots',()=>{
   const root=fs.realpathSync(new URL('../../../',import.meta.url));
   const dir=fs.mkdtempSync(join(root,'..operator-'));
   try{
     const file=join(dir,'operator.json');
     fs.writeFileSync(file,JSON.stringify(valid()),{mode:0o600});
     assert.throws(()=>openOperator(file),/outside the checkout/);
   }finally{fs.rmSync(dir,{recursive:true,force:true})}
 });
 test('refuses the stable origin before any request',()=>{
   let requests=0;
   const value=valid();value.origin='https://prism.uor.foundation';
   const temp=fs.mkdtempSync(join(tmpdir(),'prism-operator-'));
   return (async()=>{try{
     fs.writeFileSync(join(temp,'operator.json'),JSON.stringify(value),{mode:0o600});
     await assert.rejects(async()=>operatorRun(join(temp,'operator.json'),()=>{requests++}).open(),/not to stable/);assert.equal(requests,0);
   }finally{fs.rmSync(temp,{recursive:true,force:true})}})();
 });
}
