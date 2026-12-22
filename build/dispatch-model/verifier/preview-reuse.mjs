// Verified dependency-closure and owner-bound preview reuse engine.
// Ordinary edit previews reuse only entries whose owner, authority, compiler
// kernel, runtime library, model inputs, and full transitive dependency closure
// match bit-for-bit. Release builds ('bundle', 'handoff', 'component',
// 'receipt', 'artifact') and reuseEnabled=false always run cold with 0 hits.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { blake3 } from '@noble/hashes/blake3';
import { canonical } from './canonical.mjs';

const b3 = value => 'blake3:' + Buffer.from(blake3(Buffer.from(typeof value === 'string' ? value : canonical(value)))).toString('hex');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export const RELEASE_VIEWS = Object.freeze(new Set(['bundle', 'handoff', 'component', 'receipt', 'artifact']));
export const PREVIEW_VIEWS = Object.freeze(new Set(['graph', 'edit']));

function collectModelRefs(node, knownModels, out = new Set()) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectModelRefs(item, knownModels, out);
    return out;
  }
  if (typeof node.$model === 'string' && knownModels.has(node.$model)) {
    out.add(node.$model);
  }
  if (Array.isArray(node.$get)) {
    for (const part of node.$get) {
      if (typeof part === 'string' && knownModels.has(part)) out.add(part);
    }
  }
  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') collectModelRefs(val, knownModels, out);
  }
  return out;
}

function collectServiceRefs(node, knownServices, out = new Set()) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectServiceRefs(item, knownServices, out);
    return out;
  }
  if (Array.isArray(node.$project) && typeof node.$project[0] === 'string' && knownServices.has(node.$project[0])) {
    out.add(node.$project[0]);
  }
  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') collectServiceRefs(val, knownServices, out);
  }
  return out;
}

/**
 * Build the complete directed dependency graph across:
 * - all kernel services (library.kernel.functions + source.runtime.services)
 * - all source models (source.models)
 * - lexicon, SIMD vectors, and UML state machines
 * - all emitted asset projections (source.projections)
 */
export function buildDependencyClosure(source, library, previous = null) {
  assert.ok(source && typeof source === 'object', 'Expected prism-workspace-source object');
  assert.ok(library?.kernel?.functions, 'Expected prism-runtime-library kernel.functions');

  const services = source.runtime?.services ?? {};
  const models = source.models ?? {};
  const modelKeys = new Set(Object.keys(models));
  const serviceKeys = new Set(Object.keys(services));
  const fnByService = new Map();
  for (const [slot, fn] of library.kernel.functions.entries()) {
    if (fn.service) fnByService.set(fn.service, { slot, fn });
  }

  const nodes = new Map();
  const addNode = (id, kind, selfDigest, directDeps) => {
    nodes.set(id, {
      id,
      kind,
      selfDigest,
      directDeps: [...new Set(directDeps)].sort()
    });
  };

  // 1. Source models
  for (const [path, value] of Object.entries(models)) {
    addNode('model:' + path, 'model', b3(value), []);
  }

  // 2. Derived compiler sections
  const lexiconDigest = b3(source.runtime?.lexicon ?? {});
  addNode('section:lexicon', 'section', lexiconDigest, []);

  const vectorDeps = modelKeys.has('/simd-lowering-manifest.json') ? ['model:/simd-lowering-manifest.json'] : [];
  addNode('section:vectors', 'section', b3(models['/simd-lowering-manifest.json'] ?? {}), vectorDeps);

  const uiModel = models['/artifacts/console-ui-model.json'];
  const machineDeps = modelKeys.has('/artifacts/console-ui-model.json') ? ['model:/artifacts/console-ui-model.json'] : [];
  addNode('section:machines', 'section', b3(uiModel?.builtInPrisms ?? []), machineDeps);

  // 3. Services (736 runtime/compiler services)
  for (const [name, rule] of Object.entries(services)) {
    const meta = fnByService.get(name);
    const deps = new Set();
    for (const d of meta?.fn?.dependencies ?? []) {
      if (serviceKeys.has(d)) deps.add('service:' + d);
    }
    for (const ref of collectServiceRefs(rule, serviceKeys)) {
      if (ref !== name) deps.add('service:' + ref);
    }
    for (const m of collectModelRefs(rule, modelKeys)) {
      deps.add('model:' + m);
    }
    // Wire section consumers
    if (name === 'compiler.lexicon') deps.add('section:lexicon');
    if (name === 'compiler.vectorPrograms') deps.add('section:vectors');
    if (name === 'compiler.machineProgram') deps.add('section:machines');
    if (name === 'compiler.servicePrograms') {
      for (const s of serviceKeys) {
        if (s !== name) deps.add('service:' + s);
      }
    }
    const selfDigest = b3({
      name,
      rule,
      slot: meta?.slot ?? null,
      derive: meta?.fn?.derive ?? null,
      layouts: meta?.fn?.layouts ?? []
    });
    addNode('service:' + name, 'service', selfDigest, [...deps]);
  }

  // 4. Emitted asset projections
  for (const proj of source.projections ?? []) {
    const deps = [];
    if (proj.model && modelKeys.has(proj.model)) deps.push('model:' + proj.model);
    if (proj.path === '/manager-app.js') {
      deps.push('model:/artifacts/console-ui-model.json', 'service:compiler.controller', 'section:machines');
    } else if (proj.path === '/artifacts/edge-translator-shim.js') {
      deps.push('service:compiler.edgeHost', 'service:compiler.driverModule');
    } else if (proj.path === '/sw.js') {
      deps.push('model:/artifacts/console-ui-model.json');
    } else if (proj.path === '/index.html' || proj.path === '/brand-theme.css') {
      deps.push('model:/artifacts/console-ui-model.json');
    }
    const filtered = deps.filter(d => nodes.has(d));
    addNode('projection:' + proj.path, 'projection', b3(proj), filtered);
  }

  // Compute reverse edges
  const reverseDirect = new Map([...nodes.keys()].map(id => [id, new Set()]));
  for (const node of nodes.values()) {
    for (const dep of node.directDeps) {
      if (reverseDirect.has(dep)) reverseDirect.get(dep).add(node.id);
    }
  }

  // Cycle-safe transitive dependency & reverse-dependent closures
  const walkClosure = (start, nextFn) => {
    const seen = new Set();
    const stack = [...nextFn(start)];
    while (stack.length) {
      const cur = stack.pop();
      if (cur === start || seen.has(cur) || !nodes.has(cur)) continue;
      seen.add(cur);
      for (const n of nextFn(cur)) {
        if (!seen.has(n)) stack.push(n);
      }
    }
    return [...seen].sort();
  };

  // Reuse the previous closure only when the entire edge set is unchanged.
  // A changed definition invalidates its own digest and every reverse dependent.
  const sameEdges = previous?.size === nodes.size && [...nodes].every(([id, node]) =>
    canonical(previous.get(id)?.directDeps) === canonical(node.directDeps));
  const dirty = new Set();
  if (sameEdges) {
    for (const [id, node] of nodes) {
      const old = previous.get(id);
      if (old.selfDigest !== node.selfDigest) {
        dirty.add(id);
        for (const dependent of old.reverseDependents) dirty.add(dependent);
      }
    }
  }
  const closure = new Map();
  for (const node of nodes.values()) {
    if (sameEdges && !dirty.has(node.id)) {
      closure.set(node.id, previous.get(node.id));
      continue;
    }
    const transitiveDeps = walkClosure(node.id, id => nodes.get(id)?.directDeps ?? []);
    const reverseDependents = walkClosure(node.id, id => [...(reverseDirect.get(id) ?? [])]);
    const closureDigest = b3({
      id: node.id,
      kind: node.kind,
      selfDigest: node.selfDigest,
      deps: transitiveDeps.map(d => [d, nodes.get(d).selfDigest])
    });
    closure.set(node.id, {
      ...node,
      transitiveDeps,
      reverseDependents,
      closureDigest
    });
  }

  return {
    totalUnits: closure.size,
    counts: {
      models: [...closure.values()].filter(n => n.kind === 'model').length,
      sections: [...closure.values()].filter(n => n.kind === 'section').length,
      services: [...closure.values()].filter(n => n.kind === 'service').length,
      projections: [...closure.values()].filter(n => n.kind === 'projection').length
    },
    nodes: closure,
    diff(previousGraph) {
      const directlyChanged = new Set();
      const invalidated = new Set();
      for (const [id, node] of closure.entries()) {
        const prev = previousGraph?.nodes?.get(id);
        if (!prev || prev.selfDigest !== node.selfDigest) {
          directlyChanged.add(id);
          invalidated.add(id);
          for (const dep of node.reverseDependents) invalidated.add(dep);
        }
      }
      if (previousGraph?.nodes) {
        for (const id of previousGraph.nodes.keys()) {
          if (!closure.has(id)) {
            directlyChanged.add(id);
            invalidated.add(id);
          }
        }
      }
      return {
        directlyChanged: [...directlyChanged].sort(),
        invalidated: [...invalidated].sort()
      };
    }
  };
}

/**
 * Compute an owner- and authority-bound digest. Rejects missing owner or
 * revoked authority before any cache lookup occurs.
 */
export function computeAuthorityDigest({ owner, role, publicKeyRaw, directoryDigest, revoked = false }) {
  assert.equal(typeof owner, 'string', 'Workspace owner URI is required');
  assert.match(owner, /^uor:\/\/[A-Za-z0-9._:/-]+$/, 'Workspace owner must be a valid uor:// URI');
  assert.equal(typeof role, 'string', 'Authority role is required');
  assert.ok(role.length > 0, 'Authority role must be non-empty');
  assert.equal(typeof publicKeyRaw, 'string', 'Authority publicKeyRaw is required');
  assert.ok(publicKeyRaw.length > 0, 'Authority publicKeyRaw must be non-empty');
  assert.equal(typeof directoryDigest, 'string', 'Directory digest is required');
  assert.ok(!revoked, 'REVOKED_AUTHORITY_CACHE_FORBIDDEN');
  return b3({
    type: 'prism.preview-authority.v1',
    owner,
    role,
    publicKeyRaw,
    directoryDigest,
    revoked: false
  });
}

/**
 * Compute a deterministic reuse key bound to model, compiler kernel, library,
 * dependency closure, view, workspace owner, and authority digest.
 */
export function computeReuseKey({ owner, authorityDigest, compilerKernelSha256, libraryBlake3, nodeId, closureDigest, view }) {
  assert.match(owner, /^uor:\/\/[A-Za-z0-9._:/-]+$/, 'Workspace owner must be a valid uor:// URI');
  assert.match(authorityDigest, /^blake3:[0-9a-f]{64}$/, 'Invalid authorityDigest');
  assert.match(compilerKernelSha256, /^[0-9a-f]{64}$/, 'Invalid compilerKernelSha256');
  assert.match(libraryBlake3, /^blake3:[0-9a-f]{64}$/, 'Invalid libraryBlake3');
  assert.equal(typeof nodeId, 'string');
  assert.match(closureDigest, /^blake3:[0-9a-f]{64}$/, 'Invalid closureDigest');
  assert.equal(typeof view, 'string');
  return b3({
    type: 'prism.preview-reuse.key.v1',
    owner,
    authorityDigest,
    compilerKernelSha256,
    libraryBlake3,
    nodeId,
    closureDigest,
    view
  });
}

/**
 * Wrap a host edge script (in memory only) so every uor_host import call
 * inside both native and portable Wasm engines is counted accurately.
 * Never mutates the bundle asset or Wasm bytes.
 */
export function instrumentHostScript(script) {
  const marker = 'async function instantiateKernel(entry, imports) {';
  const idx = script.indexOf(marker);
  assert.ok(idx >= 0, 'Expected instantiateKernel in host script');
  const replacement = `const __prismWork = { totalCalls: 0, byImport: Object.create(null) };
export function resetWorkCounter() { __prismWork.totalCalls = 0; __prismWork.byImport = Object.create(null); }
export function getWorkCounter() { return { totalCalls: __prismWork.totalCalls, byImport: { ...__prismWork.byImport } }; }
function __wrapImports(imports) {
  if (!imports?.uor_host) return imports;
  const wrapped = {};
  for (const [k, v] of Object.entries(imports.uor_host)) {
    wrapped[k] = typeof v === 'function' ? (...a) => { __prismWork.totalCalls++; __prismWork.byImport[k] = (__prismWork.byImport[k] ?? 0) + 1; return v(...a); } : v;
  }
  return { ...imports, uor_host: wrapped };
}
async function instantiateKernel(entry, imports) {
  imports = __wrapImports(imports);`;
  return script.slice(0, idx) + replacement + script.slice(idx + marker.length);
}

// Keep the output and its dependency index private. Each owner retains only
// the most recent successful request, so stale revisions cannot accumulate.
const stores = new WeakMap();
export function createPreviewReuseCache() {
  const records = new Map(), pending = new Map();
  const cache = Object.freeze({
    partitionStats: owner => ({ owner, entries: records.has(owner) ? 1 : 0 }),
    owners: () => [...records.keys()].sort(),
    totalEntries: () => records.size,
    clear(owner) {
      pending.delete(owner);
      return records.delete(owner);
    }
  });
  stores.set(cache, {records, pending});
  return cache;
}

// Only the route projection has a reviewed dependency mapping here. The
// kernel remains the authority for performing edits and validating targets.
function projectRoute(source, edits) {
  for (const edit of edits) {
    if (edit?.op !== 'setRoute') return false;
    const binding = source.models['/artifacts/console-ui-model.json'].interactions
      .find(row => row.target === edit.control && row.operation === 'navigate');
    if (!binding) return false;
    binding.parameters.route = edit.value;
  }
  return true;
}

function verifyPreview(result, view, manifest, edits) {
  assert.ok(result.graph && typeof result.graph === 'object', 'Missing preview graph');
  assert.match(result.sourceBlake3, /^blake3:[0-9a-f]{64}$/);
  if (view === 'graph') {
    assert.equal(result.sourceBlake3, manifest.sourceBlake3);
    return;
  }
  assert.equal(result.baseSource, manifest.sourceBlake3);
  assert.equal(result.releaseReady, false);
  assert.deepEqual(result.checkpoint.operations, edits);
  assert.equal(result.checkpoint.resultSource, result.sourceBlake3);
  assert.equal(result.checkpointBlake3, b3(result.checkpoint));
}

export async function evaluatePreview({
  bundle, sourceOverride = null, edits = [], authority, view = 'edit',
  cache = null, reuseEnabled = true, host = null, portable = false, runCompile
}) {
  const start = performance.now();
  assert.equal(sourceOverride, null, 'Supply compiler edits instead of an uncompiled source override');
  assert.equal(typeof runCompile, 'function', 'A compiler is required');
  const { owner } = authority;
  const authorityDigest = computeAuthorityDigest(authority);
  const compilerKernelSha256 = sha256(Buffer.from(bundle.wasmBase64, 'base64'));
  assert.equal(compilerKernelSha256, bundle.manifest.sha256, 'Kernel digest mismatch');
  const libraryText = bundle.assets['/artifacts/prism-runtime-library.json'].bodyText;
  const sourceText = bundle.assets['/artifacts/prism-workspace-source.json'].bodyText;
  const libraryBlake3 = b3(libraryText);
  const source = JSON.parse(sourceText);
  const operations = structuredClone(edits);
  const mapped = (view === 'graph' && !operations.length) ||
    (view === 'edit' && operations.length > 0 && projectRoute(source, operations));
  const {records, pending} = stores.get(cache) ?? {};
  const enabled = Boolean(records && reuseEnabled && mapped);
  const binding = b3({
    type: 'prism.preview.request.v2', owner, authorityDigest, compilerKernelSha256,
    libraryBlake3, bundleSha256: sha256(JSON.stringify(bundle)), view, portable
  });
  const prior = enabled && records.get(owner);
  const compatible = prior && prior.binding === binding && prior.compiler === runCompile && prior.host === host;
  const previous = compatible ? prior.nodes : null;
  const graph = buildDependencyClosure(source, JSON.parse(libraryText), previous);
  const reusedIds = [], recomputedIds = [];
  for (const [id, node] of graph.nodes) {
    (previous?.get(id) === node ? reusedIds : recomputedIds).push(id);
  }
  const reuseKeyDigest = b3({ binding, operations, closure: [...graph.nodes.values()].map(n => n.closureDigest) });
  const hit = Boolean(compatible && prior.key === reuseKeyDigest);
  let compileResult, hostImportCalls = 0;
  if (hit) {
    compileResult = structuredClone(prior.result);
  } else {
    const ticket = Symbol();
    if (enabled) pending.set(owner, ticket);
    try {
      host?.resetWorkCounter?.();
      compileResult = await runCompile({
        host, bundle, edits: structuredClone(operations), view, portable, cold: true
      });
      hostImportCalls = host?.getWorkCounter?.().totalCalls ?? null;
      assert.ok(compileResult && !compileResult.isError && compileResult.generated !== false &&
        !compileResult.error && !compileResult.code, 'Compilation did not succeed');
      if (enabled) {
        verifyPreview(compileResult, view, bundle.manifest, operations);
        assert.equal(computeAuthorityDigest(authority), authorityDigest, 'Authority changed during compilation');
        assert.equal(authority.owner, owner);
        // A newer request or a workspace clear supersedes an in-flight write.
        if (pending.get(owner) === ticket) {
          records.set(owner, {
            binding, key: reuseKeyDigest, compiler: runCompile, host,
            nodes: structuredClone(graph.nodes), result: structuredClone(compileResult)
          });
        }
      }
    } finally {
      if (enabled && pending.get(owner) === ticket) pending.delete(owner);
    }
  }
  const raw = compileResult.bundle && Buffer.from(JSON.stringify(compileResult.bundle));
  return {
    view, reuseEnabled: enabled, forcedCold: !enabled, owner, authorityDigest,
    compilerKernelSha256, libraryBlake3, sourceBlake3: compileResult.sourceBlake3,
    reuseKeyDigest, totalUnits: graph.totalUnits, unitCounts: graph.counts,
    reusedUnits: reusedIds.length, recomputedUnits: recomputedIds.length,
    cacheHits: Number(hit), cacheMisses: Number(!hit), recomputedIds, reusedIds,
    hostImportCalls, durationMs: Math.round((performance.now() - start) * 100) / 100,
    bundleSha256: raw ? sha256(raw) : null, bundleBytes: raw?.length ?? null,
    compileResult, graph
  };
}
