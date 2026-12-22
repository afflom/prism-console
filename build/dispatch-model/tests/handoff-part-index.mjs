// Check consistency during index propagation with the real private draft
// dispatcher, disposable credentials and an isolated ledger.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {reviewSession} from './review-session.mjs';
import {withWorkspaceSession} from '../verifier/workspace-evidence.mjs';
import {capturedPosts,delayIndex} from './fixtures.mjs';

const raw=readFileSync('build/handoff-part-read-seed.json');
const service=reviewSession(JSON.parse(raw));
const draftId='release-'+'a'.repeat(64),path='/workspace/edit.json',contentBase64=Buffer.from(JSON.stringify({summary:'private edit'})).toString('base64');
const common={draftId,path,chunkIndex:0};
const stored=await service.session(draft=>draft({...common,action:'put_artifact',visibility:'private',contentType:'application/json',chunkCount:1,contentBase64}));
assert.equal(stored.sealed,true);
const read={...common,action:'get_artifact',recordUuid:stored.rekorUuid};
const engines=[];
for(const portable of [false,true]){
 const {url,token,draftKey,transport}=await service.connect(portable);
 await withWorkspaceSession(url,token,draftKey,transport,async draft=>{
   const late=delayIndex(stored.rekorUuid);
   const found=await draft(read);
   assert.equal(late.hidden,1);assert.equal(found.contentBase64,contentBase64);assert.equal(found.rekorUuid,stored.rekorUuid);
   const persistent=delayIndex(stored.rekorUuid,2);
   await assert.rejects(draft(read),/DRAFT_NOT_FOUND/);assert.equal(persistent.hidden,2);
   assert.equal((await draft(read)).rekorUuid,stored.rekorUuid);
   const legacy=delayIndex(stored.rekorUuid);
   await assert.rejects(draft({...common,action:'get_artifact'}),/DRAFT_NOT_FOUND/);
   assert.equal(legacy.hidden,1);assert.equal((await draft({...common,action:'get_artifact'})).contentBase64,contentBase64);
   await assert.rejects(draft({...read,recordUuid:'f'.repeat(80)}),/DRAFT_NOT_FOUND|ARTIFACT_CHUNK_NOT_FOUND/);
   engines.push({engine:portable?'portable':'native',transientMissRecovered:true,consecutiveMissesBeforeRefusal:persistent.hidden,
     newRequestRecovered:true,legacyReadRecovered:true,absentRecordRefused:true});
 });
}
assert.equal(capturedPosts.length,1);
writeFileSync('build/handoff-part-index.json',JSON.stringify({scope:'Scoped private draft reads on an isolated ledger',
 bundleSha256:createHash('sha256').update(raw).digest('hex'),engines,readWrites:capturedPosts.length-1},null,2)+'\n');
console.log('Private receipt index recovery passed on both engines');
