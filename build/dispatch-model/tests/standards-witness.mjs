// End-to-end verification suite for PR #32 (migration/standards-witness).
// Requires the fresh dual-engine 36-profile report generated for exact
// candidate handoff-files-child.json (197b975a...) at:
//   build/workspace-probes/<sha256>/standards-report.json
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { runInNewContext } from 'node:vm';
import { boot, loadHost } from './runtime.mjs';
import { assembleComponent } from '../verifier/component.mjs';
import { identify } from '../verifier/subject.mjs';
import { witnessPolicy } from '../verifier/evidence-binding.mjs';
import {
  generateStandardsWitness,
  verifyStandardsDependencyClosure,
  verifyStandardsWitnessNegativeCases
} from '../verifier/standards-witness.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

const raw = fs.readFileSync('build/handoff-files-child.json');
const bundleSha256 = sha256(raw);
assert.equal(bundleSha256, '197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const bundle = JSON.parse(raw);

const probeDir = 'build/workspace-probes/' + bundleSha256;
const reportPath = probeDir + '/standards-report.json';
assert.ok(fs.existsSync(reportPath), 'Missing fresh 36-profile standards report at ' + reportPath);
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));

// Scenario 1: Verify exact 36-profile dual-engine inventory & authority
const catalog = JSON.parse(bundle.assets['/artifacts/standards-catalog.json'].bodyText);
assert.equal(catalog.standards.length, 36);
assert.equal(report.bundleSha256, bundleSha256);
assert.equal(report.catalog, catalog.kappa);
assert.deepEqual(report.failedProfiles, []);
assert.deepEqual(report.unverified, []);
assert.equal(report.passedProfiles.length, 36);
assert.deepEqual(report.engines.map(e => e.engine), ['native', 'portable']);
assert.equal(report.engines[0].recordsDigest, report.engines[1].recordsDigest);
assert.equal(report.engines[0].positive, report.engines[1].positive);
assert.equal(report.engines[0].negative, report.engines[1].negative);

// Scenario 2: Generate catalog-bound uor.standards-conformance-witness.v1
//             with dependency-closure proof
const lib = JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText);
const src = JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const component = assembleComponent(lib.kernel, src, Buffer.from(bundle.wasmBase64, 'base64'));
const binding = { reviewed: identify(raw.toString('utf8'), component), reviewedBundleSha256: bundleSha256 };

const generated = generateStandardsWitness({ bundle, report, binding });
const { witness, witnessText } = generated;
assert.equal(witness.type, 'uor.standards-conformance-witness.v1');
assert.equal(witness.catalogKappa, catalog.kappa);
assert.equal(witness.kernelSha256, binding.reviewed.reviewSubject.kernelSha256);
assert.equal(witness.verifiedCount, 36);
assert.equal(witness.failedChecks, 0);
assert.equal(witness.dualVmVerified, true);
assert.equal(witness.handRolledValidators, false);
assert.equal(witness.dependencyClosure.profileClosures.length, 36);
assert.ok(witness.verifications.every(r => typeof r.authority === 'string' && r.authority.length > 0));
assert.ok(witness.verifications.every(r => r.passedChecks <= 4095 && r.negativeChecks <= 4095));

// Positive dependency-closure verification (reused observation bound to exact inputs)
const verifiedClosure = verifyStandardsDependencyClosure({
  witness,
  report,
  catalog,
  kernelSha256: binding.reviewed.reviewSubject.kernelSha256,
  sourceBlake3: binding.reviewed.reviewSubject.sourceBlake3
});
assert.equal(verifiedClosure.aggregateDigest, witness.dependencyClosure.aggregateDigest);

// Load archived historical 1.51.0 witness if present for relabeling test
const historicalPath = '../../work/live_artifacts__standards-conformance-witness.json';
const historicalWitness = fs.existsSync(historicalPath)
  ? JSON.parse(fs.readFileSync(historicalPath, 'utf8'))
  : null;

// Negative checks (all 19 cases covering pending, relabeled historical 1.51.0,
// stale catalog, wrong authority, one-byte changes, duplicates, incomplete
// coverage, count limit, and dependency-closure input drift)
const negativeResults = verifyStandardsWitnessNegativeCases({
  bundle,
  witness,
  report,
  binding,
  historicalWitness
});
assert.equal(negativeResults.length, 19);

// /manager-app.js coversStandards parity
const managerScript = bundle.assets['/manager-app.js'].bodyText;
const fnFrom = managerScript.indexOf('function coversStandards(');
const fnTo = managerScript.indexOf('async function checkedGraphOperations', fnFrom);
assert.ok(fnFrom >= 0 && fnTo > fnFrom, 'Expected coversStandards in /manager-app.js');
const coversStandards = runInNewContext('(' + managerScript.slice(fnFrom, fnTo).trim() + ')');
const policy = witnessPolicy(bundle.assets);
assert.equal(coversStandards(catalog.standards, witness.verifications, policy), true);
const flipLast = s => s.slice(0, -1) + (s.slice(-1) === '0' ? '1' : '0');
const badCoversCases = [
  ['duplicateRows', w => { w.verifications[1] = structuredClone(w.verifications[0]); }],
  ['incompleteCoverageMissingRow', w => { w.verifications.pop(); }],
  ['incompleteCoverageZeroNegative', w => { w.verifications[0].negativeChecks = 0; }],
  ['oneByteValidatorIntegrity', w => { w.verifications[0].validatorIntegrity = flipLast(w.verifications[0].validatorIntegrity); }]
];
for (const [label, mutate] of badCoversCases) {
  const c = structuredClone(witness);
  mutate(c);
  assert.equal(coversStandards(catalog.standards, c.verifications, policy), false, 'coversStandards must reject ' + label);
}

// Scenario 3: Replay attached witness + pending/bad cases through candidate's
//             own prism_verify_standards on BOTH Native and Portable engines
const host = await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded = await host.decodeKernelBundle(bundle, null, bundle.manifest.sha256, 0, new Set(), 'fixture');
const witnessPath = '/artifacts/standards-conformance-witness.json';
const replayResults = [];

const kernelBadCases = [
  ['relabeledKernel', { ...structuredClone(witness), kernelSha256: 'e'.repeat(64) }],
  ['staleCatalog', { ...structuredClone(witness), catalogKappa: 'blake3:' + 'c'.repeat(64) }],
  ['oneByteValidatorIntegrity', (() => {
    const c = structuredClone(witness);
    c.verifications[0].validatorIntegrity = flipLast(c.verifications[0].validatorIntegrity);
    return c;
  })()],
  ['duplicateRows', { ...structuredClone(witness), verifications: Array(36).fill(structuredClone(witness.verifications[0])) }],
  ['incompleteCoverageMissingRow', (() => {
    const c = structuredClone(witness);
    c.verifications.pop();
    c.verifiedCount = c.verifications.length;
    return c;
  })()],
  ['incompleteCoverageZeroNegative', (() => {
    const c = structuredClone(witness);
    c.verifications[0].negativeChecks = 0;
    return c;
  })()]
];

for (const portable of [false, true]) {
  const assets = new Map(decoded.assets);
  const call = await boot(host, decoded.wasmBytes, assets, portable);

  // Baseline pending placeholder produces BOTH Rank 25 findings
  const before = (await call({}, 'prism_verify_standards')).structuredContent;
  assert.equal(before.allPassed, false);
  const beforeRank25 = before.contradictions.filter(c => c.code === 'UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN');
  assert.equal(beforeRank25.length, 2, 'Expected both Rank 25 findings on pending placeholder');

  // Attach generated catalog-bound witness -> BOTH Rank 25 findings cleared!
  assets.set(witnessPath, { ...decoded.assets.get(witnessPath), bodyText: witnessText, body: Buffer.from(witnessText) });
  const after = (await call({}, 'prism_verify_standards')).structuredContent;
  const afterRank25 = after.contradictions.filter(c => c.code === 'UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN');
  assert.deepEqual(afterRank25, [], 'Both Rank 25 standards findings must clear on generated witness');
  assert.equal(after.catalogCount, 36);
  // Only PR #8 runtime completeness & graphical authoring contradictions remain,
  // so overall prism_verify_standards stays fail-closed (allPassed: false, verifiedCount: 0).
  assert.equal(after.allPassed, false);
  assert.equal(after.conformanceLevel, 'unverified');
  assert.equal(after.verifiedCount, 0);
  assert.equal(after.negativeChecksTotal, 0);
  assert.deepEqual(
    after.contradictions.map(c => c.code),
    ['HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN', 'NON_GRAPHICAL_AUTHORING_FORBIDDEN']
  );

  // GraphQL parity
  const gql = (await call({ query: 'query { verifyPrismStandards }', variables: {} }, 'execute_graphql')).structuredContent;
  assert.deepEqual(gql.data.verifyPrismStandards, after);

  // Kernel rejects all bad witness classes with standards/capability contradictions
  const kernelRejectionCodes = {};
  for (const [label, badDoc] of kernelBadCases) {
    const badText = JSON.stringify(badDoc);
    assets.set(witnessPath, { ...decoded.assets.get(witnessPath), bodyText: badText, body: Buffer.from(badText) });
    const rejected = (await call({}, 'prism_verify_standards')).structuredContent;
    assert.equal(rejected.verifiedCount, 0, label + ' must not verify');
    const standardsErrors = rejected.contradictions.filter(c =>
      c.code === 'UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN' ||
      c.code === 'UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN'
    );
    assert.ok(standardsErrors.length > 0, label + ' must emit standards/capability contradiction');
    kernelRejectionCodes[label] = [...new Set(standardsErrors.map(c => c.code))];
  }

  replayResults.push({
    engine: portable ? 'portable' : 'native',
    beforeContradictions: before.contradictions.map(c => c.code),
    beforeRank25Count: beforeRank25.length,
    afterRank25Count: afterRank25.length,
    catalogCount: after.catalogCount,
    overallAllPassed: after.allPassed,
    overallVerifiedCount: after.verifiedCount,
    overallNegativeChecksTotal: after.negativeChecksTotal,
    remainingContradictions: after.contradictions.map(c => c.code),
    graphqlParity: true,
    kernelRejectionCodes
  });
}

console.log(JSON.stringify({
  bundleSha256,
  kernelSha256: binding.reviewed.reviewSubject.kernelSha256,
  sourceBlake3: binding.reviewed.reviewSubject.sourceBlake3,
  bundleBlake3: binding.reviewed.reviewSubject.bundleBlake3,
  catalogKappa: catalog.kappa,
  witnessSha256: generated.sha256,
  witnessBlake3: generated.blake3,
  dependencyClosureDigest: witness.dependencyClosure.aggregateDigest,
  recordsDigest: witness.dependencyClosure.recordsDigest,
  historicalWitnessLoaded: Boolean(historicalWitness),
  profiles: report.passedProfiles.length,
  engines: report.engines.map(e => ({ engine: e.engine, positive: e.positive, negative: e.negative, recordsDigest: e.recordsDigest })),
  negativeCasesRejected: negativeResults.length,
  negativeResults,
  coversStandardsRejected: badCoversCases.map(([l]) => l),
  replayResults,
  records: report.records.map(r => ({
    standardId: r.standardId,
    authority: catalog.standards.find(s => s.id === r.standardId)?.authority,
    validatorRef: r.validatorRef,
    validatorVersion: r.validatorVersion,
    validatorIntegrity: r.validatorIntegrity,
    passedChecks: r.tests.filter(t => t.expected === true).length,
    negativeChecks: r.tests.filter(t => t.expected === false).length,
    status: r.status
  }))
}, null, 2));
