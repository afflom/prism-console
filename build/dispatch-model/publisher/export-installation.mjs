// Run privately against an active workspace. Verify the signed handoff
// anew, including the external model and the current package selection.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {canonical} from '../verifier/canonical.mjs';
import {verifyHandoff} from './installation.mjs';
import {materializedOperator} from './adapter.mjs';

export function readInstallation(workspace,config){
 const {origin}=config.review;
 const operator=materializedOperator(workspace,config);
 const pins=operator.resolveActive(origin);
 const {ledgerSha256,slotSha256,...selection}=pins;
 assert.deepEqual(selection,config.review);
 assert.deepEqual(pins,JSON.parse(readFileSync(join(workspace,'selection.json'))));
 const data=JSON.parse(readFileSync(join(workspace,'installation.json')));
 const receipt=Buffer.from(canonical(data.receipt)),recovery=Buffer.from(canonical(data.recovery));
 const installed=verifyHandoff(config,pins,{receipt,recovery,signature:data.signature});
 assert.deepEqual(installed,data.installed);
 assert.deepEqual(operator.resolveActive(origin),pins);
 return {pins,data,installed,receipt,recovery};
}
export function exportInstallation(workspace,config,out){
 const {pins:{ledgerSha256},data,installed,receipt,recovery}=readInstallation(workspace,config);
 mkdirSync(out,{mode:0o700});
 for(const [name,bytes] of Object.entries({'installation.json':canonical(data),'receipt.json':receipt,
   'recovery.json':recovery,'receipt.sha256':installed.receiptSha256,'ledger.sha256':ledgerSha256,
   'verified.json':canonical(installed)})){
   writeFileSync(join(out,name),bytes,{mode:0o600,flag:'wx',flush:true});
 }
}

if(import.meta.filename===process.argv[1]){
 const [workspace,out,...extra]=process.argv.slice(2);
 assert.ok(workspace&&out&&!extra.length&&process.env.PRISM_OPERATOR_CONFIG);
 const {default:config}=await import(pathToFileURL(resolve(process.env.PRISM_OPERATOR_CONFIG)));
 exportInstallation(resolve(workspace),config,resolve(out));
}
