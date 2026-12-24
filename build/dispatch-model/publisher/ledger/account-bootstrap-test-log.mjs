// This in-memory test log accepts only independently verified offline fixture
// signatures over the package bytes, never arbitrary client requests.
import {createHash,createPublicKey,verify} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const decode=s=>Buffer.from(s,'base64');
export const origin='https://prism.uor.foundation',logOrigin='https://rekor.sigstore.dev';
export function testLog(t,pkg){
 const bytes=readFileSync(new URL('../cloudflare/verification/public-log.json',import.meta.url));
 assert.equal(sha(bytes),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
 const records=new Map(Object.entries(JSON.parse(bytes))),tags=new Map(),observed=new Set();
 const unexpected=[],writes=[],dns=new Set();
 const statement=row=>JSON.parse(decode(row.attestation.data));
 const store=(id,row)=>{
  for(const subject of statement(row).subject){
   const key=subject.digest.sha256;
   tags.set(key,[id,...(tags.get(key)||[])]);
  }
 };
 for(const [id,row] of records)store(id,row);
 const heads=[...records.values()].filter(row=>statement(row).predicateType.endsWith('/edge-kernel-head/v1'));
 assert.equal(heads.length,1);
 assert.equal(sha(decode(heads[0].attestation.data)),'f33f31b0159cc5430864e4e7a8ff67c19e27ea486221cdd545a95f5b6bd3758a');
 const key=JSON.parse(decode(heads[0].body)).spec.content.envelope.signatures[0];
 dns.add(createPublicKey(decode(key.publicKey)).export({format:'jwk'}).x);
 let next=Math.max(...[...records.values()].map(row=>row.logIndex))+1;
 const expected=new Map([...pkg.chunkStatements,pkg].map(item=>[sha(decode(item.payloadBase64)),item]));
 assert.equal(expected.size,pkg.chunkStatements.length+1);
 const permitted=new Set();
 const state={wrongParent:false,allowHead:false,allowFiles:false};
 function put(doc){
  assert.equal(doc.kind,'intoto');assert.equal(doc.apiVersion,'0.0.2');
  const {envelope,hash,payloadHash}=doc.spec.content;
  assert.equal(envelope.signatures.length,1);
  const [{publicKey,sig}]=envelope.signatures;
  const pub=createPublicKey(decode(publicKey));
  assert.ok(permitted.has(pub.export({format:'jwk'}).x),'Unexpected signing identity');
  const wire=decode(envelope.payload).toString(),payload=decode(wire);
  const item=expected.get(sha(payload));
  assert.ok(item,'Unexpected statement');
  assert.equal(item.payloadBase64,wire);
  assert.equal(envelope.payloadType,item.payloadType);
  const pae=Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(item.payloadType)+' '+item.payloadType+' '+payload.length+' '),payload]);
  assert.equal(item.paeBase64,pae.toString('base64'));
  const signature=decode(sig);
  assert.ok(verify(null,pae,pub,signature.length===64?signature:decode(signature.toString())),'Invalid fixture signature');
  assert.deepEqual(hash,{algorithm:'sha256',value:sha(JSON.stringify(envelope))});
  assert.deepEqual(payloadHash,{algorithm:'sha256',value:sha(payload)});
  const head=item===pkg;
  assert.ok(state.allowFiles);
  if(head)assert.ok(state.allowHead&&writes.length===pkg.chunkStatements.length,'Head before second approval');
  const id='3f28651b144fe93c'+sha(payload);
  assert.ok(!records.has(id),'Duplicate submission');
  const row={logIndex:next++,integratedTime:Math.floor(Date.now()/1000),attestation:{data:wire},
    body:Buffer.from(JSON.stringify(doc)).toString('base64')};
  records.set(id,row);store(id,row);writes.push(id);
  return {[id]:row};
 }
 function read(path,body){
  if(path==='/api/v1/index/retrieve')return state.wrongParent?[]:tags.get(body.hash.slice(7))||[];
  const entry=id=>{
   if(!records.has(id))return {};
   observed.add(id);return {[id]:records.get(id)};
  };
  if(path==='/api/v1/log/entries/retrieve')return body.entryUUIDs.filter(id=>records.has(id)).map(entry);
  if(/^\/api\/v1\/log\/entries\/[a-f0-9]{64,80}$/.test(path))return entry(path.split('/').at(-1));
  unexpected.push(path);
  throw Error('Unrecognized log read');
 }
 t.mock.method(globalThis,'fetch',async(input,init)=>{
  const req=new Request(input,init),u=new URL(req.url);
  if(['https://dns.google','https://cloudflare-dns.com'].includes(u.origin))
    return Response.json({Answer:u.searchParams.get('name')==='_uor.prism.uor.foundation'?
     [{data:'v=uor1; auth='+[...dns].map(k=>'ed25519:'+k).join(',')}]:[]});
  if(u.origin===logOrigin&&u.pathname.endsWith('/retrieve')&&req.method==='POST')
   return Response.json(read(u.pathname,await req.json()));
  if(req.method==='GET'&&['delegated-ipfs.dev','ipfs.filebase.io','ipfs.orbitor.dev','dweb.link','ipfs.io'].includes(u.hostname))
   return new Response(null,{status:404});
  unexpected.push(u.hostname);throw Error('Outbound request refused');
 });
 t.after(()=>assert.deepEqual(unexpected,[]));
 return {state,writes,put,read,observed,allow(raw){dns.add(raw);permitted.add(raw)}};
}
