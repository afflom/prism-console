// Shared isolated package for browser handoffs. No external publisher.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {canonical} from '../verifier/canonical.mjs';
import {createWorkspace,startWorkspace,recoverWorkspace} from '../publisher/on-demand.mjs';
import {modeledRequest,verifyModeledInstallation,bindSlotPackage} from '../verifier/publisher-installation.mjs';
import {materializedOperator} from '../publisher/adapter.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';
export async function withDisposableWorkspace(exercise){
const dir=mkdtempSync(join(tmpdir(),'private-member-'));
const sha=x=>createHash('sha256').update(x).digest('hex');
let running,server,failed;
try{
 const {model,keys}=await disposableIssuer();
 const workspace=join(dir,'workspace'),packageDirectory=join(dir,'package'),memberProfile=join(dir,'member');
 const modelBytes=Buffer.from(canonical(model)),path=join(dir,'model.json'),modelSha256=sha(modelBytes);
 writeFileSync(path,modelBytes);
 const root=resolve(import.meta.dirname,'..');
 const imagePath=join(root,'build/replay-bound/visible.json'),image=readFileSync(imagePath);
 const imageSha256='dd10b70172628177746a221727efc2beaf82ec2873084f0966b8bade42de24f6';
 const request=modeledRequest(image,modelBytes,{modelSha256,imageSha256});
 const requestSha256=sha(canonical(request));
 const packageManifestSha256=execFileSync(process.execPath,['bootstrap/package-slot.mjs',packageDirectory,
   '--model-materialized',path,modelSha256,imagePath,imageSha256,requestSha256],{encoding:'utf8',cwd:root}).trim();
 const review={origin:model.origin,imageSha256,requestSha256,packageManifestSha256};
 const directory={type:'prism.publisher.directory.v1',publisher:'uor://uor.foundation',issuedCertificates:[]};
 const pair=generateKeyPairSync('ed25519');
 const operator=materializedOperator(workspace,{review,packageDirectory,bindings:()=>({directory,openid:{keys}}),
   authorizationKey:pair.publicKey.export({format:'jwk'}),
   authorize:bytes=>sign(null,bytes,pair.privateKey).toString('base64url')});
 const pins=createWorkspace(workspace,operator);
 const {ledgerSha256,slotSha256}=pins;
 running=await startWorkspace(workspace,operator);
 // Synthetic input to exercise the verifier only. Never persisted.
 const receipt=Buffer.from(canonical({type:'prism.publisher.installation.v1',publisher:request.publisher,
   requestSha256,scope:'isolated-testnet',status:'installed',bundleSha256:imageSha256,
   entryPointSha256:request.entryPointSha256,ledgerSha256,slotSha256,recoveryReportSha256:sha('disposable')}));
 const proof=verifyModeledInstallation(image,modelBytes,{imageSha256,requestSha256,modelSha256},receipt,sha(receipt));
 const installed=bindSlotPackage(proof,requestSha256,{
   PRISM_SLOT_PIN:slotSha256,PRISM_PACKAGE_DIR:packageDirectory,PRISM_PACKAGE_PIN:packageManifestSha256});
 server=createServer(async(req,res)=>{
   try{
     assert.equal(req.headers.host,'127.0.0.1:'+server.address().port);
     const headers=new Headers(req.headers);
     for(const key of ['host','connection','content-length'])headers.delete(key);
     const chunks=[];for await(const c of req)chunks.push(c);
     const reply=await running.route.fetch(new Request(model.origin+req.url,{method:req.method,headers,
       body:chunks.length?Buffer.concat(chunks):undefined}));
     res.writeHead(reply.status,Object.fromEntries(reply.headers));
     res.end(Buffer.from(await reply.arrayBuffer()));
   }catch(e){failed=e;res.writeHead(500);res.end()}
 });
 mkdirSync(memberProfile,{mode:0o700});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 await exercise({origin,installed,model,image,imageSha256,memberProfile,receipt,request,pins,directory,
   get gateway(){return running.gateway},
   fetch:req=>running.route.fetch(req),
   async restart(){await running.stop();running=await startWorkspace(workspace,operator) }});
 if(failed)throw failed;

 await running.stop();
 await recoverWorkspace(workspace,operator,true);
 await assert.rejects(startWorkspace(workspace,operator),/Workspace retired/);
}finally{
 server?.close();
 await running?.stop();
 rmSync(dir,{recursive:true,force:true});
}
}
