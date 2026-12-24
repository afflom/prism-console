import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {changer} from './handoff-review.mjs';
import {canonical} from '../verifier/canonical.mjs';

const model=JSON.parse(readFileSync(new URL('../models/recovery-policy.json',import.meta.url)));
const display={$get:[{$input:'runtime'},'edgeDisplay']};
export const recoveryGuard=digest=>({$equal:[{$blake3:{$canonical:{$get:[display,'recovery']}}},digest]});

export function installRecoveryPolicy(source,lib,host){
 const parts=lib.drivers.edgeHost,head='function renderBootstrapAnchorHtml(';
 const at=parts.flatMap((part,i)=>typeof part==='string'&&part.includes(head)?[i]:[]);
 assert.equal(at.length,1);
 const [index]=at,text=parts[index],start=text.indexOf(head);
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 let body=text.slice(start,end);
 assert.equal(createHash('sha256').update(body).digest('hex'),'4376ebaa209086a12d83d53583781710b2fe5632aff34eb3cbe48f8220b51931');
 function edit(from,to,n=1){
  assert.equal(body.split(from).length,n+1,from);
  body=body.replaceAll(from,()=>to);
 }
 edit('if(manifest)return renderPublisherView(ipnsName,manifest);',
  "const policy=edgeDisplay.recovery,page=policy.view[manifest?'present':'absent'];if(page==='publisher')return renderPublisherView(ipnsName,manifest);if(page!=='recovery')throw Error('Unknown view');");
 edit('[keys,tag,origin]){',"[keys,tag,origin,{package:p,custody:c,statement:s,submission:q}]){");
 edit('ledgerTag,releaseModel.ledger.origin]','ledgerTag,releaseModel.ledger.origin,policy]');
 edit('const {payloadBase64:body,paeBase64,edgeKernelLedgerTag}=item;',
  'const body=item[p.payload],paeBase64=item[p.pae],edgeKernelLedgerTag=item[p.tag];');
 edit("'DSSEv1 '+","s.prefix+' '+");
 edit('type=pkg.payloadType','type=pkg[p.type]');
 edit('item.payloadType??type','item[p.type]??type');
 edit("const {chunkStatements=[],kernelHeadStatement:head,kernelBlobStatement:blob}=pkg;if(!Array.isArray(chunkStatements))throw Error('Invalid chunk list');const items=chunkStatements.slice();if(head&&blob&&!blob.v2ChunkedOnly)items.push(blob);items.push(head||pkg);",
  "const head=pkg[p.head],items=[];for(const step of p.sequence){if(step.list){const group=pkg[step.list]===undefined?[]:pkg[step.list];if(!Array.isArray(group))throw Error('Invalid chunk list');for(const entry of group)items.push(entry);}else if(step.whenHead){const item=pkg[step.whenHead];if(head&&item&&!item[step.skipIf])items.push(item);}else if(step.headOrRoot)items.push(head||pkg);else throw Error('Unknown package step');}");
 edit("indexedDB.open('uor-identity-custody-v1',1)","indexedDB.open(c.database,c.version)");
 edit("'keys'",'c.store',4);
 edit("'ed25519-keypair'",'c.slot');
 edit('key?.publicKeyRaw','key?.[c.identity]');
 edit('key.keyPair','key[c.pair]',2);
 edit("if(id&&Array.isArray(keys)&&keys.includes(id)&&", "if(id&&authorized(id)&&");
 edit('try{const request=indexedDB.open', "function authorized(id,raw){return c.authorization.every(rule=>rule==='listed'?Array.isArray(keys)&&keys.includes(id):rule==='matchesExport'?raw===undefined||raw===id:false);}try{const request=indexedDB.open");
 edit('{keyPair:{privateKey,publicKey},publicKeyRaw:keyid}=record','{[c.pair]:{privateKey,publicKey},[c.identity]:keyid}=record');
 edit('raw!==keyid||!keys.includes(raw)','!authorized(keyid,raw)');
 edit("'Ed25519'",'s.signature',2);
 edit("'SHA-256'",'s.digest');
 edit("algorithm:'sha256'",'algorithm:s.label',2);
 edit("origin+'/api/v1/log/entries',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify({apiVersion:'0.0.2',kind:'intoto'",
  "origin+q.path,{method:q.method,redirect:q.redirect,headers:{'content-type':q.media},body:JSON.stringify({apiVersion:q.version,kind:q.kind");
 edit('[201,409].includes','q.accepted.includes');
 edit("location.href='/';},1500","location.href=q.returnTo;},q.delay");
 parts[index]=text.slice(0,start)+body+text.slice(end);
 assert.ok(!Object.hasOwn(source.runtime.edgeDisplay,'recovery'));
 changer(source,lib,host)('compiler.edgeHost',output=>{
  const check=output.checks.find(c=>c.error==='INVALID_PUBLISHER_VIEW');
  assert.deepEqual(check.unless,{$equal:[{$get:[display,'type']},'prism.publisher.view.v1']});
  check.unless={$all:[check.unless,recoveryGuard(host.blake3Hex(Buffer.from(canonical(model))))]};
 });
 return ()=>{source.runtime.edgeDisplay.recovery=model};
}
