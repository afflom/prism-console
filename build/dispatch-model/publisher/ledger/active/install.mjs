// Installed as ledger/active/install.mjs. No account enrollment, DNS or
// signing authority. The publisher must provide a current authenticated
// projection. The CLI accepts the existing private projection transport only.
import {createHash} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,openSync,readFileSync} from 'node:fs';
import {isAbsolute,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {privateFile,privateParent} from '../../foundation/storage.mjs';
import {layoutDigest} from '../../foundation/partitions.mjs';
import {projection} from '../../foundation/delivery/projection.mjs';
import {listen} from '../../foundation/serve.mjs';
import {commission} from '../commission.mjs';
import {openIssuer} from './issuer.mjs';

function check(ok){if(!ok)throw Error('Private issuer installation unavailable')}
async function image(){
 const translatorBytes=readFileSync(new URL('./translator.mjs',import.meta.url));
 check(createHash('sha256').update(translatorBytes).digest('hex')===
   '8919b0bbbae929f566d500fa9f062e96c5f77b7685511d1f8df7c364adb640b1');
 const module=await import('data:text/javascript;base64,'+translatorBytes.toString('base64'));
 return {translatorBytes,issuer:module.publisherHost(null).ISSUER};
}

// Explicit first use creates storage only. Approval is an independent input
// to run, never inferred later from the layout on this device.
export async function commissionIssuer(root){
 const {issuer}=await image();
 return (await commission({root,issuer,partitions:1})).pin;
}

function approved(root,pin,issuer,isCurrent){
 check(typeof isCurrent==='function'&&isAbsolute(root)&&resolve(root)===root&&
   typeof pin==='string'&&/^[0-9a-f]{64}$/.test(pin));
 const path=join(root,'layout.json');
 privateParent(path);
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
   const initial=fstatSync(fd,{bigint:true});
   privateFile(initial);
   check(initial.size>0n&&initial.size<=65536n);
   const text=readFileSync(fd,'utf8'),layout=JSON.parse(text);
   check(layout.pin===pin&&Array.isArray(layout.databases)&&layout.databases.length===1&&
     layout.databases[0].databasePath===join(root,'0.sqlite')&&layoutDigest(issuer,layout.databases)===pin);
   let live=true;
   function current(){
     if(!live)return false;
     try{
       privateParent(path);
       const info=lstatSync(path,{bigint:true});
       privateFile(info);
       check(['dev','ino','size','mtimeNs','ctimeNs'].every(key=>info[key]===initial[key]));
       check(isCurrent(pin)===true);
       return true;
     }catch{live=false;return false}
   }
   check(current());
   return {layout,current};
 }finally{closeSync(fd)}
}

// readDirectory is the trusted {current(),readDirectory(head)} capability.
// isCurrent(pin) is synchronous and includes any publisher withdrawal check.
export async function startIssuer({root,pin,readDirectory,isCurrent,socketPath}){
 const {issuer,translatorBytes}=await image();
 const {layout,current}=approved(root,pin,issuer,isCurrent);
 const service=await openIssuer({layout,readDirectory,isCurrent:current,translatorBytes});
 let stop;
 try{
   check(current());
   stop=await listen(service,socketPath);
   check(current());
 }catch(error){
   if(stop)await stop();else await service.close();
   throw error;
 }
 let closing;
 return Object.freeze({origin:service.origin,close:()=>closing??=stop()});
}

async function main([action,root,pin,directory,socketPath,...extra]){
 process.umask(0o077);
 if(action==='commission'&&root&&pin===undefined){
   console.log(await commissionIssuer(root));
   return;
 }
 check(action==='run'&&root&&pin&&directory&&socketPath&&!extra.length);
 let running=true,service;
 const stop=()=>{
   running=false;
   service?.close().catch(()=>{process.exitCode=1});
 };
 process.once('SIGTERM',stop);
 process.once('SIGINT',stop);
 service=await startIssuer({root,pin,socketPath,readDirectory:projection(directory),
   isCurrent:approvedPin=>running&&approvedPin===pin});
 if(!running)await service.close();
 else console.log('Prism 1.52.1 issuer listening on a private Unix socket.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 main(process.argv.slice(2)).catch(()=>{
   console.error('Private Prism issuer refused startup. Verify the release, approved layout, projection and socket.');
   process.exitCode=1;
 });
