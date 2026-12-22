import {readFileSync,writeFileSync} from 'node:fs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
const workflow=process.argv.includes('--testnet-workflow');
const profile=workflow?'testnet-workflow':process.argv.includes('--testnet-selection')?'testnet-selection':'testnet-receipts';
const parent=workflow?'testnet-policy':profile==='testnet-selection'?'testnet-receipts':'range-operators';
const {installation,kernel}=await import('./'+profile+'-inputs.mjs');
const read=name=>readFileSync('build/'+name+'-seed.json');
const receipt=verifyFormDistribution(read(profile),read('factor'),[],{bundle:installation,kernel},read(parent));
writeFileSync('build/'+profile+'-assembly.json',JSON.stringify(receipt,null,2)+'\n');
