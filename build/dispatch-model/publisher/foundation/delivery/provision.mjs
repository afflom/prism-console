// One-time provisioning for a deployment with no previous grant state.
// Existing paths are always refused. Startup never imports this module.
import {mkdirSync,writeFileSync,openSync,closeSync,fsyncSync,constants} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {initialize,privateParent} from './storage.mjs';

function syncDirectory(path){
 const fd=openSync(path,constants.O_DIRECTORY|constants.O_RDONLY|constants.O_NOFOLLOW);
 try{fsyncSync(fd)}finally{closeSync(fd)}
}
try{
 process.umask(0o077);
 const [mode,root,...extra]=process.argv.slice(2);
 if(mode!=='--first-use'||!root||root!==resolve(root)||extra.length||process.geteuid()===0)
   throw Error('Invalid provisioning request');
 privateParent(root);
 mkdirSync(root,{mode:0o700}); // Exclusive. Do not reuse an existing empty directory.
 syncDirectory(dirname(root));
 const id=initialize({databasePath:join(root,'grants.sqlite')});
 writeFileSync(join(root,'database.id'),id+'\n',{flag:'wx',mode:0o600,flush:true});
 syncDirectory(root);
 console.log('Created the first grant store. Retain database.id separately and preserve it with the full database.');
}catch{
 console.error('First-use provisioning refused. Verify the new path and private parent. Preserve any existing state.');
 process.exitCode=1;
}
