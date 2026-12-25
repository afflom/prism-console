import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { readIssuerHead } from './ingress/issuer-head.mjs';

const EXPECTED_TRANSLATOR_SHA256 =
  '5f166a5beeca7cc55fbbbd81e64052d236209b1797ab53f1f9df40907eeca02e';
const RETURN_TARGET = 'return {PRIVATE_DIRECTORY,';
const CONST_TARGET = 'const {PRIVATE_DIRECTORY,';
const EXACT_ENDING = 'export default{fetch:serveEntry};';

function replaceUnique(source, target, replacement, label) {
  const first = source.indexOf(target);
  if (first === -1) {
    throw new Error(`Missing required ${label} anchor`);
  }
  if (source.indexOf(target, first + target.length) !== -1) {
    throw new Error(`Ambiguous ${label} anchor: expected unique match`);
  }
  return source.slice(0, first) + replacement + source.slice(first + target.length);
}

const [, , buildDirArg, newFileArg] = process.argv;
if (!buildDirArg || !newFileArg) {
  throw new Error('Usage: node assemble-resolver.mjs BUILD NEWFILE');
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const translatorPath = join(resolve(buildDirArg), 'translator.mjs');
const translatorBytes = readFileSync(translatorPath);
const actualSha256 = createHash('sha256').update(translatorBytes).digest('hex');

if (actualSha256 !== EXPECTED_TRANSLATOR_SHA256) {
  throw new Error(
    `translator.mjs SHA256 mismatch: expected ${EXPECTED_TRANSLATOR_SHA256}, got ${actualSha256}`
  );
}

let source = translatorBytes.toString('utf8');

const returnReplacement =
  'return {readApprovedHead:revision=>(' +
  readIssuerHead.toString() +
  ')({pin,resolveDnsAuthority,publicHost,sha256Hex,rekorFetchSortedEntries,verifyRekorEnvelope,releaseGate},revision),PRIVATE_DIRECTORY,';
const constReplacement = 'const {readApprovedHead,PRIVATE_DIRECTORY,';

source = replaceUnique(source, RETURN_TARGET, returnReplacement, 'return closure');
source = replaceUnique(source, CONST_TARGET, constReplacement, 'const destructuring');

if (source.endsWith(EXACT_ENDING)) {
  source = source.slice(0, -EXACT_ENDING.length);
} else if (source.endsWith(`${EXACT_ENDING}\n`)) {
  source = source.slice(0, -(EXACT_ENDING.length + 1));
} else {
  throw new Error(`translator.mjs does not end with ${EXACT_ENDING}`);
}

const assignmentEntry = resolve(scriptDir, 'ingress/assignment.mjs');
const bundled = await build({
  entryPoints: [assignmentEntry],
  bundle: true,
  format: 'iife',
  globalName: 'PrismIssuerAssignment',
  platform: 'browser',
  minify: true,
  write: false,
});

if (!bundled.outputFiles || bundled.outputFiles.length !== 1) {
  throw new Error('esbuild failed to produce single assignment bundle');
}

const assignmentBundle = bundled.outputFiles[0].text.trim();
if (!assignmentBundle.includes('resolveAssignment')) {
  throw new Error('Bundled ingress/assignment.mjs missing resolveAssignment export');
}

const resolverTail = `
${assignmentBundle}
export {readApprovedHead};
export function createResolver(assignment) {
  const MAX_AGE_MS = 15000;
  const privateCopy = structuredClone(assignment);
  return async function resolve(signal) {
    const startedWallMs = Date.now();
    const hasMono = typeof performance === 'object' && performance !== null && typeof performance.now === 'function';
    const startedMonoMs = hasMono ? performance.now() : startedWallMs;
    let closed = false;

    function assertActive(signal) {
      if (closed) {
        throw new Error('Resolver closed');
      }
      if (signal?.aborted) {
        closed = true;
        throw new Error('Resolver aborted');
      }
      const wallAge = Date.now() - startedWallMs;
      const monoAge = (hasMono ? performance.now() : Date.now()) - startedMonoMs;
      if (
        !Number.isFinite(wallAge) ||
        !Number.isFinite(monoAge) ||
        wallAge < 0 ||
        monoAge < 0 ||
        wallAge > MAX_AGE_MS ||
        monoAge > MAX_AGE_MS
      ) {
        closed = true;
        throw new Error('Resolver expired');
      }
    }
    assertActive(signal);
    const head = await readApprovedHead(privateCopy.decision.revision);
    assertActive(signal);
    if (!head) throw Error('Issuer decision unavailable');
    return PrismIssuerAssignment.resolveAssignment({
      assignment: privateCopy,
      signal,
      readVerifiedHead: () => {
        assertActive(signal);
        return head;
      }
    });
  };
}
`;

const output = `${source}${resolverTail}`;
writeFileSync(resolve(newFileArg), output, { encoding: 'utf8', flag: 'wx' });
