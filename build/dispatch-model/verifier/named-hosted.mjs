// Hosted adapter verifier for PR #17 (named Testnet lifecycle).
// Validates the #35 verified installation contract, existing browser profile
// path guards, ledger-header checks, owner/source pinning, and the redacted
// 10-transition / 7-comparison hosted report.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const stableHost='prism.uor.foundation';
const hex64=/^[0-9a-f]{64}$/;
const blake3Pattern=/^blake3:[0-9a-f]{64}$/;
const prefixPattern=/^[a-z0-9][a-z0-9-]{0,31}$/;
const shortHeadPattern=/^[0-9a-f]{16}$/;
const sha=value=>createHash('sha256').update(value).digest('hex');

function isStrictlyOutside(rootReal,candidate){
 const rel=path.relative(rootReal,candidate);
 return (rel==='..'||rel.startsWith('..'+path.sep))&&!path.isAbsolute(rel);
}

// Validate the shared #10/#35/#46 publisher ledger identity shape.
export function publisherInstallation(identity){
 assert.equal(identity?.kind,'publisher-testnet','Fixture ledger or missing publisher identity');
 const {kind,publisher,installationSha256,ledgerSha256}=identity;
 assert.equal(publisher,'uor://uor.foundation','Unexpected publisher');
 for(const id of [installationSha256,ledgerSha256]){
   assert.equal(typeof id,'string');
   assert.match(id,hex64,'Expected 64-hex ledger identity field');
 }
 const result={kind,publisher,installationSha256,ledgerSha256};
 assert.deepEqual(identity,result,'Unexpected ledger identity fields');
 return result;
}

// Validate the output of #35's verifyModeledInstallation (or verifyInstallation
// with an explicit isolated origin).
// Legacy receipts may carry just the slot pin. A package binds all three pins.
function installationPackage(value){
 const fields=['slotSha256','requestSha256','packageManifestSha256'];
 const packaged=fields.slice(1).some(key=>Object.hasOwn(value,key));
 if(!packaged&&!Object.hasOwn(value,'slotSha256'))return {};
 return Object.fromEntries((packaged?fields:fields.slice(0,1)).map(key=>{
   assert.ok(Object.hasOwn(value,key)&&typeof value[key]==='string','Missing '+key);
   assert.match(value[key],hex64,key);
   assert.notEqual(value[key],'0'.repeat(64),key);
   return [key,value[key]];
 }));
}

export function verifiedInstallation(verified){
 const {origin,imageSha256,receiptSha256,ledger}=verified??{};
 for(const id of [imageSha256,receiptSha256]){
   assert.match(String(id),hex64,'Missing verified installation digest');
 }
 const identity=publisherInstallation(ledger);
 assert.equal(identity.installationSha256,receiptSha256,'Ledger identity names another receipt');
 assert.notEqual(imageSha256,identity.ledgerSha256,'Image and ledger digests must differ');
 assert.equal(typeof origin,'string','Missing verified Testnet origin');
 const site=new URL(origin);
 assert.ok(site.origin===origin&&site.protocol==='https:','Verified origin must be an exact HTTPS origin');
 assert.notEqual(site.hostname.replace(/\.$/,''),stableHost,'Verified origin must not be stable');
 assert.ok(!site.port&&!site.hostname.endsWith('.')&&!/(^|\.)workers\.dev$/.test(site.hostname),'Unsupported Testnet origin');
 return {origin,imageSha256,receiptSha256,ledger:identity,...installationPackage(verified)};
}

export function checkTarget(verified,requestedOrigin,expectedSource,prefix){
 assert.equal(verified.origin,requestedOrigin,'Requested origin differs from verified installation');
 assert.match(String(expectedSource),blake3Pattern,'Expected blake3 source digest from reviewed image');
 assert.match(String(prefix),prefixPattern,'Prefix must match /^[a-z0-9][a-z0-9-]{0,31}$/');
}

export function checkLedgerHeader(identity,headers){
 assert.equal(headers.get('x-prism-ledger'),identity.ledgerSha256,'Worker ledger differs from installation');
}

// Require an existing, non-empty browser profile directory strictly outside the
// repository checkout (blocks in-tree paths, ..member names, and symlinks back).
export function checkExistingProfilePath(profilePath,repoRoot){
 assert.ok(typeof profilePath==='string'&&profilePath.length>0,'Existing browser profile path required');
 assert.ok(typeof repoRoot==='string'&&repoRoot.length>0,'Repository root required');
 const rootReal=fs.realpathSync(path.resolve(repoRoot));
 const target=path.resolve(profilePath);
 assert.ok(isStrictlyOutside(rootReal,target),'Browser profile must lie outside the checkout');
 assert.ok(fs.existsSync(target),'Existing browser profile directory does not exist');
 const real=fs.realpathSync(target);
 assert.ok(isStrictlyOutside(rootReal,real),'Browser profile resolves inside the checkout');
 const stat=fs.statSync(real);
 assert.ok(stat.isDirectory(),'Browser profile must be a directory');
 assert.ok(fs.readdirSync(real).length>0,'Existing browser profile directory must be non-empty');
 return real;
}

export function assertNoLifecycleLeaks(text,secrets=[]){
 assert.equal(typeof text,'string');
 for(const forbidden of ['x-uor-draft-key','authorization','Bearer ','uor1.']){
   assert.ok(!text.includes(forbidden),'Sensitive header/token leaked into lifecycle report');
 }
 assert.ok(!/edit-[0-9a-f]{64}@/.test(text),'Raw private revision reference leaked into lifecycle report');
 for(const secret of secrets){
   if(typeof secret==='string'&&secret.length>0){
     assert.ok(!text.includes(secret),'Private value leaked into lifecycle report');
   }
 }
}

export function redactLifecycleReport({verified,expectedSource,prefix,owner,sessions,result,responsesChecked,responsesOffLedger,chromiumVersion}){
 assert.ok(typeof owner==='string'&&owner.startsWith('uor://'),'Expected owner URI from session');
 return {
   type:'prism.testnet-lifecycle.hosted.v1',
   scope:'publisher-testnet',
   environment:{
     origin:verified.origin,
     imageSha256:verified.imageSha256,
     receiptSha256:verified.receiptSha256,
     expectedSource,
     ...installationPackage(verified),
     ledger:verified.ledger,
     responsesChecked,
     responsesOffLedger
   },
   ownerSha256:'sha256:'+sha(owner),
   prefix,
   ...(chromiumVersion?{chromium:chromiumVersion}:{}),
   sessions,
   history:result.history.map(({name,event,state,head,selection})=>({
     name,event,state,head,...(selection?{selection}:{})
   })),
   observations:result.observations.map(({name,head,nextState,interfaces,kernel,source,bundle,assets,assetCount})=>({
     name,head,nextState,interfaces,kernel,source,bundle,assets,assetCount
   })),
   retiredStartRejected:result.retiredStartRejected,
   unchangedPeer:result.unchangedPeer
 };
}

export function checkHostedLifecycleReport(report,verified,expectedSource){
 const check=verifiedInstallation(verified);
 assert.equal(report?.type,'prism.testnet-lifecycle.hosted.v1','Unexpected lifecycle report type');
 assert.equal(report.scope,'publisher-testnet','Report is not a publisher-testnet run');
 const env=report.environment;
 assert.ok(env&&typeof env==='object','Missing environment block');
 assert.equal(env.origin,check.origin,'Report origin differs from verified installation');
 assert.equal(env.imageSha256,check.imageSha256,'Report image differs from verified installation');
 assert.equal(env.receiptSha256,check.receiptSha256,'Report receipt differs from verified installation');
 assert.deepEqual(installationPackage(env),installationPackage(check),'Report package differs from verified installation');
 assert.deepEqual(publisherInstallation(env.ledger),check.ledger,'Report ledger differs from verified installation');
 if(expectedSource!==undefined){
   assert.equal(env.expectedSource,expectedSource,'Report source differs from reviewed image');
 }
 assert.match(String(env.expectedSource),blake3Pattern,'Report missing reviewed blake3 source digest');
 assert.ok(Number.isInteger(env.responsesChecked)&&env.responsesChecked>0,'No ledger-checked responses recorded');
 assert.equal(env.responsesOffLedger,0,'Observed responses from another ledger');
 assert.match(String(report.ownerSha256),/^sha256:[0-9a-f]{64}$/,'Missing redacted owner digest');
 assert.match(String(report.prefix),prefixPattern,'Invalid lifecycle prefix');

 assert.ok(Array.isArray(report.sessions)&&report.sessions.length===2,'Expected both reconnect session checks');
 for(const s of report.sessions){
   assert.equal(s?.authenticated,true,'Session was not authenticated');
   assert.equal(s.source,env.expectedSource,'Session checked a different source');
   assert.match(String(s.checkpointBlake3),blake3Pattern,'Session missing checkpoint digest');
   assert.equal(s.refused,9,'Session must refuse all 9 protocol faults');
 }
 assert.deepEqual(report.sessions[0],report.sessions[1],'Reconnect session checks disagreed');

 assert.ok(Array.isArray(report.history)&&report.history.length===10,'Expected 10 lifecycle transitions');
 for(const row of report.history){
   assert.ok(row.name&&row.event&&row.state,'Incomplete history row');
   assert.match(String(row.head),shortHeadPattern,'History head must be a 16-hex redacted digest');
   assert.match(String(row.selection),blake3Pattern,'Invalid or missing selection digest');
 }
 assert.equal(new Set(report.history.map(row=>row.head)).size,10,'History heads must all be distinct');

 assert.ok(Array.isArray(report.observations)&&report.observations.length===7,'Expected 7 browser/MCP comparisons');
 for(const obs of report.observations){
   assert.ok(obs.name&&obs.nextState,'Incomplete observation row');
   assert.match(String(obs.head),shortHeadPattern,'Observation head must be a 16-hex redacted digest');
   assert.deepEqual(obs.interfaces,['browser','MCP'],'Observation must compare browser and MCP');
   assert.match(String(obs.kernel),hex64,'Invalid kernel digest');
   assert.match(String(obs.source),blake3Pattern,'Invalid source digest');
   assert.match(String(obs.bundle),blake3Pattern,'Invalid bundle digest');
   assert.match(String(obs.assets),hex64,'Invalid assets digest');
   assert.ok(Number.isInteger(obs.assetCount)&&obs.assetCount>0,'Invalid assetCount');
 }

 // Reconcile the 3 canonical artifacts ([original, parallel, upgrade]).
 const artifactTuple=({kernel,source,bundle,assets,assetCount})=>({kernel,source,bundle,assets,assetCount});
 const canonical=report.observations.slice(0,3).map(artifactTuple);
 assert.equal(new Set(canonical.map(a=>a.bundle)).size,3,'Expected 3 distinct observed bundles');
 assert.equal(new Set(canonical.map(a=>a.source)).size,3,'Expected 3 distinct observed sources');
 assert.ok(canonical.every(a=>a.source!==env.expectedSource),'Observed source must differ from reviewed base');
 assert.equal(new Set(canonical.map(a=>a.assets)).size,3,'Expected 3 distinct observed asset digests');
 assert.equal(canonical[0].kernel,canonical[2].kernel,'Title upgrade must preserve kernel digest');
 assert.notEqual(canonical[1].kernel,canonical[0].kernel,'Parallel transition edit must change kernel digest');

 // Reconcile exact 10-transition lifecycle sequence and selection indices [0,0,1,1,2,0,0,0,2,2].
 const [alpha,beta,replacement]=['alpha','beta','replacement'].map(label=>report.prefix+'-'+label);
 const expectedHistory=[
   [alpha,'provision','Provisioned',0],
   [alpha,'start','Running',0],
   [beta,'provision','Provisioned',1],
   [beta,'start','Running',1],
   [alpha,'upgrade','Running',2],
   [alpha,'rollback','Running',0],
   [alpha,'stop','Stopped',0],
   [alpha,'retire','Retired',0],
   [replacement,'provision','Provisioned',2],
   [replacement,'start','Running',2]
 ];
 for(let i=0;i<expectedHistory.length;i++){
   const [name,event,state,bundleIndex]=expectedHistory[i];
   const row=report.history[i];
   assert.equal(row.name,name,'Unexpected history name at index '+i);
   assert.equal(row.event,event,'Unexpected history event at index '+i);
   assert.equal(row.state,state,'Unexpected history state at index '+i);
   assert.equal(row.selection,canonical[bundleIndex].bundle,'Unexpected history selection at index '+i);
 }

 // Reconcile all 7 browser/MCP observations to history rows [1,3,4,3,5,9,3].
 const expectedObservations=[
   {historyIndex:1,bundleIndex:0,nextState:'Active'},
   {historyIndex:3,bundleIndex:1,nextState:'OfflineReady'},
   {historyIndex:4,bundleIndex:2,nextState:'Active'},
   {historyIndex:3,bundleIndex:1,nextState:'OfflineReady'},
   {historyIndex:5,bundleIndex:0,nextState:'Active'},
   {historyIndex:9,bundleIndex:2,nextState:'Active'},
   {historyIndex:3,bundleIndex:1,nextState:'OfflineReady'}
 ];
 for(let j=0;j<expectedObservations.length;j++){
   const {historyIndex,bundleIndex,nextState}=expectedObservations[j];
   const row=report.history[historyIndex];
   const obs=report.observations[j];
   assert.equal(obs.name,row.name,'Observation name mismatch at index '+j);
   assert.equal(obs.head,row.head,'Observation head mismatch at index '+j);
   assert.equal(obs.nextState,nextState,'Observation nextState mismatch at index '+j);
   assert.equal(obs.bundle,row.selection,'Observation selection mismatch at index '+j);
   assert.deepEqual(artifactTuple(obs),canonical[bundleIndex],'Observation artifact mismatch at index '+j);
 }

 assert.equal(report.retiredStartRejected,true,'Retired instance restart was not rejected');
 assert.equal(report.unchangedPeer,true,'Parallel peer did not remain unchanged');
 assertNoLifecycleLeaks(JSON.stringify(report));
 return {
   origin:check.origin,
   imageSha256:check.imageSha256,
   receiptSha256:check.receiptSha256,
   ...installationPackage(check),
   ledgerSha256:check.ledger.ledgerSha256,
   transitions:report.history.length,
   observations:report.observations.length,
   sessions:report.sessions.length
 };
}
