// Read-only checks for a newly opened publisher Testnet. Credentials and
// private revisions stay in the session transport. Preserve only digests.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export async function verifySession(call,{subject,expectedSource,edits}){
 const me=await call('who_am_i');
 assert.ok(me.authenticated&&me.uri===subject,'Unexpected Testnet principal');
 const list=await call('prism_workspace_draft',{action:'list',kind:'testnet-instances'});
 assert.ok(list.owner===subject&&Array.isArray(list.instances),'Testnet directory unavailable');
 const build=await call('prism_compile',{action:'rebuild_workspace',context:{view:'edit',expectedSource,edits}});
 assert.ok(!build.error&&/^blake3:[a-f0-9]{64}$/.test(build.checkpointBlake3),'Compiler edit unavailable');
 assert.equal(build.checkpoint?.type,'prism.workspace.edit.v1');
 assert.equal(build.checkpoint.baseSource,expectedSource,'Compiler used a different workspace');
 assert.deepEqual(build.checkpoint.operations,edits);
 assert.equal(build.checkpointBlake3,'blake3:'+digest(build.checkpoint),'Invalid compiler checkpoint digest');
 const preview=await call('prism_workspace_draft',{action:'preview_revision',expectedSource,edits});
 assert.ok(!preview.error&&!preview.code&&preview.checkpoint,'Revision preview unavailable');
 assert.deepEqual(preview.checkpoint,build.checkpoint,'Preview and compiler checkpoint bodies disagree');
 assert.equal(preview.checkpointBlake3,build.checkpointBlake3,'Preview and compiler checkpoints disagree');
 return {authenticated:true,source:build.checkpoint.baseSource,checkpointBlake3:build.checkpointBlake3};
}
