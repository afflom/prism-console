// Run from dispatch-model. Uses disposable #35 keys and no hosted connections.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync} from 'node:crypto';
import {writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {edits} from './handoff-edits.mjs';
import {modeledRelease} from '../verifier/modeled-release.mjs';
const [bridge,reviewRoot]=process.argv.slice(2);
const {withDisposableWorkspace}=await import(join(bridge,'tests/disposable-workspace.mjs'));
const {loadHost,boot}=await import(join(reviewRoot,'tests/runtime.mjs'));
const sha=x=>createHash('sha256').update(x).digest('hex');
await withDisposableWorkspace(async slot=>{
 const {workspace,image,modelPath:model,authorizationKey,packageDirectory,pins}=slot;
 const file=(name,value)=>{
  const path=join(workspace,name);
  writeFileSync(path,JSON.stringify(value),{mode:0o600,flag:'wx'});
  return path;
 };
 const installed=JSON.parse(image);
 const host=await loadHost(installed.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const decoded=await host.decodeKernelBundle(installed,null,installed.manifest.sha256,0,new Set(),'fixture');
 const send=await boot(host,decoded.wasmBytes,new Map(decoded.assets));
 const reply=await send({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:installed.manifest.sourceBlake3}});
 assert.ok(!reply.isError);
 const candidate=file('child.json',reply.structuredContent.bundle),candidateSha256=sha(readFileSync(candidate));
 const account=name=>({subject:'uor://'+name,jwk:generateKeyPairSync('ed25519').privateKey.export({format:'jwk'})});
 const config={bridge,reviewRoot,model,authorizationKey,packageDirectory,pins,candidate,candidateSha256,
   base:join(bridge,'build/publisher-studio-ownership.json'),installation:join(slot.exportDirectory,'installation.json'),
   identities:file('private.json',{author:account('one'),other:account('two')})};
 const data=JSON.parse(readFileSync(config.installation));
 const bad=change=>assert.rejects(modeledRelease({...config,...change},edits));
 for(const field of Object.keys(pins))await bad({pins:{...pins,[field]:field==='origin'?'https://elsewhere.test':sha('wrong')}});
 await bad({installation:file('changed.json',{...data,recovery:{...data.recovery,restarted:{}}})});
 await bad({installation:file('unsigned.json',{...data,signature:''})});
 await bad({candidateSha256:sha('other')});
 await bad({candidate:join(packageDirectory,'publisher-testnet.json'),candidateSha256:pins.imageSha256});
 const output=execFileSync(process.execPath,['--max-old-space-size=3200','tests/release-handoff-network.mjs','--modeled','--config',file('config.json',config),'--dry-run'],{encoding:'utf8'});
 assert.ok(!output.includes('uor://one')&&!output.includes('"d":'));
 const plan=JSON.parse(output);
 assert.deepEqual(plan.installation,{...pins,receiptSha256:slot.installed.receiptSha256,recoveryReportSha256:slot.installed.recoveryReportSha256});
 assert.equal(plan.candidate.bundleSha256,candidateSha256);
 console.log('Verified modeled installation and candidate',candidateSha256,'with ten refusals');
});
