import { constants, copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, join, relative, resolve, sep } from 'node:path';
import process from 'node:process';
import { buildSync } from 'esbuild';

const EXPECTED_DIGESTS = new Map([
  ['installation/installation.json', '7e967c3398fba13c733e63a50d264d9e2ed8a267b94b24fed20aea5524951ca7'],
  ['review.mjs', '5efbd03c192b9fc881f551fc3bf97f631e9ac6729edba21b31e0065d194af393'],
  ['resolver.mjs', '7854dc1de72ade94b145608a05782ce9967447a5aa1f649d89a55e1bc814a17d'],
  ['launch.mjs', 'a07358b9ab7da62309f35c189a21e20b855299814d2461f51c228a47e1ff39b7'],
]);

function fail(message) {
  process.stderr.write(`assemble-host: ${message}\n`);
  process.exit(1);
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function run(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' });
  if (result.error) fail(`${script}: ${result.error.message}`);
  if (result.status !== 0) fail(`${script} exited with status ${result.status}`);
}

function bundle(entry, outfile) {
  try {
    buildSync({
      entryPoints: [entry],
      outfile,
      bundle: true,
      platform: 'browser',
      target: 'es2022',
      format: 'esm',
      minify: true,
      allowOverwrite: false,
      logLevel: 'silent',
    });
  } catch (err) {
    fail(`esbuild ${entry}: ${err.message}`);
  }
}

function copyUnchanged(src, dest) {
  try {
    copyFileSync(src, dest, constants.COPYFILE_EXCL);
  } catch (err) {
    fail(`copy ${src} -> ${dest}: ${err.message}`);
  }
}

function* walkFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walkFiles(full);
    else if (entry.isFile()) yield full;
    else fail(`unexpected non-regular file in output: ${full}`);
  }
}

const argv = process.argv.slice(2);
if (argv.length !== 2 || argv[0] === '' || argv[1] === '') {
  fail('usage: node assemble-host.mjs BUILD NEWDIR');
}
const [buildDir, newDir] = argv;

const out = resolve(newDir);
mkdirSync(dirname(out), { recursive: true });
try {
  mkdirSync(out);
} catch (err) {
  fail(`NEWDIR must be a new directory: ${out}: ${err.message}`);
}

run('assemble-installation.mjs', [buildDir, join(out, 'installation')]);
run('assemble-resolver.mjs', [buildDir, join(out, 'resolver.mjs')]);

bundle('ingress/appointment-entry.mjs', join(out, 'review.mjs'));
bundle('ingress/launch.mjs', join(out, 'launch.mjs'));

for (const name of ['device-host.mjs', 'publisher-host.mjs', 'issuer-status.mjs']) {
  copyUnchanged(join('host', name), join(out, name));
}

for (const [rel, expected] of EXPECTED_DIGESTS) {
  const actual = sha256(join(out, rel));
  if (actual !== expected) {
    fail(`digest mismatch for ${rel}\n  expected ${expected}\n  actual   ${actual}`);
  }
}

const entries = [...walkFiles(out)]
  .map((full) => relative(out, full).split(sep).join('/'))
  .sort();
const sums = entries.map((rel) => `${sha256(join(out, rel))}  ${rel}\n`).join('');
try {
  writeFileSync(join(out, 'SHA256SUMS'), sums, { flag: 'wx' });
} catch (err) {
  fail(`write SHA256SUMS: ${err.message}`);
}

process.stdout.write(`assemble-host: review package ready at ${out} (${entries.length} files hashed)\n`);
