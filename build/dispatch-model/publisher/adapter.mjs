// Private, materialized deployment. Only the isolated active file is
// writable here. Neither activation nor recovery touches the stable route.
import {issueHandoff} from './installation.mjs';
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {existsSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {canonical} from '../verifier/canonical.mjs';
import {createIsolatedSlotManager} from '../verifier/publisher-rehearsal.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const parent='4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01';
const bytes=value=>Buffer.from(canonical(value));
function replace(path,data){
 writeFileSync(path+'.next',bytes(data),{mode:0o600,flush:true});
 renameSync(path+'.next',path);
}
export function materializedOperator(workspace,config){
 const {packageDirectory,review,authorizationKey}=config;
 const key=createPublicKey({key:authorizationKey,format:'jwk'});
 assert.equal(key.asymmetricKeyType,'ed25519');
 const report=join(workspace,'recovered.json');
 const state=join(workspace,'activation.json');
 const slotDir=join(workspace,'slot');
 const manager=()=>createIsolatedSlotManager({slotDir,auditLogPath:join(slotDir,'history.jsonl')});
 const envelope=pins=>({type:'prism.publisher.testnet-activation.v1',publisher:'uor://uor.foundation',
   scope:'isolated-testnet',changeStable:false,recoverySha256:parent,pins});
 function check(record){
   const {statement,signature}=record;
   assert.deepEqual(statement,envelope(statement.pins));
   const raw=Buffer.from(signature,'base64url');
   assert.equal(raw.toString('base64url'),signature);
   assert.ok(verify(null,bytes(statement),key,raw),'Invalid Testnet authorization');
   return statement.pins;
 }
 function resolveActive(origin){
   // Re-read independently of the selection supplied to activate, including
   // on warm requests. A missing or rolled-back active file cannot serve.
   const active=readFileSync(join(slotDir,'active.json'));
   const record=JSON.parse(readFileSync(state));
   assert.equal(record.enabled,true);
   const pins=check(record);
   assert.equal(pins.origin,origin);
   assert.equal(sha(active),pins.imageSha256,'Active image differs from signed selection');
   return pins;
 }
 return {
   packageDirectory,review,resolveActive,
   // Only the private operator supplies these inputs. The gateway verifies
   // the envelope and exact active directory before serving an attachment.
   successor:config.successor,stagingSuccessor:config.stagingSuccessor,onExchange:config.onExchange,
   async openControl(gateway){
     if(!config.stewardControl||!existsSync(report))return;
     const {readInstallation}=await import('./export-installation.mjs');
     return config.stewardControl({workspace,gateway,installation(){
       const {pins,installed,receipt}=readInstallation(workspace,config);
       const {manifest}=JSON.parse(readFileSync(join(packageDirectory,'publisher-testnet.json')));
       const verifiedPackage={...pins,receiptSha256:installed.receiptSha256,
         kernelSha256:manifest.sha256,entryPointSha256:JSON.parse(receipt).entryPointSha256};
       return {verifiedPackage,installationBytes:receipt};
     }});
   },
   interrupted(pins){
     if(!existsSync(state)||!JSON.parse(readFileSync(state)).enabled)return;
     const current=resolveActive(pins.origin);
     assert.deepEqual(current,pins);
     return current;
   },
   recordRecovery(interrupted){
     const restored=readFileSync(join(slotDir,'active.json'));
     assert.equal(sha(restored),parent);
     replace(report,{interrupted,restored:{imageSha256:sha(restored),bytes:restored.length}});
   },
   async installation(pins){
     const recovery=JSON.parse(readFileSync(report));
     const restarted=resolveActive(pins.origin);
     assert.deepEqual(restarted,pins);
     const result=await issueHandoff(config,pins,recovery,restarted);
     assert.deepEqual(resolveActive(pins.origin),pins);
     return result;
   },
   bindings:pins=>config.bindings(pins),
   async activate(pins,root){
     const image=readFileSync(join(root,'publisher-testnet.json'));
     const archive=readFileSync(join(workspace,'recovery-1.51.0.json'));
     assert.equal(sha(archive),parent);
     assert.equal(sha(image),pins.imageSha256);
     const request=JSON.parse(readFileSync(join(root,'publisher-installation-request.json'),'utf8'));
     const shared=Object.hasOwn(request,'oauthJwksSha256');
     const pinned=readFileSync(join(root,'pinned.mjs'),'utf8');
     if(config.modelBytes!==undefined)assert.equal(sha(config.modelBytes),request.modelSha256,'Model differs from installation request');
     if(shared){
       assert.ok(config.oauthKeys!==undefined,'Missing oauthKeys for common-slot package');
       assert.equal(sha(bytes(config.oauthKeys)),request.oauthJwksSha256,'oauthKeys differ from common-slot request');
       assert.ok(pinned.includes('await openMaterialized(image,edge,imageSha256,binding)'),
         'Package with packageCommon');
     }else{
       assert.equal(config.oauthKeys,undefined,'Unexpected oauthKeys for legacy package');
       assert.ok(pinned.includes('await openMaterialized(image,edge,imageSha256)'),
         'Package with --model-materialized');
     }
     const statement=envelope(pins);
     const signature=await config.authorize(bytes(statement));
     const record={statement,signature};
     assert.deepEqual(check(record),pins);
     const slot=manager();
     if(!slot.getActive())slot.initialize(archive,'1.51.0');
     const before=slot.getActive();
     assert.equal(before.bundleSha256,parent,'Recover prior activation before resume');
     replace(state,{...record,enabled:false});
     slot.stageAndActivate({bundleBytes:image,expectedActiveSha256:parent,
       expectedBundleSha256:pins.imageSha256,expectedKernelSha256:JSON.parse(image).manifest.sha256,
       expectedAssetCount:42,slotName:'isolated-testnet',version:'1.52.0'});
     replace(state,{...record,enabled:true});
     assert.deepEqual(resolveActive(pins.origin),pins);
   },
   async mount(pins,route){
     for(const path of ['/mcp-manifest.json','/artifacts/edge-translator-shim.js']){
       const res=await route.fetch(new Request(pins.origin+path));
       assert.equal(res.status,200);
       assert.equal(res.headers.get('x-prism-installation'),pins.imageSha256);
       const asset=JSON.parse(readFileSync(join(slotDir,'active.json'))).assets[path];
       assert.ok(Buffer.from(await res.arrayBuffer()).equals(Buffer.from(asset.bodyText)));
     }
     if(config.modelBytes&&existsSync(report)){
       const {receipt,recovery,signature,installed}=await this.installation(pins);
       replace(join(workspace,'installation.json'),{receipt:JSON.parse(receipt),recovery:JSON.parse(recovery),signature,installed});
     }
     await config.attach?.(pins,join(workspace,'testnet.sock'));
   },
   async withdraw(pins){
     if(existsSync(state)){
       const previous=JSON.parse(readFileSync(state));
       assert.deepEqual(check(previous),pins);
       replace(state,{...previous,enabled:false});
     }
     await config.detach?.(pins);
   },
   restore(pins,archive){
     assert.equal(sha(archive),parent);
     const slot=manager(),now=slot.getActive();
     if(!now)slot.initialize(archive,'1.51.0');
     else if(now.bundleSha256!==parent){
       slot.rollback({targetBundleBytes:archive,expectedActiveSha256:pins.imageSha256,
         expectedTargetSha256:parent,expectedTargetKernelSha256:JSON.parse(archive).manifest.sha256,
         slotName:'isolated-testnet',version:'1.51.0'});
     }
     assert.ok(slot.getActive().bytes.equals(archive),'Recovery readback failed');
   }
 };
}
export default async function configure(workspace){
 assert.ok(process.env.PRISM_OPERATOR_CONFIG,'Missing private PRISM_OPERATOR_CONFIG module');
 const {default:config}=await import(pathToFileURL(resolve(process.env.PRISM_OPERATOR_CONFIG)));
 return materializedOperator(workspace,config);
}
