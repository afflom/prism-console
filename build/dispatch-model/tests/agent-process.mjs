// Only code paths and permission flags go into argv. No parent environment
// except the operator-selected public CA certificates for hosted connections.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {X509Certificate} from 'node:crypto';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export async function agentProcess(args,cwd,config,phase,intent,caFile){
 const env={};
 let trust;
 try{
   if(caFile){
     const pem=readFileSync(caFile,'utf8');
     const certs=pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g);
     if(!certs?.length||pem.replace(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g,'').trim())
       throw Error('Expected only public CA certificates');
     const bundle=certs.map(block=>{
       const cert=new X509Certificate(block);
       if(!cert.ca)throw Error('Expected a CA certificate');
       return cert.toString();
     }).join('\n');
     trust=mkdtempSync(join(tmpdir(),'prism-public-ca-'));
     env.NODE_EXTRA_CA_CERTS=join(trust,'trust.pem');
     writeFileSync(env.NODE_EXTRA_CA_CERTS,bundle,{mode:0o600,flag:'wx'});
     args=[...args.slice(0,-1),'--allow-fs-read='+env.NODE_EXTRA_CA_CERTS,args.at(-1)];
   }
   const run=promisify(execFile)(process.execPath,args,{cwd,env,maxBuffer:1<<24});
   run.child.stdin.on('error',()=>{}); // Early child exit is reported by execFile.
   run.child.stdin.end(JSON.stringify({config,phase,intent}));
   return await run;
 }finally{if(trust)rmSync(trust,{recursive:true,force:true})}
}
