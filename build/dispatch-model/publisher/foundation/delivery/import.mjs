// Trusted issuer feed only. Read one DSSE envelope from stdin. Do not pass
// issuer state, credentials or verifier overrides through CLI arguments.
import {pathToFileURL} from 'node:url';
import {commitAttestation} from './publish.mjs';

export function importProjection(envelope,root,options){
 commitAttestation(root,envelope,options);
}

async function main(){
 const args=process.argv.slice(2);
 const firstUse=args[0]==='--first-use';
 if(args.length!==(firstUse?2:1)||process.stdin.isTTY)throw Error();
 const root=args.at(-1);
 let length=0;
 const parts=[];
 for await(const bytes of process.stdin){
   length+=bytes.length;
   if(length>12*1024*1024)throw Error();
   parts.push(bytes);
 }
 const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts,length));
 importProjection(JSON.parse(text),root,{firstUse});
 console.log('Installed verified issuer projection.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 main().catch(()=>{
   console.error('Issuer import refused. Check the signed feed, lease, checkpoint and projection directory.');
   process.exitCode=1;
 });
