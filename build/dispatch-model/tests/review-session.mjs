// Disposable private workspace shared through the SDK or a fixture request bridge.
import {generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {withWorkspaceSession} from '../verifier/workspace-evidence.mjs';
export function reviewSession(installation){
 const account=generateKeyPairSync('ed25519'),subject='uor://afflom',rawKey=account.publicKey.export({format:'jwk'}).x;
 const directory=fixtureDirectory({subject,role:'maintainer',publicKey:{raw:rawKey}});
 const draftKey=randomBytes(32).toString('base64url'),url=new URL('https://prism.uor.foundation/mcp');
 async function connect(portable=false,active=installation){
   const host=await loadHost(active.assets['/artifacts/edge-translator-shim.js'].bodyText);
   const decoded=await host.decodeKernelBundle(active,null,active.manifest.sha256,0,new Set(),'fixture');
   const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
   const kernel={...decoded,compiled,publisherDirectory:directory};
   const claim='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:rawKey,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const token=claim+'.'+sign(null,Buffer.from(claim),account.privateKey).toString('base64url');
   const transport=(input,init)=>{const request=new Request(input,init);return host.runKernelRequest(kernel,null,request,new URL(request.url))};
   return {url,token,draftKey,transport};
 }
 async function session(operation,active=installation){
   const {url,token,draftKey,transport}=await connect(false,active);
   return withWorkspaceSession(url,token,draftKey,transport,operation);
 }
 return {connect,session};
}
