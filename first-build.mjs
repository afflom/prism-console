import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { boot, loadHost } from './build/dispatch-model/tests/runtime.mjs';

const workspace = new URL('./build/dispatch-model/', import.meta.url);
const read = path => readFileSync(new URL(path, workspace));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const seed = read('build/handoff-files-seed.json');
assert.equal(digest(seed), '41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const base = JSON.parse(seed);
const edits = [
  ...JSON.parse(read('models/witness-catalog-authority.json')),
  ...JSON.parse(read('models/handoff-release-files.json'))
];
const extra = process.argv[2];
if (extra) {
  const operations = JSON.parse(readFileSync(extra));
  assert.ok(Array.isArray(operations), 'Expected an array of additional model edits');
  edits.push(...operations);
}
const host = await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded = await host.decodeKernelBundle(base, null, base.manifest.sha256, 0, new Set(), 'fixture');
const compile = await boot(host, decoded.wasmBytes, decoded.assets);
const result = await compile({
  action: 'rebuild_workspace',
  context: { view: 'bundle', expectedSource: base.manifest.sourceBlake3, edits }
});
const build = result.structuredContent;
assert.ok(!result.isError, build?.code ?? 'Compilation failed');
assert.equal(build.generated, true);
assert.deepEqual(build.checkpoint.operations, edits);
const bytes = Buffer.from(JSON.stringify(build.bundle));
const sha256 = digest(bytes);
if (!extra) {
  assert.equal(sha256, '197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
}
const output = extra ? 'build/local-' + sha256 + '.json' : 'build/handoff-files-child.json';
writeFileSync(new URL(output, workspace), bytes);
console.log('Local development bundle', output, bytes.length, 'bytes');
console.log('SHA-256', sha256);
