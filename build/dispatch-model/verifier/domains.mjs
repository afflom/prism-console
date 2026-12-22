import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
const names=['namespaceCommit','namespaceCiphertext','draftInbox','admissionController','accountHandle','accountKey','sealedDraft'];
export const services=['syntax.domain',...names.map(k=>'key.'+k)];
export function examples(source){
 const rows=[];
 const add=(name,args,expected)=>rows.push({name,args,context:{},test:actual=>assert.deepEqual(actual,expected)});
 for(const value of ['!', '~'.repeat(192), 'a'.repeat(193),'',' ', 'a b','é','\x7f','foo\n','X:9']){
  add('syntax.domain',[value],Number(/^[!-~]{1,192}$/.test(value)));
 }
 for(const key of names){
  const {domain}=source.graph.identityKeys[key];
  if(key==='admissionController'){
    const version=source.models['/artifacts/runtime-capabilities.json'].admissionKernelVersion;
    add('key.'+key,[],'blake3:'+Buffer.from(blake3(Buffer.from(domain+version))).toString('hex'));
  }else for(const input of ['','example','uor://demo/雪','x'.repeat(2048)]){
    add('key.'+key,[input],createHash('sha256').update(domain+input).digest('hex'));
  }
 }
 return rows;
}
export function inspectDomains(store,get,lookup,source){
 const rows=examples(source);
 for(const [i,{name,args,test}] of rows.entries()){
   try{
    const result=lookup(name)(...args.map(store));
    test(name==='syntax.domain'?result:get(result));
   }catch(e){assert.fail(name+' observation '+i+' '+e.message)}
 }
 return rows.length;
}
export function invalidRules(source,check){
 const keys=source.graph.identityKeys;
 check({},{graph:{}},'INCOMPLETE_IDENTITY_RULES');
 for(const [field,value,error]of [
   ['input','namespace','IDENTITY_ABI_MISMATCH'],
   ['digest','blake3','UNSUPPORTED_IDENTITY_RULE'],
   ...['','a'.repeat(193),'x y','\n','é'].map(v=>['domain',v,'INVALID_IDENTITY_DOMAIN']),
   ['domain',keys.namespaceCommit.domain,'INVALID_IDENTITY_RULE']
 ]){
   const identityKeys={...keys,accountKey:{...keys.accountKey,[field]:value}};
   check({},{graph:{identityKeys}},error);
 }
}
