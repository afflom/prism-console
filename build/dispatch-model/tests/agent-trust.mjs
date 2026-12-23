// Private loopback TLS only. No credentials leave the test process group.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:https';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import {agentProcess} from './agent-process.mjs';
import {runSandboxedAgent} from './self-generation-hosted.mjs';
const root=mkdtempSync(join(tmpdir(),'prism-trust-'));
const openssl=(...args)=>execFileSync('openssl',args,{cwd:root,stdio:'pipe'});
const read=name=>readFileSync(join(root,name));
const ledger='b'.repeat(64);
let requests=0;
let server;
try{
 for(const name of ['operator','other']){
   openssl('req','-x509','-newkey','rsa:2048','-nodes','-keyout',name+'.key','-out',name+'.pem',
     '-days','1','-subj','/CN='+name,'-addext','basicConstraints=critical,CA:TRUE');
 }
 openssl('req','-newkey','rsa:2048','-nodes','-keyout','server.key','-out','server.csr','-subj','/CN=127.0.0.1');
 writeFileSync(join(root,'extensions'),'subjectAltName=IP:127.0.0.1\nbasicConstraints=CA:FALSE\n');
 openssl('x509','-req','-in','server.csr','-CA','operator.pem','-CAkey','operator.key','-CAcreateserial',
   '-out','server.pem','-days','1','-extfile','extensions');
 server=createServer({key:read('server.key'),cert:read('server.pem')},(req,res)=>{
   assert.equal(req.headers.authorization,undefined);
   requests++;
   res.writeHead(200,{'x-prism-ledger':ledger});res.end('{}');
 });
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 const config={endpoint:'https://127.0.0.1:'+server.address().port+'/mcp',
   agent:{token:'disposable-bearer'},draftKey:'disposable-key',expectedLedger:ledger,workDir:root,phase:'probe'};
 const inspect=join(root,'inspect.mjs');
 writeFileSync(inspect,"console.log(JSON.stringify([process.argv,Object.keys(process.env)]))");
 const {stdout}=await agentProcess(['--permission','--allow-fs-read='+inspect,inspect],root,config,'probe');
 assert.deepEqual(JSON.parse(stdout),[[process.execPath,inspect],[]]);
 process.env.NODE_EXTRA_CA_CERTS=join(root,'operator.pem');
 assert.deepEqual(await runSandboxedAgent(config),{ledgerResponses:1});
 process.env.NODE_EXTRA_CA_CERTS=join(root,'other.pem');
 await assert.rejects(runSandboxedAgent(config),err=>/UNABLE_TO_VERIFY_LEAF_SIGNATURE|UNABLE_TO_GET_ISSUER_CERT_LOCALLY/.test(err.stderr)
   &&!String(err).includes(config.agent.token)&&!String(err).includes(config.draftKey));
 process.env.NODE_EXTRA_CA_CERTS=join(root,'operator.key');
 await assert.rejects(runSandboxedAgent(config),/only public CA/);
 assert.equal(requests,1);
 console.log('Isolated TLS passed with the selected CA. Unrelated CA and private key refused. No credentials in argv or environment.');
}finally{server?.close();rmSync(root,{recursive:true,force:true})}
