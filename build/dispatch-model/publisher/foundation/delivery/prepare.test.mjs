// Exercise the installed import graph from a clean output directory. No live
// accounts, signing, host requests, deployment or issuer state are needed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assemble} from './prepare.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
test('issuer revision 4 includes the signed projection interface and enrollment reader in the installed package',async t=>{
 const work=mkdtempSync(join(tmpdir(),'issuer-delivery-'));
 t.after(()=>rmSync(work,{recursive:true,force:true}));
 const folder=join(work,'Prism-Foundation-1.52.0-Issuer');
 const host=fileURLToPath(new URL('../../cloudflare/worker/shim52.mjs',import.meta.url));
 const digest=assemble(host,folder);
 const contents=readFileSync(join(folder,'SHA256SUMS'),'utf8');
 assert.equal(sha(contents),digest);
 const files=new Map(contents.trimEnd().split('\n').map(line=>{
   const [hash,name]=line.split('  ');
   assert.equal(sha(readFileSync(join(folder,name))),hash);
   return [name,hash];
 }));
 assert.equal(files.size,27);
 assert.equal(sha(readFileSync(join(folder,'issuer/models/issuer-certificate.json'),'utf8').trim()),
   'e5ee44234793ca7141696e3fc86c3264a17186091427b1c18e2532e74dfc73fe');
 for(const path of ['first-appointment.mjs','import.mjs','attested.mjs','issuer/models/issuer-projection.json'])assert.ok(files.has(path));
 assert.equal(files.get('host.mjs'),sha(readFileSync(host)));
 assert.equal(files.get('issuer/models/authority-enrollment.json'),
   'd06de010f3bbb8c235b560f0d1319bbd249118b6390b55f72a514acd44bccc60');
 const installed=path=>import(pathToFileURL(join(folder,path)).href);
 const {readAttestation,makeStatement}=await installed('attested.mjs');
 assert.equal(typeof readAttestation,'function');
 assert.equal(typeof makeStatement,'function');
 const {createEnrollmentReader}=await installed('issuer/verifier/authority-enrollment.mjs');
 assert.equal(typeof (await installed('issuer/verifier/authority-checkpoint.mjs')).openMembershipAuthority,'function');
 assert.equal(typeof (await installed('publish.mjs')).connectPublisher,'function');
 assert.throws(()=>createEnrollmentReader({ledger:{}}),/Enrollment evidence unavailable/);
 let calls=0;
 const read=createEnrollmentReader({ledger:{
   current(){calls++;return null},
   retrieve(){throw Error('Unexpected lookup')}
 }});
 await assert.rejects(read('uor://example',{revision:'0'.repeat(64),logIndex:2}),/Enrollment evidence unavailable/);
 assert.equal(calls,1);
});
