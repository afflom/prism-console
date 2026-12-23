// Validation, custody guards, redaction, and record assembly for the hosted
// two-generation operator driver (tests/self-generation-hosted.mjs).
// Composes #17's verified installation contract, #35's optional package pins,
// #27's delegated MCP identity, and #31's independent review without altering
// any existing fixture tests or pins.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fixtureScope,hostedSessions} from './self-generation.mjs';
import {installationReceipt,reviewerCertificate} from './publisher-review.mjs';
import {
 assertNoPrivateLeaks,
 checkPrivateHandoffPath,
 readPrivateHandoff,
 stableHost
} from './self-generation-session.mjs';

const hex64=/^[0-9a-f]{64}$/;
const blake3Pattern=/^blake3:[0-9a-f]{64}$/;
const testnetNamePattern=/^[a-z0-9][a-z0-9-]{0,31}$/;
const lineageRefPattern=/^lineage-[0-9a-f]{64}@/;
const assemblerRefPattern=/^assembler-[0-9a-f]{64}@/;
const sha=value=>createHash('sha256').update(value).digest('hex');

function isStrictlyOutside(rootReal,candidate){
 const rel=path.relative(rootReal,candidate);
 return (rel==='..'||rel.startsWith('..'+path.sep))&&!path.isAbsolute(rel);
}

function assertExactKeys(obj,allowed,optional=[],label='object'){
 assert.ok(obj&&typeof obj==='object'&&!Array.isArray(obj),'Expected '+label);
 const allowedSet=new Set([...allowed,...optional]);
 for(const key of Object.keys(obj)){
   assert.ok(allowedSet.has(key),'Unexpected field in '+label+': '+key);
 }
 for(const key of allowed){
   assert.ok(Object.hasOwn(obj,key),'Missing field in '+label+': '+key);
 }
}

// Validate optional #35 package pins. Legacy receipts may carry slotSha256
// alone; packaged installations must bind all three non-zero digests together.
function installationPackage(value){
 const fields=['slotSha256','requestSha256','packageManifestSha256'];
 const packaged=fields.slice(1).some(key=>Object.hasOwn(value,key));
 if(!packaged&&!Object.hasOwn(value,'slotSha256'))return {};
 return Object.fromEntries((packaged?fields:fields.slice(0,1)).map(key=>{
   assert.ok(Object.hasOwn(value,key)&&typeof value[key]==='string','Missing '+key);
   assert.match(value[key],hex64,key+' must be 64 lowercase hex characters');
   assert.notEqual(value[key],'0'.repeat(64),key+' must not be all zeroes');
   return [key,value[key]];
 }));
}

export function publisherInstallation(identity){
 assert.ok(identity&&typeof identity==='object'&&!Array.isArray(identity),'Missing ledger identity');
 const {kind,publisher,installationSha256,ledgerSha256}=identity;
 assert.equal(kind,'publisher-testnet','Expected publisher-testnet ledger kind');
 assert.equal(publisher,'uor://uor.foundation','Unexpected publisher');
 for(const id of [installationSha256,ledgerSha256]){
   assert.equal(typeof id,'string');
   assert.match(id,hex64,'Expected 64-hex ledger identity field');
 }
 const result={kind,publisher,installationSha256,ledgerSha256};
 assert.deepEqual(identity,result,'Unexpected ledger identity fields');
 return result;
}

export function verifiedHostedInstallation(verified){
 const {origin,imageSha256,receiptSha256,ledger,entryPointSha256}=verified??{};
 for(const id of [imageSha256,receiptSha256]){
   assert.match(String(id),hex64,'Missing verified installation digest');
 }
 const identity=publisherInstallation(ledger);
 assert.equal(identity.installationSha256,receiptSha256,'Ledger identity names another receipt');
 assert.notEqual(imageSha256,identity.ledgerSha256,'Image and ledger digests must differ');
 assert.equal(typeof origin,'string','Missing verified Testnet origin');
 const site=new URL(origin);
 assert.ok(site.origin===origin&&site.protocol==='https:','Verified origin must be an exact HTTPS origin');
 const host=site.hostname.replace(/\.$/,'');
 assert.notEqual(host,stableHost,'Verified origin must not be stable');
 assert.ok(!site.port&&!site.hostname.endsWith('.')&&!/(^|\.)workers\.dev$/.test(site.hostname),
   'Unsupported Testnet origin');
 if(entryPointSha256!==undefined){
   assert.match(String(entryPointSha256),hex64,'entryPointSha256 must be 64 lowercase hex characters');
 }
 return {
   origin,
   imageSha256,
   receiptSha256,
   ledger:identity,
   ...(entryPointSha256!==undefined?{entryPointSha256}:{}),
   ...installationPackage(verified)
 };
}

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

export function checkPrivateKeyFile(filePath,repoRoot){
 const target=checkPrivateHandoffPath(filePath,repoRoot);
 assert.ok(fs.existsSync(target),'Private key file does not exist');
 const stat=fs.statSync(target);
 assert.ok(stat.isFile(),'Private key path must be a regular file');
 if(process.platform!=='win32'){
   assert.equal(stat.mode&0o077,0,'Private key file must have mode 0600');
 }
 return fs.realpathSync(target);
}

function checkOutsideRegularFile(filePath,repoRoot,label){
 const target=checkPrivateHandoffPath(filePath,repoRoot);
 assert.ok(fs.existsSync(target),label+' does not exist');
 const stat=fs.statSync(target);
 assert.ok(stat.isFile(),label+' must be a regular file');
 return fs.realpathSync(target);
}

export function loadHostedOperatorConfig(filePath,repoRoot,{requireReviewerCheckout=true}={}){
 const raw=readPrivateHandoff(filePath,repoRoot);
 assertExactKeys(
   raw,
   ['type','installation','trustedRoot','expectedSource','testnetName','assemblerReference','browserProfile','draftKey','agent','reviewer','privateHandoff'],
   ['lineageReference','expectedOwner','originFiles'],
   'operator config'
 );
 assert.equal(raw.type,'prism.self-generation.operator.v1','Unexpected operator config type');
 const installation=verifiedHostedInstallation(raw.installation);
 assert.match(String(raw.trustedRoot),hex64,'trustedRoot must be 64 lowercase hex characters');
 assert.match(String(raw.expectedSource),blake3Pattern,'expectedSource must be blake3:<64-hex>');
 assert.match(String(raw.testnetName),testnetNamePattern,'Invalid testnetName');
 if(raw.lineageReference!==undefined){
   assert.match(String(raw.lineageReference),lineageRefPattern,'Invalid lineageReference');
 }else{
   assert.equal(raw.trustedRoot,installation.imageSha256,'lineageReference is required when trustedRoot differs from installation.imageSha256');
 }
 assert.match(String(raw.assemblerReference),assemblerRefPattern,'Invalid assemblerReference');
 let originFiles;
 if(raw.originFiles!==undefined){
   const fields=['base','model','request','pins'];
   assertExactKeys(raw.originFiles,fields,[],'operator.originFiles');
   originFiles=Object.fromEntries(fields.map(k=>[k,checkOutsideRegularFile(raw.originFiles[k],repoRoot,'originFiles.'+k)]));
 }
 const browserProfile=checkExistingProfilePath(raw.browserProfile,repoRoot);
 assert.ok(typeof raw.draftKey==='string'&&raw.draftKey.length>0,'draftKey must be a non-empty string');
 const privateHandoff=checkPrivateHandoffPath(raw.privateHandoff,repoRoot);
 if(raw.expectedOwner!==undefined){
   assert.ok(typeof raw.expectedOwner==='string'&&raw.expectedOwner.startsWith('uor://'),
     'expectedOwner must be a uor:// URI');
 }

 // Agent credentials: either a private Ed25519 keyFile or a delegated OAuth token.
 assertExactKeys(raw.agent,[],['keyFile','token'],'operator.agent');
 const agentHasKey=Object.hasOwn(raw.agent,'keyFile');
 const agentHasToken=Object.hasOwn(raw.agent,'token');
 assert.ok(agentHasKey!==agentHasToken,'operator.agent requires exactly one of keyFile or token');
 const agent=agentHasKey
   ?{keyFile:checkPrivateKeyFile(raw.agent.keyFile,repoRoot)}
   :{token:raw.agent.token};
 if(agentHasToken){
   assert.ok(typeof raw.agent.token==='string'&&raw.agent.token.length>0,'operator.agent.token must be non-empty');
 }

 // Reviewer credentials and trusted publisher artifacts — validated BEFORE any write.
 assertExactKeys(
   raw.reviewer,
   ['subject','directoryFile','receiptFile'],
   ['keyFile','token','reviewerCheckout'],
   'operator.reviewer'
 );
 assert.ok(typeof raw.reviewer.subject==='string'&&raw.reviewer.subject.startsWith('uor://'),
   'operator.reviewer.subject must be a uor:// URI');
 const revHasKey=Object.hasOwn(raw.reviewer,'keyFile');
 const revHasToken=Object.hasOwn(raw.reviewer,'token');
 assert.ok(revHasKey!==revHasToken,'operator.reviewer requires exactly one of keyFile or token');
 const directoryFile=checkOutsideRegularFile(raw.reviewer.directoryFile,repoRoot,'reviewer.directoryFile');
 const receiptFile=checkOutsideRegularFile(raw.reviewer.receiptFile,repoRoot,'reviewer.receiptFile');
 const directory=JSON.parse(fs.readFileSync(directoryFile,'utf8'));
 const receipt=fs.readFileSync(receiptFile);
 const installed=installationReceipt(installation.ledger,receipt);
 assert.equal(installed.bundleSha256,installation.imageSha256,'Receipt names another manager bundle');
 if(installation.entryPointSha256!==undefined){
   assert.equal(installed.entryPointSha256,installation.entryPointSha256,'Receipt names another entry point');
 }
 const entryPointSha256=installation.entryPointSha256??installed.entryPointSha256;
 assert.match(String(entryPointSha256),hex64,'Receipt entryPointSha256 must be 64 lowercase hex characters');
 const cert=reviewerCertificate(directory,raw.reviewer.subject);
 const reviewerCheckout=raw.reviewer.reviewerCheckout!==undefined?path.resolve(raw.reviewer.reviewerCheckout):undefined;
 if(requireReviewerCheckout){
   assert.ok(reviewerCheckout,'operator.reviewer.reviewerCheckout is required before starting a hosted run');
   assert.ok(fs.existsSync(path.join(reviewerCheckout,'tests','independent-review-session.mjs')),
     'PR #31 independent-review-session.mjs not found in reviewerCheckout');
 }
 const reviewer={
   subject:raw.reviewer.subject,
   directoryFile,
   receiptFile,
   ...(revHasKey?{keyFile:checkPrivateKeyFile(raw.reviewer.keyFile,repoRoot)}:{token:raw.reviewer.token}),
   ...(reviewerCheckout!==undefined?{reviewerCheckout}:{})
 };
 if(revHasToken){
   assert.ok(typeof raw.reviewer.token==='string'&&raw.reviewer.token.length>0,'operator.reviewer.token must be non-empty');
 }
 if(agent.keyFile&&reviewer.keyFile){
   assert.notEqual(agent.keyFile,reviewer.keyFile,'Agent and reviewer must use separate key files');
 }

 return {
   type:raw.type,
   installation:{...installation,entryPointSha256},
   trustedRoot:raw.trustedRoot,
   expectedSource:raw.expectedSource,
   testnetName:raw.testnetName,
   ...(raw.lineageReference!==undefined?{lineageReference:raw.lineageReference}:{}),
   assemblerReference:raw.assemblerReference,
   ...(originFiles?{originFiles}:{}),
   browserProfile,
   draftKey:raw.draftKey,
   agent,
   reviewer,
   privateHandoff,
   trusted:{
     installation:installation.ledger,
     receipt,
     entryPointSha256,
     directory,
     reviewer:raw.reviewer.subject
   },
   reviewerKeySha256:'sha256:'+cert.keySha256,
   ...(raw.expectedOwner!==undefined?{expectedOwner:raw.expectedOwner}:{})
 };
}

export function assertHostedNoLeaks(text,secrets=[]){
 assertNoPrivateLeaks(text,secrets);
 for(const forbidden of ['x-uor-draft-key','authorization','Bearer ','uor1.']){
   assert.ok(!text.includes(forbidden),'Sensitive header or token leaked: '+forbidden);
 }
 for(const [pattern,label] of [
   [/edit-[0-9a-f]{64}@/,'edit reference'],
   [/lineage-[0-9a-f]{64}@/,'lineage reference'],
   [/assembler-[0-9a-f]{64}@/,'assembler reference']
 ]){
   assert.ok(!pattern.test(text),'Raw '+label+' leaked into public output');
 }
}

function briefEdit({value,...edit}){
 return {
   ...edit,
   ...(typeof value==='number'?{value}:value?.name?{name:value.name,source:value.source}:{}),
   sha256:sha(JSON.stringify({...edit,value}))
 };
}

function redactStage({reference,edits,...rest}){
 return {
   reference:String(reference).slice(0,16),
   edits:edits.map(briefEdit),
   ...rest
 };
}

export function buildHostedSelfGenerationRecord({
 operator,
 verified,
 agentAuthor,
 browserStart,
 agentExtend,
 browserReconnect,
 independentReview,
 engines,
 sessions,
 chromiumVersion,
 nodeVersion
}){
 assert.ok(verified?.imageSha256&&verified?.ledger?.ledgerSha256,'Verified installation required');
 assert.equal(agentExtend.parentRefusals?.length,3,'Expected 3 parent refusals');
 assert.equal(agentExtend.staleHead,'TESTNET_HEAD_CHANGED','Expected TESTNET_HEAD_CHANGED on stale head');
 assert.equal(new Set([browserStart.started.head,agentExtend.upgraded.head,agentExtend.recovered.head]).size,3,'Expected distinct start, upgrade, and rollback heads');
 assert.deepEqual(
   [agentExtend.recovered.instance,agentExtend.recovered.kernelSha256],
   [browserStart.started.instance,agentExtend.builtOn.kernelSha256],
   'Recovered head did not restore first child'
 );
 assert.deepEqual(
   [browserReconnect.readback.head,browserReconnect.readback.instance,browserReconnect.graphicalRun.head,browserReconnect.graphicalRun.instance],
   [agentExtend.recovered.head,browserStart.started.instance,agentExtend.recovered.head,browserStart.started.instance],
   'Browser reconnect did not observe recovered head'
 );
 assert.deepEqual(independentReview.reviews?.map(r=>r.generation),['first','second'],'Expected first and second reviews');
 for(const review of independentReview.reviews){
   assert.equal(review.ledgerWrites,0,'Independent reviewer wrote to ledger');
   assert.equal(review.workingDirectoryFiles,0,'Independent reviewer left working files');
 }
 assert.deepEqual(sessions?.map(s=>s.step),hostedSessions,'Expected all four hosted session observations');
 for(const row of sessions){
   assert.equal(row.installation,verified.imageSha256,'Session recorded another installation: '+row.step);
   assert.equal(row.ledgerSha256,verified.ledger.ledgerSha256,'Session recorded another ledger: '+row.step);
   assert.ok(Number.isInteger(row.responses)&&row.responses>0,'Session recorded no responses: '+row.step);
 }

 const ownerHash=browserStart.ownerKeySha256;
 const agentHash=agentAuthor.agentKeySha256;
 const reviewerHash=independentReview.reviewerKey??independentReview.reviews[0].reviewerKey;
 for(const [label,value] of [['owner',ownerHash],['agent',agentHash],['reviewer',reviewerHash]]){
   assert.match(String(value),/^sha256:[0-9a-f]{64}$/,'Expected verified '+label+' key fingerprint');
 }
 assert.equal(new Set([ownerHash,agentHash,reviewerHash]).size,3,'Owner, agent, and reviewer must use distinct keys');

 const redactHead=row=>row?.head?{...row,head:sha(row.head).slice(0,16)}:row;
 const startedRedacted=redactHead(browserStart.started);
 const secondRedacted=redactStage(agentExtend);
 for(const key of ['builtOn','upgraded','recovered']){
   if(secondRedacted[key])secondRedacted[key]=redactHead(secondRedacted[key]);
 }
 const readbackRedacted=redactHead(browserReconnect.readback);
 const graphicalRedacted=redactHead(browserReconnect.graphicalRun);

 const record={
   journey:{
     type:'prism.self-generation.journey.v1',
     environment:'publisher',
     scope:'publisher-testnet',
     releaseReady:false,
     node:nodeVersion??process.version,
     chromium:chromiumVersion,
     root:operator.trustedRoot,
     manager:verified.imageSha256,
     identities:{
       account:ownerHash,
       agent:agentHash,
       reviewer:reviewerHash,
       role:agentAuthor.identity,
       again:agentExtend.identity
     },
     agent:{
       processes:3,
       ownerKeySeen:false,
       trustedPinsSeen:false,
       readableFiles:agentAuthor.readableFiles??[]
     },
     first:{
       ...redactStage(agentAuthor),
       parent:verified.imageSha256,
       bundleSha256:independentReview.reviews[0].bundleSha256,
       reopened:browserStart.reopened
     },
     second:secondRedacted,
     testnet:{
       name:operator.testnetName,
       started:startedRedacted,
       readback:readbackRedacted,
       graphicalRun:graphicalRedacted
     }
   },
   reviews:independentReview.reviews,
   engines,
   publisher:{sessions}
 };
 assert.notEqual(record.journey.scope,fixtureScope,'Hosted record must never carry fixtureScope');
 return record;
}
