import {readFileSync,writeFileSync} from 'node:fs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {installation} from './testnet-console-inputs.mjs';
const read=name=>readFileSync('build/'+name+'-seed.json');
const graphical=process.argv.includes('--console'),name=graphical?'testnet-console':'testnet-registry';
const receipt=verifyFormDistribution(read(name),read('factor'),[],{
  bundle:graphical?installation:'47164d62ed6fca1406dbb0529332130e7b5ab08e229f2e14d71e5b119db6ab65',
  kernel:graphical?'43380c18b1e4cce78605b81436df8e884fcaf9194a84817b3610283bc6aec04e':'4a427b44969919064166372833461cc4bc70e27c9662e282c74817a5f5b9c033'
},read(graphical?'testnet-registry':'testnet-range'));
writeFileSync('build/'+name+'-assembly.json',JSON.stringify(receipt,null,2)+'\n');
