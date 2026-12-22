import {readFileSync,writeFileSync} from 'node:fs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
const read=name=>readFileSync('build/'+name+'-seed.json');
import {reviewedChild,kernel} from './standards-records-inputs.mjs';
const subject={bundle:reviewedChild,kernel};
const receipt=verifyFormDistribution(read('standards-records'),read('factor'),[],subject,read('testnet-console'));
writeFileSync('build/standards-records-assembly.json',JSON.stringify(receipt,null,2)+'\n');
