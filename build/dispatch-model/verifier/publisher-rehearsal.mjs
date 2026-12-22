// Staging-closure verification, isolated slot activation/rollback manager,
// and BLAKE3 hash-chained audit history verifier for PR #37
// (migration/publisher-rehearsal).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { blake3 } from '@noble/hashes/blake3';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const b3Hex = bytes => 'blake3:' + Buffer.from(blake3(bytes)).toString('hex');

const canonical = value => JSON.stringify(value, (_, v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]]))
    : v
);

/**
 * Reconstruct the archived live 1.51.0 parent bundle (41 assets) from
 * work/bundle_v151.json + its 37 chunked assets, checking every BLAKE3
 * chunk commitment and the assembled SHA-256.
 */
export function reconstructParent151(baseDir = '.') {
  const raw = fs.readFileSync(path.join(baseDir, 'work/bundle_v151.json'));
  assert.equal(sha256(raw), 'bac2b436fd54326036699b7882cf05045974307da0404356670b6fb0ad5b549e', 'Unexpected work/bundle_v151.json SHA-256');
  const doc = JSON.parse(raw);
  const chunks = Object.entries(doc.chunkManifest || {});
  assert.equal(chunks.length, 37, 'Expected 37 chunked 1.51.0 assets');
  for (const [assetPath, meta] of chunks) {
    const filename = assetPath === '/artifacts/uor_admission_v2.rs'
      ? 'uor_admission_v2.v1510.rs'
      : 'live_' + assetPath.slice(1).replaceAll('/', '__');
    const bytes = fs.readFileSync(path.join(baseDir, 'work', filename));
    assert.equal(b3Hex(bytes), meta.blake3, 'Chunk BLAKE3 mismatch for ' + assetPath);
    doc.assets[assetPath] = { contentType: meta.contentType, bodyBase64: bytes.toString('base64') };
  }
  doc.chunkManifest = {};
  const wasmBytes = Buffer.from(doc.wasmBase64, 'base64');
  assert.equal(sha256(wasmBytes), doc.manifest.sha256, '1.51.0 kernel SHA-256 mismatch');
  const bytes = Buffer.from(JSON.stringify(doc));
  assert.equal(sha256(bytes), '4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01', 'Reconstructed 1.51.0 SHA-256 mismatch');
  return bytes;
}

/**
 * Independently verify staging closure for a candidate bundle and kernel head.
 * Checks bundle SHA-256, BLAKE3, WASM kernel SHA-256 & BLAKE3, manifest
 * agreement, optional parentRevision, asset count, and every asset's
 * contentType and non-empty byte digest.
 */
export function verifyStagingClosure({
  bundleBytes,
  expectedBundleSha256,
  expectedKernelSha256,
  expectedParentRevision,
  expectedAssetCount
}) {
  assert.ok(Buffer.isBuffer(bundleBytes) && bundleBytes.length > 0, 'Empty or invalid staging bundle bytes');
  let bundle;
  try {
    bundle = JSON.parse(bundleBytes.toString('utf8'));
  } catch {
    throw new Error('STAGING_BUNDLE_TRUNCATED_OR_INVALID_JSON');
  }
  assert.ok(bundle && typeof bundle === 'object', 'Staging bundle must be an object');
  assert.ok(bundle.manifest && typeof bundle.manifest === 'object', 'Missing bundle manifest');
  assert.ok(typeof bundle.wasmBase64 === 'string' && bundle.wasmBase64.length > 0, 'Missing wasmBase64');
  assert.ok(bundle.assets && typeof bundle.assets === 'object', 'Missing bundle assets');

  const actualBundleSha256 = sha256(bundleBytes);
  const actualBundleBlake3 = b3Hex(bundleBytes);
  if (expectedBundleSha256) {
    assert.equal(actualBundleSha256, expectedBundleSha256, 'STAGING_BUNDLE_SHA256_MISMATCH');
  }

  const wasmBytes = Buffer.from(bundle.wasmBase64, 'base64');
  const actualKernelSha256 = sha256(wasmBytes);
  const actualKernelBlake3 = b3Hex(wasmBytes);
  assert.equal(actualKernelSha256, bundle.manifest.sha256, 'KERNEL_MANIFEST_SHA256_MISMATCH');
  if (bundle.manifest.blake3) {
    assert.equal(actualKernelBlake3, bundle.manifest.blake3, 'KERNEL_MANIFEST_BLAKE3_MISMATCH');
  }
  if (expectedKernelSha256) {
    assert.equal(actualKernelSha256, expectedKernelSha256, 'KERNEL_HEAD_MISMATCH');
  }

  const assetEntries = Object.entries(bundle.assets);
  if (expectedAssetCount !== undefined) {
    assert.equal(assetEntries.length, expectedAssetCount, 'STAGING_ASSET_COUNT_MISMATCH');
  }
  assert.equal(Object.keys(bundle.chunkManifest || {}).length, 0, 'STAGING_UNMATERIALIZED_CHUNKS_PRESENT');

  const assetDigests = [];
  for (const [assetPath, entry] of assetEntries) {
    assert.ok(assetPath.startsWith('/'), 'Invalid asset path: ' + assetPath);
    assert.ok(entry && typeof entry.contentType === 'string' && entry.contentType.length > 0, 'Missing contentType for ' + assetPath);
    const hasText = typeof entry.bodyText === 'string';
    const hasB64 = typeof entry.bodyBase64 === 'string';
    assert.ok(hasText || hasB64, 'Missing asset body for ' + assetPath);
    const bodyBytes = hasText ? Buffer.from(entry.bodyText, 'utf8') : Buffer.from(entry.bodyBase64, 'base64');
    assetDigests.push([assetPath, sha256(bodyBytes)]);
  }
  assetDigests.sort((a, b) => a[0].localeCompare(b[0]));

  let parentRevision = null;
  const sourceAsset = bundle.assets['/artifacts/prism-workspace-source.json'];
  if (sourceAsset) {
    const srcText = typeof sourceAsset.bodyText === 'string'
      ? sourceAsset.bodyText
      : Buffer.from(sourceAsset.bodyBase64, 'base64').toString('utf8');
    const srcObj = JSON.parse(srcText);
    parentRevision = srcObj.parentRevision ?? null;
  }
  if (expectedParentRevision !== undefined) {
    assert.equal(parentRevision, expectedParentRevision, 'STALE_PARENT_REVISION');
  }

  return {
    bundleSha256: actualBundleSha256,
    bundleBlake3: actualBundleBlake3,
    kernelSha256: actualKernelSha256,
    kernelBlake3: actualKernelBlake3,
    sourceBlake3: bundle.manifest.sourceBlake3 ?? null,
    parentRevision,
    assetCount: assetEntries.length,
    inventoryDigest: sha256(Buffer.from(JSON.stringify(assetDigests))),
    bytes: bundleBytes.length
  };
}

/**
 * Isolated deployment slot manager performing atomic rename activation,
 * safe handling of interrupted partial staging/rollback writes, stale-head
 * rejection, and an append-only BLAKE3 hash-chained audit history.
 */
export function createIsolatedSlotManager({ slotDir, auditLogPath }) {
  fs.mkdirSync(slotDir, { recursive: true });
  fs.mkdirSync(path.dirname(auditLogPath), { recursive: true });

  const activePath = path.join(slotDir, 'active.json');
  const tempPath = path.join(slotDir, 'active.staging.tmp');
  const readEntries = () => {
    if (!fs.existsSync(auditLogPath)) return [];
    const text = fs.readFileSync(auditLogPath, 'utf8').trim();
    if (!text) return [];
    return text.split('\n').map(line => JSON.parse(line));
  };

  const appendAudit = entry => {
    const prev = readEntries();
    const prevDigest = prev.length === 0 ? 'genesis' : prev[prev.length - 1].entryDigest;
    const seq = prev.length + 1;
    const record = { seq, ...entry, prevDigest };
    const entryDigest = b3Hex(Buffer.from(canonical(record)));
    const full = { ...record, entryDigest };
    fs.appendFileSync(auditLogPath, JSON.stringify(full) + '\n', 'utf8');
    return full;
  };

  const activeState = () => {
    if (!fs.existsSync(activePath)) return null;
    const bytes = fs.readFileSync(activePath);
    const parsed = JSON.parse(bytes.toString('utf8'));
    return {
      bytes,
      bundleSha256: sha256(bytes),
      kernelSha256: parsed.manifest.sha256,
      assetCount: Object.keys(parsed.assets || {}).length
    };
  };

  const clearOrphanTemp = () => {
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  };

  return {
    activePath,
    tempPath,
    auditLogPath,
    readAuditLog: readEntries,
    getActive: activeState,

    initialize(bundleBytes, version) {
      assert.ok(!fs.existsSync(activePath), 'Slot already initialized');
      const closure = verifyStagingClosure({ bundleBytes });
      fs.writeFileSync(tempPath, bundleBytes, { flag: 'wx' });
      fs.renameSync(tempPath, activePath);
      const entry = appendAudit({
        action: 'initialize',
        slot: 'stable-baseline',
        version,
        beforeBundleSha256: null,
        afterBundleSha256: closure.bundleSha256,
        beforeKernelSha256: null,
        afterKernelSha256: closure.kernelSha256,
        status: 'committed'
      });
      return { closure, audit: entry };
    },

    simulateInterruptedWrite({ bundleBytes, expectedActiveSha256, action = 'activate', label }) {
      const before = activeState();
      assert.ok(before, 'Slot not initialized');
      assert.equal(before.bundleSha256, expectedActiveSha256, 'Stale active head before interrupted write');
      clearOrphanTemp();
      const partial = bundleBytes.subarray(0, Math.floor(bundleBytes.length / 2));
      fs.writeFileSync(tempPath, partial, { flag: 'wx' });
      const after = activeState();
      assert.equal(after.bundleSha256, before.bundleSha256, 'Interrupted write must not alter active head');
      const entry = appendAudit({
        action,
        slot: label,
        beforeBundleSha256: before.bundleSha256,
        afterBundleSha256: after.bundleSha256,
        beforeKernelSha256: before.kernelSha256,
        afterKernelSha256: after.kernelSha256,
        status: 'interrupted',
        partialBytes: partial.length
      });
      return { activeUnchanged: true, tempExists: fs.existsSync(tempPath), partialBytes: partial.length, audit: entry };
    },

    stageAndActivate({
      bundleBytes,
      expectedActiveSha256,
      expectedBundleSha256,
      expectedKernelSha256,
      expectedParentRevision,
      expectedAssetCount,
      slotName,
      version
    }) {
      const before = activeState();
      assert.ok(before, 'Slot not initialized');
      assert.equal(before.bundleSha256, expectedActiveSha256, 'Stale activation head');
      const closure = verifyStagingClosure({
        bundleBytes,
        expectedBundleSha256,
        expectedKernelSha256,
        expectedParentRevision,
        expectedAssetCount
      });
      const recoveredOrphan = fs.existsSync(tempPath);
      clearOrphanTemp();
      fs.writeFileSync(tempPath, bundleBytes, { flag: 'wx' });
      fs.renameSync(tempPath, activePath);
      const after = activeState();
      assert.equal(after.bundleSha256, closure.bundleSha256);
      const entry = appendAudit({
        action: 'activate',
        slot: slotName,
        version,
        beforeBundleSha256: before.bundleSha256,
        afterBundleSha256: closure.bundleSha256,
        beforeKernelSha256: before.kernelSha256,
        afterKernelSha256: closure.kernelSha256,
        status: 'committed',
        recoveredOrphanTemp: recoveredOrphan
      });
      return { closure, audit: entry, recoveredOrphanTemp: recoveredOrphan };
    },

    rollback({ targetBundleBytes, expectedActiveSha256, expectedTargetSha256, expectedTargetKernelSha256, slotName, version }) {
      const before = activeState();
      assert.ok(before, 'Slot not initialized');
      assert.equal(before.bundleSha256, expectedActiveSha256, 'Stale rollback head');
      const closure = verifyStagingClosure({
        bundleBytes: targetBundleBytes,
        expectedBundleSha256: expectedTargetSha256,
        expectedKernelSha256: expectedTargetKernelSha256
      });
      const recoveredOrphan = fs.existsSync(tempPath);
      clearOrphanTemp();
      fs.writeFileSync(tempPath, targetBundleBytes, { flag: 'wx' });
      fs.renameSync(tempPath, activePath);
      const after = activeState();
      assert.equal(after.bundleSha256, closure.bundleSha256);
      const entry = appendAudit({
        action: 'rollback',
        slot: slotName,
        version,
        beforeBundleSha256: before.bundleSha256,
        afterBundleSha256: closure.bundleSha256,
        beforeKernelSha256: before.kernelSha256,
        afterKernelSha256: closure.kernelSha256,
        status: 'committed',
        recoveredOrphanTemp: recoveredOrphan
      });
      return { closure, audit: entry, recoveredOrphanTemp: recoveredOrphan };
    }
  };
}

/**
 * Verify the append-only BLAKE3 hash chain of the slot audit log, confirming:
 *   - unbroken genesis-to-head link integrity
 *   - monotonic sequence numbers
 *   - unchanged bundle and kernel heads across every interrupted attempt
 *   - final rollback restores the exact initial release head
 */
export function verifyAuditHistory(entries) {
  assert.ok(Array.isArray(entries) && entries.length >= 2, 'Expected non-empty audit history');
  let expectedPrev = 'genesis';
  let interruptedCount = 0;
  let committedCount = 0;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    assert.equal(entry.seq, i + 1, 'Non-monotonic audit seq');
    assert.equal(entry.prevDigest, expectedPrev, 'Broken audit hash chain at seq ' + entry.seq);
    const { entryDigest, ...body } = entry;
    const recomputed = b3Hex(Buffer.from(canonical(body)));
    assert.equal(entryDigest, recomputed, 'Tampered audit entry at seq ' + entry.seq);
    if (entry.status === 'interrupted') {
      assert.equal(entry.beforeBundleSha256, entry.afterBundleSha256, 'Interrupted entry changed bundle head');
      assert.equal(entry.beforeKernelSha256, entry.afterKernelSha256, 'Interrupted entry changed kernel head');
      interruptedCount++;
    } else if (entry.status === 'committed') {
      committedCount++;
    }
    expectedPrev = entryDigest;
  }
  return {
    entries: entries.length,
    interruptedCount,
    committedCount,
    genesisDigest: entries[0].entryDigest,
    headDigest: entries[entries.length - 1].entryDigest,
    restoredToInitial: entries[entries.length - 1].afterBundleSha256 === entries[0].afterBundleSha256 &&
      entries[entries.length - 1].afterKernelSha256 === entries[0].afterKernelSha256
  };
}
