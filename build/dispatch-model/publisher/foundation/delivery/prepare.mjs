// Assemble a reproducible Foundation installation from reviewed sources and an exact public host.
// No dependency, test fixture, ledger, configuration or credential discovery.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {canonical} from '../../../verifier/canonical.mjs';

const digest=b=>createHash('sha256').update(b).digest('hex');
export function assemble(input,destination){
 const host=readFileSync(input);
 if(digest(host)!=='0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e')
   throw Error('Host mismatch');
 const inputJson=path=>JSON.parse(readFileSync(new URL('../../../'+path,import.meta.url)));
 const certificate=JSON.parse(inputJson('build/bundle.json').assets['/uor-signature.json'].bodyText).certificate;
 const pin=inputJson('models/authority-root.json');
 if(digest(canonical(certificate))!==pin.certificateSha256||certificate.subject!==pin.subject||
   certificate.issuer!==pin.issuer||certificate.publicKey.alg!==pin.alg)throw Error('Publisher certificate mismatch');
 mkdirSync(destination,{mode:0o755});
 const hashes=[];
 const issuerFiles=[
   'verifier/authority-checkpoint.mjs','verifier/authority-account.mjs',
   'verifier/authority-enrollment.mjs','models/authority-enrollment.json',
   'verifier/membership-policy.mjs','verifier/membership-runtime.mjs','verifier/canonical.mjs',
   'models/issuer-certificate.json','models/issuer-projection.json','models/authority-root.json','models/membership-policy.json','models/membership-runtime.json',
   'publisher/foundation/storage.mjs'
 ];
 const shared=new Set(['issuer-snapshot.mjs','partitions.mjs','runtime.mjs','storage.mjs']);
 const files=['README.md','attested.mjs','first-appointment.mjs','import.mjs','host.mjs','issuer-snapshot.mjs','partitions.mjs','projection.mjs',
   'provision.mjs','publish.mjs','readiness.mjs','runtime.mjs','serve.mjs','storage.mjs',
   ...issuerFiles.map(name=>'issuer/'+name)];
 for(const file of files.sort()){
   // One source tree supplies the runtime and issuer installation layouts.
   const source=file.startsWith('issuer/')?'../../../'+file.slice(7):
     shared.has(file)?'../'+file:file;
   const data=file==='host.mjs'?host:file==='issuer/models/issuer-certificate.json'?
     Buffer.from(canonical(certificate)+'\n'):readFileSync(new URL(source,import.meta.url));
   mkdirSync(dirname(join(destination,file)),{mode:0o755,recursive:true});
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
