// Installed Prism runtime entry point. Only the embedding runtime supplies
// the layout and synchronous, current authority readers. Neither is an HTTP input.
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
import {fileURLToPath} from 'node:url';
import {openRuntime} from '../foundation/runtime.mjs';
import {readAttestation} from '../foundation/attested.mjs';
import {openLedgerRuntime} from './runtime.mjs';
export {prepareReplayActivation} from '../foundation/activation.mjs';

const path=file=>fileURLToPath(new URL(file,import.meta.url));
const certificate=JSON.parse(readFileSync(path('../foundation/issuer/models/issuer-certificate.json')));
const exact=(obj,fields)=>obj&&Object.getPrototypeOf(obj)===Object.prototype&&
 Reflect.ownKeys(obj).length===fields.length&&fields.every(k=>Object.hasOwn(obj,k));
function requireCurrent(ok){if(!ok)throw Error('Current Prism issuer required')}

// Cache only a verified, unexpired body. Recheck the independently selected
// head even on cache hits, including inside a grant transaction. Withdrawal
// or a failed refresh cannot silently extend the previous lease.
function issuer(readIssuerHead,readEnvelope){
 requireCurrent(typeof readIssuerHead==='function'&&typeof readEnvelope==='function');
 let cached;
 function observe(){
   try{
     const head=structuredClone(readIssuerHead());
     const envelope=readEnvelope();
     const now=Math.floor(Date.now()/1000);
     if(!cached||!same(cached.envelope,envelope)){
       const copy=structuredClone(envelope);
       const verified=readAttestation(copy,certificate);
       requireCurrent(verified.directory.issuedCertificates.some(row=>row.certificate.role==='maintainer'));
       cached={envelope:copy,verified};
     }
     const data=cached.verified;
     requireCurrent(data.issuedAt<=now&&now<data.expiresAt&&same(head,data.head)&&same(head,readIssuerHead()));
     return data;
   }catch{cached=undefined;throw Error('Current Prism issuer required')}
 }
 return {
   current:()=>structuredClone(observe().head),
   readDirectory(head){
     const data=observe();
     requireCurrent(same(data.head,head));
     return structuredClone(data.directory);
   }
 };
}

export async function openPrism(options){
 if(options?.phase==='activation'&&exact(options,['phase','layout']))
   return openLedgerRuntime({hostPath:path('./host.mjs'),layout:options.layout});
 if(options?.phase==='issuer'&&exact(options,['phase','layout','readIssuerHead','readEnvelope'])){
   const {layout,readIssuerHead,readEnvelope}=options;
   requireCurrent(exact(layout,['pin','databases'])&&Array.isArray(layout.databases)&&layout.databases.length>0);
   const source=issuer(readIssuerHead,readEnvelope);
   source.current();
   return openRuntime({hostPath:path('../foundation/host.mjs'),layout:structuredClone(layout),issuerSource:source});
 }
 throw Error('Explicit Prism release phase and bindings required');
}
