// Assemble a reproducible verification fixture from reviewed sources and an exact public host.
// No dependency, test fixture, ledger, configuration or credential discovery.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';

const digest=b=>createHash('sha256').update(b).digest('hex');
export function assemble(input,destination){
 const host=readFileSync(input);
 if(digest(host)!=='0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e')
   throw Error('Host mismatch');
 mkdirSync(destination,{mode:0o755});
 const hashes=[];
 for(const file of ['README.md','host.mjs','partitions.mjs','runtime.mjs','serve.mjs','storage.mjs']){
   const data=file==='host.mjs'?host:readFileSync(new URL(file,import.meta.url));
   writeFileSync(join(destination,file),data,{flag:'wx',mode:0o644});
   hashes.push(digest(data)+'  '+file);
 }
 const manifest=hashes.join('\n')+'\n';
 writeFileSync(join(destination,'SHA256SUMS'),manifest,{flag:'wx',mode:0o644});
 return digest(manifest);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.length!==4)throw Error('Usage: node prepare.mjs HOST_FILE NEW_RELEASE_DIRECTORY');
 console.log(assemble(resolve(process.argv[2]),resolve(process.argv[3]))+'  SHA256SUMS');
}
