// Browser-compatible modules only. No private placement, grant, signer,
// browser profile, credentials or live approval may be staged here.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {assembleDevice} from './device-emission.mjs';
const read=name=>readFileSync(new URL(name,import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
export function devicePackage(destination){
 const assets=new Map();
 for(const name of ['device-runtime.mjs','device-channel.mjs','device-link.mjs','device-store.mjs'])
   assets.set(name,read('./'+name));
 for(const name of ['ledger-placement.json','ledger-transition.json'])assets.set(name,read('../../models/'+name));
 const host=assembleDevice();
 assets.set('translator.mjs',Buffer.from(host));
 const policy=JSON.parse(assets.get('ledger-placement.json'));
 const files=Array.from(assets.keys()).sort().map(path=>({path,sha256:sha(assets.get(path))}));
 const manifest={type:'uor.prism.device-participant.v1',publisher:policy.publisher,service:policy.service,
   entry:'device-runtime.mjs',policy:'ledger-placement.json',visibility:policy.visibility,
   requires:{guestSha256:'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730',
     currentPlacement:true,authorizedWriter:true,persistentStorage:true,authenticatedChannel:true},
   files};
 if(!host.includes(manifest.requires.guestSha256))throw Error('Unexpected guest');
 assets.set('participant.json',Buffer.from(JSON.stringify(manifest,null,2)+'\n'));
 if(destination){
   mkdirSync(destination,{mode:0o755});
   for(const [path,data] of assets)writeFileSync(join(destination,path),data,{flag:'wx',mode:0o644});
   const sums=Array.from(assets,([path,data])=>sha(data)+'  '+path+'\n').join('');
   writeFileSync(join(destination,'SHA256SUMS'),sums,{flag:'wx',mode:0o644});
 }
 return assets;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.length!==3)throw Error('Expected a new output directory');
 console.log(sha(devicePackage(process.argv[2]).get('participant.json'))+'  participant.json');
}
