// Account selection, profile persistence and custody display regression.
// The emitted adapter functions read the editable UI model; the same 66341217
// child is exercised with default and editor-updated model values.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
import {parse} from 'acorn';
import {boot,loadHost,fixtureDirectory} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const raw = fs.readFileSync('build/account-profile.json');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bundle = JSON.parse(raw);
const model = JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const profileModel = model.configuration.accountProfile;
assert.ok(profileModel, 'accountProfile missing from UI model');
assert.equal(profileModel.editable.selectionPolicy, 'issued-first');
assert.equal(profileModel.editable.guest, 'Guest');
assert.equal(model.configuration.display.account.labels, undefined);
const html = bundle.assets['/index.html'].bodyText;
const pageConfig = JSON.parse(html.match(/<script[^>]*id="uor-model"[^>]*>([\s\S]*?)<\/script>/)[1]);
assert.deepEqual(pageConfig.accountProfile, profileModel);
for (const op of ['setAccountSelectionPolicy', 'setAccountGuestLabel'])
  assert.equal(html.split('value="' + op + '"').length, 2, 'Missing or repeated graphical edit option ' + op);
const code = bundle.assets['/manager-app.js'].bodyText;
const programStart = code.indexOf('const savePrefs=');
const programEnd = code.indexOf('async function buildBearer', programStart);
assert.ok(programStart > 0 && programEnd > programStart);
const program = code.slice(programStart, programEnd);
const tree = parse(program, {ecmaVersion: 'latest', sourceType: 'module'});
assert.deepEqual(tree.body.flatMap(node => node.type === 'FunctionDeclaration' ? [node.id.name] :
  node.declarations?.[0]?.id?.name ? [node.declarations[0].id.name] : []),
['savePrefs', 'saveProfileLocal', 'renderAvatarWidgets', 'syncQuickControls', 'renderCustodySummary', 'loadExistingCustody']);

const baseState = () => ({
  route: 'home', sessionLocked: false, custody: null, custodyUnissued: false, vaultKeys: [],
  storagePersisted: false, issuance: null, anchor: null, _whoRefreshed: 'preloaded',
  profile: {displayName: '', handle: 'Guest', avatarDataUrl: '', bio: '', link: '', visibility: 'everyone', orgs: [], contacts: [], providers: []},
  dnd: false, muteStreams: false, presence: 'available', channels: {streams: true, updates: true, assistants: true},
  themeMode: 'light', contrast: 'standard', motion: 'standard', fontScale: 'standard',
});
function runtime(profile, {keys = [], custody = new Map(), state = baseState(), who = null, guestLabel, editable} = {}) {
  const config = structuredClone(pageConfig);
  config.accountProfile = structuredClone(profile);
  if (guestLabel !== undefined) config.accountProfile.editable.guest = guestLabel;
  if (editable) Object.assign(config.accountProfile.editable, editable);
  const local = new Map(), session = new Map(), texts = {}, elements = new Map(), writes = [];
  const element = id => {
    if (!elements.has(id)) elements.set(id, {id, hidden: false, src: '', textContent: '', value: '',
      attributes: {}, setAttribute(key, value) { this.attributes[key] = String(value); },
      removeAttribute(key) { delete this.attributes[key]; }});
    return elements.get(id);
  };
  const sandbox = {
    config, state, Promise, JSON, Object, String, Boolean, Number, Math, Error, Array,
    localStorage: {setItem: (key, value) => local.set(key, String(value))},
    sessionStorage: {getItem: key => session.get(key) ?? null, setItem: (key, value) => session.set(key, String(value))},
    navigator: {storage: {persist: () => Promise.resolve(true)}},
    custodyGetAllVaultKeys: async () => keys,
    custodyGet: async key => custody.get(key) ?? null,
    custodyPutMeta: async (key, value) => { writes.push([key, value]); return true; },
    el: element,
    txt: (id, value) => { texts[id] = String(value); },
    roleLabel: (role, ok) => ok ? String(role || 'contributor') : 'Guest',
    renderAccountProgress: () => {}, renderAccountView: () => {}, renderHome: () => {},
    syncPersonalPrismsIntoDrawer: async () => {}, hydrateUserAccountFromRekor: async () => {},
    loadConnectedAgents: async () => {},
    gql: async query => {
      assert.equal(query, '{ whoAmI }');
      return who ?? {whoAmI: {authenticated: false}};
    },
  };
  const api = vm.runInNewContext(program + '\n;({savePrefs,saveProfileLocal,renderAvatarWidgets,syncQuickControls,renderCustodySummary,loadExistingCustody})',
    sandbox, {timeout: 2000});
  return {api, state, local, session, texts, elements, writes};
}

const k1 = 'A'.repeat(43), k2 = 'B'.repeat(43);
const issued1 = {certificate: {subject: 'uor://issued-one', publicKey: {raw: k1}}, role: 'member'};
const issued2 = {certificate: {subject: 'uor://issued-two', publicKey: {raw: k2}}, role: 'maintainer'};
const keys = [{publicKeyRaw: k1, keyPair: {}}, {publicKeyRaw: k2, keyPair: {}}];
const vault = new Map([
  ['uor-issuance', issued2],
  ['vault-issuance:' + k1, issued1],
  ['uor-rekor-anchor', {publicKeyRaw: k1, logIndex: 42}],
  ['uor-profile-v1', {displayName: 'Saved profile'}],
]);

// Default model: active key, then first issued, then issuance certificate, then first.
{
  const {api, state} = runtime(profileModel, {keys, custody: vault});
  assert.equal(await api.loadExistingCustody(), keys[0]);
  assert.equal(state.custody.publicKeyRaw, k1);
  assert.equal(state.issuance.certificate.subject, 'uor://issued-one');
  assert.equal(state.anchor.logIndex, 42);
  assert.equal(state.profile.displayName, 'Saved profile');
  assert.equal(state.vaultKeys.length, 2);
  assert.equal(state.custodyUnissued, false);
}
{
  const active = new Map(vault);
  active.set('active-key-id', k2);
  const {api, state} = runtime(profileModel, {keys, custody: active});
  assert.equal((await api.loadExistingCustody()).publicKeyRaw, k2);
  assert.equal(state.issuance.certificate.subject, 'uor://issued-two');
  assert.equal(state.anchor, null);
}
{
  const missing = new Map(vault);
  missing.set('active-key-id', 'missing-key');
  const {api, state} = runtime(profileModel, {keys, custody: missing});
  assert.equal((await api.loadExistingCustody()).publicKeyRaw, k1);
  assert.equal(state.issuance.certificate.subject, 'uor://issued-one');
}
{
  const {api, state} = runtime(profileModel, {keys, custody: new Map([['uor-profile-v1', {displayName: 'Saved profile'}]])});
  assert.equal((await api.loadExistingCustody()).publicKeyRaw, k1);
  assert.equal(state.issuance, null);
  assert.equal(state.custodyUnissued, true);
  assert.equal(state.anchor, null);
}
{
  const {api, state} = runtime(profileModel, {keys: [], custody: vault});
  assert.equal(await api.loadExistingCustody(), null);
  assert.equal(state.custody, null);
}

// Profile and preference persistence use the model's storage keys and fields.
{
  const {api, state, local, writes} = runtime(profileModel, {keys, custody: vault});
  Object.assign(state, {themeMode: 'dark', contrast: 'high', motion: 'reduced', fontScale: 'large', dnd: true, muteStreams: true, presence: 'focus', channels: {streams: false, updates: true, assistants: false}});
  state.profile.displayName = 'Alice';
  api.savePrefs();
  assert.deepEqual(JSON.parse(local.get('uor.prefs.v1')), {
    themeMode: 'dark', contrast: 'high', motion: 'reduced', fontScale: 'large', dnd: true,
    muteStreams: true, presence: 'focus', channels: {streams: false, updates: true, assistants: false},
  });
  api.saveProfileLocal();
  assert.equal(JSON.parse(local.get('uor.profile.v1')).displayName, 'Alice');
  assert.deepEqual(writes, [['uor-profile-v1', state.profile]]);
}

// Authorization refresh still asks whoAmI once for the chosen key and only
// records the certificate when the response carries an authenticated URI.
{
  const who = {whoAmI: {authenticated: true, uri: 'uor://afflom', role: 'maintainer'},
    _meta: {'uor/authenticatedActor': {claims: ['uor://scope/read']}}};
  const {api, state, writes} = runtime(profileModel, {keys, custody: vault, who});
  state._whoRefreshed = null;
  assert.equal((await api.loadExistingCustody()).publicKeyRaw, k1);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(state._whoRefreshed, k1);
  assert.equal(state.issuance.certificate.subject, 'uor://afflom');
  assert.equal(state.issuance.certificate.publicKey.raw, k1);
  assert.equal(state.issuance.role, 'maintainer');
  assert.deepEqual(state.issuance.claims, ['uor://scope/read']);
  assert.deepEqual(writes.map(([key]) => key), ['vault-issuance:' + k1, 'uor-issuance', 'active-key-id']);
  assert.equal(writes[0][1], state.issuance);
  assert.equal(writes[1][1], state.issuance);
  assert.equal(writes[2][1], k1);
}
{
  const unissued = new Map([['uor-profile-v1', {displayName: 'Saved profile'}]]);
  const {api, state, session} = runtime(profileModel, {keys, custody: unissued});
  state._whoRefreshed = null;
  assert.equal((await api.loadExistingCustody()).publicKeyRaw, k1);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(state.custodyUnissued, true);
  assert.equal(session.get('uor.unissued.undefined.' + k1), '1');
  assert.equal(state.issuance, null);
}

// Display rules read config.accountProfile; changing the model changes both
// avatar/custody output and the guest labels.
{
  const {api, state, texts} = runtime(profileModel, {keys: [], custody: vault});
  state.sessionLocked = true;
  state.custody = {publicKeyRaw: k1};
  api.renderCustodySummary();
  assert.equal(texts['noti-custody-text'], 'Session locked');
  assert.equal(texts['home-identity-pill'], 'Locked');
  assert.equal(texts['acct-role-pill'], 'Guest');
  assert.equal(texts['acct-identity-summary'], 'Session locked. Click Sign In / Unlock to resume.');
  state.sessionLocked = false; state.custodyUnissued = false;
  state.issuance = issued1; state.vaultKeys = keys; state.route = 'account';
  api.renderCustodySummary();
  assert.equal(texts['noti-custody-text'], 'Signed in as uor://issued-one');
  assert.equal(texts['home-identity-pill'], 'Signed in · uor://issued-one');
  assert.equal(texts['prof-status-pill'], 'Verified · uor://issued-one');
  assert.equal(texts['home-onboarding-summary'], 'Signed in as uor://issued-one (member).');
  assert.equal(texts['acct-identity-summary'], 'uor://issued-one · 2 saved device keys');
}
{
  const edited = structuredClone(profileModel);
  const {api, state, texts} = runtime(edited, {keys: [], custody: vault, guestLabel: 'Visitor'});
  state.sessionLocked = true; state.custody = {publicKeyRaw: k1};
  api.renderCustodySummary();
  assert.equal(texts['acct-role-pill'], 'Visitor');
  assert.equal(texts['pdrawer-display-name'], 'Visitor');
  assert.equal(texts['pdrawer-handle'], 'Session locked');
}
// Existing notification labels keep their defaults and edit through the
// same accountProfile editable map.
{
  const {api, state, texts} = runtime(profileModel, {keys: [], custody: vault});
  api.syncQuickControls();
  assert.equal(texts['set-dnd-btn'], 'Do Not Disturb: Off');
  assert.equal(texts['set-mute-stream-btn'], 'Followed Streams: On');
  assert.equal(texts['set-ch-updates-btn'], 'Updates & Activity: On');
  assert.equal(texts['set-ch-assistants-btn'], 'Assistants: On');
  const edited = runtime(profileModel, {keys: [], custody: vault, editable: {dnd: 'Quiet mode'}});
  edited.api.syncQuickControls();
  assert.equal(edited.texts['set-dnd-btn'], 'Quiet mode: Off');
  assert.equal(edited.texts['set-mute-stream-btn'], 'Followed Streams: On');
}
{
  const {api, state, texts, elements} = runtime(profileModel, {keys: [], custody: vault});
  state.sessionLocked = false; state.custodyUnissued = true; state.custody = {publicKeyRaw: k1}; state.issuance = null; state.vaultKeys = keys;
  api.renderCustodySummary();
  assert.equal(texts['noti-custody-text'], 'Device key ready');
  assert.equal(texts['home-identity-pill'], 'Local key · Local key (AAAAAAAAAA…)');
  assert.equal(texts['acct-role-pill'], 'Guest');
}

// MCP edits change the account profile model and emitted behavior on both engines.
const host = await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded = await host.decodeKernelBundle(bundle, null, bundle.manifest.sha256, 0, new Set(), 'fixture');
const makeSend = portable => boot(host, decoded.wasmBytes, decoded.assets, portable);
const edits = [
  {op: 'setAccountSelectionPolicy', value: 'certificate-first'},
  {op: 'setAccountGuestLabel', value: 'Visitor'},
  {op: 'setDndLabel', value: 'Quiet mode'},
];
const rebuilt = [];
for (const portable of [false, true]) {
  const send = await makeSend(portable);
  for (const bad of [
    {op: 'setAccountSelectionPolicy', value: 'unknown-policy'},
    {op: 'setAccountSelectionPolicy', control: 'selection'},
    {op: 'setAccountGuestLabel', value: ''},
    {op: 'setAccountGuestLabel', value: '<b>visitor</b>'},
    {op: 'setAccountGuestLabel', value: 'x'.repeat(100)},
  ]) {
    const result = await send({action: 'rebuild_workspace', context: {view: 'edit', expectedSource: bundle.manifest.sourceBlake3, edits: [bad]}});
    assert.ok(result.isError, 'Invalid profile edit accepted: ' + JSON.stringify(bad));
  }
  const result = await send({action: 'rebuild_workspace', context: {view: 'bundle', expectedSource: bundle.manifest.sourceBlake3, edits}});
  assert.ok(!result.isError, JSON.stringify(result.structuredContent).slice(0, 300));
  assert.deepEqual(result.structuredContent.checkpoint.operations, edits);
  const next = result.structuredContent.bundle;
  const nextModel = JSON.parse(next.assets['/artifacts/console-ui-model.json'].bodyText);
  assert.equal(nextModel.configuration.accountProfile.editable.selectionPolicy, 'certificate-first');
  assert.equal(nextModel.configuration.accountProfile.editable.guest, 'Visitor');
  assert.equal(nextModel.configuration.accountProfile.editable.dnd, 'Quiet mode');
  assert.deepEqual(result.structuredContent.checkpoint.operations, edits);
  rebuilt.push(JSON.stringify(next));
}
assert.equal(rebuilt[1], rebuilt[0], 'Native and portable emitted different edited account models');
const review = runtimeReview(bundle);
const roles = review.callbacks.modules.find(module => module.path === '/manager-app.js').rows.find(row => row.entry === 'ROLES');
assert.equal(roles.library, 0, 'ROLES application callbacks remain');
assert.equal(roles.mixed, 0, 'ROLES mixed callbacks remain');
assert.ok(roles.model >= 18, 'Account profile functions are not model-derived');
assert.equal(review.decisions.counts.modelTargetCallbacks, 645);
const editedBundle = JSON.parse(rebuilt[0]);
const editedModel = JSON.parse(editedBundle.assets['/artifacts/console-ui-model.json'].bodyText).configuration.accountProfile;
const editedConfig = JSON.parse(editedBundle.assets['/index.html'].bodyText.match(/<script[^>]*id="uor-model"[^>]*>([\s\S]*?)<\/script>/)[1]);
assert.deepEqual(editedConfig.accountProfile, editedModel);
fs.writeFileSync('build/account-profile-edited.json', rebuilt[0] + '\n');
const editedReview = runtimeReview(editedBundle);
assert.deepEqual(editedReview.decisions.counts, review.decisions.counts);
const editedRoles = editedReview.callbacks.modules.find(module => module.path === '/manager-app.js').rows.find(row => row.entry === 'ROLES');
assert.deepEqual([editedRoles.library, editedRoles.mixed, editedRoles.callbacks.length], [0, 0, 0]);

// With the edited selection policy, the missing preferred key falls through
// certificate-first instead of issued-first.
{
  const missing = new Map(vault);
  missing.set('active-key-id', 'missing-key');
  const config = structuredClone(editedConfig);
  const state = baseState();
  const local = new Map(), session = new Map(), texts = {}, elements = new Map(), writes = [];
  const element = id => elements.get(id) ?? (elements.set(id, {id, hidden: false, src: '', textContent: '', value: '',
    attributes: {}, setAttribute(k, v) {this.attributes[k] = String(v);}, removeAttribute(k) {delete this.attributes[k];}}), elements.get(id));
  const sandbox = {
    config, state, Promise, JSON, Object, String, Boolean, Number, Math, Error, Array,
    localStorage: {setItem: (k, v) => local.set(k, String(v))},
    sessionStorage: {getItem: k => session.get(k) ?? null, setItem: (k, v) => session.set(k, String(v))},
    navigator: {}, custodyGetAllVaultKeys: async () => keys,
    custodyGet: async key => missing.get(key) ?? null,
    custodyPutMeta: async (key, value) => {writes.push([key, value]); return true;},
    el: element, txt: (id, v) => {texts[id] = String(v)}, roleLabel: (r, ok) => ok ? String(r || 'contributor') : 'Guest',
    renderAccountProgress: () => {}, renderAccountView: () => {}, renderHome: () => {},
    syncPersonalPrismsIntoDrawer: async () => {}, hydrateUserAccountFromRekor: async () => {}, loadConnectedAgents: async () => {},
    gql: async () => ({whoAmI: {authenticated: false}}),
  };
  const editedCode = editedBundle.assets['/manager-app.js'].bodyText;
  const start = editedCode.indexOf('const savePrefs='), end = editedCode.indexOf('async function buildBearer', start);
  const api = vm.runInNewContext(editedCode.slice(start, end) + '\n;({loadExistingCustody})', sandbox, {timeout: 2000});
  assert.equal((await api.loadExistingCustody()).publicKeyRaw, k2);
  assert.equal(state.issuance.certificate.subject, 'uor://issued-two');
}

if (process.argv.includes('--browser')) {
  await import('./fixtures.mjs');
  const {chromium} = await import('playwright');
  const {previewPolicy} = await import('./browser-draft.mjs');
  const kernel = {publisherDirectory: fixtureDirectory(), ...decoded, compiled: await host.compileKernel(decoded.wasmBytes)};
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM});
  try {
    const page = await browser.newPage({serviceWorkers: 'block'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const bundle = JSON.parse(raw);
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== 'https://prism.uor.foundation') return route.abort();
      if (request.method() === 'POST' || bundle.manifest.dynamicPaths.includes(url.pathname)) {
        const response = await host.runKernelRequest(kernel, null,
          new Request(url, {method: request.method(), headers: request.headers(), body: request.postData() ?? undefined}), url);
        return route.fulfill({status: response.status, contentType: 'application/json', body: await response.text()});
      }
      const asset = decoded.assets.get(url.pathname === '/' ? '/index.html' : url.pathname);
      if (!asset) return route.fulfill({status: 404, body: '{}'});
      return route.fulfill({contentType: asset.contentType, body: Buffer.from(asset.body)});
    });
    const {open, go} = await previewPolicy(page, kernel, true);
    const edits = [
      {op: 'setAccountSelectionPolicy', value: 'certificate-first'},
      {op: 'setAccountGuestLabel', value: 'Visitor'},
    ];
    for (const [index, edit] of edits.entries()) {
      if (index) await open();
      await page.locator('#workspace-target').selectOption(edit.op);
      await page.locator('#workspace-value').fill(edit.value);
      await go('preview', /^Previewed/);
      assert.deepEqual(JSON.parse(await page.locator('#comp-output').textContent()).operations, [edit]);
    }
    await open();
    await page.locator('#workspace-target').selectOption('setAccountGuestLabel');
    await page.locator('#workspace-value').fill('<b>visitor</b>');
    await go('preview', /^INVALID_EDIT_TEXT/);
    assert.deepEqual(errors, []);
    fs.writeFileSync('build/account-profile-browser.json', JSON.stringify({
      image: sha(raw), chromium: browser.version(), edits, refused: 'INVALID_EDIT_TEXT',
    }, null, 2) + '\n');
    console.log('Account profile graphical editor preview passed');
  } finally {
    await browser.close();
  }
}
console.log('Account profile model passed: ROLES callbacks 0, edited policy selects certificate-first, guest label emitted');
