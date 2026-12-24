import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';

// These functions are installed as ordinary worker library declarations.
// Rules and selected fields come from the checked directory projection.
function directoryValue(value,path){
 for(const key of path.split('.')){
   if(value==null||!Object.hasOwn(value,key))return undefined;
   value=value[key];
 }
 return value;
}
function directoryMatches(group,row,extra={}){
 const policy=PRIVATE_DIRECTORY,rules=policy.decisions[group],facts={...extra,policy,row};
 if(!Array.isArray(rules)||!rules.length)return false;
 for(const rule of rules){
   const [test,path,arg,suffix]=rule.split(' '),value=directoryValue(facts,path);
   if(value==null)return false;
   const other=arg&&test!=='equals'?directoryValue(facts,arg):undefined;
   let valid=false;
   switch(test){
     case 'same':valid=value===other;break;
     case 'equals':valid=JSON.stringify(value)===arg;break;
     case 'text':valid=typeof value==='string'&&value.length>0;break;
     case 'member':valid=Array.isArray(other)&&other.includes(value);break;
     case 'array':valid=Array.isArray(value);break;
     case 'list':valid=Array.isArray(value)&&value.length>0;break;
     case 'boolean':valid=typeof value==='boolean';break;
     case 'pattern':valid=typeof value==='string'&&new RegExp(other).test(value);break;
     case 'bytes':valid=projectionBytes(value,other);break;
     case 'excludes':valid=typeof value==='string'&&!value.includes(other);break;
     case 'prefix':case 'child':{
       const tail=directoryValue(facts,suffix),start=other+tail;
       valid=typeof value==='string'&&typeof other==='string'&&typeof tail==='string'&&value.startsWith(start)&&(test==='prefix'||value.length>start.length);
       break;
     }
   }
   if(!valid)return false;
 }
 return true;
}
function directoryFields(row,paths){
 const result={};
 for(const path of paths){
   const keys=path.split('.');
   let node=result;
   for(const [i,key] of keys.entries()){
     if(key==='__proto__'||key==='prototype'||key==='constructor')throw new DirectoryUnavailable();
     if(i===keys.length-1)node[key]=directoryValue(row,path);
     else node=node[key]??={};
   }
 }
 return result;
}
function readDirectory(input){
 let data=input;
 if(typeof data==='string'){try{data=JSON.parse(data)}catch{throw new DirectoryUnavailable()}}
 if(!directoryMatches('directory',data))throw new DirectoryUnavailable();
 const plan=PRIVATE_DIRECTORY.decisions,seen=new Set(),issuedCertificates=[];
 for(const item of data.issuedCertificates){
   const row=item?.certificate;
   if(!directoryMatches('certificate',row))throw new DirectoryUnavailable();
   const key=directoryValue(row,plan.unique);
   if(seen.has(key))throw new DirectoryUnavailable();
   seen.add(key);
   if(!directoryMatches('active',row))continue;
   const certificate=directoryFields(row,plan.fields);
   if(directoryMatches('legacy',row)&&row.attestedClaims!==undefined){
     if(!Array.isArray(row.attestedClaims))throw new DirectoryUnavailable();
     certificate.attestedClaims=[];
     for(const claim of row.attestedClaims){
       if(directoryMatches('claim',claim))certificate.attestedClaims.push(directoryFields(claim,plan.claimFields));
     }
   }
   issuedCertificates.push({certificate});
 }
 return {issuedCertificates};
}
async function acceptsGrantee(effect,kernel,env,bearer){
 let grant;
 try{grant=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b64ToBytes(effect.text.split('.')[1],true)))}catch{return false}
 if(!directoryMatches('grant',grant))return false;
 if(directoryMatches('public',grant)){
   if(!directoryMatches('stream',grant))return false;
   for(const resource of grant.resources)if(!directoryMatches('resource',resource,{rowOwner:grant.iss}))return false;
   return true;
 }
 if(!directoryMatches('named',grant,{bearer}))return false;
 const config=PRIVATE_DIRECTORY.grants,url=new URL(config.identityUrl);
 const request=new Request(url,{method:'POST',headers:{authorization:bearer,'content-type':'application/json'},body:JSON.stringify({query:config.identityQuery})});
 const response=await runKernelRequest(kernel,env,request,url);
 if(!response.ok)return false;
 return directoryMatches('identity',(await response.json()).data?.whoAmI,{grantee:grant.sub});
}

export function installDirectoryDecisions(source,lib,host){
 const policy=source.runtime.directory;
 const service=source.runtime.services['compiler.edgeHost'];
 const fn=lib.kernel.functions.find(f=>f.service==='compiler.edgeHost');
 const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
 assert.deepEqual(fn.layouts,[layout()]);
 const expected=service.output.checks.find(c=>c.error==='INVALID_DIRECTORY_POLICY').unless.$all[2].$all[2].$equal[1].$canonical;
 assert.deepEqual({...expected,legacyClaimsEnabled:policy.legacyClaimsEnabled,grants:{...expected.grants,wildcard:policy.grants.wildcard}},policy);
 assert.ok(!policy.decisions);
 const decisions=JSON.parse(readFileSync(new URL('../models/directory-decisions.json',import.meta.url)));
 expected.decisions=decisions;
 fn.layouts=[layout()];
 const parts=lib.drivers.edgeHost;
 const i=parts.findIndex(p=>typeof p==='string'&&p.includes('function readDirectory('));
 const text=parts[i],start=text.indexOf('function readDirectory('),keep=text.indexOf('function directoryEffect('),grant=text.indexOf('async function acceptsGrantee('),end=text.indexOf('const ISSUER=',grant);
 assert.ok(start>=0&&keep>start&&grant>keep&&end>grant);
 const emit=f=>f.toString().replace(/\n */g,'');
 parts[i]=text.slice(0,start)+[directoryValue,directoryMatches,directoryFields,readDirectory].map(emit).join('')+text.slice(keep,grant)+emit(acceptsGrantee)+text.slice(end);
 return ()=>{policy.decisions=decisions};
}
