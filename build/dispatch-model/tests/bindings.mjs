// Independent behaviour vectors for the two generated binding sections.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {blake3} from '@noble/hashes/blake3';
import {sections} from '../verifier/driver-ports.mjs';
import {canonical} from '../verifier/canonical.mjs';
const raw=readFileSync('build/bundle.json'),assets=JSON.parse(raw).assets;
const source=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText);
const blocks=sections(source);
const results=[],te=new TextEncoder(),hex=bytes=>Buffer.from(blake3(bytes)).toString('hex');
const stamp=x=>'blake3:'+hex(te.encode(canonical(x)));
const state={lastWorkspace:{revision:'parent'},issuance:{certificate:{subject:'owner'}},custody:{publicKeyRaw:'key'}};
const context={ROLES:['Viewer'],state,document:{},window:{},el:id=>'id:'+id,canonJsonStr:canonical,uorBlake3Hex:hex,UOR_TE:te,
 Date:{now:()=>1731007777999},TE:te,bytesToB64:(bytes,url)=>Buffer.from(bytes).toString(url?'base64url':'base64'),
 oidcJson:(x,status)=>JSON.stringify([x,status])};
const tables=source.runtime.services['compiler.driverModule'].output.$let[3][1].$data;
for(const [group,list] of Object.entries(tables)){
 const path=group==='browserBindings'?'/manager-app.js':'/artifacts/edge-translator-shim.js';
 assert.equal(assets[path].bodyText.split(blocks[group]).length,2);
 vm.runInNewContext(blocks[group],context,{timeout:1000});
 for(const {name} of list)assert.equal(typeof context[name],'function');
}
function test(name,want,...args){
 const got=context[name](...args);
 assert.strictEqual(got,want,name+' case '+results.length);
 results.push(name);
}
test('roleLabel','Guest',0,false);
test('roleLabel','Member',3,true);
test('roleLabel','Viewer',0,true);
for(const [p,v] of [[null,null],[{rekorLogIndex:3},3],[{logIndex:0,rekorLogIndex:1},0]])test('proposalLogIndex',v,p);
const proposal={candidateUuid:'id',expectedRevision:'parent',status:'ready_to_sign'};
for(const [patch,ok] of [[{},true],[{status:'approved_ready_to_promote'},true],[{status:'rejected'},false],[{candidateUuid:''},false],[{expectedRevision:'prior'},false]])test('actionableProposal',ok,{...proposal,...patch});
state.lastWorkspace=null;
test('actionableProposal',false,proposal);
test('sameRecord',true,{a:1,b:2},{b:2,a:1});
test('sameRecord',false,{a:1},{a:'1'});
test('releaseDigest','blake3:'+hex(new Uint8Array()),new Uint8Array());
const short='accounts.google.com',issuer='https://'+short,row={issuer,verified:true,subject:'123',email:'A@EXAMPLE.TEST'};
test('providerName',issuer,short);
test('providerName','https://other.test','https://other.test');
for(const [patch,want] of [[{},true],[{issuer:short},true],[{verified:'true'},false],[{subject:'other'},false],[{issuer:'other'},false],[{email:'other'},true]])test('sameIdentity',want,row,{...row,...patch});
const contact={...row,verified:false};
test('sameIdentity',true,contact,{...contact,email:'a@example.test'});
test('sameIdentity',false,contact,{...contact,email:''});
test('identityDigest',stamp([issuer,'123']),{...row,issuer:short});
test('accountMarker',stamp({a:3,z:'Δ'}),{z:'Δ',a:3});
test('accountSlot','prism.testnet.account.v1.user','user');
test('privateIdentity',stamp(['owner','key']));
state.sessionLocked=true;
test('privateIdentity',null);
state.sessionLocked=false;
state.custody=null;
test('privateIdentity',null);
const keys='namespace uri prism version modelKappa revision visibility sealed rekorUuid rekorLogIndex'.split(' ');
const bound=Object.fromEntries(keys.map((k,i)=>[k,i]));
test('privateBinding',stamp(keys.map((_,i)=>i)),bound);
for(const k of keys)test('privateBinding',stamp(keys.map((key,i)=>key===k?null:i)),{...bound,[k]:null});
test('interactionReceiver',context.document,'@document');
test('interactionReceiver',context.window,'@window');
test('interactionReceiver','id:thing','thing');
const evidence={status:'executed',uri:'target',runtime:'uor-containers-wasm-sandbox',guestNetworkGrant:'uor.guest-network.zero-egress.v1',
 modelKappa:'model',portableOpcodesOnly:true,wasmBytes:256,wasmSha256:'a'.repeat(64),emissionReceipt:{sourceModelKappa:'model',target:'target'}};
const stage=(v,pass=false)=>test('stageResult',pass,v,'target','model');
stage(evidence,true);stage(null);
for(const k of Object.keys(evidence))stage({...evidence,[k]:null});
for(const n of [0,-1,1.5,Number.MAX_SAFE_INTEGER+1])stage({...evidence,wasmBytes:n});
for(const digest of ['F'.repeat(64),'a'.repeat(63),'x'.repeat(64)])stage({...evidence,wasmSha256:digest});
for(const k of ['target','sourceModelKappa'])stage({...evidence,emissionReceipt:{...evidence.emissionReceipt,[k]:'wrong'}});
test('issuerTime',1731007777);
test('issuerEncode',Buffer.from(JSON.stringify({test:'𝄞/✓'})).toString('base64url'),{test:'𝄞/✓'});
for(const status of [undefined,401,null])test('issuerFailure',JSON.stringify([{error:'invalid_client'},status===undefined?400:status]),'invalid_client',status);
const coverage=Object.fromEntries(Object.values(tables).flat().map(({name})=>[name,results.filter(n=>n===name).length]));
assert.ok(Object.values(coverage).every(n=>n>0));
assert.equal(Object.keys(coverage).length,17);
const attacks=[
 m=>m.browserBindings[0].rows[0].operation='unknown',
 m=>m.issuerBindings[0].name='issuerTime()',
 m=>m.issuerBindings[2].rows.at(-1).operands[0]=999,
 m=>m.browserBindings[0].rows.at(-1).operands.pop(),
 m=>m.browserBindings[0].rows.find(r=>r.operation==='reference').value='unbound',
 m=>m.issuerBindings.pop()
];
for(const attack of attacks){
 const other=structuredClone(source);
 attack(other.runtime.services['compiler.driverModule'].output.$let[3][1].$data);
 assert.throws(()=>sections(other),{code:'ERR_ASSERTION'});
}
writeFileSync('build/bindings-report.json',JSON.stringify({bundleSha256:createHash('sha256').update(raw).digest('hex'),coverage,cases:results.length,rejected:attacks.length},null,2));
console.log(results.length,'checks across',Object.keys(coverage).length,'generated browser and issuer functions.',attacks.length,'invalid graph edits rejected.');
