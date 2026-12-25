// Derive a private UOR participant from the measured Prism 1.52.1 distribution.
// No server, generated identity, account state, private layout or authority.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function pinned(bytes,digest){
 if(sha(bytes)!==digest)throw Error('Unexpected participant input');
 return bytes;
}
export function continuityPackage(bundleBytes){
 const raw=pinned(Buffer.from(bundleBytes),'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
 const {assets,manifest}=JSON.parse(raw);
 const files=new Map();
 for(const [name,digest] of [
  ['../device-store.mjs','dc5ba2dab2ad98e144bcef8ae28818c54eab6d36f572dac031009a2f8875b532'],
  ['../device-channel.mjs','9972b35ce1895de6b9a6aabcab2e1afd8ffcce2a3fd6dc9168e6e7e93bbfb17e'],
  ['../../../models/ledger-placement.json','7a21b1afe9e5961c6bb14bfc12d9c969a222965d5d548749671f3f7b61aea753'],
  ['../../../models/ledger-transition.json','421dc9293fc5d839c75970bcf6d24e412455a3e8ea8a3abe7684fa2f74f43f4c']
 ])files.set(basename(name),pinned(readFileSync(new URL(name,import.meta.url)),digest));
 files.set('released-translator.mjs',pinned(Buffer.from(assets['/artifacts/edge-translator-shim.js'].bodyText),
   '8919b0bbbae929f566d500fa9f062e96c5f77b7685511d1f8df7c364adb640b1'));
 const entry='continuity.mjs',policy='ledger-placement.json';
 files.set(entry,pinned(readFileSync(new URL('./'+entry,import.meta.url)),
   '87dffa574b7a27b0e79de9e1f3f9e3cec5b86f677fe1734cec125a8e762b873b'));
 const {publisher,service,visibility}=JSON.parse(files.get(policy));
 const spec={type:'uor.prism.device-participant.v1',publisher,service,entry,policy,visibility,
    requires:{guestSha256:manifest.sha256,currentPlacement:true,authorizedWriter:true,persistentStorage:true,
      authenticatedChannel:true},
    files:Array.from(files.keys()).sort().map(path=>({path,sha256:sha(files.get(path))}))};
 files.set('participant.json',Buffer.from(JSON.stringify(spec,null,2)+'\n'));
 return files;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.length!==4)throw Error('Expected verified distribution and new output directory');
 const files=continuityPackage(readFileSync(process.argv[2]));
 const out=process.argv[3];
 const index=Array.from(files,([name,data])=>sha(data)+'  '+name+'\n').join('');
 mkdirSync(out,{mode:0o700});
 files.set('SHA256SUMS',Buffer.from(index));
 for(const [path,data] of files)writeFileSync(join(out,path),data,{flag:'wx',mode:0o600});
 console.log(sha(index)+'  SHA256SUMS');
}
