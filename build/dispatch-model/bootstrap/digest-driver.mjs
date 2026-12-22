import assert from 'node:assert/strict';
// One-time library migration. Keep the round function, permutation, tree and flags
// unchanged. The scratch arrays belong to a single synchronous digest call.
export function reuseBlocks(drivers){
 for(const [rows,index,prefix] of [[drivers.controller,2,'UOR_'],[drivers.edgeHost,0,'']]){
  let text=rows[index];
  function once(from,to){
   assert.ok(text.includes(from)&&text.indexOf(from)===text.lastIndexOf(from),from);
   text=text.replace(from,()=>to);
  }
  once('  const comp = (cv, m, lo, hi, bl, fl) => {',
  '  const scratch = new Uint32Array(16), words = new Uint32Array(16);\n  const block = new Uint8Array(64), blockView = new DataView(block.buffer);\n  const comp = (cv, m, lo, hi, bl, fl) => {');
  once('let msg = m.slice();','let msg = m, next = scratch;');
  once('if (r < 6) msg = Uint32Array.from({length: 16}, (_, i) => msg['+prefix+'B3_PERM[i]]);',
  'if (r < 6) {\n        for (let j = 0; j < 16; j++) next[j] = msg['+prefix+'B3_PERM[j]];\n        const prev = msg; msg = next; next = prev;\n      }');
  once('blk = new Uint8Array(64);','blk = block;\n      if (be - bs < 64) blk.fill(0);');
  once('const w = new Uint32Array(16), dv = new DataView(blk.buffer);','const w = words, dv = blockView;');
  rows[index]=text;
 }
}
