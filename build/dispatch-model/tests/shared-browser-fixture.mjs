// Recover only the two public build inputs. The disposable workspace
// creates its own keys, account, profile and database at launch.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {combinedBrowser,sharedBrowser} from '../verifier/combined-origin.mjs';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function restore(parent,parentPin,patch,patchPin,path,pin){
 assert.equal(digest(readFileSync(parent)),parentPin,parent);
 const input=readFileSync(new URL('./fixtures/'+patch+'.zst',import.meta.url));
 assert.equal(digest(input),patchPin,patch);
 const data=execFileSync('zstd',['-qdc','--patch-from='+parent],{input,maxBuffer:8388608});
 assert.equal(digest(data),pin,path);
 if(existsSync(path))assert.equal(digest(readFileSync(path)),pin,path);
 else writeFileSync(path,data,{flag:'wx',mode:0o600});
 console.log(path,pin);
}
const enrollment=process.argv.length===3&&process.argv[2]==='--enrollment';
const signing=enrollment||process.argv.length===3&&process.argv[2]==='--reader-signing';
const owner=signing||process.argv.length===3&&process.argv[2]==='--reader-owner';
const reset=owner||process.argv.length===3&&process.argv[2]==='--reader-reset';
const session=reset||process.argv.length===3&&process.argv[2]==='--reader-session';
const combined=session||process.argv.length===3&&process.argv[2]==='--combined-browser';
assert.ok(process.argv.length===2||combined,'Expected no arguments, --combined-browser, --reader-session, --reader-reset, --reader-owner or --reader-signing or --enrollment');
restore('build/handoff-files-seed.json','41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d',
 'shared-browser','6cd046fe335d97b71b2973f0764e2d29706d2748e969cc0b4dac6fee23ffb28f',
 sharedBrowser.seedPath,sharedBrowser.candidate);
restore(sharedBrowser.seedPath,sharedBrowser.candidate,
 'shared-browser-installation','cca53c4751c9bf64a9f7d9dcb5c7d7bfa323b96b183420cd56e7a17e55a60994',
 sharedBrowser.projectionPath,sharedBrowser.projected);
if(combined){
 restore(sharedBrowser.seedPath,sharedBrowser.candidate,
  'combined-browser','01492afe5e4d68c6ef45c0939e3398fb893f1b3c35b06c03c12bac0e07b9fa83',
  combinedBrowser.seedPath,combinedBrowser.candidate);
 restore(combinedBrowser.seedPath,combinedBrowser.candidate,
  'combined-browser-installation','f48c84bfa71b8567de76851e02e7fc749197a4c9a095d88d645d4e63cdf8b186',
  combinedBrowser.projectionPath,combinedBrowser.projected);
}
if(session)restore(combinedBrowser.seedPath,combinedBrowser.candidate,
 'reader-session','94dbb115bceb78919768459c7b899aa82a33059c1164b489e0e745f12c8a12ab',
 'build/reader-session.json','1638ad93aa9a87d2f4b65af26700d7ee5d173b4d4cb074dceca9cde7bd57cf51');
if(reset)restore('build/reader-session.json','1638ad93aa9a87d2f4b65af26700d7ee5d173b4d4cb074dceca9cde7bd57cf51',
 'reader-reset','53c015de812e32cac67fc39dba55a4e34e51f9a7c84b7e0fe3e6e7b34cf913b8',
 'build/reader-reset.json','ae4a084b4742f75bac480a939b57bee43378178a3391f521d3f2d2d9ccb5c241');
if(owner)restore('build/reader-reset.json','ae4a084b4742f75bac480a939b57bee43378178a3391f521d3f2d2d9ccb5c241',
 'reader-owner','cb66ec2f0ed203dc1cef3acc4161ea576db705eefe896a4623679e4e6730c535',
 'build/reader-owner.json','9b0920a0a5de29159a560c85a4247cc49bd34400378dcd3c893252b8941ca44d');
if(signing)restore('build/reader-owner.json','9b0920a0a5de29159a560c85a4247cc49bd34400378dcd3c893252b8941ca44d',
 'reader-signing','725a26434759c749a717d36c3112a1d94407fbccb655e90bc6ffaf583adaf9f3',
 'build/reader-signing.json','d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0');
if(enrollment)restore('build/reader-signing.json','d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0',
 'enrollment','f2e97a3bf7419b6288a69d6dda0d3d21c02da4cde75718fdb24e04cc2952db38',
 'build/enrollment.json','3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1');
