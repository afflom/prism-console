// Trusted issuer feed only. Read one DSSE envelope from stdin. Do not pass
// issuer state, credentials or verifier overrides through CLI arguments.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {readAttestation} from './attested.mjs';
import {commitProjection} from './publish.mjs';

export function importProjection(envelope,root){
 const certificate=JSON.parse(readFileSync(new URL('./issuer/models/issuer-certificate.json',import.meta.url)));
 const verified=readAttestation(envelope,certificate);
 commitProjection(root,verified);
}

async function main(){
 if(process.argv.length!==3||process.stdin.isTTY)throw Error();
 let length=0;
 const parts=[];
 for await(const bytes of process.stdin){
   length+=bytes.length;
   if(length>12*1024*1024)throw Error();
   parts.push(bytes);
 }
 const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts,length));
 importProjection(JSON.parse(text),process.argv[2]);
 console.log('Installed verified issuer projection.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 main().catch(()=>{
   console.error('Issuer import refused. Check the signed feed, lease, checkpoint and projection directory.');
   process.exitCode=1;
 });
