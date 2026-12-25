// No network or existing browser data. The fixture directory is shared with
// the release tests only through the checked, public 1.52.0 parent inputs.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,existsSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readParent} from './account-parent.mjs';

test('missing and mismatched immutable inputs cannot replace the pinned parent',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'prism-parent-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const shimPath=join(dir,'shim.mjs');
 await assert.rejects(readParent({shimPath,transport:()=>[]}),/Missing release record/);
 const bogus={predicate:{path:'/artifacts/edge-translator-shim.js',rawBytes:1,
  uorcChunkBase64:Buffer.alloc(36).toString('base64')}};
 const row={attestation:{data:Buffer.from(JSON.stringify(bogus)).toString('base64')}};
 await assert.rejects(readParent({shimPath,transport:ids=>ids.map(id=>({[id]:row}))}),/Unexpected 1.52.0 bytes/);
 assert.equal(existsSync(shimPath),false);
 writeFileSync(shimPath,'different release');
 await assert.rejects(readParent({shimPath,transport:()=>assert.fail('unexpected network')}),/Unexpected 1.52.0 bytes/);
 assert.equal(readFileSync(shimPath,'utf8'),'different release');
});
