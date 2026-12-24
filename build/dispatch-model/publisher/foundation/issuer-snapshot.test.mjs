// No account, signing, client or remote service. Use the verified 1.52 host's
// real directory decision and disposable grant database.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openRuntime,initialize} from './runtime.mjs';
import {openStorage} from './storage.mjs';
import {issuerSnapshots} from './issuer-snapshot.mjs';
const sha=value=>createHash('sha256').update(value).digest('hex');
const publisher='uor://uor.foundation';
const authorityKappa='blake3:61588d19c21f3e8102a921ea8b0ebc53f3a264ad3cd9b83c65aa3a26560ea57f';
const hostPath=fileURLToPath(new URL('../cloudflare/worker/shim52.mjs',import.meta.url));
const document=withdrawn=>({type:'prism.publisher.directory.v1',publisher,issuedCertificates:
 [true,false].map((first,i)=>({certificate:{issuer:publisher,subject:'uor://fixture-'+i,
   role:'contributor',publicKey:{raw:Buffer.alloc(32,i+1).toString('base64url')},revoked:first&&withdrawn}}))});
const snapshot=(doc,n)=>({publisher,authorityKappa,revision:sha('revision'),bindingHead:'blake3:'+sha('binding'),
 logIndex:17,receipt:{databaseId:sha('authority'),sequence:n,digest:sha('receipt-'+n)},
 directorySha256:sha(JSON.stringify(doc)),grantContinuity:'prior-authorizations-excluded'});
const setup=t=>{
 const dir=mkdtempSync(join(tmpdir(),'foundation-source-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const databasePath=join(dir,'store');
 return {hostPath,databasePath,databaseId:initialize({databasePath})};
};
test('pinned host loads current complete directory and rejects untrusted or ambiguous startup',async t=>{
 const p=setup(t);
 const doc=document(false),head=snapshot(doc,1);
 const open=(h,body=doc)=>openRuntime({...p,issuerSource:{current:()=>h,readDirectory:()=>body}});
 for(const change of [{authorityKappa:'blake3:'+sha('foreign')},{publisher:'uor://other'},
     {grantContinuity:undefined},{grantContinuity:'unknown'},{unexpected:'data'},{receipt:{...head.receipt,extra:true}}])
   await assert.rejects(open({...head,...change}));
 await assert.rejects(open(head,document(true)));
 await assert.rejects(openRuntime({...p,directoryPath:join(tmpdir(),'unused'),issuerSource:{}}));
 const runtime=await open(head);
 assert.equal(runtime.origin,'https://prism.uor.foundation');
 await runtime.close();
 const malformed=document(false);
 malformed.issuedCertificates.push(malformed.issuedCertificates[0]);
 await assert.rejects(open(snapshot(malformed,2),malformed));
 await assert.rejects(open(head));
});
test('one snapshot per version, withdrawal, cross-process floor and rollback during a grant',async t=>{
 const p=setup(t);
 let doc=document(false),head=snapshot(doc,1),reads=0;
 const initial=structuredClone(head);
 const source={current:()=>head,async readDirectory(){reads++;return doc}};
 const runtime=await openRuntime({...p,issuerSource:source});
 await runtime.close();
 const {publisherHost}=await import(hostPath);
 const {PRIVATE_DIRECTORY:policy,readDirectory}=publisherHost(null);
 const db=openStorage(p),other=openStorage(p);
 try{
   const reader=(store,origin)=>issuerSnapshots({source:origin,policy,readDirectory,storage:store.storage,readCurrent:store.readCurrent});
   const acquire=reader(db,source),stale=reader(other,{current:()=>initial,readDirectory:()=>document(false)});
   const old=await stale();
   const pair=await Promise.all([acquire(),acquire()]);
   assert.equal(reads,2);
   pair[0].doc.issuedCertificates.length=0;
   assert.equal(readDirectory(pair[1].doc).issuedCertificates.length,2);
   await assert.rejects(db.storage.transaction(async tx=>{
     pair[1].unchanged();
     tx.put('probe','discard');
     doc=document(true);head=snapshot(doc,2);
     pair[1].unchanged();
   }));
   assert.equal(db.readCurrent('probe'),undefined);
   const current=await acquire();
   assert.equal(current.doc.issuedCertificates.length,2);
   const active=readDirectory(current.doc).issuedCertificates;
   assert.equal(active.length,1);
   assert.equal(active[0].certificate.subject,'uor://fixture-1');
   assert.throws(old.unchanged);
   await assert.rejects(stale());
   await assert.rejects(reader(other,{current:()=>initial,readDirectory:()=>document(false)})());
   head={...head,directorySha256:initial.directorySha256};
   await assert.rejects(acquire());
   head=null;
   await assert.rejects(acquire());
 }finally{await Promise.all([db.close(),other.close()])}
});
