// Recover two public 1.52.1 evidence documents from immutable log records.
// Neither the current deployment nor a retrieved key establishes trust.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,createPublicKey} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';

const sha=data=>createHash('sha256').update(data).digest('hex');
const decode=s=>Buffer.from(s,'base64');
const records=[
 {path:'/artifacts/standards-conformance-witness.json',bytes:25635,
  id:'3f28651b144fe93c0552c026af79ba4b28aa8f403c6af19be03285c401515a49a34c3fa4222bda11',
  statement:'1a9f639488432a57dcba24489645e79e447b66b3e295f53a6e6433c6402874a4',
  digest:'10db161b6fbece0946526c76ffd8f92503940c45009785d66f6aab86a33470ea'},
 {path:'/artifacts/capability-conformance-transcript.json',bytes:7877,
  id:'3f28651b144fe93c00b14c875e9c58093998eec1001446c0af18fb742ccd0cf6f7f0abca0a4c0968',
  statement:'f96460f6b14b19df793a22c2061bce0af3692dc2af13ae318f92f62979a4ac23',
  digest:'b00ac61115f1933bdd6bcc0a23ed634fb7ef9f7997241775287baf5af73a2212'}
];
assert.equal(process.argv.length,4,'Usage: node active/restore.mjs SOURCE OUTPUT');
const source=readFileSync(process.argv[2]);
assert.equal(sha(source),'129a57fc65aedf5d3a1180cc8ce11d34a6267feaa4cc1ffeb85b8e65bbe6cc35');
const bundle=JSON.parse(source);
const shim=bundle.assets['/artifacts/edge-translator-shim.js'].bodyText;
assert.equal(sha(shim),'8919b0bbbae929f566d500fa9f062e96c5f77b7685511d1f8df7c364adb640b1');
const host=await import('data:text/javascript;base64,'+Buffer.from(shim+'\nexport {verifyRekorEnvelope,uorcEdgeDecode,blake3Hex};').toString('base64'));
const log=readFileSync(new URL('../../cloudflare/verification/public-log.json',import.meta.url));
assert.equal(sha(log),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
const {publicKey}=JSON.parse(decode(Object.values(JSON.parse(log))[0].body)).spec.content.envelope.signatures[0];
const keys=new Set([createPublicKey(decode(publicKey)).export({format:'jwk'}).x]);
const rows=JSON.parse(execFileSync('curl',['--disable','--max-time','40','--retry','1','--compressed','-fsS',
 '-H','content-type: application/json','--data-binary',JSON.stringify({entryUUIDs:records.map(r=>r.id)}),
 'https://rekor.sigstore.dev/api/v1/log/entries/retrieve'],{maxBuffer:512*1024}));
assert.ok(Array.isArray(rows)&&rows.length===records.length);
for(const {path,bytes,id,statement,digest} of records){
 const row=rows.find(v=>Object.keys(v).length===1&&Object.hasOwn(v,id))?.[id];
 assert.ok(row,'Missing public record for '+path);
 assert.equal(sha(decode(row.attestation.data)),statement);
 const signed=await host.verifyRekorEnvelope(row,keys,true);
 assert.equal(signed?.predicateType,'https://uor.foundation/predicates/uorc-chunk/v1');
 const p=signed.predicate;
 assert.deepEqual([p.path,p.chunkIndex,p.chunkCount,p.rawBytes],[path,0,1,bytes]);
 const raw=Buffer.from(host.uorcEdgeDecode(decode(p.uorcChunkBase64)));
 assert.equal(raw.length,bytes);
 assert.equal(sha(raw),digest);
 assert.equal('blake3:'+host.blake3Hex(raw),p.blake3);
 bundle.assets[path].bodyText=raw.toString('utf8');
}
const output=Buffer.from(JSON.stringify(bundle));
assert.equal(output.length,8307068);
assert.equal(sha(output),'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
writeFileSync(process.argv[3],output,{flag:'wx'});
console.log('Restored approved Prism 1.52.1 distribution',sha(output));
