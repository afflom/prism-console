// Reproducible browser participant. The publisher supplies private placement,
// peer approvals and transport at run time. None are release artifacts.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {assembleRuntime} from './runtime.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
export function peerPackage(bundleBytes){
 const files=assembleRuntime(bundleBytes);
 const manifest=JSON.parse(files.get('participant.json'));
 files.delete('participant.json');
 for(const name of ['admit.mjs','peer.mjs','ledger-peer.json']){
  const path=name.endsWith('.json')?'../../../models/'+name:'./'+name;
  files.set(name,readFileSync(new URL(path,import.meta.url)));
 }
 manifest.transport={module:'peer.mjs',admission:'admit.mjs',policy:'ledger-peer.json'};
 manifest.files=[...files.keys()].sort().map(path=>({path,sha256:sha(files.get(path))}));
 files.set('participant.json',Buffer.from(JSON.stringify(manifest,null,2)+'\n'));
 if(sha(files.get('participant.json'))!=='4426d47cea3da93a859bcecfa426c2211b43e97f431d4145b819e6ab479e79dd')throw Error('Unexpected peer participant manifest');
 return files;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.length!==4)throw Error('Expected approved bundle and new destination');
 const files=peerPackage(readFileSync(process.argv[2]));
 const destination=process.argv[3];
 const sums=Array.from(files,([path,bytes])=>sha(bytes)+'  '+path+'\n').join('');
 files.set('SHA256SUMS',Buffer.from(sums));
 mkdirSync(destination,{mode:0o700});
 for(const [path,bytes] of files)writeFileSync(join(destination,path),bytes,{flag:'wx',mode:0o600});
 console.log(sha(files.get('participant.json'))+'  participant.json');
}
