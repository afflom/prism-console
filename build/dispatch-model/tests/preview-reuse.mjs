// Regression and measurement suite for PR #7 (migration/preview-reuse).
// Exercises:
//   1. Work measurement for cold, unchanged preview, and single nested edit,
//      with keys bound to model, compiler, dependency closure, and owner.
//   2. Invalidation on rule, kernel, model, and authority changes, revoked
//      authority refusal, and strict cross-account cache isolation.
//   3. Cold release build with preview reuse disabled on Native & Portable
//      Wasm engines compared byte-for-byte with independently reviewed output.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { boot, loadHost } from './runtime.mjs';
import {
  applyPreviewEdits,
  buildDependencyClosure,
  computeAuthorityDigest,
  computeReuseKey,
  createPreviewReuseCache,
  evaluatePreview,
  instrumentHostScript
} from '../verifier/preview-reuse.mjs';
import { reviewWorkspaceObservation } from '../verifier/workspace-observation.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

const seedBytes = readFileSync('build/handoff-files-seed.json');
assert.equal(sha256(seedBytes), '41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const seedBundle = JSON.parse(seedBytes);

const childBytes = readFileSync('build/handoff-files-child.json');
assert.equal(sha256(childBytes), '197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const childBundle = JSON.parse(childBytes);

const baselineEdits = [
  ...JSON.parse(readFileSync('models/witness-catalog-authority.json')),
  ...JSON.parse(readFileSync('models/handoff-release-files.json'))
];
const lineageEdits = JSON.parse(readFileSync('models/compiler-release-lineage.json'));

// Disposable Ed25519 keys for two independent accounts (zero real credentials).
const aliceKey = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }).x;
const bobKey = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }).x;
const dirDigestA = 'blake3:' + 'a'.repeat(64);
const dirDigestB = 'blake3:' + 'b'.repeat(64);

const alice = { owner: 'uor://alice', role: 'contributor', publicKeyRaw: aliceKey, directoryDigest: dirDigestA, revoked: false };
const bob = { owner: 'uor://bob', role: 'contributor', publicKeyRaw: bobKey, directoryDigest: dirDigestA, revoked: false };

const hostBase = await loadHost(
  instrumentHostScript(childBundle.assets['/artifacts/edge-translator-shim.js'].bodyText)
);
const seedHostBase = await loadHost(
  instrumentHostScript(seedBundle.assets['/artifacts/edge-translator-shim.js'].bodyText)
);

async function runKernelCompile({ host, bundle, edits, view, portable }) {
  const decoded = await host.decodeKernelBundle(bundle, null, bundle.manifest.sha256, 0, new Set(), 'fixture');
  const compile = await boot(host, decoded.wasmBytes, decoded.assets, portable);
  const context = { view, expectedSource: bundle.manifest.sourceBlake3 };
  if (edits?.length) context.edits = edits;
  const result = await compile({ action: 'rebuild_workspace', context });
  assert.ok(!result.isError, JSON.stringify(result.structuredContent)?.slice(0, 240));
  return result.structuredContent;
}

const cache = createPreviewReuseCache();

// ---------------------------------------------------------------------------
// Scenario 1: Work measurement (cold vs unchanged vs single nested edit)
//             + key binding to model, compiler, dependency closure & owner
// ---------------------------------------------------------------------------
const aliceCold = await evaluatePreview({
  bundle: childBundle,
  authority: alice,
  view: 'graph',
  cache,
  reuseEnabled: true,
  host: hostBase,
  runCompile: runKernelCompile
});
assert.equal(aliceCold.reusedUnits, 0);
assert.equal(aliceCold.recomputedUnits, aliceCold.totalUnits);
assert.equal(aliceCold.cacheMisses, aliceCold.totalUnits);
assert.ok(aliceCold.hostImportCalls > 0, 'Expected measured Wasm host-import calls on cold preview');

const aliceUnchanged = await evaluatePreview({
  bundle: childBundle,
  authority: alice,
  view: 'graph',
  cache,
  reuseEnabled: true,
  host: hostBase,
  runCompile: runKernelCompile
});
assert.equal(aliceUnchanged.reusedUnits, aliceCold.totalUnits);
assert.equal(aliceUnchanged.recomputedUnits, 0);
assert.equal(aliceUnchanged.cacheHits, aliceCold.totalUnits);
assert.equal(aliceUnchanged.cacheMisses, 0);
assert.equal(aliceUnchanged.hostImportCalls, 0);
assert.equal(aliceUnchanged.reuseKeyDigest, aliceCold.reuseKeyDigest);

// Single nested edit: update one service rule in prism-workspace-source.json
const baseSource = JSON.parse(childBundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const singleEditSource = applyPreviewEdits(baseSource, [
  { op: 'setControlLabel', control: Object.keys(baseSource.models['/artifacts/console-ui-model.json'].dynamicControls)[0], value: 'Updated preview label' }
]);
const aliceSingleEdit = await evaluatePreview({
  bundle: childBundle,
  sourceOverride: singleEditSource,
  authority: alice,
  view: 'graph',
  cache,
  reuseEnabled: true,
  host: hostBase,
  runCompile: runKernelCompile
});
assert.ok(aliceSingleEdit.recomputedUnits > 0, 'Single nested edit must invalidate at least the edited model');
assert.ok(aliceSingleEdit.reusedUnits > aliceSingleEdit.recomputedUnits, 'Unrelated units must be reused on single nested edit');
assert.equal(aliceSingleEdit.reusedUnits + aliceSingleEdit.recomputedUnits, aliceSingleEdit.totalUnits);

// Repeat the same single nested edit -> 100% cache hit
const aliceSingleRepeat = await evaluatePreview({
  bundle: childBundle,
  sourceOverride: singleEditSource,
  authority: alice,
  view: 'graph',
  cache,
  reuseEnabled: true,
  host: hostBase,
  runCompile: runKernelCompile
});
assert.equal(aliceSingleRepeat.recomputedUnits, 0);
assert.equal(aliceSingleRepeat.reusedUnits, aliceSingleEdit.totalUnits);
assert.equal(aliceSingleRepeat.hostImportCalls, 0);

// Verify key binds model/closure, compiler kernel, library, view, owner, and authority
const sampleAuth = computeAuthorityDigest(alice);
const baseKeyArgs = {
  owner: alice.owner,
  authorityDigest: sampleAuth,
  compilerKernelSha256: childBundle.manifest.sha256,
  libraryBlake3: aliceCold.libraryBlake3,
  nodeId: 'model:/artifacts/console-ui-model.json',
  closureDigest: aliceCold.graph.nodes.get('model:/artifacts/console-ui-model.json').closureDigest,
  view: 'graph'
};
const baseKey = computeReuseKey(baseKeyArgs);
for (const [label, patch] of [
  ['owner', { owner: 'uor://bob' }],
  ['authorityDigest', { authorityDigest: computeAuthorityDigest({ ...alice, role: 'operator' }) }],
  ['compilerKernelSha256', { compilerKernelSha256: seedBundle.manifest.sha256 }],
  ['libraryBlake3', { libraryBlake3: 'blake3:' + 'f'.repeat(64) }],
  ['closureDigest', { closureDigest: 'blake3:' + 'e'.repeat(64) }],
  ['view', { view: 'edit' }]
]) {
  assert.notEqual(computeReuseKey({ ...baseKeyArgs, ...patch }), baseKey, 'Key must bind ' + label);
}

// ---------------------------------------------------------------------------
// Scenario 2: Invalidation on rule, kernel, model, authority changes
//             + revoked authority refusal + cross-account isolation
// ---------------------------------------------------------------------------
// 2a. Rule change invalidates the rule AND its transitive reverse dependents
const ruleEditTarget = 'compiler.record.BuildLineage';
assert.ok(baseSource.runtime.services[ruleEditTarget]);
const ruleSource = structuredClone(baseSource);
ruleSource.runtime.services[ruleEditTarget] = {
  ...ruleSource.runtime.services[ruleEditTarget],
  previewNote: 'changed-rule-v2'
};
const ruleGraph = buildDependencyClosure(ruleSource, JSON.parse(childBundle.assets['/artifacts/prism-runtime-library.json'].bodyText));
const expectedRuleInvalidated = aliceCold.graph.nodes.get('service:' + ruleEditTarget).reverseDependents;
assert.ok(expectedRuleInvalidated.length > 0, 'Expected reverse dependents for ' + ruleEditTarget);
const ruleRun = await evaluatePreview({
  bundle: childBundle,
  sourceOverride: ruleSource,
  authority: alice,
  view: 'graph',
  cache,
  reuseEnabled: true
});
assert.ok(ruleRun.recomputedIds.includes('service:' + ruleEditTarget));
for (const dep of expectedRuleInvalidated) {
  assert.ok(ruleRun.recomputedIds.includes(dep), 'Reverse dependent must invalidate: ' + dep);
}
assert.ok(ruleRun.reusedUnits > ruleRun.recomputedUnits, 'Unrelated services must remain reused on rule change');

// 2b. Kernel change -> 100% invalidation
const kernelChangeRun = await evaluatePreview({
  bundle: seedBundle,
  sourceOverride: baseSource,
  authority: alice,
  view: 'graph',
  cache,
  reuseEnabled: true
});
assert.equal(kernelChangeRun.reusedUnits, 0);
assert.equal(kernelChangeRun.recomputedUnits, kernelChangeRun.totalUnits);

// 2c. Model change (setTitle on console-ui-model.json)
const modelEditSource = applyPreviewEdits(baseSource, [{ op: 'setTitle', value: 'Prism Preview Title V2' }]);
const modelRun = await evaluatePreview({
  bundle: childBundle,
  sourceOverride: modelEditSource,
  authority: alice,
  view: 'graph',
  cache,
  reuseEnabled: true
});
assert.ok(modelRun.recomputedIds.includes('model:/artifacts/console-ui-model.json'));
assert.ok(modelRun.recomputedIds.includes('section:machines'));
assert.ok(modelRun.reusedUnits > 0);

// 2d. Authority changes (role, key rotation, directory change) -> 100% invalidation
const authorityChanges = {};
for (const [label, auth] of [
  ['roleChange', { ...alice, role: 'operator' }],
  ['keyRotation', { ...alice, publicKeyRaw: bobKey }],
  ['directoryChange', { ...alice, directoryDigest: dirDigestB }]
]) {
  const run = await evaluatePreview({
    bundle: childBundle,
    authority: auth,
    view: 'graph',
    cache,
    reuseEnabled: true
  });
  assert.equal(run.reusedUnits, 0, label + ' must invalidate all entries');
  assert.equal(run.recomputedUnits, run.totalUnits, label + ' must recompute all entries');
  authorityChanges[label] = { reused: run.reusedUnits, recomputed: run.recomputedUnits };
}

// 2e. Revoked authority rejected before cache lookup
assert.throws(
  () => computeAuthorityDigest({ ...alice, revoked: true }),
  /REVOKED_AUTHORITY_CACHE_FORBIDDEN/
);

// 2f. Cross-account reopening and strict isolation
const aliceEntriesBeforeBob = cache.partitionStats(alice.owner).entries;
const bobOpen = await evaluatePreview({
  bundle: childBundle,
  authority: bob,
  view: 'graph',
  cache,
  reuseEnabled: true
});
assert.equal(bobOpen.reusedUnits, 0, 'Account B must never reuse Account A entries');
assert.equal(bobOpen.recomputedUnits, bobOpen.totalUnits);
assert.equal(cache.partitionStats(alice.owner).entries, aliceEntriesBeforeBob, 'Account A partition must remain untouched');
const bobRepeat = await evaluatePreview({
  bundle: childBundle,
  authority: bob,
  view: 'graph',
  cache,
  reuseEnabled: true
});
assert.equal(bobRepeat.reusedUnits, bobRepeat.totalUnits);
assert.equal(bobRepeat.recomputedUnits, 0);

// ---------------------------------------------------------------------------
// Scenario 3: Cold release builds with preview reuse disabled (Native & Portable)
//             compared byte-for-byte with independently reviewed output
// ---------------------------------------------------------------------------
const coldResults = [];
for (const [label, edits, expectedSha] of [
  ['baseline', baselineEdits, '197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd'],
  ['lineage', [...baselineEdits, ...lineageEdits], '00717d97b74f9b714e7409ae1b6a56a147b09d3ebb698688daa3b54a7352658e']
]) {
  for (const portable of [false, true]) {
    // Even with reuseEnabled=true passed AND warm cache, view:'bundle' forces cold.
    const cold = await evaluatePreview({
      bundle: seedBundle,
      edits,
      authority: alice,
      view: 'bundle',
      cache,
      reuseEnabled: true,
      host: seedHostBase,
      portable,
      runCompile: runKernelCompile
    });
    assert.equal(cold.forcedCold, true);
    assert.equal(cold.reuseEnabled, false);
    assert.equal(cold.cacheHits, 0);
    assert.equal(cold.reusedUnits, 0);
    assert.equal(cold.recomputedUnits, cold.totalUnits);
    assert.equal(cold.bundleSha256, expectedSha, label + ' (' + (portable ? 'portable' : 'native') + ') digest mismatch');
    if (label === 'baseline' && !portable) {
      const reviewed = reviewWorkspaceObservation(seedBytes, undefined, edits, Buffer.from(JSON.stringify(cold.compileResult.bundle)));
      assert.equal(reviewed.reviewedChild, expectedSha);
      assert.equal(reviewed.assembly.bundle, expectedSha);
    }
    coldResults.push({
      profile: label,
      engine: portable ? 'portable' : 'native',
      forcedCold: cold.forcedCold,
      cacheHits: cold.cacheHits,
      bundleBytes: cold.bundleBytes,
      bundleSha256: cold.bundleSha256,
      hostImportCalls: cold.hostImportCalls,
      durationMs: cold.durationMs
    });
  }
}

const report = {
  scope: 'Local fixture harness with disposable Ed25519 keys and external fetch disabled',
  workMeasurements: {
    coldPreview: { totalUnits: aliceCold.totalUnits, unitCounts: aliceCold.unitCounts, reused: aliceCold.reusedUnits, recomputed: aliceCold.recomputedUnits, hostImportCalls: aliceCold.hostImportCalls, durationMs: aliceCold.durationMs },
    unchangedPreview: { reused: aliceUnchanged.reusedUnits, recomputed: aliceUnchanged.recomputedUnits, hostImportCalls: aliceUnchanged.hostImportCalls, durationMs: aliceUnchanged.durationMs },
    singleNestedEdit: { reused: aliceSingleEdit.reusedUnits, recomputed: aliceSingleEdit.recomputedUnits, hostImportCalls: aliceSingleEdit.hostImportCalls, durationMs: aliceSingleEdit.durationMs },
    singleNestedEditRepeat: { reused: aliceSingleRepeat.reusedUnits, recomputed: aliceSingleRepeat.recomputedUnits, hostImportCalls: aliceSingleRepeat.hostImportCalls, durationMs: aliceSingleRepeat.durationMs }
  },
  invalidation: {
    ruleChange: { target: ruleEditTarget, reverseDependents: expectedRuleInvalidated.length, reused: ruleRun.reusedUnits, recomputed: ruleRun.recomputedUnits },
    kernelChange: { reused: kernelChangeRun.reusedUnits, recomputed: kernelChangeRun.recomputedUnits },
    modelChange: { target: 'model:/artifacts/console-ui-model.json', reused: modelRun.reusedUnits, recomputed: modelRun.recomputedUnits },
    authorityChanges,
    revokedAuthorityRejected: true
  },
  accountIsolation: {
    alicePartitionEntries: aliceEntriesBeforeBob,
    bobFirstOpenReused: bobOpen.reusedUnits,
    bobFirstOpenRecomputed: bobOpen.recomputedUnits,
    bobRepeatReused: bobRepeat.reusedUnits,
    bobPartitionEntries: cache.partitionStats(bob.owner).entries,
    owners: cache.owners()
  },
  coldReleaseBuilds: coldResults
};
console.log(JSON.stringify(report, null, 2));
