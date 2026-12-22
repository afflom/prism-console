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
  contradictions,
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
    if ((!expected.caseKappa || row.caseKappa !== expected.caseKappa) ||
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
    if (outcome !== true || row.observed === false || row.status === 'unobserved') unobserved.push(row.id);
  }
  const staleSuite = !/^blake3:[a-f0-9]{64}$/.test(String(suiteRevision || '')) ||
    suiteRevision !== expectedSuiteRevision;
  const contradictionsList = Array.isArray(contradictions) ? contradictions : [];
  const reasons = [];
  if (observedResults.length !== expectedIds.length ||
      expectedIds.some((id,i)=>observedResults[i]?.id !== id)) reasons.push('inventory-order');
  if (missing.length) reasons.push('missing');
  if (duplicate.length) reasons.push('duplicate');
  if (skipped.length) reasons.push('skipped');
  if (unexpected.length) reasons.push('unexpected');
  if (staleSuite || staleCases.length) reasons.push('stale');
  if (failed.length) reasons.push('failed');
  if (unobserved.length) reasons.push('unobserved');
  if (userOperationsEvaluated !== true) reasons.push('unobserved-user-change');
  if (operationsAdmissible !== true) reasons.push('user-change-not-admissible');
  if (!Array.isArray(contradictions) || contradictionsList.length) reasons.push('contradictions');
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
  return {
    historicalCounts: [
      {runKind: 'qualification', reportedDefects: 29, suiteRevision: null, caseIds: null,
        source: 'docs/Prism-Console-Audit-1.51.0.md: archived snapshot summary reported 29 qualification defects'},
      {runKind: 'hosted', reportedDefects: 44, suiteRevision: null, caseIds: null,
        source: 'BOOTSTRAP.md: archived hosted 7.8.0 Testnet summary reported 44 of 44 defects; public endpoint observation also reports 44 without per-case results'},
    ],
    currentFixtureSuite: {
      runKind: 'development',
      reportedDefects: 52,
      caseIdsPublished: true,
      caseIds: ids,
      definitionsKappa: definitionsKappa(currentInventory),
    },
    arithmetic: {
      from29to44: {delta: 15, addedCaseIds: null},
      from44to52: {delta: 8, addedCaseIds: null},
    },
    reconciledPopulationCounts: true,
    historicalCaseIdMapping: 'unavailable in archived and public summary observations; no historical case IDs are inferred',
    publicObservationSeparate: true,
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
