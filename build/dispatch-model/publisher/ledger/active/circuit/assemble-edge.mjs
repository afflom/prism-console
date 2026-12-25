import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync, copyFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleRuntime } from '../runtime.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const [buildDir, outDir] = process.argv.slice(2);
if (!buildDir || !outDir) throw new Error('usage: node assemble-edge.mjs BUILD NEW_DIRECTORY');
if (existsSync(outDir)) throw new Error('output directory already exists: ' + outDir);
const parts = assembleRuntime(readFileSync(join(buildDir, 'independent-review', 'final-bundle.json')));
const copied = ['translator.mjs', 'device-channel.mjs', 'ledger-placement.json', 'ledger-transition.json'];
const tempFiles = [...copied, 'edge-host.mjs', 'edge-ledger.mjs', 'worker.mjs'];
const tmp = mkdtempSync(join(tmpdir(), 'assemble-edge-'));
try {
  for (const name of copied) {
    const buf = parts.get(name);
    if (!Buffer.isBuffer(buf)) throw new Error('missing bundle entry: ' + name);
    writeFileSync(join(tmp, name), buf);
  }
  copyFileSync(join(here, 'edge-host.mjs'), join(tmp, 'edge-host.mjs'));
  copyFileSync(join(here, 'edge-ledger.mjs'), join(tmp, 'edge-ledger.mjs'));
  const run = spawnSync(process.execPath, [join(here, 'edge-build.mjs'), join(tmp, 'worker.mjs')], { cwd: here });
  if (run.status !== 0) throw new Error('edge-build.mjs failed');
  const result = await build({
    absWorkingDir: tmp,
    entryPoints: [join(tmp, 'edge-host.mjs')],
    platform: 'browser', format: 'esm', target: 'es2022',
    bundle: true, minify: false, write: false,
    metafile: true, legalComments: 'none',
  });
  if (result.outputFiles.length !== 1) throw new Error('expected exactly one output file');
  const outputs = Object.values(result.metafile.outputs);
  if (outputs.length !== 1) throw new Error('expected exactly one metafile output');
  const meta = outputs[0];
  if (meta.imports.length !== 0) throw new Error('external import in bundle');
  if (meta.exports.length !== 1 || meta.exports[0] !== 'createEdgeHost') throw new Error('unexpected exports');
  mkdirSync(outDir);
  const bytes = result.outputFiles[0].contents;
  writeFileSync(join(outDir, 'edge-host.mjs'), bytes, { flag: 'wx' });
  const sha = createHash('sha256').update(bytes).digest('hex');
  writeFileSync(join(outDir, 'SHA256SUMS'), sha + '  edge-host.mjs\n', { flag: 'wx' });
} finally {
  for (const name of tempFiles) { try { unlinkSync(join(tmp, name)); } catch {} }
  rmdirSync(tmp);
}
