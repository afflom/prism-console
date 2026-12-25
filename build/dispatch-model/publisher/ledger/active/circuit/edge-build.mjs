import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { build } from 'esbuild';

const dest = process.argv[2];
if (!dest) throw new Error('Usage: node edge-build.mjs DEST');

const entry = realpathSync(resolve(process.argv[3] === 'translator' ? 'ingress/translator.mjs' : process.argv[3] === 'ingress' ? 'ingress/entry.mjs' : 'worker-entry.mjs'));
const morticeDir = realpathSync(resolve('node_modules/mortice')) + sep;
const morticeFile = realpathSync(resolve('node_modules/mortice/dist/src/mortice.js'));
const rnFile = realpathSync(resolve('node_modules/mortice/dist/src/react-native.js'));
const peerStoreFile = realpathSync(resolve('node_modules/@libp2p/peer-store/dist/src/store.js'));

const peerStoreSrc = readFileSync(peerStoreFile, 'utf8');
if (!/mortice\(\{[^}]*\bsingleProcess\s*:\s*true\b[^}]*\}\)/.test(peerStoreSrc)) {
  throw new Error('Drift: @libp2p/peer-store does not pass singleProcess:true to mortice');
}

let hits = 0;
const res = await build({
  entryPoints: [entry],
  bundle: true,
  platform: 'browser',
  target: 'es2022',
  format: 'esm',
  minify: true,
  metafile: true,
  write: false,
  plugins: [{
    name: 'edge-mortice-single-process',
    setup(b) {
      b.onResolve({ filter: /^\.\/node\.js$/ }, (args) => {
        if (args.importer && realpathSync(args.importer) === morticeFile) {
          hits++;
          return { path: rnFile };
        }
      });
    },
  }],
});

if (hits !== 1) throw new Error(`Expected exactly 1 mortice resolution, got ${hits}`);
if (res.outputFiles.length !== 1) throw new Error(`Expected 1 output file, got ${res.outputFiles.length}`);

let peerStoreImportsMortice = false;
for (const [file, info] of Object.entries(res.metafile.inputs)) {
  const absFile = realpathSync(resolve(file));
  if (absFile.startsWith(morticeDir)) continue;
  for (const imp of info.imports) {
    if (!imp.path) continue;
    if (realpathSync(resolve(imp.path)).startsWith(morticeDir)) {
      if (absFile !== peerStoreFile) throw new Error(`Unexpected mortice importer: ${file}`);
      peerStoreImportsMortice = true;
    }
  }
}
if (!peerStoreImportsMortice) throw new Error('Drift: peer-store mortice import missing from metafile');

const out = res.outputFiles[0].text;
const metaOut = Object.values(res.metafile.outputs)[0];
if (metaOut.imports.length > 0) {
  throw new Error(`Unexpected external imports: ${metaOut.imports.map((i) => i.path).join(', ')}`);
}
if (/\bBroadcastChannel\b/.test(out)) throw new Error('BroadcastChannel reference remains in bundle');
if (/["']node:|(?:import|require)\(\s*["'](?:node:)?crypto["']\s*\)/.test(out)) {
  throw new Error('Forbidden node or dynamic crypto import in bundle');
}

writeFileSync(resolve(dest), out, { flag: 'wx' });
