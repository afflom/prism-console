// Inspect the generated module without executing it. The runtime library is a
// template. Lowering services and lexical relations extends its memory layout.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {boundary} from './runtime-boundary.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function inspectLayout(bytes) {
  const module = new WebAssembly.Module(bytes);
  let cursor = 8, end = bytes.length;
  function byte() {
    assert.ok(cursor < end, 'Truncated layout');
    return bytes[cursor++];
  }
  function integer(signed = false) {
    let n = 0;
    for (let shift = 0; shift <= 28; shift += 7) {
      const b = byte();
      n |= (b & 127) << shift;
      if (b < 128) {
        if (!signed) return n >>> 0;
        return shift < 28 && (b & 64) ? n | (-1 << (shift + 7)) : n;
      }
    }
    throw Error('Invalid layout integer');
  }
  function constant() {
    assert.equal(byte(), 0x41, 'Expected i32.const');
    const n = integer(true);
    assert.equal(byte(), 0x0b);
    return n;
  }
  const globals = [];
  let memory, pages, dataSegmentCount, dataSectionSha256;
  while (cursor < bytes.length) {
    end = bytes.length;
    const id = byte(), size = integer(), start = cursor;
    end = start + size;
    assert.ok(end <= bytes.length);
    if (id === 5) {
      assert.equal(integer(), 1, 'Expected a single memory');
      assert.equal(integer(), 0, 'Expected unshared 32-bit memory without maximum');
      pages = integer();
      assert.ok(pages > 0 && pages <= 1024, 'Outside verifier memory budget');
      memory = Buffer.alloc(pages * 65536);
    } else if (id === 6) {
      const count = integer();
      for (let i = 0; i < count; i++) {
        assert.equal(byte(), 0x7f, 'Expected i32 global');
        assert.equal(byte(), 1, 'Expected mutable global');
        globals.push(constant());
      }
    } else if (id === 8) {
      throw Error('Unexpected start function');
    } else if (id === 11) {
      dataSectionSha256 = sha(bytes.subarray(start, end));
      dataSegmentCount = integer();
      for (let i = 0; i < dataSegmentCount; i++) {
        assert.equal(integer(), 0, 'Expected active segment on memory zero');
        const offset = constant(), length = integer();
        assert.ok(offset >= 0 && offset + length <= memory.length && cursor + length <= end);
        memory.set(bytes.subarray(cursor, cursor + length), offset);
        cursor += length;
      }
    } else {
      cursor = end;
    }
    assert.equal(cursor, end);
  }
  assert.ok(memory && globals.length && dataSegmentCount);
  return {module, layout:{pages, bytes:memory.length, globals, dataSegmentCount,
    dataSectionSha256, linearMemorySha256:sha(memory)}};
}

export function emittedBoundary(bundle) {
  const template = boundary(bundle);
  const bytes = Buffer.from(bundle.wasmBase64, 'base64');
  assert.equal(sha(bytes), bundle.manifest.sha256);
  const {module, layout} = inspectLayout(bytes);
  const {imports, exports, globals} = template.abi;
  assert.deepEqual(WebAssembly.Module.imports(module),
    imports.map(({module, name}) => ({module, name, kind:'function'})), 'Import mismatch');
  assert.deepEqual(WebAssembly.Module.exports(module),
    exports.map(({name, memoryPages}) => ({name, kind:memoryPages ? 'memory' : 'function'})));
  assert.deepEqual(layout.globals.slice(0, globals.length), globals, 'Global layout mismatch');
  const abi = {...template.abi, globals:layout.globals,
    exports:exports.map(row => row.memoryPages ? {...row, memoryPages:layout.pages} : row)};
  return {...template, abi, layout, templateInterfaceSha256:template.interfaceSha256,
    interfaceSha256:sha(canonical(abi))};
}
