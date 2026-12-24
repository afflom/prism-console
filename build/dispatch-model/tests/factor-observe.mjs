import {existsSync} from 'node:fs';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
for(const fixture of ['navigation-report','passkey-report','issuer-report','stage-envelope'])
 assert.ok(existsSync('build/'+fixture+'.json'),'Run the missing probe before the standards replay: '+fixture);
if(process.argv[2]==='--workspace'&&process.argv[3]==='--origin'){
 const {readOriginArguments,trustOriginInstallation}=await import('../verifier/origin-installation.mjs');
 trustOriginInstallation(...readOriginArguments(process.argv.slice(4)));
}
const {observeMeasurement,observeFactor,observeReplay,observeStandardsRecords}=await import('../verifier/standards.mjs');
const result=await (process.argv.includes('--measurement')?observeMeasurement():process.argv.includes('--workspace')?observeStandardsRecords('workspace'):process.argv.includes('--testnet-receipts')?observeStandardsRecords('testnet-receipts'):process.argv.includes('--standards-records')?observeStandardsRecords():process.argv.includes('--replay')?observeReplay():observeFactor());
writeFileSync('build/standards-report.json',JSON.stringify(result,null,2)+'\n');
console.log(result.passedProfiles.length,'passed. Failed',result.failedProfiles,'Unverified',result.unverified);
assert.deepEqual([result.passedProfiles.length,result.failedProfiles,result.unverified],[36,[],[]]);
