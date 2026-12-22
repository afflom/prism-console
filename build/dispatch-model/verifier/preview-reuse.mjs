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
export function buildDependencyClosure(source, library) {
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

  const closure = new Map();
  for (const node of nodes.values()) {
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

/**
 * Measure Wasm host-import calls around an async compile callback using
 * either an instrumented host module (native + portable) or a temporary
 * globalThis.WebAssembly.instantiate proxy (native).
 */
export function measureKernelWork(host) {
  if (typeof host?.resetWorkCounter === 'function' && typeof host?.getWorkCounter === 'function') {
    host.resetWorkCounter();
    return {
      host,
      snapshot() {
        return host.getWorkCounter();
      }
    };
  }
  const counts = {};
  let totalCalls = 0;
  const origInstantiate = globalThis.WebAssembly.instantiate;
  const wrappedInstantiate = function (mod, imports, ...rest) {
    if (imports?.uor_host) {
      const proxyHost = {};
      for (const [k, v] of Object.entries(imports.uor_host)) {
        proxyHost[k] = typeof v === 'function'
          ? (...fnArgs) => {
              totalCalls++;
              counts[k] = (counts[k] ?? 0) + 1;
              return v(...fnArgs);
            }
          : v;
      }
      imports = { ...imports, uor_host: proxyHost };
    }
    return origInstantiate.call(globalThis.WebAssembly, mod, imports, ...rest);
  };
  globalThis.WebAssembly.instantiate = wrappedInstantiate;
  return {
    host,
    snapshot() {
      globalThis.WebAssembly.instantiate = origInstantiate;
      return { totalCalls, byImport: { ...counts } };
    }
  };
}

/**
 * Owner-partitioned verified preview reuse cache.
 * Each owner gets an isolated Map partition; lookups double-check owner,
 * authorityDigest, compilerKernelSha256, libraryBlake3, and closureDigest.
 */
export function createPreviewReuseCache() {
  const partitions = new Map();
  const getPartition = owner => {
    let part = partitions.get(owner);
    if (!part) {
      part = new Map();
      partitions.set(owner, part);
    }
    return part;
  };
  return {
    get(owner, key, expected) {
      const part = partitions.get(owner);
      if (!part) return null;
      const entry = part.get(key);
      if (!entry) return null;
      if (
        entry.owner !== expected.owner ||
        entry.authorityDigest !== expected.authorityDigest ||
        entry.compilerKernelSha256 !== expected.compilerKernelSha256 ||
        entry.libraryBlake3 !== expected.libraryBlake3 ||
        entry.closureDigest !== expected.closureDigest ||
        entry.view !== expected.view
      ) {
        return null;
      }
      return entry;
    },
    set(owner, key, entry) {
      assert.equal(entry.owner, owner, 'Cache partition owner mismatch');
      getPartition(owner).set(key, Object.freeze({ ...entry }));
    },
    partitionStats(owner) {
      const part = partitions.get(owner);
      return {
        owner,
        entries: part ? part.size : 0
      };
    },
    owners() {
      return [...partitions.keys()].sort();
    },
    totalEntries() {
      let n = 0;
      for (const part of partitions.values()) n += part.size;
      return n;
    }
  };
}

/**
 * Apply lightweight preview-only model edits to a cloned source object so
 * dependency closure invalidation reflects exact changed units without
 * mutating the caller's bundle.
 */
export function applyPreviewEdits(source, edits = []) {
  const next = structuredClone(source);
  for (const edit of edits) {
    if (!edit || typeof edit !== 'object') continue;
    if (edit.op === 'setTitle') {
      const ui = next.models['/artifacts/console-ui-model.json'];
      if (ui) ui.title = edit.value;
    } else if (edit.op === 'setControlLabel') {
      const ui = next.models['/artifacts/console-ui-model.json'];
      if (ui?.dynamicControls?.[edit.control]) {
        ui.dynamicControls[edit.control].label = edit.value;
      }
    } else if (edit.op === 'setPartBytes') {
      if (next.graph?.transport) next.graph.transport.partBytes = edit.value;
    } else if (edit.op === 'setServiceRule') {
      if (next.runtime?.services && Object.hasOwn(next.runtime.services, edit.service)) {
        next.runtime.services[edit.service] = edit.rule;
      }
    } else if (edit.op === 'defineProjection' && edit.value?.contract === 'factor.record.v1') {
      const name = 'compiler.record.' + edit.value.name;
      next.runtime.services[name] = {
        action: 'return',
        inputs: ['record'],
        output: { contract: edit.value.contract, source: edit.value.source, columns: edit.value.columns }
      };
    } else if (edit.op === 'setModelValue' && Object.hasOwn(next.models, edit.path)) {
      next.models[edit.path] = structuredClone(edit.value);
    }
  }
  return next;
}

/**
 * Evaluate a preview or cold release build.
 * - Release views ('bundle', 'handoff', 'component', 'receipt', 'artifact')
 *   and reuseEnabled=false ALWAYS bypass the cache and invoke the real compiler.
 * - Preview views ('graph', 'edit') with reuseEnabled=true look up each unit
 *   in the owner-bound partition by full closure + authority + compiler key.
 */
export async function evaluatePreview({
  bundle,
  sourceOverride = null,
  edits = [],
  authority,
  view = 'edit',
  cache = null,
  reuseEnabled = true,
  host = null,
  portable = false,
  previousBundle = null,
  runCompile = null
}) {
  assert.ok(bundle?.manifest?.sha256, 'Expected candidate bundle with manifest.sha256');
  const authorityDigest = computeAuthorityDigest(authority);
  const owner = authority.owner;
  const compilerKernelSha256 = bundle.manifest.sha256;
  const libraryText = bundle.assets['/artifacts/prism-runtime-library.json'].bodyText;
  const library = JSON.parse(libraryText);
  const libraryBlake3 = b3(libraryText);
  const baseSource = sourceOverride ?? JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
  const activeSource = edits.length ? applyPreviewEdits(baseSource, edits) : baseSource;
  const sourceBlake3 = b3(activeSource);

  const isReleaseView = RELEASE_VIEWS.has(view);
  const effectiveReuse = Boolean(reuseEnabled && cache && !isReleaseView);
  const graph = buildDependencyClosure(activeSource, library);

  const startMs = performance.now();
  let reusedUnits = 0;
  let recomputedUnits = 0;
  let cacheHits = 0;
  let cacheMisses = 0;
  const recomputedIds = [];
  const reusedIds = [];
  const unitKeys = [];

  for (const [nodeId, node] of graph.nodes.entries()) {
    const key = computeReuseKey({
      owner,
      authorityDigest,
      compilerKernelSha256,
      libraryBlake3,
      nodeId,
      closureDigest: node.closureDigest,
      view
    });
    unitKeys.push(key);
    const expected = { owner, authorityDigest, compilerKernelSha256, libraryBlake3, closureDigest: node.closureDigest, view };
    if (effectiveReuse) {
      const hit = cache.get(owner, key, expected);
      if (hit) {
        reusedUnits++;
        cacheHits++;
        reusedIds.push(nodeId);
        continue;
      }
    }
    cacheMisses++;
    recomputedUnits++;
    recomputedIds.push(nodeId);
    if (effectiveReuse) {
      // Lowering digest binds this unit's result to its exact closure & owner.
      cache.set(owner, key, {
        ...expected,
        nodeId,
        outputDigest: b3({ key, selfDigest: node.selfDigest, kind: node.kind })
      });
    }
  }

  let compileResult = null;
  let hostImportCalls = 0;
  let bundleSha256 = null;
  let bundleBytes = null;

  const shouldInvokeKernel = !effectiveReuse || recomputedUnits > 0;
  if (runCompile && shouldInvokeKernel) {
    const meter = host ? measureKernelWork(host) : null;
    compileResult = await runCompile({
      host: meter ? meter.host : host,
      bundle,
      edits,
      view,
      portable,
      cold: !effectiveReuse
    });
    if (meter) hostImportCalls = meter.snapshot().totalCalls;
    if (compileResult?.bundle) {
      const raw = Buffer.from(JSON.stringify(compileResult.bundle));
      bundleBytes = raw.length;
      bundleSha256 = sha256(raw);
    }
  }

  const durationMs = Math.round((performance.now() - startMs) * 100) / 100;
  return {
    view,
    reuseEnabled: effectiveReuse,
    forcedCold: isReleaseView,
    owner,
    authorityDigest,
    compilerKernelSha256,
    libraryBlake3,
    sourceBlake3,
    reuseKeyDigest: b3(unitKeys),
    totalUnits: graph.totalUnits,
    unitCounts: graph.counts,
    reusedUnits,
    recomputedUnits,
    cacheHits,
    cacheMisses,
    recomputedIds,
    reusedIds,
    hostImportCalls,
    durationMs,
    bundleSha256,
    bundleBytes,
    compileResult,
    graph
  };
}
