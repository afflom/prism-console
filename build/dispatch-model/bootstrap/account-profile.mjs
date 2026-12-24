// Model the account selection, profile persistence and custody display rules.
// Applies on the shared 66341217 draft-signing image as a separate transform.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {marker,validateAccountProfile,SELECTION_ORDERS,accountProfileProgram} from '../verifier/account-profile.mjs';

const pack = value => Buffer.from(JSON.stringify(value));
const input = name => ({$input: name});


export function installAccountProfile(source, lib, host) {
  const ui = source.models['/artifacts/console-ui-model.json'];
  assert.ok(!ui.configuration.accountProfile, 'Account profile model is already installed');
  const profile = validateAccountProfile(JSON.parse(readFileSync(new URL('../models/account-profile.json', import.meta.url), 'utf8')));
  const labels = ui.configuration.display?.account?.labels;
  assert.ok(labels && !Object.hasOwn(labels, 'guest'), 'Missing account label map or existing guest label');
  for (const key of ['dnd', 'streams', 'updates', 'assistants'])
    assert.equal(labels[key], profile.editable[key], 'Unexpected account label default ' + key);
  assert.deepEqual(Object.keys(labels).sort(), ['assistants', 'dnd', 'streams', 'updates']);
  delete ui.configuration.display.account.labels;
  ui.configuration.accountProfile = structuredClone(profile);

  const policies = Object.keys(SELECTION_ORDERS);
  const policyOp = 'setAccountSelectionPolicy';
  const guestOp = 'setAccountGuestLabel';
  const fields = source.graph.authoring.fields;
  const context = source.graph.contextSchema.properties.edits.items;
  const contracts = context.allOf.find(x => x.if?.properties?.op?.const === 'defineContract').then.properties.value.items.enum;
  for (const [op, label, type] of [
    [policyOp, 'Account fallback selection policy', 'text'],
    [guestOp, 'Guest display label', 'text'],
  ]) {
    assert.ok(!fields[op], 'Duplicate edit field ' + op);
    fields[op] = {label, type, edit: {op}};
    context.properties.op.enum.push(op);
    contracts.push(op);
  }
  let inserted = 0;
  (function visit(nodes) {
    if (!Array.isArray(nodes)) return;
    const at = nodes.findIndex(n => n?.element === 'option' && n.attributes?.value === 'setDraftFrameLimit');
    if (at >= 0) {
      nodes.splice(at + 1, 0,
        {element: 'option', attributes: {value: policyOp}, children: [fields[policyOp].label]},
        {element: 'option', attributes: {value: guestOp}, children: [fields[guestOp].label]});
      inserted++;
    }
    for (const node of nodes) visit(node?.children);
  })(ui.document);
  assert.equal(inserted, 1, 'Missing edit menu insertion point');

  const change = (name, apply) => {
    const service = source.runtime.services[name];
    const fn = lib.kernel.functions.find(f => f.service === name);
    assert.ok(service && fn, name);
    const layout = () => host.blake3Hex(Buffer.from(canonical(service)));
    assert.deepEqual(fn.layouts, [layout()]);
    apply(service.output);
    fn.layouts = [layout()];
  };

  change('compiler.controller', output => {
    assert.ok(!output.bindings.some(([name]) => name === 'accountProfilePorts'));
    output.bindings.push(['accountProfilePorts', {$join: [accountProfileProgram(source), '']}]);
    let branch = output.value.$map.select.$branch;
    while (branch[0]?.$equal?.[1] !== '@prism:surfaceBindings@') branch = (branch[0]?.$equal?.[0]?.$type ? branch[1] : branch[2]).$branch;
    assert.deepEqual(branch[0], {$equal: [input('piece'), '@prism:surfaceBindings@']});
    assert.deepEqual(branch[1], {$input: 'surfacePorts'});
    branch[2] = {$branch: [
      {$equal: [input('piece'), marker]},
      {$input: 'accountProfilePorts'},
      branch[2],
    ]};
  });

  change('compiler.editDecision', plan => {
    const allowed = plan.bindings.find(([key]) => key === 'allowed')[1].$get[0].$data;
    allowed[policyOp] = [];
    allowed[guestOp] = [];
    const policyMatch = {$equal: [input('input.op'), policyOp]};
    const value = input('input.value');
    plan.checks.find(c => c.error === 'UNSUPPORTED_EDIT').unless.$all.push(
      {$any: [{$not: policyMatch}, ...policies.map(policy => ({$equal: [value, policy]}))]}
    );
    let labelMaps = 0, targets = 0;
    (function visit(node) {
      if (!node || typeof node !== 'object') return;
      if (Object.hasOwn(node, '$data') && node.$data && typeof node.$data.setDndLabel === 'string') {
        assert.ok(!Object.hasOwn(node.$data, policyOp) && !Object.hasOwn(node.$data, guestOp),
          'Account profile edits already exist');
        node.$data[policyOp] = 'selectionPolicy';
        node.$data[guestOp] = 'guest';
        labelMaps++;
      }
      for (const child of Object.values(node)) visit(child);
    })(plan);
    assert.equal(labelMaps, 2, 'Missing or repeated account label map');
    const legacyTarget = JSON.stringify({$get: [input('ui'), 'configuration', 'display', 'account', 'labels']});
    (function visit(node) {
      if (!node || typeof node !== 'object') return;
      if (JSON.stringify(node.target) === legacyTarget) {
        node.target = {$get: [input('ui'), 'configuration', 'accountProfile', 'editable']};
        targets++;
      }
      for (const child of Object.values(node)) visit(child);
    })(plan);
    assert.equal(targets, 1, 'Missing or repeated account label target');
  });

  const controller = lib.drivers.controller;
  const from = 'const savePrefs=', to = 'async function buildBearer';
  const hits = controller.flatMap((piece, index) => typeof piece === 'string' && piece.includes(from) && piece.includes(to)
    ? [index] : []);
  assert.equal(hits.length, 1, 'Account profile segment must occur in exactly one controller part');
  const at = hits[0], text = controller[at];
  assert.equal(text.split(from).length, 2, 'Repeated savePrefs boundary');
  assert.equal(text.split(to).length, 2, 'Repeated buildBearer boundary');
  const start = text.indexOf(from), end = text.indexOf(to, start);
  assert.ok(start > 0 && end > start);
  assert.ok(text.slice(0, start).endsWith('const ROLES=config.display.account.roles;'));
  controller.splice(at, 1, text.slice(0, start), marker, text.slice(end));
}


if (import.meta.main) {
  const raw = readFileSync('build/draft-signing.json');
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  assert.equal(hash(raw), '663412174e1e19c1db38825b7628ac9345ee9972c15fc28dc45998503ea5db73');
  const base = JSON.parse(raw), library = '/artifacts/prism-runtime-library.json';
  const host = await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
  const {assets, wasmBytes} = await host.decodeKernelBundle(base, null, base.manifest.sha256, 0, new Set(), 'fixture');
  const [source, lib] = [sourcePath, library].map(path => JSON.parse(base.assets[path].bodyText));
  installAccountProfile(source, lib, host);
  source.library = 'blake3:' + host.blake3Hex(pack(lib));
  assets.set(sourcePath, {body: pack(source)});
  assets.set(library, {body: pack(lib)});
  const build = async kernel => {
    const run = await boot(host, kernel, assets);
    const result = await run({action: 'rebuild_workspace', context: {view: 'bundle'}});
    assert.ok(!result.isError, JSON.stringify(result.structuredContent).slice(0, 500));
    assert.equal(result.structuredContent.releaseReady, false);
    return result.structuredContent.bundle;
  };
  const first = await build(wasmBytes);
  const bundle = await build(Buffer.from(first.wasmBase64, 'base64'));
  assert.ok(first.wasmBase64 === bundle.wasmBase64, 'Kernel changed between passes');
  assert.ok(bundle.assets['/manager-app.js'].bodyText.includes(accountProfileProgram(source)));
  const child = pack(bundle);
  assert.ok(child.length < 8388608, 'Bundle exceeds 8 MiB: ' + child.length);
  writeFileSync('build/account-profile.json', child);
  console.log(hash(child), child.length, 'delta=' + (child.length - raw.length));
}
