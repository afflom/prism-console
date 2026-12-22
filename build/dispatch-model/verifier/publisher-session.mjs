// Read-only checks for a newly opened publisher Testnet. Credentials and
// private revisions stay in the session transport. Preserve only digests.
import assert from 'node:assert/strict';
export async function verifySession(call,{subject,expectedSource,edits}){
 const me=await call('who_am_i');
 assert.ok(me.authenticated&&me.uri===subject,'Unexpected Testnet principal');
 const list=await call('prism_workspace_draft',{action:'list',kind:'testnet-instances'});
 assert.ok(list.owner===subject&&Array.isArray(list.instances),'Testnet directory unavailable');
 const build=await call('prism_compile',{action:'rebuild_workspace',context:{view:'edit',expectedSource,edits}});
 assert.ok(!build.error&&/^blake3:[a-f0-9]{64}$/.test(build.checkpointBlake3),'Compiler edit unavailable');
 assert.deepEqual(build.checkpoint.operations,edits);
 const preview=await call('prism_workspace_draft',{action:'preview_revision',expectedSource,edits});
 assert.ok(!preview.error&&!preview.code&&preview.checkpoint,'Revision preview unavailable');
 assert.deepEqual(preview.checkpoint.operations,edits);
 assert.equal(preview.checkpointBlake3,build.checkpointBlake3,'Preview and compiler checkpoints disagree');
 return {authenticated:true,source:expectedSource,checkpointBlake3:build.checkpointBlake3};
}
