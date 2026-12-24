// Inputs of a review on a separate installation. The operator keeps them in one
// private file outside the checkout. It holds access keys and full references.
// Nothing here is read from the installation, a record or a response.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {dirname,join,relative,resolve,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {publisherLedger} from '../verifier/publisher-ledger.mjs';
import {readOriginModel} from '../verifier/modeled-origin.mjs';
import {checkOriginReceipt,readOriginArguments} from '../verifier/origin-installation.mjs';
import {reviewerCertificate} from '../verifier/publisher-review.mjs';
import {remote,trustedReviewer} from './reader-session.mjs';

const checkout=fs.realpathSync(fileURLToPath(new URL('../../../',import.meta.url)));
const hex=/^[0-9a-f]{64}$/,receipt=/^[0-9a-f]{64,128}$/,raw=/^[A-Za-z0-9_-]{43}$/;
export const reference=(value,prefix)=>assert.match(String(value),new RegExp('^'+prefix+'-[0-9a-f]{64}@[0-9a-f]{64,128}$'),'Provide a full '+prefix+' reference');
export const only=(value,keys,optional=[])=>{
 assert.ok(value&&typeof value==='object'&&!Array.isArray(value),'Provide '+keys.join(', '));
 for(const key of keys)assert.ok(Object.hasOwn(value,key),'Missing operator input '+key);
 for(const key of Object.keys(value))assert.ok(keys.includes(key)||optional.includes(key),'Unknown operator input '+key);
};
export function account(value,named){
 only(value,['key','draftKey',...named?['account']:[]],['account','token']);
 if(value.account!==undefined)assert.match(String(value.account),/^uor:\/\/\S+$/);
 assert.match(String(value.draftKey),raw,'Provide the private draft key');
 only(value.key,['x'],['d','kty','crv']);assert.match(String(value.key.x),raw,'Provide the public access key');
 // The access token may come from a separate sign-in. Otherwise the key signs one.
 assert.ok(value.token===undefined?raw.test(value.key.d):typeof value.token==='string'&&/^\S+$/.test(value.token),'Provide an access token or its private key');
 return value.token?value:{...value,key:{kty:'OKP',crv:'Ed25519',...value.key}};
}
// An installation at a modeled origin also names the files that identify it.
// They must belong to the same root, address, receipt and ledger as the rest.
export function originFiles(value,{origin,identity,root}){
 const names=['base','model','request','receipt','pins'];only(value,names);
 for(const name of names)assert.ok(isAbsolute(String(value[name])),'Provide the full path of the '+name);
 const paths=names.map(name=>value[name]),[files,pins]=readOriginArguments(paths);
 assert.equal(pins.imageSha256,root,'The origin files are for another root');
 assert.equal(readOriginModel(files.model,pins.modelSha256,pins.changes).origin,origin,'The model names another address');
 const ledger=checkOriginReceipt(JSON.parse(files.request),pins.requestSha256,files.receipt,pins.receiptSha256);
 assert.deepEqual(ledger,identity,'The receipt names another ledger');
 return ['--origin',...paths];
}
export function operatorInputs(value,{rootStage=false}={}){
 // Before activation the successor and its Testnet do not exist. Require
 // both together on all later stages, and validate any supplied pair.
 const pending=rootStage&&!Object.hasOwn(value,'testnet');
 only(value,['type','origin','identity','directory','subject','root','release','accounts','references',...(pending?[]:['testnet'])],['installation']);
 assert.equal(value.type,'prism.review.operator.v1');
 const {origin,identity,directory,subject,root,release,accounts,references,testnet,installation}=value;
 publisherLedger(identity);reviewerCertificate(directory,subject);
 // The reviewer supplies both digests. The first generation must produce the release.
 for(const digest of [root,release])assert.match(String(digest),hex,'Provide the trusted root and the reviewed release');
 assert.notEqual(root,release);
 only(accounts,['owner','reviewer']);
 const owner=account(accounts.owner,true),reviewer=account(accounts.reviewer);
 assert.equal(new Set([owner.key.x,reviewer.key.x,trustedReviewer(directory,subject)]).size,3,'The owner, the reader and the signer need separate keys');
 only(references,['first','assembler',...(pending?[]:['second'])]);
 reference(references.first,'edit');reference(references.assembler,'assembler');
 const base={origin,identity,directory,subject,root,release,owner,reviewer,...references,...installation?{originArgs:originFiles(installation,{origin,identity,root})}:{}};
 if(pending)return base;
 reference(references.second,'edit');
 only(testnet,['name','head','instance']);
 assert.ok(typeof testnet.name==='string'&&testnet.name.trim()===testnet.name&&testnet.name&&!testnet.name.startsWith('-'),'Provide the Testnet name');
 assert.match(String(testnet.head),receipt,'Provide the reviewed Testnet head');
 assert.match(String(testnet.instance),/^blake3:[0-9a-f]{64}$/,'Provide the Testnet instance');
 return {...base,testnet};
}
export function openOperator(file,options){
 const path=fs.realpathSync(resolve(file)),dir=dirname(path),within=relative(checkout,path);
 assert.ok(within.startsWith('..'+sep)||isAbsolute(within),'Keep the operator file outside the checkout');
 if(process.platform!=='win32')for(const item of [path,dir])assert.equal(fs.statSync(item).mode&0o077,0,'Only the operator may read '+item);
 const at=stage=>join(dir,'independent-review-'+stage+'.json');
 return {inputs:operatorInputs(JSON.parse(fs.readFileSync(path)),options),
  store:(stage,record)=>fs.writeFileSync(at(stage),JSON.stringify(record,null,2)+'\n',{mode:0o600}),
  load:stage=>JSON.parse(fs.readFileSync(at(stage)))};
}
// Each stage opens a new connection, so it identifies the ledger again.
export function operatorRun(file,send,options){
 const {inputs,store,load}=openOperator(file,options);
 return {...inputs,store,load,posts:[],observations:'build/workspace-probes/'+inputs.release,replay:async()=>{},
  open:async()=>remote(inputs,send)};
}
