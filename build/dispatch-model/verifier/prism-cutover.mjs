// Reconciliation, mirror-independence scanner, one-way public export with
// provenance, and cutover announcement validator for PR #40
// (migration/prism-cutover).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { blake3 } from '@noble/hashes/blake3';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const b3Hex = bytes => 'blake3:' + Buffer.from(blake3(bytes)).toString('hex');

const canonical = value => JSON.stringify(value, (_, v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]]))
    : v
);

const REQUIRED_RECONCILIATION_SECTIONS = Object.freeze([
  'memberAccess',
  'agentGrants',
  'activeWork',
  'codeAndModels',
  'documentation',
  'releaseHistory',
  'operationalOwnership',
  'recoveryProcedures'
]);

const FORGE_MIRROR_PATTERNS = Object.freeze([
  /https?:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/gi,
  /https?:\/\/api\.github\.com\b[^\s"'<>)]*/gi,
  /https?:\/\/raw\.githubusercontent\.com\b[^\s"'<>)]*/gi,
  /https?:\/\/gist\.githubusercontent\.com\b[^\s"'<>)]*/gi,
  /https?:\/\/gitlab\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/gi,
  /https?:\/\/bitbucket\.org\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/gi
]);

const PRIVATE_DATA_PATTERNS = Object.freeze([
  ['privateDraftRef', /\bedit-[a-f0-9]{16,}\b/i],
  ['rawBearerToken', /\bBearer\s+[A-Za-z0-9._-]{20,}/],
  ['uorSignedToken', /\buor_(?:rt|at|code)1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/],
  ['privateKeyPem', /-----BEGIN (?:[A-Z ]+)?PRIVATE KEY-----/],
  ['draftKeyHeader', /x-uor-draft-key/i]
]);

/**
 * Reconcile all 8 governance/operational inventory domains into a single
 * deterministic, BLAKE3-committed cutover record.
 */
export function reconcileProjectInventory(input) {
  for (const key of REQUIRED_RECONCILIATION_SECTIONS) {
    assert.ok(input && input[key] && typeof input[key] === 'object', 'Missing reconciliation section: ' + key);
  }

  // Validate member access records (unique uor:// URIs, explicit roles)
  const memberUris = new Set();
  assert.ok(Array.isArray(input.memberAccess.members) && input.memberAccess.members.length >= 2, 'Require at least 2 maintainers/members');
  for (const m of input.memberAccess.members) {
    assert.match(m.uri, /^uor:\/\/[a-z0-9][a-z0-9.-]*$/, 'Invalid member URI: ' + m.uri);
    assert.ok(['maintainer', 'operator', 'contributor'].includes(m.role), 'Invalid member role: ' + m.role);
    assert.ok(!memberUris.has(m.uri), 'Duplicate member URI: ' + m.uri);
    memberUris.add(m.uri);
  }

  // Validate agent grants (unique URIs, non-empty resources, valid delegator)
  const agentUris = new Set();
  assert.ok(Array.isArray(input.agentGrants.grants), 'agentGrants.grants must be an array');
  for (const g of input.agentGrants.grants) {
    assert.match(g.agentUri, /^uor:\/\/[a-z0-9][a-z0-9.-]*\/agents\/[a-z0-9_-]+$/, 'Invalid agent URI: ' + g.agentUri);
    assert.match(g.delegatorUri, /^uor:\/\/[a-z0-9][a-z0-9.-]*$/, 'Invalid delegator URI: ' + g.delegatorUri);
    assert.ok(Array.isArray(g.resources) && g.resources.length > 0, 'Agent grant missing resources: ' + g.agentUri);
    assert.ok(!agentUris.has(g.agentUri), 'Duplicate agent grant URI: ' + g.agentUri);
    agentUris.add(g.agentUri);
  }

  // Validate operational ownership names primary & backup maintainers
  assert.ok(typeof input.operationalOwnership.primary === 'string' && input.operationalOwnership.primary.startsWith('uor://'), 'Missing primary owner');
  assert.ok(typeof input.operationalOwnership.secondary === 'string' && input.operationalOwnership.secondary.startsWith('uor://'), 'Missing secondary owner');
  assert.notEqual(input.operationalOwnership.primary, input.operationalOwnership.secondary, 'Primary and secondary owners must be distinct');

  // Validate recovery procedures pin a concrete rollback bundle digest
  assert.match(input.recoveryProcedures.rollbackBundleSha256, /^[a-f0-9]{64}$/, 'Invalid rollback bundle SHA-256');
  assert.match(input.recoveryProcedures.rollbackKernelSha256, /^[a-f0-9]{64}$/, 'Invalid rollback kernel SHA-256');

  const record = {
    type: 'prism.cutover-reconciliation.v1',
    sections: [...REQUIRED_RECONCILIATION_SECTIONS],
    ...input
  };
  const digest = b3Hex(Buffer.from(canonical(record)));
  return { record, reconciliationDigest: digest };
}

/**
 * Scan all served assets, manifests, and runtime metadata for dependencies on
 * an external forge mirror repository. Generic OIDC issuer identifiers
 * (`https://github.com` alone) are cataloged separately and not flagged as
 * mirror repository dependencies.
 */
export function scanMirrorDependencies({ bundle }) {
  assert.ok(bundle?.assets && bundle?.manifest, 'Expected bundle with assets and manifest');
  const mirrorHits = [];
  const optionalOidcIssuers = [];

  const scanText = (source, text) => {
    for (const re of FORGE_MIRROR_PATTERNS) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) {
        mirrorHits.push({ source, match: m[0] });
      }
    }
    let idx = 0;
    while ((idx = text.indexOf('https://github.com', idx)) !== -1) {
      const nextChar = text[idx + 'https://github.com'.length] || '';
      if (nextChar !== '/') {
        optionalOidcIssuers.push({ source, value: 'https://github.com' });
      }
      idx += 'https://github.com'.length;
    }
  };

  scanText('manifest', JSON.stringify(bundle.manifest));
  for (const [assetPath, entry] of Object.entries(bundle.assets)) {
    const text = entry.bodyText ?? '';
    if (text) scanText(assetPath, text);
  }

  return {
    mirrorDependencyCount: mirrorHits.length,
    mirrorHits,
    optionalOidcIssuerCount: optionalOidcIssuers.length,
    optionalOidcIssuersByAsset: [...new Set(optionalOidcIssuers.map(x => x.source))].sort(),
    scannedAssets: Object.keys(bundle.assets).length
  };
}

/**
 * Build a one-way public-content mirror export with cryptographic provenance.
 * Strictly rejects any leaked private draft reference, token, or key material.
 */
export function buildPublicMirrorExport({ bundleBytes, bundle, releaseRevision, publicNotes = [], candidateExtras = null }) {
  const payload = {
    type: 'prism.public-mirror-export.v1',
    direction: 'one-way-prism-to-mirror',
    authoritativeSource: 'uor://uor/containers',
    mirrorRole: 'non-authoritative-public-mirror',
    releaseVersion: bundle.manifest.version ?? '1.52.0',
    releaseRevision,
    admissionKernelVersion: bundle.manifest.admissionKernelVersion,
    provenance: {
      bundleSha256: sha256(bundleBytes),
      bundleBlake3: b3Hex(bundleBytes),
      kernelSha256: bundle.manifest.sha256,
      kernelBlake3: bundle.manifest.blake3,
      sourceBlake3: bundle.manifest.sourceBlake3 ?? null,
      modelKappa: bundle.manifest.modelKappa ?? null,
      ruleTableKappa: bundle.manifest.ruleTableKappa ?? null
    },
    publicAssets: Object.keys(bundle.assets).sort().map(assetPath => {
      const entry = bundle.assets[assetPath];
      const raw = entry.bodyText !== undefined
        ? Buffer.from(entry.bodyText, 'utf8')
        : Buffer.from(entry.bodyBase64, 'base64');
      return { path: assetPath, contentType: entry.contentType, sha256: sha256(raw), bytes: raw.length };
    }),
    publicNotes,
    ...(candidateExtras ? { extras: candidateExtras } : {})
  };

  const serialized = canonical(payload);
  for (const [label, regex] of PRIVATE_DATA_PATTERNS) {
    if (regex.test(serialized)) {
      throw new Error('PRIVATE_DATA_LEAK_IN_PUBLIC_EXPORT:' + label);
    }
  }
  const provenanceDigest = b3Hex(Buffer.from(serialized));
  return { exportRecord: payload, provenanceDigest, privateLeaks: 0 };
}

/**
 * Validate a prepared cutover announcement before team broadcast.
 */
export function verifyCutoverAnnouncement(announcement) {
  assert.equal(announcement?.type, 'prism.cutover-announcement.v1');
  assert.ok(announcement.projectUri?.startsWith('uor://'), 'Missing projectUri');
  assert.equal(announcement.authoritativeSource, announcement.projectUri);
  assert.equal(announcement.mirrorStatus, 'non-authoritative');
  assert.match(announcement.reconciliationDigest, /^blake3:[a-f0-9]{64}$/);
  assert.match(announcement.provenanceDigest, /^blake3:[a-f0-9]{64}$/);
  assert.match(announcement.rollbackBundleSha256, /^[a-f0-9]{64}$/);
  assert.ok(Array.isArray(announcement.maintainers) && announcement.maintainers.length >= 2);
  assert.ok(typeof announcement.status === 'string' && announcement.status.length > 0);
  return {
    valid: true,
    digest: b3Hex(Buffer.from(canonical(announcement)))
  };
}
