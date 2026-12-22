import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';

const bytes=readFileSync('build/testnet-drafts-seed.json');
const bundle=JSON.parse(bytes);
const model=JSON.parse(readFileSync('models/testnet-instance.json'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const sub='uor://afflom',draftId='testnet-lifecycle-tool-argument';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const raw=publicKey.export({format:'jwk'}).x;
const directory=fixtureDirectory({subject:sub,publicKey:{raw},role:'maintainer'});
const draftKey=randomBytes(32).toString('base64url');
const otherKey=randomBytes(32).toString('base64url');

async function session(portable) {
  const run=await boot(host,decoded.wasmBytes,decoded.assets,portable,directory);
  const claims={sub,publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)};
  const message='uor1.'+Buffer.from(JSON.stringify(claims)).toString('base64url');
  const authorization='Bearer '+message+'.'+sign(null,Buffer.from(message),privateKey).toString('base64url');
  return (args,headers={})=>run({draftId,...args},'prism_workspace_draft','tools/call',{authorization,...headers});
}

const write=await session(false);
const input={action:'put',visibility:'private',prismModel:model};
const refused=await write(input);
assert.equal(refused.structuredContent.code,'DRAFT_E2EE_KEY_REQUIRED');
assert.equal(capturedPosts.length,0);
const saved=await write({...input,draftKey});
assert.ok(!saved.isError,saved.structuredContent.code);
assert.equal(capturedPosts.length,1);
const payload=Buffer.from(capturedPosts[0].spec.content.envelope.payload,'base64').toString();
const entry=JSON.parse(Buffer.from(payload,'base64').toString());
assert.equal(entry.predicate.sealed,true);
assert.equal(entry.subject[0].name,'uor://uor/drafts/sealed');
const read=await session(true);
const list=async(key,headers)=>{
  const result=await read({action:'list',draftKey:key},headers);
  assert.ok(!result.isError,result.structuredContent.code);
  return result.structuredContent.drafts.find(row=>row.draftId===draftId);
};
assert.equal(await list(otherKey),undefined);
assert.equal(await list(draftKey,{'x-uor-draft-key':otherKey}),undefined);
const listed=await list(draftKey);
assert.equal(listed.owner,sub);
assert.equal(listed.modelKappa,model.modelKappa);
const restored=await read({action:'get',draftKey});
assert.ok(!restored.isError,restored.structuredContent.code);
const document=restored.structuredContent.prismModel;
assert.equal(document.draftId,draftId);
assert.equal(document.owner,sub);
assert.equal(document.visibility,'private');
assert.deepEqual(document.prismModel,model);
assert.equal(capturedPosts.length,1);
writeFileSync('build/testnet-drafts-readback.json',JSON.stringify({
  scope:'Isolated publisher and ledger fixture',bundle:createHash('sha256').update(bytes).digest('hex'),
  kernel:bundle.manifest.sha256,model:model.modelKappa,draftId,sealed:true,
  writer:'native',reader:'portable',credential:'MCP draftKey argument',missingKey:refused.structuredContent.code,
  wrongKeyListed:false,headerPrecedence:true,ledgerWrites:capturedPosts.length
},null,2)+'\n');
