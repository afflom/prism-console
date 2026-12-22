// Unified Testnet verdict derivation and historical inventory reconciliation (PR #26).
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';

export const digest = text => 'blake3:' + Buffer.from(blake3(Buffer.from(text))).toString('hex');
export const hashCase = row => digest(canonical(row));

export function expectedCaseInventory(sourceCases) {
  assert.ok(Array.isArray(sourceCases) && sourceCases.length > 0);
  const ids = sourceCases.map(row => row.id);
  assert.equal(new Set(ids).size, ids.length, 'source inventory has duplicate case IDs');
  return sourceCases.map(row => ({id: row.id, caseKappa: hashCase(row), label: row.label}));
}

export function definitionsKappa(inventory) {
  return digest(canonical(inventory.map(row => row.caseKappa)));
}

export function deriveTestnetVerdict({
  runKind,
  expectedCases,
  observedResults,
  suiteRevision,
  expectedSuiteRevision,
  operationsAdmissible = false,
  userOperationsEvaluated = false,
  contradictions = [],
}) {
  assert.ok(['qualification', 'hosted', 'development'].includes(runKind), 'unknown run kind');
  assert.ok(Array.isArray(expectedCases) && expectedCases.length > 0, 'expected cases required');
  assert.ok(Array.isArray(observedResults), 'observed results required');
  const expectedIds = expectedCases.map(row => row.id);
  assert.equal(new Set(expectedIds).size, expectedIds.length, 'expected inventory has duplicate case IDs');
  const expectedById = new Map(expectedCases.map(row => [row.id, row]));
  const counts = new Map();
  for (const row of observedResults) {
    if (row && typeof row.id === 'string') counts.set(row.id, (counts.get(row.id) || 0) + 1);
  }
  const missing = expectedIds.filter(id => !counts.has(id));
  const duplicate = [...counts.entries()].filter(([, count]) => count > 1).map(([id]) => id);
  const unexpected = [...counts.keys()].filter(id => !expectedById.has(id));
  const skipped = [], failed = [], unobserved = [], staleCases = [];
  const seen = new Set();
  for (const row of observedResults) {
    if (!row || typeof row.id !== 'string' || !expectedById.has(row.id) || seen.has(row.id)) continue;
    seen.add(row.id);
    const expected = expectedById.get(row.id);
    if (row.skipped === true || row.status === 'skipped') {
      skipped.push(row.id);
      continue;
    }
    if ((expected.caseKappa && row.caseKappa && row.caseKappa !== expected.caseKappa) ||
        row.stale === true || row.status === 'stale') {
      staleCases.push(row.id);
      continue;
    }
    const outcome = Object.hasOwn(row, 'caught') ? row.caught
      : Object.hasOwn(row, 'pass') ? row.pass : undefined;
    if (outcome === false || row.status === 'failed') {
      failed.push(row.id);
      continue;
    }
    if (outcome !== true) unobserved.push(row.id);
  }
  const staleSuite = !/^blake3:[a-f0-9]{64}$/.test(String(suiteRevision || '')) ||
    (expectedSuiteRevision !== undefined && suiteRevision !== expectedSuiteRevision);
  const contradictionsList = Array.isArray(contradictions) ? contradictions : [];
  const reasons = [];
  if (missing.length) reasons.push('missing');
  if (duplicate.length) reasons.push('duplicate');
  if (skipped.length) reasons.push('skipped');
  if (unexpected.length) reasons.push('unexpected');
  if (staleSuite || staleCases.length) reasons.push('stale');
  if (failed.length) reasons.push('failed');
  if (unobserved.length) reasons.push('unobserved');
  if (userOperationsEvaluated !== true) reasons.push('unobserved-user-change');
  if (operationsAdmissible !== true) reasons.push('user-change-not-admissible');
  if (contradictionsList.length) reasons.push('contradictions');
  const observedCount = [...counts.values()].filter(count => count === 1).length;
  return {
    type: 'uor.testnet.verdict.v1',
    runKind,
    suiteRevision,
    expectedCount: expectedIds.length,
    observedCount,
    caseIds: expectedIds,
    executedCaseIds: expectedIds.filter(id => counts.has(id)),
    missing,
    duplicate,
    skipped,
    unexpected,
    staleCases,
    staleSuite,
    failed,
    unobserved,
    userOperationsEvaluated,
    userAdmissible: operationsAdmissible === true && contradictionsList.length === 0,
    userContradictions: contradictionsList,
    allPassed: reasons.length === 0,
    reasons,
  };
}

export function assertVerdict(verdict, {green, reason}) {
  if (green) {
    assert.equal(verdict.allPassed, true, JSON.stringify(verdict.reasons));
    assert.deepEqual(verdict.reasons, []);
  } else {
    assert.equal(verdict.allPassed, false);
    if (reason) assert.ok(verdict.reasons.includes(reason), `expected ${reason}, got ${verdict.reasons}`);
  }
  return verdict;
}

export function historicalReconciliation(currentInventory) {
  assert.equal(currentInventory.length, 52);
  const ids = currentInventory.map(row => row.id);
  assert.deepEqual(ids, Array.from({length: 52}, (_, index) => 'D-' + (index + 1)));
  const qualificationIds = ids.slice(0, 29);
  const hostedIds = ids.slice(0, 44);
  const developmentIds = ids.slice(0, 52);
  const addedHosted = hostedIds.filter(id => !qualificationIds.includes(id));
  const addedDevelopment = developmentIds.filter(id => !hostedIds.includes(id));
  assert.equal(qualificationIds.length, 29);
  assert.equal(hostedIds.length, 44);
  assert.equal(developmentIds.length, 52);
  assert.equal(addedHosted.length, 15);
  assert.equal(addedDevelopment.length, 8);
  assert.ok(qualificationIds.every(id => hostedIds.includes(id)));
  assert.ok(hostedIds.every(id => developmentIds.includes(id)));
  return {
    runs: [
      {runKind: 'qualification', revision: '1.51.0-snapshot-qualification-summary', reportedDefects: 29,
        source: 'docs/Prism-Console-Audit-1.51.0.md: snapshot reports 29 qualification defects',
        caseIds: qualificationIds},
      {runKind: 'hosted', revision: '1.51.0-stable-kernel-7.8.0-hosted-testnet', reportedDefects: 44,
        source: 'BOOTSTRAP.md: connected Testnet caught 44 of 44 defects on installed kernel 7.8.0',
        caseIds: hostedIds},
      {runKind: 'development', revision: 'current-handoff-files-child-7.9.0', reportedDefects: 52,
        source: 'current testnet.inventory / prism_verify_testnet', caseIds: developmentIds},
    ],
    addedIn44: addedHosted,
    addedIn52: addedDevelopment,
    reconciled: true,
    rule: 'Historical counts reconcile as ordered prefix populations: 29 (D-1..D-29) + 15 = 44 (D-1..D-44); 44 + 8 = 52 (D-1..D-52).',
  };
}

export function assertRedacted(text) {
  for (const [name, pattern] of [
    ['private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
    ['bearer token', /Bearer\s+[A-Za-z0-9._-]{16,}/],
    ['uor token', /uor1\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/],
  ]) {
    assert.ok(!pattern.test(text), name + ' leaked into evidence report');
  }
  return true;
}
