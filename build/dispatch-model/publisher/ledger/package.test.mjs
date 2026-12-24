import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {membershipHost} from '../../tests/membership-image.mjs';
import {stagedBytes} from '../../verifier/uorc.mjs';
import {packagePrism} from './package.mjs';

const hash=v=>createHash('sha256').update(v).digest('hex');
test('the Prism installation receipt binds both translators, runtime, authority and storage inputs',async t=>{
 const tmp=mkdtempSync(join(tmpdir(),'prism-release-'));
 t.after(()=>rmSync(tmp,{recursive:true,force:true}));
 const root=resolve(process.env.PRISM_INSTALLATION_OUTPUT||join(tmp,'installation'));
 const {model,sha256}=packagePrism(root);
 assert.equal(packagePrism(join(tmp,'second')).sha256,sha256);
 assert.throws(()=>packagePrism(root));
 const read=file=>readFileSync(join(root,file));
 const all=readdirSync(root,{recursive:true,withFileTypes:true}).filter(e=>!e.isDirectory()).map(e=>{
   assert.equal(e.isFile(),true);
   return join(e.parentPath,e.name).slice(root.length+1);
 }).sort();
 const listed=model.files.map(f=>f.path);
 assert.deepEqual(all,[...listed,'SHA256SUMS','installation.json'].sort());
 assert.equal(new Set(listed).size,listed.length);
 assert.equal(model.fallback,false);
 assert.equal(model.origin,'https://prism.uor.foundation');
 assert.equal(model.publisher,'uor://uor.foundation');
 for(const {path,sha256:digest} of model.files){
   assert.match(path,/^(?:models|publisher)\/[a-zA-Z0-9_.\/-]+$/);
   assert.doesNotMatch(path,/\.\.|\.test\.|\.sqlite|\/layout\.json|\/fixtures|\/verification\//);
   const file=read(path);
   assert.equal(hash(file),digest,path);
   assert.doesNotMatch(file.toString(),/^-----BEGIN [^\r\n]*KEY-----|github\.com\/afflom|activateGenesis|exposeGenesisFixture/m);
 }
 const manifest=all.filter(name=>name!=='SHA256SUMS').map(name=>hash(read(name))+'  '+name+'\n').join('');
 assert.equal(hash(manifest),sha256);
 assert.equal(read('SHA256SUMS').toString(),manifest);
 const path='/artifacts/prism-ledger-installation.json',contentType='application/json';
 const source=read('installation.json'),call=await membershipHost();
 assert.deepEqual(JSON.parse(source),model);
 const artifacts=[{path,contentType,mediaType:contentType,contentText:source.toString()}];
 const {structuredContent:bundle}=await call({artifacts},'prism_assemble_bundle');
 assert.equal(bundle.admissionPassed,true);
 assert.equal(bundle.assembled,true);
 assert.deepEqual(bundle.contradictions,[]);
 const proof=JSON.parse(readFileSync(new URL('../../models/ledger-installation-receipt.json',import.meta.url)));
 assert.deepEqual(bundle.emissionReceipt,proof);
 const expected=stagedBytes(path,contentType,source,46000).chunks;
 assert.deepEqual(bundle.chunks,expected);
 assert.deepEqual(bundle.requiredChunkTags,expected.map(chunk=>chunk.tagSha256));
 const verification=await call({receipt:proof,contentText:JSON.stringify(bundle.requiredChunkTags)},'prism_verify_emission');
 assert.equal(verification.structuredContent.verified,true);
 assert.equal(verification.structuredContent.computedSeal,proof.emissionTagSha256);
 if(process.env.PRISM_INSTALLATION_RECEIPT_OUTPUT)
   writeFileSync(process.env.PRISM_INSTALLATION_RECEIPT_OUTPUT,JSON.stringify(bundle)+'\n',{flag:'wx'});
});
