// Independent read-only process. No browser state, signing keys or writer
// implementation. Return counts and a digest only, never signed payloads.
import {DatabaseSync} from 'node:sqlite';
import {createHash,createPublicKey,verify} from 'node:crypto';
import assert from 'node:assert/strict';

const [file,id]=process.argv.slice(2);
const db=new DatabaseSync(file,{readOnly:true});
const decode=s=>Buffer.from(Buffer.from(s,'base64').toString(),'base64');
const sha=b=>createHash('sha256').update(b).digest('hex');
try{
 assert.ok(db.prepare('SELECT id FROM identity').get().id===id);
 const rows=db.prepare('SELECT n,uuid,body FROM entries ORDER BY n').all();
 const tags=db.prepare('SELECT tag FROM tags WHERE n=? ORDER BY tag');
 for(const {body,n,uuid} of rows){
   const {payloadType,payload,signatures}=JSON.parse(body).spec.content.envelope;
   assert.equal(payloadType,'application/vnd.in-toto+json');
   assert.equal(signatures.length,1);
   const [{keyid,sig,publicKey}]=signatures;
   const key=createPublicKey(Buffer.from(publicKey,'base64'));
   assert.equal(key.asymmetricKeyType,'ed25519');
   if(keyid!==undefined)assert.ok(key.export({format:'jwk'}).x===keyid);
   const bytes=decode(payload);
   assert.ok(uuid==='3f28651b144fe93c'+sha(bytes));
   const pae=Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(payloadType)+' '+payloadType+' '+bytes.length+' '),bytes]);
   const signature=decode(sig);
   assert.ok(verify(null,pae,key,signature));
   signature[0]^=1;
   assert.ok(!verify(null,pae,key,signature));
   const expected=new Set(JSON.parse(bytes).subject.map(s=>'sha256:'+s.digest.sha256));
   const actual=tags.all(n);
   assert.ok(expected.size===actual.length&&actual.every(row=>expected.has(row.tag)));
 }
 console.log(JSON.stringify({verified:rows.length,digest:sha(JSON.stringify(rows.map(r=>sha(r.body))))}));
}finally{db.close()}
