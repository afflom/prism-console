// Run one packaged reviewer against an installation. Nothing here imports the
// fixtures, which replace the global fetch of the process that loads them. Another
// checkout can therefore import this file, from any working directory.
import assert from 'node:assert/strict';
import {createHash,createPrivateKey,sign} from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {withWorkspaceSession} from '../verifier/workspace-evidence.mjs';
import {observeSession} from '../verifier/publisher-review.mjs';
import {reviewerConnection} from '../verifier/reviewer-connection.mjs';
import {runPackagedReview} from './packaged-review-process.mjs';

const home=fileURLToPath(new URL('../',import.meta.url));
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const signWith=(jwk,bytes)=>sign(null,Buffer.from(bytes),createPrivateKey({key:jwk,format:'jwk'}));
export function bearer({key,account,token},endpoint){
 if(token)return token;
 const claim='uor1.'+Buffer.from(JSON.stringify({...account?{sub:account}:{},publicKeyRaw:key.x,...(endpoint?{aud:new URL(endpoint).origin+'/mcp'}:{}),iat:Math.floor(Date.now()/1000)})).toString('base64url');
 return claim+'.'+signWith(key,claim).toString('base64url');
}
// Select the signer from the publisher directory, never from a submission.
export function trustedReviewer(directory,subject){
 const rows=directory.issuedCertificates.map(row=>row.certificate).filter(c=>c.subject===subject);
 assert.equal(rows.length,1,'The directory must name one reviewer');
 const [{issuer,revoked,publicKey}]=rows;
 assert.equal(issuer,directory.publisher);assert.equal(revoked,false,'Reviewer certificate is revoked');
 return publicKey.raw;
}
// The same reviewer calls over a connection to a separate installation. Its
// origin and identity come from the operator, not from the fixture pins above.
export function remote(installed,send){
 const connection=reviewerConnection(installed,send);
 return {url:connection.url,ledger:connection.identity,transport:connection.transport,
  session:(who,operation)=>withWorkspaceSession(connection.url,bearer(who,connection.url),who.draftKey,connection.transport,operation)};
}
// The reviewer package holds the verifier but no installation, candidate, model
// edit, report or assembler. Line endings follow the repository, not Windows.
export function readerPackage(){
 const temp=fs.mkdtempSync(join(tmpdir(),'prism-independent-')),pkg=join(temp,'package'),cwd=join(temp,'empty');
 fs.mkdirSync(pkg);fs.mkdirSync(cwd);
 const files=['package.json','package-lock.json','tests/runtime.mjs','tests/chatgpt-client.json',
   ...fs.readdirSync(join(home,'verifier'),{recursive:true}).map(f=>'verifier/'+f.replaceAll('\\','/')),
   ...fs.readdirSync(join(home,'bootstrap')).filter(f=>f.endsWith('.json')).map(f=>'bootstrap/'+f)]
   .filter(f=>fs.statSync(join(home,f)).isFile()&&!f.endsWith('.wasm.gz'));
 for(const path of files){
   const bytes=fs.readFileSync(join(home,path));
   fs.mkdirSync(join(pkg,path,'..'),{recursive:true});
   fs.writeFileSync(join(pkg,path),/\.(mjs|json|md)$/.test(path)?bytes.toString('utf8').replaceAll('\r\n','\n'):bytes);
 }
 fs.symlinkSync(join(home,'node_modules'),join(pkg,'node_modules'),'junction');
 return {pkg,cwd,files:files.length,close:()=>fs.rmSync(temp,{recursive:true,force:true})};
}
const reads=['open_revision','get_artifact','list','run_testnet'];
// Run one reviewer process. Writes are refused unless their prefix is allowed.
// A named step also records the ledger that its responses came from. A separate
// installation keeps its own ledger, so there each accepted write counts as one.
export async function reviewWith(reader,active,who,args,{writes=[],observe,input,step}={},count){
 const before=count?.(),watch=step&&observeSession(step,active.ledger,active.transport);
 const {calls,review}=await runPackagedReview(reader.pkg,reader.cwd,{url:active.url,token:bearer(who,active.ledger?active.url:undefined),draftKey:who.draftKey,transport:watch?.transport??active.transport},args,
   (tool,{action,draftId,visibility})=>assert.ok(tool==='prism_compile'?action==='rebuild_workspace':tool==='prism_workspace_draft'&&
     (reads.includes(action)||action==='put_artifact'&&visibility==='private'&&writes.some(prefix=>draftId.startsWith(prefix))),'Unexpected reviewer call '+action),
   observe,input);
 assert.deepEqual(fs.readdirSync(reader.cwd),[]);
 const trace={};
 for(const [,action] of calls)trace[action]=(trace[action]??0)+1;
 return {review,trace,ledgerWrites:count?count()-before:trace.put_artifact??0,...watch?{session:watch.finish(review.installation)}:{}};
}
