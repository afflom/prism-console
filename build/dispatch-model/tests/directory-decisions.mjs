import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {verifyAuthorityHosts} from '../verifier/authority-hosts.mjs';
const edge='/artifacts/edge-translator-shim.js',sha=x=>createHash('sha256').update(x).digest('hex');
const load=image=>loadHost(image.assets[edge].bodyText+'\nexport {readDirectory,acceptsGrantee};');
const read=(name,pin)=>{
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),pin);
 return JSON.parse(bytes);
};
const combined=process.argv[2]==='--transaction-editor';
assert.equal(process.argv.length,combined?3:2);
const pin=combined?'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e':'ff4f333d34b21409935cb044a7e9d9a1e13d47e7aca072b83003346fd8dcc08c';
const image=read(combined?'transaction-editor':'directory-decisions',pin),source=JSON.parse(image.assets[sourcePath].bodyText);
const old=await load(read('identity-observations','99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354'));
const host=await load(image),policy=source.runtime.directory;
assert.deepEqual(policy.decisions,JSON.parse(readFileSync('models/directory-decisions.json')));
assert.equal(runtimeReview(image).bundleSha256,pin);
const {grants}=policy;
const claim={issuer:policy.legacyClaimIssuer,subject:'allowed'};
const key=()=>generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}).x;
const cert={subject:'uor://member',role:'maintainer',issuer:policy.issuers[0],publicKey:{raw:key()},revoked:false};
const hidden={...cert,revoked:true,publicKey:{raw:key()}};
const input={...cert,private:true,publicKey:{...cert.publicKey,private:true},attestedClaims:[{...claim,private:true},{issuer:'other',subject:'bad'},null]};
const make=(...rows)=>({type:policy.type,publisher:policy.publisher,issuedCertificates:rows.map(certificate=>({certificate}))});
const projected=certificate=>({issuedCertificates:[{certificate}]});
const invalid=[null,'{',{},make(null),make(cert,hidden,cert),make(hidden,cert,hidden),
 {...make(cert),publisher:'other'},{...make(cert),type:'other'},{...make(cert),issuedCertificates:{}}];
for(const delta of [{role:'other'},{issuer:'other'},{publicKey:{}},{publicKey:{raw:'short'}},{subject:'foreign'},{revoked:0},{attestedClaims:{}}])invalid.push(make({...cert,...delta}));
const token=data=>({text:'uor_cap1.'+Buffer.from(JSON.stringify(data)).toString('base64url')});
const grant={typ:grants.type,iss:'uor://member',sub:'*',streamUri:'uor://member/streams/feed',resources:['uor://member/prisms/public']};
const altered=[null,{}, {sub:''},{sub:4},{sub:'uor://other'},{typ:'other'},{iss:'foreign'},{streamUri:'uor://member/streams/'},
 {streamUri:'uor://other/streams/feed'},{resources:[]},{resources:'a'},{resources:[null]},
 {resources:['uor://member2/feed']},{resources:[...grant.resources,'uor://member/agents/helper/inbox']}];
for(const adapter of [old,host]){
 for(const raw of [make(input,hidden),JSON.stringify(make(input,hidden))])
   assert.deepEqual(adapter.readDirectory(raw),projected({...cert,attestedClaims:[claim]}));
 assert.deepEqual(adapter.readDirectory(make({...input,role:'contributor'})),projected({...cert,role:'contributor'}));
 for(const row of invalid)assert.throws(()=>adapter.readDirectory(row),/Publisher directory unavailable/);
 assert.equal(await adapter.acceptsGrantee(token(grant)),true);
 for(const change of altered)assert.equal(await adapter.acceptsGrantee(token(change&&Object.keys(change).length?{...grant,...change}:change)),false);
}
console.log('Both adapters refused',invalid.length,'directory and',altered.length,'grant controls');
const text=image.assets[edge].bodyText;
const ast=s=>parse(s,{ecmaVersion:'latest',sourceType:'module'});
for(const name of ['directoryValue','directoryMatches','directoryFields','readDirectory','acceptsGrantee']){
 const node=ast(text).body.find(n=>n.id?.name===name);
 const changed=text.slice(0,node.body.start+1)+'void 0;'+text.slice(node.body.start+1);
 assert.throws(()=>verifyAuthorityHosts(image,ast(changed),changed),new RegExp('Changed authority host '+name));
}
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const changes=[p=>p.fields.push('private'),p=>p.resource.pop(),p=>p.active=[]];
let digest;
for(const portable of [false,true]){
 for(const mutate of changes){
   const altered=structuredClone(source);
   mutate(altered.runtime.directory.decisions);
   const body=Buffer.from(JSON.stringify(altered));
   const wrong={...image,assets:{...image.assets,[sourcePath]:{bodyText:body.toString()}}};
   assert.throws(()=>verifyAuthorityHosts(wrong,ast(text),text),/Unreviewed directory rules/);
   const send=await boot(host,wasmBytes,new Map(assets).set(sourcePath,{body}),portable);
   const r=await send({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(r.structuredContent.code,'INVALID_DIRECTORY_POLICY');
 }
 const edits=[{op:'setStreamWildcard',value:0},{op:'setLegacyClaims',value:0}];
 const send=await boot(host,wasmBytes,assets,portable);
 const {isError,structuredContent:r}=await send({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:image.manifest.sourceBlake3}});
 assert.ok(!isError,r.code);
 assert.deepEqual(r.checkpoint.operations,edits);
 const hash=sha(JSON.stringify(r.bundle));
 digest??=hash;
 assert.equal(hash,digest);
 const child=await load(r.bundle);
 assert.deepEqual(child.readDirectory(make(input)),projected(cert));
 assert.equal(await child.acceptsGrantee(token(grant)),false);
 console.log(portable?'portable':'native',changes.length,'compiler refusals, both switches disabled',hash);
}
