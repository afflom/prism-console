import {generateKeyPairSync,createHash} from 'node:crypto';
import {assistantBrowser} from './delegation-browser.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {canonical} from '../verifier/canonical.mjs';
import {verifyReceipt} from '../verifier/publisher-receipt.mjs';
import {account} from './mcp-delegation-journey.mjs';
import {hostedDelegation} from './mcp-delegation-hosted.mjs';
const {withDisposableWorkspace}=await import(resolve(process.argv[2],'tests/disposable-workspace.mjs'));
await withDisposableWorkspace(async slot=>{
 const {pins,image,receipt,origin,request}=slot;
 const installed=verifyReceipt({image,receipt,request:Buffer.from(canonical(request)),
   receiptSha256:slot.installed.receiptSha256,ledgerSha256:pins.ledgerSha256});
 assert.equal(installed.requestSha256,pins.requestSha256);
 for(const field of ['origin','clientId','resource','redirectUri']){
   const changed=structuredClone(request);
   changed.authorization[field]='https://other.test';
   const data=Buffer.from(canonical(changed));
   const sha=x=>createHash('sha256').update(x).digest('hex');
   const replacement=Buffer.from(canonical({...JSON.parse(receipt),requestSha256:sha(data)}));
   assert.throws(()=>verifyReceipt({image,receipt:replacement,request:data,
     receiptSha256:sha(replacement),ledgerSha256:pins.ledgerSha256}));
 }
 const {privateKey}=generateKeyPairSync('ed25519');
 const alice=account('owner-helper',privateKey),bob=account('other-helper');
 const options={base:origin,scope:'local-rehearsal',installed,alice,bob,secrets:[alice.draftKey,bob.draftKey],
   manifest:JSON.parse(JSON.parse(image).assets['/mcp-manifest.json'].bodyText)};
 await assert.rejects(hostedDelegation({...options,base:'https://other.test',scope:'publisher-testnet'}),/Wrong installation origin/);
 await assert.rejects(hostedDelegation({...options,base:installed.origin,scope:'publisher-testnet',
   installed:{...installed,authorization:undefined}}),/Missing reviewed authorization/);
 const browser=await assistantBrowser(slot,alice,privateKey);
 try{
 const report=JSON.parse(await hostedDelegation({...options,browser}));
 const reason=browser.review(report).reason;
 assert.equal(reason,'Disposable SDK checks passed. Live assistant required.');
 console.log(reason);
 console.log('Disposable SDK delegation verified',report.environment.responsesChecked,'ledger headers');
 }finally{await browser.close()}
});
