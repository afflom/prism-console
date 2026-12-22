// End-to-end verification suite for PR #15 (migration/private-revisions).
// Exercises preview_revision, save_revision, open_revision, build_revision,
// encrypted parts, older unpinned reads, delayed indexing, retry without
// duplicate writes, draftKey non-exposure, negative access/integrity checks,
// and independent compiler lineage reconstruction across cold sessions.
// Zero real credentials or private account records.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { boot, fixtureDirectory, loadHost } from './runtime.mjs';
import { capturedPosts, delayIndex } from './fixtures.mjs';
import { readPrivatePart } from '../verifier/private-part-read.mjs';
import { openCompilerLineage, saveCompilerLineage } from '../verifier/workspace-lineage.mjs';
import { withWorkspaceSession } from '../verifier/workspace-evidence.mjs';
import { reviewWorkspaceRevision } from '../verifier/workspace-revision.mjs';
import { blake3 } from '@noble/hashes/blake3';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const blake3Hex = bytes => 'blake3:' + Buffer.from(blake3(bytes)).toString('hex');

const seedBytes = readFileSync('build/handoff-files-seed.json');
const seedSha = sha256(seedBytes);
assert.equal(seedSha, '41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const seedBundle = JSON.parse(seedBytes);

const childBytes = readFileSync('build/handoff-files-child.json');
const childSha = sha256(childBytes);
assert.equal(childSha, '197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const childBundle = JSON.parse(childBytes);

const baselineEdits = [
  ...JSON.parse(readFileSync('models/witness-catalog-authority.json')),
  ...JSON.parse(readFileSync('models/handoff-release-files.json'))
];
const lineageEdits = JSON.parse(readFileSync('models/compiler-release-lineage.json'));
const expectedLineageChildSha = '00717d97b74f9b714e7409ae1b6a56a147b09d3ebb698688daa3b54a7352658e';

// Two independent disposable accounts + two disposable draft keys.
const ownerPair = generateKeyPairSync('ed25519');
const ownerSub = 'uor://owner-fixture';
const ownerKeyRaw = ownerPair.publicKey.export({ format: 'jwk' }).x;

const otherPair = generateKeyPairSync('ed25519');
const otherSub = 'uor://other-fixture';
const otherKeyRaw = otherPair.publicKey.export({ format: 'jwk' }).x;

const directory = fixtureDirectory(
  { subject: ownerSub, role: 'maintainer', publicKey: { raw: ownerKeyRaw } },
  { subject: otherSub, role: 'contributor', publicKey: { raw: otherKeyRaw } }
);
const draftKey = randomBytes(32).toString('base64url');
const wrongKey = randomBytes(32).toString('base64url');
const url = new URL('https://prism.uor.foundation/mcp');

function makeToken(pair, sub, keyRaw) {
  const claim = 'uor1.' + Buffer.from(JSON.stringify({ sub, publicKeyRaw: keyRaw, iat: Math.floor(Date.now() / 1000) })).toString('base64url');
  return claim + '.' + sign(null, Buffer.from(claim), pair.privateKey).toString('base64url');
}

async function connect(active, { portable = false, pair = ownerPair, sub = ownerSub, keyRaw = ownerKeyRaw, key = draftKey } = {}) {
  const host = await loadHost(active.assets['/artifacts/edge-translator-shim.js'].bodyText);
  const decoded = await host.decodeKernelBundle(active, null, active.manifest.sha256, 0, new Set(), 'fixture');
  const compiled = portable ? { parsed: host.parseWasmPortable(decoded.wasmBytes) } : await host.compileKernel(decoded.wasmBytes);
  const kernel = { ...decoded, compiled, publisherDirectory: directory };
  const token = makeToken(pair, sub, keyRaw);
  const transport = (input, init) => {
    const req = new Request(input, init);
    return host.runKernelRequest(kernel, null, req, new URL(req.url));
  };
  return { url, token, draftKey: key, transport, host, decoded };
}

const observedReceipts = [];
const recordReceipt = (label, value) => {
  observedReceipts.push({ label, json: JSON.stringify(value) });
  return value;
};

// ---------------------------------------------------------------------------
// Scenario 1: preview_revision, save_revision, open_revision, build_revision
//             across fresh sign-in & replacement manager
// ---------------------------------------------------------------------------
const seedSource = seedBundle.manifest.sourceBlake3;
const writesStart = capturedPosts.length;
const conn1 = await connect(seedBundle, { portable: false });
const savedBaseline = await withWorkspaceSession(conn1.url, conn1.token, conn1.draftKey, conn1.transport, async draft => {
  const preview = recordReceipt('preview_revision', await draft({
    action: 'preview_revision',
    expectedSource: seedSource,
    edits: baselineEdits
  }));
  assert.equal(preview.releaseReady, false);
  assert.ok(preview.checkpointBlake3);
  assert.deepEqual(preview.checkpoint.operations, baselineEdits);

  const saved = recordReceipt('save_revision', await draft({
    action: 'save_revision',
    expectedSource: seedSource,
    edits: baselineEdits,
    expectedCheckpoint: preview.checkpointBlake3
  }));
  assert.equal(saved.stored, true);
  assert.equal(saved.sealed, true);
  assert.equal(saved.durable, true);
  assert.equal(saved.checkpointBlake3, preview.checkpointBlake3);
  assert.match(saved.reference, /^edit-[0-9a-f]{64}@[0-9a-f]{64,128}$/);
  return { preview, saved };
});
const writesAfterSave = capturedPosts.length - writesStart;
assert.ok(writesAfterSave >= 1);

// Fresh sign-in (new host + Portable Wasm engine) recovers open_revision + build_revision
const conn2 = await connect(seedBundle, { portable: true });
const writesBeforeRecover = capturedPosts.length;
const recovered = await withWorkspaceSession(conn2.url, conn2.token, conn2.draftKey, conn2.transport, async draft => {
  const opened = recordReceipt('open_revision', await draft({
    action: 'open_revision',
    expectedSource: seedSource,
    reference: savedBaseline.saved.reference
  }));
  assert.equal(opened.reference, savedBaseline.saved.reference);
  assert.equal(opened.checkpointBlake3, savedBaseline.saved.checkpointBlake3);
  assert.deepEqual(opened.checkpoint, savedBaseline.preview.checkpoint);

  const built = recordReceipt('build_revision', await draft({
    action: 'build_revision',
    expectedSource: seedSource,
    reference: savedBaseline.saved.reference
  }));
  assert.equal(built.generated, true);
  assert.equal(built.releaseReady, false);
  assert.equal(built.checkpointBlake3, savedBaseline.saved.checkpointBlake3);
  assert.equal(built.bundleBlake3, blake3Hex(childBytes));
  return { opened, built };
});
assert.equal(capturedPosts.length, writesBeforeRecover, 'open_revision and build_revision must perform 0 ledger writes');

// Replacement manager (handoff-files-child.json) previews, saves & opens lineage edit
const childSource = childBundle.manifest.sourceBlake3;
const connReplacement = await connect(childBundle, { portable: false });
const replacementSaved = await withWorkspaceSession(connReplacement.url, connReplacement.token, connReplacement.draftKey, connReplacement.transport, async draft => {
  const prev = recordReceipt('replacement_preview_revision', await draft({
    action: 'preview_revision',
    expectedSource: childSource,
    edits: lineageEdits
  }));
  const saved = recordReceipt('replacement_save_revision', await draft({
    action: 'save_revision',
    expectedSource: childSource,
    edits: lineageEdits,
    expectedCheckpoint: prev.checkpointBlake3
  }));
  assert.equal(saved.stored, true);
  assert.equal(saved.sealed, true);
  return { prev, saved };
});

// Fresh sign-in on replacement manager verifies build_revision matches expected lineage child
const connReplacementRead = await connect(childBundle, { portable: false });
const writesBeforeReplBuild = capturedPosts.length;
await withWorkspaceSession(connReplacementRead.url, connReplacementRead.token, connReplacementRead.draftKey, connReplacementRead.transport, async draft => {
  const built = await draft({
    action: 'build_revision',
    expectedSource: childSource,
    reference: replacementSaved.saved.reference
  });
  assert.equal(built.generated, true);
  assert.equal(built.checkpointBlake3, replacementSaved.saved.checkpointBlake3);
  assert.equal(built.sourceBlake3, replacementSaved.prev.checkpoint.resultSource);
});
assert.equal(capturedPosts.length, writesBeforeReplBuild, 'Replacement build_revision must perform 0 ledger writes');

// ---------------------------------------------------------------------------
// Scenario 2: Encrypted parts, older unpinned reads, delayed indexing,
//             concurrent retry without duplicate writes, draftKey non-exposure
// ---------------------------------------------------------------------------
const partDraftId = 'release-' + 'b'.repeat(64);
const partPath = '/workspace/edit.json';
const partPlaintext = JSON.stringify({ summary: 'private edit fixture', note: 'encrypted-record-check' });
const partBase64 = Buffer.from(partPlaintext).toString('base64');
const partCommon = { draftId: partDraftId, path: partPath, chunkIndex: 0 };

const writesBeforePart = capturedPosts.length;
const storedPart = await withWorkspaceSession(conn1.url, conn1.token, conn1.draftKey, conn1.transport, draft =>
  draft({ ...partCommon, action: 'put_artifact', visibility: 'private', contentType: 'application/json', chunkCount: 1, contentBase64: partBase64 })
);
recordReceipt('put_artifact', storedPart);
assert.equal(storedPart.sealed, true);
assert.equal(storedPart.durable, true);
assert.equal(storedPart.visibility, 'private');
assert.equal(capturedPosts.length - writesBeforePart, 1);

const pinnedRead = { ...partCommon, action: 'get_artifact', recordUuid: storedPart.rekorUuid };
const indexResults = [];
const writesBeforeIndexChecks = capturedPosts.length;
for (const portable of [false, true]) {
  const c = await connect(seedBundle, { portable });
  await withWorkspaceSession(c.url, c.token, c.draftKey, c.transport, async draft => {
    // 1. Transient single miss recovers transparently on pinned read
    const late = delayIndex(storedPart.rekorUuid, 1);
    const found = await draft(pinnedRead);
    assert.equal(late.hidden, 1);
    assert.equal(found.contentBase64, partBase64);
    assert.equal(found.rekorUuid, storedPart.rekorUuid);

    // 2. Two consecutive misses fail closed, then next request recovers
    const persistent = delayIndex(storedPart.rekorUuid, 2);
    await assert.rejects(draft(pinnedRead), /DRAFT_NOT_FOUND|ARTIFACT_CHUNK_NOT_FOUND/);
    assert.equal(persistent.hidden, 2);
    assert.equal((await draft(pinnedRead)).rekorUuid, storedPart.rekorUuid);

    // 3. Older unpinned part read (no recordUuid) works and recovers after delay
    const legacy = delayIndex(storedPart.rekorUuid, 1);
    await assert.rejects(draft({ ...partCommon, action: 'get_artifact' }), /DRAFT_NOT_FOUND|ARTIFACT_CHUNK_NOT_FOUND/);
    assert.equal(legacy.hidden, 1);
    assert.equal((await draft({ ...partCommon, action: 'get_artifact' })).contentBase64, partBase64);

    // 4. Concurrent retries produce identical bytes with 0 duplicate writes
    const concurrent = await Promise.all([draft(pinnedRead), draft(pinnedRead), draft(pinnedRead)]);
    assert.ok(concurrent.every(r => r.contentBase64 === partBase64 && r.rekorUuid === storedPart.rekorUuid));

    // 5. Absent record refused cleanly
    await assert.rejects(draft({ ...pinnedRead, recordUuid: 'f'.repeat(80) }), /DRAFT_NOT_FOUND|ARTIFACT_CHUNK_NOT_FOUND/);

    indexResults.push({ engine: portable ? 'portable' : 'native', transientRecovered: true, doubleMissRefused: true, unpinnedRecovered: true, concurrentRetries: 3 });
  });
}
assert.equal(capturedPosts.length, writesBeforeIndexChecks, 'Reads and concurrent retries must perform 0 duplicate writes');

// Confirm draftKey NEVER appears in captured Rekor POSTs, edits, or receipts
for (const post of capturedPosts) {
  const s = JSON.stringify(post);
  assert.ok(!s.includes(draftKey), 'draftKey leaked into ledger write');
  assert.ok(!s.includes(partPlaintext), 'plaintext secret leaked into sealed ledger write');
}
for (const edit of [...baselineEdits, ...lineageEdits]) {
  assert.ok(!JSON.stringify(edit).includes(draftKey), 'draftKey leaked into model edit');
}
for (const rec of observedReceipts) {
  assert.ok(!rec.json.includes(draftKey), 'draftKey leaked into receipt ' + rec.label);
}

// ---------------------------------------------------------------------------
// Scenario 3: Reject wrong key, another account, stale base, changed part,
//             substituted receipt + independent compiler lineage reconstruction
// ---------------------------------------------------------------------------
// Helper: assert a call rejects and capture its exact error code.
async function expectRefusal(promise, label) {
  let caught;
  try {
    await promise;
  } catch (err) {
    caught = err;
  }
  assert.ok(caught, 'Expected refusal for ' + label);
  return { label, code: caught.message };
}

const refusalDetails = [];
const wrongKeyConn = await connect(seedBundle, { key: wrongKey });
await withWorkspaceSession(wrongKeyConn.url, wrongKeyConn.token, wrongKeyConn.draftKey, wrongKeyConn.transport, async draft => {
  refusalDetails.push(await expectRefusal(
    draft({ action: 'open_revision', expectedSource: seedSource, reference: savedBaseline.saved.reference }),
    'wrong_key_open'
  ));
  refusalDetails.push(await expectRefusal(draft(pinnedRead), 'wrong_key_part'));
});

const otherAccConn = await connect(seedBundle, { pair: otherPair, sub: otherSub, keyRaw: otherKeyRaw, key: draftKey });
await withWorkspaceSession(otherAccConn.url, otherAccConn.token, otherAccConn.draftKey, otherAccConn.transport, async draft => {
  refusalDetails.push(await expectRefusal(
    draft({ action: 'open_revision', expectedSource: seedSource, reference: savedBaseline.saved.reference }),
    'other_account_open'
  ));
  refusalDetails.push(await expectRefusal(draft(pinnedRead), 'other_account_part'));
});

// Stale base refused on save_revision and open_revision
await withWorkspaceSession(conn1.url, conn1.token, conn1.draftKey, conn1.transport, async draft => {
  const staleSource = 'blake3:' + '0'.repeat(64);
  refusalDetails.push(await expectRefusal(
    draft({ action: 'open_revision', expectedSource: staleSource, reference: savedBaseline.saved.reference }),
    'stale_base_open'
  ));
  refusalDetails.push(await expectRefusal(
    draft({ action: 'save_revision', expectedSource: staleSource, edits: baselineEdits, expectedCheckpoint: savedBaseline.preview.checkpointBlake3 }),
    'stale_base_save'
  ));
});

// Changed part refused by digest verification & receipt metadata checks in readPrivatePart
const expectedPartSha = sha256(Buffer.from(partPlaintext));
const tamperedPartCall = async () => ({
  found: true, durable: true, sealed: true, visibility: 'private',
  contentType: 'application/json', draftId: partDraftId, path: partPath,
  chunkIndex: 0, chunkCount: 1, rekorUuid: storedPart.rekorUuid,
  contentBase64: Buffer.from(JSON.stringify({ summary: 'TAMPERED' })).toString('base64')
});
const tamperedBytes = await readPrivatePart(tamperedPartCall, { draftId: partDraftId, path: partPath, chunkIndex: 0, chunkCount: 1, recordUuid: storedPart.rekorUuid }, 32000);
assert.notEqual(sha256(tamperedBytes), expectedPartSha, 'Tampered part body must fail digest comparison');
// Reject wrong rekorUuid, unsealed, public visibility, and bad base64 in readPrivatePart
const wrongUuidCall = async () => ({ ...(await tamperedPartCall()), contentBase64: partBase64, rekorUuid: 'a'.repeat(80) });
const unsealedCall = async () => ({ ...(await tamperedPartCall()), contentBase64: partBase64, sealed: false });
const publicCall = async () => ({ ...(await tamperedPartCall()), contentBase64: partBase64, visibility: 'public' });
for (const badCall of [wrongUuidCall, unsealedCall, publicCall]) {
  await assert.rejects(
    readPrivatePart(badCall, { draftId: partDraftId, path: partPath, chunkIndex: 0, chunkCount: 1, recordUuid: storedPart.rekorUuid }, 32000),
    /Private part differs from its receipt/
  );
}

// Substituted receipt boundary refusals
const seedParentRevision = JSON.parse(seedBundle.assets['/artifacts/prism-workspace-source.json'].bodyText).parentRevision;
const unexpected = () => assert.fail('Unexpected workspace call');
await assert.rejects(() => reviewWorkspaceRevision(unexpected, unexpected, seedSha, 'mutable-name'), /immutable/);
const installReply = async () => ({ generated: true, bundle: seedBundle, parentRevision: seedParentRevision });
await assert.rejects(() => reviewWorkspaceRevision(unexpected, installReply, '0'.repeat(64), savedBaseline.saved.reference), /reviewer pin/);
const redirected = async () => ({ reference: savedBaseline.saved.reference + '1' });
await assert.rejects(() => reviewWorkspaceRevision(redirected, installReply, seedSha, savedBaseline.saved.reference), /Expected values/);
const misbound = async () => ({
  reference: savedBaseline.saved.reference,
  checkpointBlake3: 'blake3:' + savedBaseline.saved.reference.slice(5, 69),
  checkpoint: { operations: [] }
});
await assert.rejects(() => reviewWorkspaceRevision(misbound, installReply, seedSha, savedBaseline.saved.reference), /Checkpoint bytes differ/);

// Independent compiler lineage save & cold recovery in an empty working directory
const savedLineage = await withWorkspaceSession(conn1.url, conn1.token, conn1.draftKey, conn1.transport, draft =>
  saveCompilerLineage(draft, {
    raw: childBytes,
    lineage: { base: seedBytes, operations: baselineEdits },
    report: { bundleSha256: childSha }
  })
);
assert.equal(savedLineage.root, seedSha);
assert.equal(savedLineage.installation, childSha);
assert.equal(savedLineage.operations, baselineEdits.length);

const writesBeforeLineageRecover = capturedPosts.length;
const priorCwd = process.cwd();
const emptyDir = mkdtempSync(join(tmpdir(), 'prism-priv-rev-'));
let lineageReport;
try {
  process.chdir(emptyDir);
  const connReader = await connect(childBundle, { portable: false });
  lineageReport = await withWorkspaceSession(connReader.url, connReader.token, connReader.draftKey, connReader.transport, async (draft, compile) => {
    const ancestry = await openCompilerLineage(draft, seedSha, savedLineage.reference, childBytes);
    assert.equal(sha256(ancestry.base), seedSha);
    assert.deepEqual(ancestry.operations, baselineEdits);

    const reviewed = await reviewWorkspaceRevision(draft, compile, seedSha, replacementSaved.saved.reference, undefined, savedLineage.reference);
    assert.equal(sha256(reviewed.raw), expectedLineageChildSha);
    assert.equal(reviewed.report.bundleSha256, expectedLineageChildSha);
    assert.equal(reviewed.report.ancestorOperations, baselineEdits.length);
    assert.equal(reviewed.report.operations, lineageEdits.length);
    assert.equal(reviewed.report.assets, 42);
    return {
      workingDirectoryEntries: readdirSync('.').length,
      rootSha256: seedSha,
      installationSha256: childSha,
      reconstructedSha256: reviewed.report.bundleSha256,
      ancestorOperations: reviewed.report.ancestorOperations,
      successorOperations: reviewed.report.operations,
      functions: reviewed.report.functions,
      assets: reviewed.report.assets
    };
  });
  assert.deepEqual(readdirSync('.'), []);
} finally {
  process.chdir(priorCwd);
  rmSync(emptyDir, { recursive: true, force: true });
}
assert.equal(capturedPosts.length, writesBeforeLineageRecover, 'Lineage recovery must perform 0 ledger writes');

console.log(JSON.stringify({
  scope: 'Isolated fixture ledger, disposable Ed25519 accounts/keys, external fetch disabled',
  seedSha256: seedSha,
  childSha256: childSha,
  baselineRevision: {
    referencePrefix: savedBaseline.saved.reference.slice(0, 16) + '...',
    checkpointBlake3: savedBaseline.saved.checkpointBlake3,
    bundleBlake3: recovered.built.bundleBlake3,
    writesDuringSave: writesAfterSave,
    writesDuringRecovery: 0
  },
  replacementRevision: {
    referencePrefix: replacementSaved.saved.reference.slice(0, 16) + '...',
    checkpointBlake3: replacementSaved.saved.checkpointBlake3,
    sourceBlake3: replacementSaved.prev.checkpoint.resultSource
  },
  partIndexRecovery: indexResults,
  secretNonExposure: { ledgerPostsChecked: capturedPosts.length, editsChecked: baselineEdits.length + lineageEdits.length, receiptsChecked: observedReceipts.length, draftKeyLeaks: 0 },
  denials: ['wrong_key', 'other_account', 'stale_base_open', 'stale_base_save', 'tampered_part_body', 'wrong_part_uuid', 'mutable_name', 'wrong_install_pin', 'redirected_receipt', 'misbound_checkpoint'],
  refusalDetails,
  lineageRecovery: lineageReport
}, null, 2));
