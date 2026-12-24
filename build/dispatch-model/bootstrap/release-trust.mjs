// Second version of the edge release rules. An incomplete read of the
// delegation ledger gives no operators, and the trust choices that the code
// still held are in the model. Apply it after release-selection.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {shortLocals} from './local-names.mjs';
import {changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8'),sha=x=>createHash('sha256').update(x).digest('hex');
const read=text=>parse(text,{ecmaVersion:'latest'}).body;
// The functions as reviewed at f70602de.
export const replaced={rekorFetchSortedEntries:'eb734721f1913fe521374782449d8240531378b4d026e3fd6aa3ae7d2711d094',
 resolveDelegatedOperatorKeys:'7bd909022410b8749a12d24cd21c1eb68590cdecf3c30e4df652cf0029424b35',
 resolveEdgeKernel:'70ddaddcb6b6640349805348d74794ee959375d403d5541032a018423a41e285'};
// Third version: the fallback without DNS keys reads the certificates as the
// publisher directory does, and takes only its current maintainers.
const anyClaim=`for(const {certificate:c} of (certDir?.issuedCertificates||[]).filter(Boolean)){
const pk=c?.publicKey?.raw;
if(pk&&(c.attestedClaims||[]).some(claim=>certificates.any.some(test=>Object.keys(test).every(name=>claim?.[name]===test[name]))))maintainer.add(pk);
}`,currentMaintainer=`try{for(const {certificate:c} of readDirectory(certDir).issuedCertificates)if(c.role===certificates.role)maintainer.add(c.publicKey.raw)}catch{}`;
export function installReleaseTrust(source,lib,host,eligible=false){
 const prior=source.runtime.releaseSelection,model={...JSON.parse(local('models/release-trust.json')),refreshSeconds:prior.refreshSeconds};
 assert.equal(prior.type,'prism.release.selection.v1');
 for(const key of ['ledger','tags','records','signers','sources'])assert.deepEqual(model[key],prior[key],key);
 let written=local('src/release-trust.js');
 if(eligible){
   Object.assign(model,{type:'prism.release.selection.v3',certificates:{withDnsKeys:false,role:'maintainer'},site:{digestRequired:true}});
   assert.equal(written.split(anyClaim).length,2);written=written.replace(anyClaim,()=>currentMaintainer);
 }
 const code=written.replaceAll('\n',''),text=shortLocals(code).text,fresh=read(text),parts=lib.drivers.edgeHost;
 // New helpers go in front of the function that follows them.
 let pending='';
 for(const node of fresh){
   const name=node.id.name,body=text.slice(node.start,node.end);
   if(!replaced[name]){pending+=body;continue}
   const start=parts[0].indexOf('async function '+name+'('),next=read(parts[0].slice(start,parts[0].indexOf('function createHostEnv(')))[0];
   const old=parts[0].slice(start,start+next.end);assert.equal(sha(old),replaced[name],name);assert.equal(parts[0].split(old).length,2);
   parts[0]=parts[0].replace(old,()=>pending+body);pending='';
 }
 assert.equal(pending,'');
 const digest=rules=>host.blake3Hex(Buffer.from(canonical({...rules,refreshSeconds:300})));
 changer(source,lib,host)('compiler.edgeHost',output=>{
   const check=output.checks.find(c=>c.error==='INVALID_RELEASE_SELECTION');let hits=0;
   (function visit(x){for(const k in x)if(x[k]===digest(prior)){x[k]=digest(model);hits++}else if(x[k]&&typeof x[k]==='object')visit(x[k])})(check);
   assert.equal(hits,1);
 });
 // The present compiler refuses these rules. It first emits the compiler that
 // accepts them, from a source with the prior rules. Then set the new ones.
 return ()=>{source.runtime.releaseSelection=model};
}
