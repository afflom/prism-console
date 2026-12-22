// Generate and verify a catalog-bound uor.standards-conformance-witness.v1
// for an exact candidate distribution and its dual-engine observation report.
// Also provides a dependency-closure digest for any reused observation and
// checks all required negative rejection classes.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { blake3 } from '@noble/hashes/blake3';
import { canonical } from './canonical.mjs';
import {
  checkEvidenceModels,
  checkStandardsCoverage,
  compareStandardsObservation,
  standardsRows,
  witnessPolicy
} from './evidence-binding.mjs';

const b3 = value => 'blake3:' + Buffer.from(blake3(Buffer.from(typeof value === 'string' ? value : canonical(value)))).toString('hex');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

const MODEL_KAPPA_KEYS = Object.freeze({
  oauthProtocolModelKappa: 'oauth-protocol-model',
  observerModelKappa: 'admission-observer-model',
  mediaProjectionsKappa: 'prism-media-projections',
  emissionPolicyKappa: 'emission-policy',
  flowControlKappa: 'flow-control-model'
});

/**
 * Compute per-profile and aggregate dependency-closure digests proving every
 * observation (including any reused observation) is bound to the exact
 * candidate artifact, validator integrity, catalog kappa, and kernel digest.
 */
export function buildStandardsDependencyClosure({ report, catalog, kernelSha256, sourceBlake3 }) {
  const profilesById = new Map(catalog.standards.map(s => [s.id, s]));
  const profileClosures = report.records
    .map(rec => {
      const cat = profilesById.get(rec.standardId);
      assert.ok(cat, 'Observed standard missing from catalog: ' + rec.standardId);
      const inputs = {
        standardId: rec.standardId,
        authority: cat.authority,
        artifactPath: rec.artifactPath,
        artifactKappa: rec.artifactKappa,
        validatorRef: rec.validatorRef,
        validatorVersion: rec.validatorVersion,
        validatorKind: rec.validatorKind,
        validatorIntegrity: rec.validatorIntegrity,
        catalogKappa: catalog.kappa,
        kernelSha256,
        sourceBlake3
      };
      return {
        standardId: rec.standardId,
        artifactPath: rec.artifactPath,
        closureDigest: b3(inputs)
      };
    })
    .sort((a, b) => a.standardId.localeCompare(b.standardId));

  const recordsDigest = 'blake3:' + Buffer.from(blake3(Buffer.from(JSON.stringify(report.records)))).toString('hex');
  return {
    type: 'prism.standards-dependency-closure.v1',
    catalogKappa: catalog.kappa,
    kernelSha256,
    sourceBlake3,
    recordsDigest,
    aggregateDigest: b3(profileClosures),
    profileClosures
  };
}

/**
 * Recompute and verify that a witness's dependencyClosure matches the exact
 * candidate inputs, proving any reused observation is bound to the exact
 * artifact kappa, authority, validator integrity, catalog kappa, kernel digest,
 * and source digest.
 */
export function verifyStandardsDependencyClosure({ witness, report, catalog, kernelSha256, sourceBlake3 }) {
  const actual = witness?.dependencyClosure;
  assert.ok(actual && typeof actual === 'object', 'Missing witness dependencyClosure');
  assert.equal(actual.type, 'prism.standards-dependency-closure.v1', 'Unexpected dependencyClosure type');
  const expected = buildStandardsDependencyClosure({ report, catalog, kernelSha256, sourceBlake3 });
  assert.equal(actual.catalogKappa, expected.catalogKappa, 'dependencyClosure catalogKappa mismatch');
  assert.equal(actual.kernelSha256, expected.kernelSha256, 'dependencyClosure kernelSha256 mismatch');
  assert.equal(actual.sourceBlake3, expected.sourceBlake3, 'dependencyClosure sourceBlake3 mismatch');
  assert.equal(actual.recordsDigest, expected.recordsDigest, 'dependencyClosure recordsDigest mismatch');
  assert.equal(actual.aggregateDigest, expected.aggregateDigest, 'dependencyClosure aggregateDigest mismatch');
  assert.deepEqual(actual.profileClosures, expected.profileClosures, 'dependencyClosure profileClosures mismatch');
  return expected;
}

/**
 * Generate a canonical, catalog-bound uor.standards-conformance-witness.v1
 * bound to the exact pre-attachment candidate bundle and dual-engine report.
 */
export function generateStandardsWitness({ bundle, report, binding }) {
  assert.ok(bundle?.assets && bundle?.manifest, 'Expected candidate bundle');
  assert.ok(report?.records?.length > 0, 'Expected non-empty independent standards report');
  assert.ok(binding?.reviewed?.reviewSubject, 'Expected identified candidate binding');

  const assets = bundle.assets;
  const manifest = bundle.manifest;
  const subject = binding.reviewed.reviewSubject;
  const catalog = JSON.parse(assets['/artifacts/standards-catalog.json'].bodyText);
  const policy = witnessPolicy(assets);
  const rows = standardsRows(report, catalog, policy).map(row => ({
    ...row,
    executionMode: row.validatorKind === 'w3c-wasm-portable-no-sign-ext'
      ? 'in-prism-positive-and-negative'
      : 'live-positive-and-negative'
  }));

  const modelKappas = {};
  for (const [key, name] of Object.entries(MODEL_KAPPA_KEYS)) {
    const model = JSON.parse(assets['/artifacts/' + name + '.json'].bodyText);
    assert.match(model.modelKappa, /^blake3:[0-9a-f]{64}$/, 'Invalid modelKappa for ' + name);
    modelKappas[key] = model.modelKappa;
  }

  const dependencyClosure = buildStandardsDependencyClosure({
    report,
    catalog,
    kernelSha256: subject.kernelSha256,
    sourceBlake3: subject.sourceBlake3
  });

  const witness = {
    type: 'uor.standards-conformance-witness.v1',
    specVersion: subject.version,
    admissionKernelVersion: manifest.admissionKernelVersion,
    kernelSha256: subject.kernelSha256,
    kernelBlake3: manifest.blake3,
    kernelBundleBlake3: subject.bundleBlake3,
    modelKappa: subject.modelKappa,
    catalogKappa: catalog.kappa,
    ...modelKappas,
    conformanceLevel: 'full',
    allPassed: true,
    failedChecks: 0,
    dualVmVerified: true,
    handRolledValidators: false,
    verifiedCount: rows.length,
    verifications: rows,
    dependencyClosure
  };

  // Self-verify immediately against the independent binding & report.
  checkStandardsCoverage(witness, catalog, policy);
  checkEvidenceModels(witness, assets);
  compareStandardsObservation(witness, catalog, binding, report, policy);

  const witnessText = JSON.stringify(witness);
  return {
    witness,
    witnessText,
    sha256: sha256(Buffer.from(witnessText)),
    blake3: b3(witnessText)
  };
}

/**
 * Verify that all required negative witness cases and dependency-closure
 * one-byte mutations fail closed.
 */
export function verifyStandardsWitnessNegativeCases({ bundle, witness, report, binding, historicalWitness = null }) {
  const assets = bundle.assets;
  const catalog = JSON.parse(assets['/artifacts/standards-catalog.json'].bodyText);
  const policy = witnessPolicy(assets);
  const subject = binding.reviewed.reviewSubject;

  const validateFull = (doc, override = {}) => {
    assert.equal(doc?.catalogKappa, catalog.kappa, 'catalogKappa does not match candidate catalog');
    assert.equal(doc?.kernelSha256, subject.kernelSha256, 'kernelSha256 mismatch');
    assert.equal(doc?.kernelBundleBlake3, subject.bundleBlake3, 'kernelBundleBlake3 mismatch');
    assert.equal(doc?.specVersion, subject.version, 'specVersion mismatch');
    checkEvidenceModels(doc, assets);
    compareStandardsObservation(doc, catalog, binding, report, policy);
    verifyStandardsDependencyClosure({
      witness: doc,
      report: override.report ?? report,
      catalog: override.catalog ?? catalog,
      kernelSha256: override.kernelSha256 ?? subject.kernelSha256,
      sourceBlake3: override.sourceBlake3 ?? subject.sourceBlake3
    });
  };

  const flipHexChar = str => {
    const last = str.slice(-1);
    return str.slice(0, -1) + (last === '0' ? '1' : '0');
  };

  const relabeledHistorical = () => {
    const base = historicalWitness ? structuredClone(historicalWitness) : structuredClone(witness);
    if (historicalWitness) {
      return {
        ...base,
        specVersion: subject.version,
        admissionKernelVersion: bundle.manifest.admissionKernelVersion,
        kernelSha256: subject.kernelSha256,
        kernelBlake3: bundle.manifest.blake3,
        kernelBundleBlake3: subject.bundleBlake3,
        modelKappa: subject.modelKappa,
        catalogKappa: catalog.kappa,
        dependencyClosure: structuredClone(witness.dependencyClosure)
      };
    }
    return { ...base, specVersion: '1.51.0', kernelSha256: 'e'.repeat(64) };
  };

  const cases = [
    ['pendingPlaceholder', () => ({ doc: JSON.parse(assets['/artifacts/standards-conformance-witness.json'].bodyText) })],
    ['relabeledHistoricalWitness', () => ({ doc: relabeledHistorical() })],
    ['staleCatalog', () => ({ doc: { ...structuredClone(witness), catalogKappa: 'blake3:' + 'c'.repeat(64) } })],
    ['wrongAuthorityField', () => {
      const c = structuredClone(witness);
      c.verifications[0].authority = 'WRONG-AUTHORITY';
      return { doc: c };
    }],
    ['oneByteValidatorIntegrity', () => {
      const c = structuredClone(witness);
      c.verifications[0].validatorIntegrity = flipHexChar(c.verifications[0].validatorIntegrity);
      return { doc: c };
    }],
    ['oneByteArtifactKappa', () => {
      const c = structuredClone(witness);
      c.verifications[0].artifactKappa = flipHexChar(c.verifications[0].artifactKappa);
      return { doc: c };
    }],
    ['oneByteModelKappa', () => {
      const c = structuredClone(witness);
      c.flowControlKappa = flipHexChar(c.flowControlKappa);
      return { doc: c };
    }],
    ['oneByteWitnessBytes', () => {
      const raw = JSON.stringify(witness);
      const mutated = raw.replace(witness.dependencyClosure.aggregateDigest, flipHexChar(witness.dependencyClosure.aggregateDigest));
      assert.notEqual(mutated, raw, 'Expected aggregateDigest mutation');
      return { doc: JSON.parse(mutated) };
    }],
    ['duplicateRowsSameLength', () => {
      const c = structuredClone(witness);
      c.verifications[1] = structuredClone(c.verifications[0]);
      return { doc: c };
    }],
    ['duplicateRowsAppended', () => {
      const c = structuredClone(witness);
      c.verifications.push(structuredClone(c.verifications[0]));
      c.verifiedCount = c.verifications.length;
      return { doc: c };
    }],
    ['incompleteCoverageMissingRow', () => {
      const c = structuredClone(witness);
      c.verifications.pop();
      c.verifiedCount = c.verifications.length;
      return { doc: c };
    }],
    ['incompleteCoverageZeroNegative', () => {
      const c = structuredClone(witness);
      c.verifications[0].negativeChecks = 0;
      return { doc: c };
    }],
    ['countExceedsMaximum', () => {
      const c = structuredClone(witness);
      c.verifications[0].passedChecks = (policy.maximumCount ?? 4095) + 1;
      return { doc: c };
    }],
    // Dependency-closure 1-byte input mutations (proves reused observations fail closed on any input drift)
    ['closureDriftArtifactKappa', () => {
      const r = structuredClone(report);
      r.records[0].artifactKappa = flipHexChar(r.records[0].artifactKappa);
      return { doc: witness, override: { report: r } };
    }],
    ['closureDriftAuthority', () => {
      const cat = structuredClone(catalog);
      cat.standards[0].authority = cat.standards[0].authority + 'X';
      return { doc: witness, override: { catalog: cat } };
    }],
    ['closureDriftCatalogKappa', () => {
      const cat = structuredClone(catalog);
      cat.kappa = flipHexChar(cat.kappa);
      return { doc: witness, override: { catalog: cat } };
    }],
    ['closureDriftKernelSha256', () => ({ doc: witness, override: { kernelSha256: flipHexChar(subject.kernelSha256) } })],
    ['closureDriftSourceBlake3', () => ({ doc: witness, override: { sourceBlake3: flipHexChar(subject.sourceBlake3) } })],
    ['closureDriftValidatorIntegrity', () => {
      const r = structuredClone(report);
      r.records[0].validatorIntegrity = flipHexChar(r.records[0].validatorIntegrity);
      return { doc: witness, override: { report: r } };
    }]
  ];

  const results = [];
  for (const [name, buildBad] of cases) {
    const { doc, override } = buildBad();
    let reason = null;
    try {
      validateFull(doc, override);
    } catch (err) {
      reason = String(err?.message || err).slice(0, 140);
    }
    assert.ok(reason !== null, 'Negative case must be rejected: ' + name);
    results.push({ name, rejected: true, reason });
  }
  return results;
}
