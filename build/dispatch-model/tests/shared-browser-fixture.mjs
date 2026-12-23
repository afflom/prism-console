// Recover only the two public build inputs. The disposable workspace
// creates its own keys, account, profile and database at launch.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {sharedBrowser} from '../verifier/combined-origin.mjs';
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
restore('build/handoff-files-seed.json','41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d',
 'shared-browser','6cd046fe335d97b71b2973f0764e2d29706d2748e969cc0b4dac6fee23ffb28f',
 sharedBrowser.seedPath,sharedBrowser.candidate);
restore(sharedBrowser.seedPath,sharedBrowser.candidate,
 'shared-browser-installation','cca53c4751c9bf64a9f7d9dcb5c7d7bfa323b96b183420cd56e7a17e55a60994',
 sharedBrowser.projectionPath,sharedBrowser.projected);
