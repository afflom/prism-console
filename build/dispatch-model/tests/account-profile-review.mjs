// Negative controls for the account profile source model and its two
// projections. Every hidden rule or altered arm must fail runtimeReview.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {marker} from '../verifier/account-profile.mjs';
import {accountProfileProgram} from '../verifier/account-profile.mjs';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const raw = fs.readFileSync('build/account-profile.json');
const base = JSON.parse(raw);
const parentRaw = fs.readFileSync('build/draft-signing.json');
assert.equal(sha(parentRaw), '663412174e1e19c1db38825b7628ac9345ee9972c15fc28dc45998503ea5db73');
const source = '/artifacts/prism-workspace-source.json';
const library = '/artifacts/prism-runtime-library.json';
const app = '/manager-app.js';
const edit = (path, change) => bundle => {
  const document = JSON.parse(bundle.assets[path].bodyText);
  change(document);
  bundle.assets[path] = {...bundle.assets[path], bodyText: JSON.stringify(document)};
};
const text = (path, from, to) => bundle => {
  const body = bundle.assets[path].bodyText;
  assert.equal(body.split(from).length, 2, from);
  bundle.assets[path] = {...bundle.assets[path], bodyText: body.replace(from, () => to)};
};
const both = (...steps) => bundle => steps.forEach(step => step(bundle));
const program = accountProfileProgram(JSON.parse(base.assets[source].bodyText));
const model = {display: 'display.lockedPill'};
const cases = {
  'a changed storage key': edit(source, doc => {
    doc.models['/artifacts/console-ui-model.json'].configuration.accountProfile.storage.preferences = 'other.prefs';
  }),
  'an unknown selection policy': edit(source, doc => {
    doc.models['/artifacts/console-ui-model.json'].configuration.accountProfile.editable.selectionPolicy = 'unknown';
  }),
  'a reordered selection policy': edit(source, doc => {
    const selection = doc.models['/artifacts/console-ui-model.json'].configuration.accountProfile.selection;
    selection.orders['issued-first'] = [...selection.orders['issued-first']].reverse();
  }),
  'a changed locked label': edit(source, doc => {
    doc.models['/artifacts/console-ui-model.json'].configuration.accountProfile.display.lockedPill = 'Locked!';
  }),
  'a markup guest label': edit(source, doc => {
    doc.models['/artifacts/console-ui-model.json'].configuration.accountProfile.editable.guest = '<b>guest</b>';
  }),
  'an empty account label': edit(source, doc => {
    doc.models['/artifacts/console-ui-model.json'].configuration.accountProfile.editable.dnd = '';
  }),
  'a marker without a model': edit(source, doc => {
    delete doc.models['/artifacts/console-ui-model.json'].configuration.accountProfile;
  }),
  'a second marker': edit(library, doc => { doc.drivers.controller.push(marker); }),
  'the program pasted in place of the marker': edit(library, doc => {
    const parts = doc.drivers.controller, at = parts.indexOf(marker);
    assert.ok(at >= 0);
    parts[at] = program;
  }),
  'a changed program binding': edit(source, doc => {
    const binding = doc.runtime.services['compiler.controller'].output.bindings
      .find(([name]) => name === 'accountProfilePorts');
    assert.ok(binding[1].$join[0].includes('localStorage.setItem(profile.storage.preferences'));
    binding[1].$join[0] = binding[1].$join[0].replace('localStorage.setItem(profile.storage.preferences', "localStorage.setItem('other.prefs'");
  }),
  'a controller that does not project the profile': edit(source, doc => {
    const t = JSON.stringify(doc.runtime.services['compiler.controller']);
    doc.runtime.services['compiler.controller'] = JSON.parse(t.replace('accountProfilePorts', 'interactions'));
  }),
  'a marker moved outside the account segment': edit(library, doc => {
    const parts = doc.drivers.controller, at = parts.indexOf(marker);
    assert.ok(at >= 0);
    parts.splice(at, 1);
    const target = parts.findIndex(piece => typeof piece === 'string' && piece.startsWith('async function buildBearer'));
    assert.ok(target > 0);
    parts.splice(target + 1, 0, marker);
  }),
  'a changed adapter in the served page only': text(app, 'state.sessionLocked?display.lockedPill:guestLabel', 'state.sessionLocked?"Locked":guestLabel'),
  'a changed authorization write in the served page only': text(app, 'custodyPutMeta(store.activeKey,chosen.publicKeyRaw)', 'custodyPutMeta(store.activeKey,"other")'),
};
const refused = {};
for (const [name, change] of Object.entries(cases)) {
  const copy = {...base, assets: {...base.assets}};
  change(copy);
  assert.throws(() => runtimeReview(copy), error => {
    refused[name] = error.message.split('\n')[0];
    return true;
  }, name);
}
assert.equal(Object.keys(refused).length, Object.keys(cases).length);
const summary = bundle => {
  const review = runtimeReview(bundle);
  const roles = review.callbacks.modules.find(module => module.path === '/manager-app.js')
    .rows.find(row => row.entry === 'ROLES');
  return {
    counts: review.decisions.counts,
    totals: review.callbacks.totals,
    roles: {library: roles.library, mixed: roles.mixed, model: roles.model, callbacks: roles.callbacks.length},
  };
};
const parentBundle = JSON.parse(parentRaw);
const parent = summary(parentBundle);
const current = summary(base);
const editedFile = 'build/account-profile-edited.json';
const editedRaw = fs.existsSync(editedFile) ? fs.readFileSync(editedFile) : null;
const edited = editedRaw ? summary(JSON.parse(editedRaw)) : null;
if (edited) {
  assert.deepEqual(edited.counts, current.counts);
  assert.deepEqual(edited.roles, current.roles);
}
const browserFile = 'build/account-profile-browser.json';
const report = {
  type: 'prism.account-profile.review.v1',
  input: sha(parentRaw),
  image: sha(raw),
  edited: editedRaw ? sha(editedRaw) : null,
  sizes: {parent: parentRaw.length, image: raw.length, edited: editedRaw?.length ?? null},
  counts: {parent: parent.counts, image: current.counts, edited: edited?.counts ?? null},
  roles: {parent: parent.roles, image: current.roles, edited: edited?.roles ?? null},
  totals: {parent: parent.totals, image: current.totals, edited: edited?.totals ?? null},
  browser: fs.existsSync(browserFile) ? JSON.parse(fs.readFileSync(browserFile)) : null,
  refused,
};
if (process.argv.includes('--update'))
  fs.writeFileSync('../../docs/evidence/account-profile-review.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 1));
