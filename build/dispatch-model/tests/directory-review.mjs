// Exercise the generated worker with its own kernel and disposable accounts.
// Perturb one model operand in memory at a time. No modified policy is installed.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {fixtureDirectory,loadHost,sourcePath} from './runtime.mjs';
import './fixtures.mjs';
import {verifyAuthorityHosts} from '../verifier/authority-hosts.mjs';
const raw=readFileSync('build/transaction-editor.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e');
const bundle=JSON.parse(raw),edge='/artifacts/edge-translator-shim.js',script=bundle.assets[edge].bodyText;
const tree=parse(script,{ecmaVersion:'latest',sourceType:'module'});
const source=JSON.parse(bundle.assets[sourcePath].bodyText);
const worker=await loadHost(script+'\nexport {PRIVATE_DIRECTORY,readDirectory,directoryEffect,acceptsGrantee};');
const policy=worker.PRIVATE_DIRECTORY,model=policy.decisions;
assert.deepEqual(policy,source.runtime.directory);
assert.deepEqual(model,JSON.parse(readFileSync('models/directory-decisions.json')));
for(const op of ['setStreamWildcard','setLegacyClaims']){
 const field=source.graph.authoring.fields[op];
 assert.deepEqual(field.edit,{op});
 assert.equal(field.type,'integer');
 assert.ok(bundle.assets['/index.html'].bodyText.includes('value="'+op+'"'));
}
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const key=publicKey.export({format:'jwk'}).x,subject='uor://directory-member';
const legacy={issuer:'https://accounts.google.com',subject:'fixture'};
const row={role:'maintainer',subject,publicKey:{raw:key},attestedClaims:[legacy]};
const directory=fixtureDirectory({...row,extra:'omit',attestedClaims:[{...legacy,extra:'omit'}]});
const projected=worker.readDirectory(directory);
assert.deepEqual(projected,{issuedCertificates:[{certificate:{issuer:'uor://uor.foundation',revoked:false,...row}}]});
const reply=worker.directoryEffect({publisherDirectory:JSON.stringify(directory)});
assert.deepEqual(JSON.parse(reply.bodyText),projected);
assert.equal(reply.headers['cache-control'],'private, no-store');
assert.throws(()=>worker.directoryEffect({}),/Publisher directory unavailable/);
const other=generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}).x;
const pair=fixtureDirectory(row,{...row,subject:'uor://second',publicKey:{raw:other}});
assert.equal(worker.readDirectory(pair).issuedCertificates.length,2);
for(const rows of [[row,{...row,revoked:true}],[{...row,revoked:true},row]]){
 assert.throws(()=>worker.readDirectory(fixtureDirectory(...rows)),/Publisher directory unavailable/);
}
const decoded=await worker.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const data='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const bearer='Bearer '+data+'.'+sign(null,Buffer.from(data),privateKey).toString('base64url');
// This call exercises only the grantee filter. The signed end-to-end grants
// run separately in grants.mjs on both engines.
const grant=sub=>({text:'uor_cap1.'+Buffer.from(JSON.stringify({typ:'uor.capability-grant.v1',sub,
 iss:subject,streamUri:subject+'/streams/demo',resources:[subject+'/prisms/sample']})).toString('base64url')});
const groups={envelope:['directory','certificate'],visibility:['active','legacy','claim'],
 wildcard:['grant','public','stream','resource'],named:['named','identity']};
assert.deepEqual(Object.keys(model).sort(),[...Object.values(groups).flat(),'fields','claimFields','unique'].sort());
function rejectedPolicy(){
 const changed={...source,runtime:{...source.runtime,directory:policy}};
 const assets={...bundle.assets,[sourcePath]:{bodyText:JSON.stringify(changed)}};
 assert.throws(()=>verifyAuthorityHosts({...bundle,assets},tree,script),/Unreviewed directory rules/);
}
for(const portable of [false,true]){
 const compiled=portable?{parsed:worker.parseWasmPortable(decoded.wasmBytes)}:await worker.compileKernel(decoded.wasmBytes);
 const kernel={...decoded,compiled,publisherDirectory:directory};
 const named=()=>worker.acceptsGrantee(grant(subject),kernel,null,bearer);
 const wildcard=()=>worker.acceptsGrantee(grant('*'),kernel,null,null);
 assert.equal(await named(),true);
 assert.equal(await wildcard(),true);
 assert.equal(await worker.acceptsGrantee(grant('uor://someone-else'),kernel,null,bearer),false);
 assert.equal(await worker.acceptsGrantee(grant(subject),kernel,null,null),false);
 kernel.publisherDirectory=fixtureDirectory({...row,revoked:true});
 assert.equal(await named(),false);
 kernel.publisherDirectory=directory;
 assert.equal(await named(),true);
 let count=0;
 for(const [kind,keys] of Object.entries(groups))for(const group of keys){
   for(const [i,rule] of model[group].entries()){
     try{
       model[group][i]='text row.absent';
       rejectedPolicy();
       if(kind==='envelope')assert.throws(()=>worker.readDirectory(directory),/Publisher directory unavailable/);
       else if(kind==='visibility')assert.notDeepEqual(worker.readDirectory(directory),projected);
       else assert.equal(await (kind==='wildcard'?wildcard():named()),false,group+' '+rule);
       count++;
     }finally{model[group][i]=rule}
   }
 }
 for(const group of ['fields','claimFields'])for(const [i,path] of model[group].entries()){
   try{
     model[group][i]='absent';
     rejectedPolicy();
     assert.notDeepEqual(worker.readDirectory(directory),projected);
     count++;
   }finally{model[group][i]=path}
 }
 const unique=model.unique;
 try{
   model.unique='role';
   rejectedPolicy();
   assert.throws(()=>worker.readDirectory(pair),/Publisher directory unavailable/);
   count++;
 }finally{model.unique=unique}
 assert.deepEqual(policy,source.runtime.directory);
 assert.deepEqual(worker.readDirectory(directory),projected);
 assert.equal(await named(),true);
 assert.equal(await wildcard(),true);
 assert.equal(count,34);
 console.log(portable?'portable':'native',count,'directory model changes observed and refused by independent review');
}
