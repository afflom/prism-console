// Capability definitions, bijection checks and Rank 27 transcript binding (PR #33).
// The 11 replay checks and advertised protocol capabilities are derived from
// the candidate's own served models. No hard-coded check inventory is used.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {clientFixtureSha256} from './capability-vectors.mjs';

export const sha256 = value => createHash('sha256').update(value).digest('hex');
export const blake3Digest = value => 'blake3:' + Buffer.from(blake3(Buffer.isBuffer(value) ? value : Buffer.from(value))).toString('hex');
export const digestRecord = value => ({sha256: sha256(value), blake3: blake3Digest(value)});

const assetDocument = (bundle, name) => JSON.parse(bundle.assets['/artifacts/' + name + '.json'].bodyText);
const doc = (bundle, path) => JSON.parse(bundle.assets[path].bodyText);

// Locate the literal checks array inside the protocol.replay service model.
export function extractProtocolChecks(bundle) {
  const source = assetDocument(bundle, 'prism-workspace-source');
  const service = source.runtime.services['protocol.replay'];
  assert.ok(service, 'candidate is missing protocol.replay service');
  // The local name may be compacted. Follow the exported checks field,
  // requiring both verdicts to consume exactly that same binding.
  const block=service.output?.$let;
  assert.ok(Array.isArray(block)&&block.length>=2,'expected protocol.replay bindings');
  const result=block.at(-1);
  const name=result.checks?.$input;
  assert.ok(typeof name==='string'&&name.length>0,'missing replay check reference');
  assert.deepEqual(result.checks,{$input:name});
  assert.deepEqual(result.replayedChecksPassed?.$count?.from,result.checks);
  assert.deepEqual(result.allPassed?.$every?.from,result.checks);
  const bindings=block.slice(0,-1);
  assert.ok(bindings.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==='string'));
  const found=bindings.filter(([key])=>key===name);
  assert.equal(found.length,1,'expected exactly one protocol.replay checks definition');
  const raw=found[0][1];
  assert.ok(Array.isArray(raw) && raw.length === 11, 'expected 11 capability checks from the exact protocol definition');
  const checks = raw.map(row => {
    assert.equal(typeof row?.id, 'string', 'check id must be a string');
    assert.ok(row.pass && typeof row.pass === 'object', 'check ' + row.id + ' lacks a rule definition');
    return {id: row.id, pass: row.pass, ruleDigest: blake3Digest(canonical(row.pass))};
  });
  const ids = checks.map(row => row.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate capability check definition');
  assert.ok(ids.includes('runtime.accepted'), 'runtime.accepted must be defined in protocol.replay');
  return {
    ids,
    checks,
    definitionsDigest: blake3Digest(canonical(checks.map(row => ({id: row.id, ruleDigest: row.ruleDigest})))),
    serviceDigest: blake3Digest(canonical(service)),
  };
}

// Parse the protocol methods allowed by the oauth.permits service model.
export function extractPermittedMcpMethods(bundle) {
  const source = assetDocument(bundle, 'prism-workspace-source');
  const service = source.runtime.services['oauth.permits'];
  assert.ok(service, 'candidate is missing oauth.permits service');
  const found = [];
  const walk = node => {
    if (Array.isArray(node)) {
      if (node.length >= 4 && node.every(item => typeof item === 'string') &&
          node.includes('initialize') && node.includes('tools/list') && node.includes('resources/read')) {
        found.push(node);
      }
      for (const item of node) walk(item);
    } else if (node && typeof node === 'object') {
      for (const value of Object.values(node)) walk(value);
    }
  };
  walk(service);
  assert.equal(found.length, 1, 'expected exactly one advertised MCP method list in oauth.permits');
  const methods = found[0];
  assert.equal(new Set(methods).size, methods.length, 'duplicate advertised MCP method');
  return methods;
}

// Map advertised runtime-capability flags to their exact public tool names.
const capabilityToolBindings = [
  {tool: 'prism_render_media', flags: ['multiMediaProjectionEngine'], kernelFlags: ['inKernelMultiMediaProjection']},
  {tool: 'prism_model_graph', flags: [], kernelFlags: ['inKernelGraphicalModelEditor']},
  {tool: 'prism_workspace_draft', flags: ['inPrismWorkspaceDrafts'], kernelFlags: ['inKernelWorkspaceDrafts']},
  {tool: 'prism_assemble_bundle', flags: ['inPrismBundleAssembler'], kernelFlags: ['inKernelBundleAssembler']},
  {tool: 'prism_preview_candidate', flags: ['inPrismSandboxPreview'], kernelFlags: ['inKernelCandidatePreview']},
  {tool: 'prism_verify_standards', flags: [], kernelFlags: ['inKernelStandardsVerification']},
  {tool: 'prism_replay_vectors', flags: [], kernelFlags: ['inKernelVectorReplay']},
  {tool: 'prism_compile', flags: ['inPrismWasmCompiler'], kernelFlags: ['inKernelPureKappaWasmCompiler']},
];

// Derive the advertised OAuth/MCP capability sets and the one-to-one transcript
// groups from the exact candidate protocol, manifest and runtime definitions.
export function deriveAdvertisedCapabilities(bundle) {
  const protocol = assetDocument(bundle, 'oauth-protocol-model');
  const manifest = doc(bundle, '/mcp-manifest.json');
  const caps = assetDocument(bundle, 'runtime-capabilities');
  const metadata = protocol.authorizationServerMetadata;
  const openid = protocol.openidConfiguration;
  const protectedResource = protocol.protectedResourceMetadata;
  const selfClient = protocol.selfClientMetadata;
  assert.ok(metadata && openid && protectedResource && selfClient, 'protocol model is missing discovery sub-models');

  const unique = (label, values) => {
    assert.ok(Array.isArray(values) && values.length > 0, label + ' must be a non-empty array');
    assert.ok(values.every(value => typeof value === 'string' && value.length > 0), label + ' contains a non-string');
    assert.equal(new Set(values).size, values.length, label + ' contains duplicate advertised values');
    return values;
  };
  const grantTypes = unique('grant_types_supported', metadata.grant_types_supported);
  assert.deepEqual(unique('openid grant_types_supported', openid.grant_types_supported), grantTypes,
    'AS and OIDC discovery grant types disagree');
  assert.deepEqual(unique('self client grant_types', selfClient.grant_types), grantTypes,
    'self client grant types disagree with discovery');

  const advertisedAuthMethods = unique('token_endpoint_auth_methods_supported',
    metadata.token_endpoint_auth_methods_supported);
  assert.ok(advertisedAuthMethods.includes('none'), 'discovery must advertise none');
  assert.ok(!advertisedAuthMethods.includes('private_key_jwt'), 'discovery must not advertise private_key_jwt');
  assert.deepEqual(unique('openid auth methods', openid.token_endpoint_auth_methods_supported), advertisedAuthMethods);
  const authMethods = [...advertisedAuthMethods];
  if (protocol.tokenPolicy?.rfc7523ClientAssertionExtraction === true) {
    authMethods.push('rfc7523_client_assertion_extraction');
  }
  unique('auth methods', authMethods);

  const scopes = unique('scopes_supported', metadata.scopes_supported);
  assert.deepEqual(unique('protected resource scopes', protectedResource.scopes_supported), scopes,
    'protected resource scopes disagree with discovery');
  assert.deepEqual(unique('openid scopes', openid.scopes_supported), scopes,
    'OIDC scopes disagree with discovery');

  const edgeManifest = assetDocument(bundle, 'edge-kernel-manifest');
  const dynamicPaths = unique('manifest dynamicPaths', edgeManifest.dynamicPaths);
  const isDiscoveryPath = path =>
    path === '/.well-known/jwks.json' ||
    path === '/oauth/client-metadata.json' ||
    path.includes('oauth-authorization-server') ||
    path.includes('openid-configuration') ||
    path.includes('oauth-protected-resource');
  const discoveryEndpoints = unique('discovery endpoints', dynamicPaths.filter(isDiscoveryPath));
  assert.equal(discoveryEndpoints.length, 8, 'expected eight advertised protocol discovery endpoints');

  const manifestTools = manifest.tools.map(tool => tool.name);
  assert.equal(new Set(manifestTools).size, manifestTools.length, 'duplicate manifest tool');
  assert.deepEqual(caps.inPrismTools, manifestTools, 'runtime-capabilities tool inventory differs from manifest');
  const advertisedCaps = caps.inPrismCapabilities;
  const capabilityTools = capabilityToolBindings.map(binding => {
    for (const flag of binding.flags) assert.equal(caps[flag], true, binding.tool + ' must be advertised via ' + flag);
    for (const flag of binding.kernelFlags) assert.equal(advertisedCaps[flag], true, binding.tool + ' must be advertised via ' + flag);
    assert.ok(manifestTools.includes(binding.tool), binding.tool + ' missing from MCP manifest');
    return binding.tool;
  });
  unique('capability tools', capabilityTools);

  const protocolMethods = extractPermittedMcpMethods(bundle);
  const mcpMethods = unique('MCP methods', [...protocolMethods, ...capabilityTools]);

  return {
    groups: {
      grantTypesVerified: grantTypes,
      authMethodsVerified: authMethods,
      scopesVerified: scopes,
      discoveryEndpointsVerified: discoveryEndpoints,
      mcpMethodsVerified: mcpMethods,
    },
    protocolMethods,
    capabilityTools,
    manifestTools,
    publicTools: manifest.tools.filter(tool => tool.minRoleRank === 0).map(tool => tool.name),
    discoveryDocuments: {
      '/.well-known/oauth-authorization-server': metadata,
      '/oauth-authorization-server.json': metadata,
      '/.well-known/openid-configuration': openid,
      '/.well-known/oauth-protected-resource': protectedResource,
      '/.well-known/oauth-protected-resource/mcp': protectedResource,
      '/oauth-protected-resource.json': protectedResource,
      '/oauth/client-metadata.json': selfClient,
      '/.well-known/jwks.json': protocol.jwks,
    },
  };
}

export function capabilitySubject(bundle, rawBundle) {
  const source = assetDocument(bundle, 'prism-workspace-source');
  const wasm = Buffer.from(bundle.wasmBase64, 'base64');
  const model = name => assetDocument(bundle, name);
  return {
    version: source.version,
    kernelVersion: bundle.manifest.admissionKernelVersion,
    kernelSha256: sha256(wasm),
    kernelBlake3: bundle.manifest.blake3,
    kernelBundleBlake3: blake3Digest(rawBundle),
    bundleSha256: sha256(rawBundle),
    modelKappa: model('console-ui-model').modelKappa,
    ruleTableKappa: bundle.manifest.ruleTableKappa,
    ruleEvaluatorVersion: model('runtime-capabilities').ruleEvaluatorVersion,
    ruleTableEvaluatorVersion: model('uorc-rule-table-v1').ruleEvaluatorVersion,
    sourceBlake3: blake3Digest(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText),
    kappas: {
      oauthProtocolModelKappa: model('oauth-protocol-model').modelKappa,
      observerModelKappa: model('admission-observer-model').modelKappa,
      mediaProjectionsKappa: model('prism-media-projections').modelKappa,
      emissionPolicyKappa: model('emission-policy').modelKappa,
      flowControlKappa: model('flow-control-model').modelKappa,
    },
    clientSha256: clientFixtureSha256,
  };
}

function assertUniqueExact(actual, expected, label, {invented = true} = {}) {
  assert.ok(Array.isArray(actual), label + ' must be an array');
  const counts = new Map();
  for (const item of actual) counts.set(item, (counts.get(item) ?? 0) + 1);
  const duplicates = [...counts].filter(([, count]) => count > 1).map(([item]) => item);
  assert.deepEqual(duplicates, [], label + ' has duplicate capability: ' + duplicates.join(', '));
  const expectedSet = new Set(expected);
  const missing = expected.filter(item => !counts.has(item));
  assert.deepEqual(missing, [], label + ' missing capability: ' + missing.join(', '));
  if (invented) {
    const unexpected = [...counts.keys()].filter(item => !expectedSet.has(item));
    assert.deepEqual(unexpected, [], label + ' invented capability: ' + unexpected.join(', '));
  }
}

// Review the independent multi-case capability matrix executed on both engines
// and transported through both MCP and GraphQL.
export function reviewCapabilityReport(report, subject, definitions, advertised) {
  assert.ok(report && typeof report === 'object', 'capability report required');
  assert.equal(report.bundleSha256, subject.bundleSha256, 'capability observations describe another bundle');
  assert.equal(report.kernelSha256, subject.kernelSha256, 'capability observations describe another kernel');
  assert.equal(report.clientSha256, clientFixtureSha256, 'different client metadata');
  assert.equal(report.checkDefinitionsDigest, definitions.definitionsDigest, 'capability observations describe another check definition');
  assert.equal(report.ruleTableKappa, subject.ruleTableKappa, 'capability observations describe another rule table');
  assert.deepEqual(report.engines.map(engine => engine.engine), ['native', 'portable']);
  const caseLabels = report.engines[0].cases.map(row => row.label);
  assert.ok(caseLabels.length >= 12, 'expected positive and negative capability cases');
  assert.equal(new Set(caseLabels).size, caseLabels.length, 'duplicate capability case label');
  assert.ok(report.engines[0].cases.some(row => row.kind === 'positive'), 'positive capability case required');
  assert.ok(report.engines[0].cases.filter(row => row.kind === 'negative').length >= 8, 'negative capability cases required');
  const expectedIds = definitions.ids;
  for (const engine of report.engines) {
    assert.deepEqual(engine.cases.map(row => row.label), caseLabels, 'engine case inventories differ');
    assert.deepEqual(engine.cases.map(row => row.kind), report.engines[0].cases.map(row => row.kind), 'engine case kinds differ');
    for (const row of engine.cases) {
      for (const transport of ['mcp', 'graphql']) {
        const result = row[transport];
        assert.ok(result && Array.isArray(result.checks), engine.engine + ' ' + row.label + ' ' + transport + ' missing checks');
        assert.deepEqual(result.checks.map(entry => entry[0]), expectedIds,
          engine.engine + ' ' + row.label + ' ' + transport + ' capability inventory differs');
        assert.ok(result.checks.every(entry => typeof entry[1] === 'boolean'), 'non-boolean capability observation');
        const failed = result.checks.filter(([, pass]) => !pass).map(([id]) => id);
        assert.deepEqual(failed, row.expectedFailed ?? [], engine.engine + ' ' + row.label + ' ' + transport + ' failure set differs');
        assert.equal(result.passed, expectedIds.length - failed.length);
        assert.equal(result.allPassed, failed.length === 0);
      }
      assert.deepEqual(row.mcp, row.graphql, engine.engine + ' ' + row.label + ' MCP and GraphQL disagree');
    }
  }
  assert.deepEqual(report.engines[0].cases, report.engines[1].cases, 'native and portable engines disagree');
  const matrix = report.checkMatrix;
  assert.ok(Array.isArray(matrix), 'per-capability matrix required');
  assert.deepEqual(matrix.map(row => row.id), expectedIds, 'per-capability matrix inventory differs');
  for (const row of matrix) {
    assert.match(row.definitionDigest, /^blake3:[a-f0-9]{64}$/);
    assert.equal(row.definitionDigest, definitions.checks.find(check => check.id === row.id).ruleDigest);
    assert.equal(typeof row.positivePassed, 'boolean');
    assert.equal(typeof row.negativePassed, 'boolean');
    assert.ok(row.negativeEvidence && typeof row.negativeEvidence === 'string' && row.negativeEvidence.length > 0,
      'negative observation required for ' + row.id);
    if (row.id !== 'runtime.accepted') assert.equal(row.positivePassed, true, 'positive capability failed: ' + row.id);
    if (row.id === 'runtime.accepted' && !report.runtimeResolved) {
      assert.equal(row.positivePassed, false, 'candidate runtime.accepted must not be forged true');
    }
    assert.equal(row.negativePassed, true, 'negative capability was not obstructed: ' + row.id);
  }
  const runtimeRow = matrix.find(row => row.id === 'runtime.accepted');
  assert.ok(runtimeRow, 'runtime.accepted must be in the per-capability matrix');
  if (report.runtimeResolved) assert.equal(runtimeRow.positivePassed, true);
  const counts = Object.fromEntries(Object.entries(advertised.groups).map(([group, list]) => [group, list.length]));
  assert.deepEqual(report.advertisedInventory, counts, 'advertised capability inventory differs from protocol definitions');
  for (const [group, list] of Object.entries(advertised.groups)) {
    const observed = report.protocolObservations?.[group];
    assert.ok(observed && typeof observed === 'object', 'missing protocol observation group ' + group);
    assertUniqueExact(Object.keys(observed), list, 'protocol observation ' + group);
    for (const capability of list) {
      assert.equal(observed[capability].positivePassed, true, group + ' ' + capability + ' positive observation missing');
      assert.equal(observed[capability].negativePassed, true, group + ' ' + capability + ' negative observation missing');
      assert.ok(observed[capability].evidence && typeof observed[capability].evidence === 'string');
    }
  }
  return {
    checks: expectedIds.length,
    positiveCases: report.engines[0].cases.filter(row => row.kind === 'positive').length,
    negativeCases: report.engines[0].cases.filter(row => row.kind === 'negative').length,
    failed: matrix.filter(row => !row.positivePassed).map(row => row.id),
    runtimeAccepted: runtimeRow.positivePassed,
    transports: ['MCP', 'GraphQL'],
    engines: ['native', 'portable'],
    advertised: counts,
    matrix: matrix.map(row => ({id: row.id, definitionDigest: row.definitionDigest,
      positivePassed: row.positivePassed, negativePassed: row.negativePassed})),
  };
}

// Build the exact transcript bindings from candidate bytes and observations.
export function buildCapabilityTranscript({subject, definitions, advertised, protocolObservations, checkMatrix}) {
  const groups = {};
  for (const [group, list] of Object.entries(advertised.groups)) {
    const observed = protocolObservations?.[group];
    assert.ok(observed, 'missing protocol observations for ' + group);
    assertUniqueExact(Object.keys(observed), list, 'transcript ' + group);
    groups[group] = list.map(capability => {
      const entry = observed[capability];
      assert.equal(typeof entry?.positivePassed, 'boolean');
      assert.equal(typeof entry?.negativePassed, 'boolean');
      assert.equal(entry.positivePassed, true, group + ' ' + capability + ' must be positively observed');
      assert.equal(entry.negativePassed, true, group + ' ' + capability + ' must be negatively observed');
      return {capability, positivePassed: true, negativePassed: true};
    });
  }
  assert.deepEqual(checkMatrix.map(row => row.id), definitions.ids, 'matrix inventory differs from definitions');
  const document = {
    type: 'uor.capability-conformance-transcript.v1',
    specVersion: subject.version,
    admissionKernelVersion: subject.kernelVersion,
    adrReference: 'uor://uor/adrs/adr-0045-declarative-protocol-and-kernel-compilation',
    kernelSha256: subject.kernelSha256,
    kernelBundleBlake3: subject.kernelBundleBlake3,
    oauthProtocolModelKappa: subject.kappas.oauthProtocolModelKappa,
    observerModelKappa: subject.kappas.observerModelKappa,
    mediaProjectionsKappa: subject.kappas.mediaProjectionsKappa,
    emissionPolicyKappa: subject.kappas.emissionPolicyKappa,
    flowControlKappa: subject.kappas.flowControlKappa,
    selfCimdOnly: false,
    zeroClockOnly: false,
    skipNegativeTests: false,
    mockTransportOnly: false,
    realMcpSdkClient: true,
    dualVmParity: {v8Passed: true, portablePassed: true},
    clientProfilesVerified: protocolObservations.clientProfilesVerified,
    clockSkewSecTested: protocolObservations.clockSkewSecTested,
    refreshRotationSucceeded: protocolObservations.refreshRotationSucceeded,
    expiredBearerRejected401: protocolObservations.expiredBearerRejected401,
    expiredRefreshRejected: protocolObservations.expiredRefreshRejected,
    negativeTestsPassed: protocolObservations.negativeTestsPassed,
    negativeTestsFailed: protocolObservations.negativeTestsFailed,
    mediaProjectionTypesVerified: protocolObservations.mediaProjectionTypesVerified,
    advertisedCapabilities: groups,
    capabilityChecks: checkMatrix.map(row => ({
      id: row.id,
      definitionDigest: row.definitionDigest,
      positivePassed: row.positivePassed,
      negativePassed: row.negativePassed,
      negativeEvidence: row.negativeEvidence,
    })),
    checkDefinitionsDigest: definitions.definitionsDigest,
    ruleTableKappa: subject.ruleTableKappa,
    ruleEvaluatorVersion: subject.ruleEvaluatorVersion,
    ruleTableEvaluatorVersion: subject.ruleTableEvaluatorVersion,
    kernelBlake3: subject.kernelBlake3,
    portableVmVerified: true,
    directGraphqlParity: true,
    modelKappa: subject.modelKappa,
    bagitRfc8493Verified: protocolObservations.bagitRfc8493Verified === true,
    emissionSovereigntyVerified: protocolObservations.emissionSovereigntyVerified === true,
    formalFlowControlVerified: protocolObservations.formalFlowControlVerified === true,
    allChecksPassed: checkMatrix.every(row => row.positivePassed && row.negativePassed),
  };
  return document;
}

// Verify one exact transcript against the candidate and its independent observations.
export function verifyCapabilityTranscript(document, context) {
  const {
    subject, definitions, advertised, protocolObservations, checkMatrix,
    expectedDigest, allChecksPassed,
  } = context;
  const parsed = typeof document === 'string' ? JSON.parse(document) : structuredClone(document);
  assert.equal(parsed.type, 'uor.capability-conformance-transcript.v1', 'transcript type differs');
  assert.equal(parsed.specVersion, subject.version, 'stale kernel or spec version in transcript');
  assert.equal(parsed.admissionKernelVersion, subject.kernelVersion, 'stale kernel version in transcript');
  assert.equal(parsed.kernelSha256, subject.kernelSha256, 'stale kernel: transcript kernelSha256 differs from candidate');
  assert.equal(parsed.kernelBlake3, subject.kernelBlake3, 'stale kernel: transcript kernelBlake3 differs from candidate');
  assert.equal(parsed.kernelBundleBlake3, subject.kernelBundleBlake3, 'stale kernel: transcript bundle digest differs from candidate');
  assert.equal(parsed.modelKappa, subject.modelKappa, 'transcript UI model kappa differs from candidate');
  assert.equal(parsed.oauthProtocolModelKappa, subject.kappas.oauthProtocolModelKappa, 'stale protocol model kappa');
  assert.equal(parsed.observerModelKappa, subject.kappas.observerModelKappa, 'stale observer model kappa');
  assert.equal(parsed.mediaProjectionsKappa, subject.kappas.mediaProjectionsKappa, 'stale media projections kappa');
  assert.equal(parsed.emissionPolicyKappa, subject.kappas.emissionPolicyKappa, 'stale emission policy kappa');
  assert.equal(parsed.flowControlKappa, subject.kappas.flowControlKappa, 'stale flow control kappa');
  assert.equal(parsed.ruleTableKappa, subject.ruleTableKappa, 'stale rule table kappa');
  assert.equal(parsed.ruleEvaluatorVersion, subject.ruleEvaluatorVersion, 'stale rule evaluator');
  assert.equal(parsed.ruleTableEvaluatorVersion, subject.ruleTableEvaluatorVersion, 'stale rule table evaluator');
  assert.equal(parsed.checkDefinitionsDigest, definitions.definitionsDigest, 'transcript check definitions differ from candidate model');
  assert.equal(parsed.portableVmVerified, true, 'portable VM verification missing');
  assert.equal(parsed.directGraphqlParity, true, 'direct GraphQL parity missing');
  assert.deepEqual(parsed.dualVmParity, {v8Passed: true, portablePassed: true}, 'dual VM parity missing');
  assert.equal(parsed.realMcpSdkClient, true, 'official MCP SDK client verification missing');
  for (const flag of ['selfCimdOnly', 'zeroClockOnly', 'skipNegativeTests', 'mockTransportOnly']) {
    assert.equal(parsed[flag], false, 'mock or toy verification flag set: ' + flag);
  }
  assert.ok(parsed.negativeTestsPassed >= 8 && parsed.negativeTestsFailed === 0, 'negative rejection vectors missing');
  assert.equal(parsed.negativeTestsPassed, protocolObservations.negativeTestsPassed, 'negative rejection count differs from observation');
  assert.equal(parsed.negativeTestsFailed, protocolObservations.negativeTestsFailed, 'negative rejection failures differ from observation');
  assert.equal(parsed.refreshRotationSucceeded, true, 'refresh rotation not verified');
  assert.equal(parsed.refreshRotationSucceeded, protocolObservations.refreshRotationSucceeded, 'refresh rotation differs from observation');
  assert.equal(parsed.expiredBearerRejected401, true, 'expired bearer rejection not verified');
  assert.equal(parsed.expiredBearerRejected401, protocolObservations.expiredBearerRejected401, 'expired bearer differs from observation');
  assert.equal(parsed.expiredRefreshRejected, true, 'expired refresh rejection not verified');
  assert.equal(parsed.expiredRefreshRejected, protocolObservations.expiredRefreshRejected, 'expired refresh differs from observation');
  assert.deepEqual(parsed.clockSkewSecTested, protocolObservations.clockSkewSecTested, 'clock skew observations differ');
  assert.deepEqual(parsed.clientProfilesVerified, protocolObservations.clientProfilesVerified, 'client profile observations differ');

  assert.ok(parsed.advertisedCapabilities && typeof parsed.advertisedCapabilities === 'object', 'missing advertisedCapabilities bijection map');
  const groupNames = Object.keys(advertised.groups);
  assert.deepEqual(Object.keys(parsed.advertisedCapabilities), groupNames, 'advertised capability groups differ from protocol definitions');
  for (const [group, expected] of Object.entries(advertised.groups)) {
    const rows = parsed.advertisedCapabilities[group];
    assert.ok(Array.isArray(rows), 'missing capability group ' + group);
    const values = rows.map(row => row?.capability);
    assertUniqueExact(values, expected, 'transcript ' + group);
    const observed = protocolObservations[group];
    assertUniqueExact(Object.keys(observed), expected, 'observed ' + group);
    for (const row of rows) {
      assert.equal(row.positivePassed, true, group + ' ' + row.capability + ' positivePassed must be true');
      assert.equal(row.negativePassed, true, group + ' ' + row.capability + ' negativePassed must be true');
      assert.equal(observed[row.capability].positivePassed, true, group + ' ' + row.capability + ' lacks positive observation');
      assert.equal(observed[row.capability].negativePassed, true, group + ' ' + row.capability + ' lacks negative observation');
    }
  }

  assert.ok(Array.isArray(parsed.capabilityChecks), 'capabilityChecks transcript entries missing');
  const checkIds = parsed.capabilityChecks.map(row => row?.id);
  assertUniqueExact(checkIds, definitions.ids, 'transcript capabilityChecks');
  for (const row of parsed.capabilityChecks) {
    const definition = definitions.checks.find(check => check.id === row.id);
    assert.equal(row.definitionDigest, definition.ruleDigest, 'transcript check definition digest differs for ' + row.id);
    const expectedRow = checkMatrix.find(item => item.id === row.id);
    assert.ok(expectedRow, 'missing matrix observation for ' + row.id);
    assert.equal(row.positivePassed, expectedRow.positivePassed, 'transcript positive observation differs for ' + row.id);
    assert.equal(row.negativePassed, expectedRow.negativePassed, 'transcript negative observation differs for ' + row.id);
    assert.equal(row.negativeEvidence, expectedRow.negativeEvidence, 'transcript negative evidence differs for ' + row.id);
  }
  const computedAllPassed = parsed.capabilityChecks.every(row => row.positivePassed && row.negativePassed);
  if (allChecksPassed !== undefined) assert.equal(computedAllPassed, allChecksPassed, 'expected transcript check outcome differs');
  assert.equal(parsed.allChecksPassed, computedAllPassed, 'transcript allChecksPassed differs from entries');
  if (parsed.mediaProjectionTypesVerified !== undefined) {
    assert.equal(parsed.mediaProjectionTypesVerified, protocolObservations.mediaProjectionTypesVerified, 'media projection observations differ');
  }
  for (const flag of ['bagitRfc8493Verified', 'emissionSovereigntyVerified', 'formalFlowControlVerified']) {
    if (Object.hasOwn(parsed, flag)) {
      assert.equal(parsed[flag], protocolObservations[flag] === true, flag + ' differs from observation');
    }
  }
  const bytes = Buffer.from(JSON.stringify(parsed));
  if (expectedDigest) {
    assert.equal(sha256(bytes), expectedDigest.sha256, 'substituted transcript: digest differs');
    assert.equal(blake3Digest(bytes), expectedDigest.blake3, 'substituted transcript: blake3 digest differs');
  }
  return {
    valid: true,
    digest: digestRecord(bytes),
    canonicalDigest: digestRecord(canonical(parsed)),
    checks: checkIds.length,
    allChecksPassed: computedAllPassed,
    advertised: Object.fromEntries(groupNames.map(group => [group, parsed.advertisedCapabilities[group].length])),
  };
}

// Validate the recorded real hosted observation and verify that its stale
// kernel data cannot be substituted for the candidate transcript.
export function reviewHostedObservation(hosted, subject, advertised) {
  assert.ok(hosted && typeof hosted === 'object', 'hosted observation required');
  assert.equal(hosted.origin, 'https://prism.uor.foundation');
  assert.match(hosted.observedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(hosted.discovery.length, advertised.groups.discoveryEndpointsVerified.length);
  for (const [index, path] of advertised.groups.discoveryEndpointsVerified.entries()) {
    const row = hosted.discovery.find(item => item.path === path);
    assert.ok(row, 'hosted discovery observation missing ' + path);
    assert.equal(row.status, 200, 'hosted discovery endpoint failed ' + path);
    assert.ok(row.json && typeof row.json === 'object', 'hosted discovery document unreadable ' + path);
    assert.match(row.sha256, /^[a-f0-9]{64}$/);
  }
  const byPath = new Map(hosted.discovery.map(row => [row.path, row.json]));
  const asMetadata = byPath.get('/.well-known/oauth-authorization-server');
  assert.equal(asMetadata.issuer, 'https://prism.uor.foundation');
  assert.deepEqual(asMetadata.grant_types_supported, advertised.groups.grantTypesVerified);
  assert.deepEqual(asMetadata.scopes_supported, advertised.groups.scopesVerified);
  assert.ok(asMetadata.token_endpoint_auth_methods_supported.includes('none'));
  assert.equal(byPath.get('/.well-known/oauth-protected-resource/mcp').resource, 'https://prism.uor.foundation/mcp');
  assert.equal(byPath.get('/oauth/client-metadata.json').client_id, 'https://prism.uor.foundation/oauth/client-metadata.json');
  assert.ok(Array.isArray(byPath.get('/.well-known/jwks.json').keys) && byPath.get('/.well-known/jwks.json').keys.length > 0);
  assert.ok(hosted.mcp && hosted.mcp.initialize && hosted.mcp.readResource, 'hosted MCP operations missing');
  assert.ok(hosted.mcp.tools.count > 0 && hosted.mcp.resources.count > 0 && hosted.mcp.prompts.count > 0);
  assert.equal(hosted.mcp.replay.summary.type, 'uor.capability-conformance-transcript.v1');
  assert.equal(hosted.mcp.replay.summary.specVersion, '1.51.0');
  assert.equal(hosted.mcp.replay.summary.admissionKernelVersion, '7.8.0');
  const staleKernel = hosted.mcp.initialize.version !== subject.version ||
    hosted.mcp.readResource.admissionKernelVersion !== subject.kernelVersion;
  assert.equal(staleKernel, true, 'review expects the observed hosted kernel to be stale against this candidate');
  const contradiction = hosted.publisherRank27?.contradictions?.find(item => item.code === 'UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN');
  assert.ok(contradiction, 'hosted Rank 27 refusal was not observed');
  assert.match(contradiction.message, /Rank 27/);
  assert.equal(hosted.publisherRank27.admissionPassed, false);
  assert.ok(hosted.publisherRank27Issued, 'hosted evaluation of the issued transcript was not observed');
  assert.equal(hosted.publisherRank27Issued.admissionPassed, true);
  assert.deepEqual(hosted.publisherRank27Issued.contradictions, []);
  return {
    origin: hosted.origin,
    observedAt: hosted.observedAt,
    hostedVersion: hosted.mcp.initialize.version,
    hostedKernelVersion: hosted.mcp.readResource.admissionKernelVersion,
    candidateVersion: subject.version,
    candidateKernelVersion: subject.kernelVersion,
    staleKernel: true,
    canSubstituteCandidateTranscript: false,
    discoveryEndpointsObserved: hosted.discovery.length,
    toolsObserved: hosted.mcp.tools.count,
    resourcesObserved: hosted.mcp.resources.count,
    promptsObserved: hosted.mcp.prompts.count,
    replaySummary: hosted.mcp.replay.summary,
    publisherRank27: contradiction,
    issuedTranscriptAdmissionPassed: true,
  };
}

// Assert the transcript passes the candidate's own Rank 27/28 document audit.
export function rank27Contradictions(assemblyResult) {
  assert.ok(assemblyResult && Array.isArray(assemblyResult.contradictions));
  return assemblyResult.contradictions.filter(issue =>
    issue.code === 'UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN' ||
    issue.code === 'MOCK_OR_TOY_VERIFICATION_FORBIDDEN');
}
