// Confirm the reviewed change using the independent wasm-tools printer.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {printWat} from '../verifier/wat.mjs';
const read=(name,pin)=>{
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const image=JSON.parse(raw);
 const {kernel}=JSON.parse(image.assets['/artifacts/prism-runtime-library.json'].bodyText);
 assert.equal(kernel.imports[15][0],'mem_to_str');
 assert.equal(kernel.imports[17][0],'json_get');
 assert.equal(kernel.functions[486-kernel.imports.length].service,'compiler.expandPlan');
 return printWat(Buffer.from(image.wasmBase64,'base64'),18<<20);
};
const old=read('platform-paths','7e0bf5e73702427a93435aae4759fdd83b49107b39a1d122d6fa2bd3a6080608');
const after=read('shared-plans','8c7abbdffd0fef0cfd49f37a7f9000f95d1e98ec7885947a65ed58a4769258e6');
const inserted=`    i32.load offset=68
    i32.const 16075017
    i32.const 10
    call 15
    call 17
    i32.const 16074799
    i32.const 5
    call 15
    call 17
    local.get 16
    call 17
    local.tee 8
    if ;; label = @1
      local.get 0
      local.get 1
      local.get 8
      local.get 3
      call 486
      return
    end
    local.get 1
`;
const at=after.indexOf(inserted);
assert.ok(at>0&&after.lastIndexOf(inserted)===at);
assert.ok(after.startsWith('  (func (;486;)',after.lastIndexOf('  (func ',at)));
assert.ok(after.startsWith('    i32.load offset=100',at+inserted.length));
assert.ok(after.slice(0,at)+after.slice(at+inserted.length)===old);
console.log('One insertion in function 486. All other disassembly matches.');
