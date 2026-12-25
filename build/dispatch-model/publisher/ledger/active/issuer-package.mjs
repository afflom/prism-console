// Build a private Prism issuer distribution from the published 1.52.1 image.
// No directory, approval pin, grant database or private account is packaged.
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const sources=[
 'foundation/issuer-snapshot.mjs','foundation/partitions.mjs','foundation/storage.mjs',
 'foundation/serve.mjs','foundation/delivery/projection.mjs',
 'ledger/commission.mjs','ledger/active/issuer.mjs','ledger/active/install.mjs'
];
export function issuerPackage(bundleBytes,destination){
 const raw=Buffer.from(bundleBytes);
 if(sha(raw)!=='feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb')
   throw Error('Expected the published 1.52.1 distribution');
 const release=JSON.parse(raw);
 const translator=Buffer.from(release.assets['/artifacts/edge-translator-shim.js'].bodyText);
 if(sha(translator)!=='8919b0bbbae929f566d500fa9f062e96c5f77b7685511d1f8df7c364adb640b1')
   throw Error('Unexpected translator');
 const files=new Map(sources.map(name=>[name,readFileSync(new URL('../../'+name,import.meta.url))]));
 files.set('ledger/active/translator.mjs',translator);
 const sums=Array.from(files,([name,data])=>sha(data)+'  '+name+'\n').join('');
 if(sha(sums)!=='52be6a2cd8dc007f84b869341bf329f55ed37c9123672c626ed6ca2b502af959')
   throw Error('Unexpected private issuer package');
 files.set('SHA256SUMS',Buffer.from(sums));
 mkdirSync(destination,{mode:0o700});
 for(const [name,bytes] of files){
   const path=join(destination,name);
   mkdirSync(dirname(path),{mode:0o700,recursive:true});
   writeFileSync(path,bytes,{flag:'wx',mode:0o600});
 }
 return sha(sums);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.length!==4)throw Error('Expected final-bundle.json and new private destination');
 console.log(issuerPackage(readFileSync(process.argv[2]),process.argv[3])+'  SHA256SUMS');
}
