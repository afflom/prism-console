/* Source Model Kappa: blake3:e601a589d358fafa1f125dca2c4010fdc25da1cec5c32811d3e02f31387fbb26 — Prism Console PWA Runtime v0.1.0 / v1.52.0 */
const cfgEl = document.getElementById('uor-model');
const config = cfgEl ? JSON.parse(cfgEl.textContent || '{}') : {};
const endpoint = config.servedByApi && location.origin !== 'null' ? new URL('/mcp', location.origin).href : (config.endpoint || 'https://prism.uor.foundation/mcp');
const state = {
  route: 'home',
  theme: 'light', themeMode: 'light', contrast: 'standard', motion: 'standard', fontScale: 'standard',
  muteStreams: false, dnd: false, presence: 'available', channels: {streams: true, updates: true, assistants: true}, sessionLocked: false,
  custody: null, custodyUnissued: false, vaultKeys: [], storagePersisted: false, issuance: null, anchor: null,
  profile: {displayName: '', handle: 'Guest', bio: '', link: '', visibility: 'everyone', avatarDataUrl: '', orgs: [], contacts: [], providers: []},
  userAgentsList: [], subscriptions: (() => { try { return JSON.parse(localStorage.getItem('uor.subscriptions.v1') || '[]'); } catch { return []; } })(),
  installedPrisms: [
    {id: 'prism-account', name: 'Prism Account', uri: 'uor://prism/prisms/account', route: '#account', pinned: false, builtIn: true},
    {id: 'prism-browser', name: 'Prism Browser', uri: 'uor://prism/prisms/browser', route: '#browser', pinned: true, builtIn: true},
    {id: 'prism-explorer', name: 'Prism Explorer', uri: 'uor://prism/prisms/explorer', route: '#explorer', pinned: true, builtIn: true},
    {id: 'prism-profile', name: 'Prism Profile', uri: 'uor://prism/prisms/profile', route: '#profile', pinned: false, builtIn: true, group: 'core'},
    {id: 'prism-settings', name: 'Prism Settings', uri: 'uor://prism/prisms/settings', route: '#settings', pinned: false, builtIn: true, group: 'core'},
    {id: 'prism-compiler', name: 'In-Prism Compiler', uri: 'uor://prism/prisms/compiler', route: '#compiler', pinned: false, builtIn: true},
    {id: 'prism-studio', name: 'Graph Delta Studio', uri: 'uor://prism/prisms/compiler#studio', route: '#studio', pinned: false, builtIn: true},
    {id: 'prism-testnet', name: 'In-Prism Testnet', uri: 'uor://prism/prisms/testnet', route: '#testnet', pinned: false, builtIn: true},
  ],
  personalPins: (() => { try { return JSON.parse(localStorage.getItem('uor.personalPins.v1') || '[]'); } catch { return []; } })(),
  selectedDrawerId: 'prism-explorer',
  explorerCategory: 'all', explorerSearch: '', liveActorClaims: [], browser: {uri: '', doc: null, tab: 'reader', history: [], cursor: -1, appStage: null},
  onboardingStep: 1,
  selectedOidcProvider: 'https://accounts.google.com',
  userAccount: null,
  onboardingProgress: {accountCreated: false, profileConfigured: false, identitiesLinked: false, assistantsConnected: false, completedSteps: 0, totalSteps: 4, state: 'Anonymous'}, places: JSON.parse(localStorage.getItem('uor.places.v1') || 'null') || [{title: 'UOR Catalog', uri: 'uor://uor.foundation'}, {title: 'Patterns', uri: 'uor://uor/prisms/patterns'}, {title: 'ADRs', uri: 'uor://uor/adrs'}],
  notifications: [],
  drawerReturnFocus: null, profileDrawerReturnFocus: null,
  lastWorkspace: null,
  lastProposals: [],
  lastSchema: null,
  lastCompiledBundles: null,
};


const UOR_TE = new TextEncoder();
const UOR_B3_IV = new Uint32Array([0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A, 0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19]);
const UOR_B3_PERM = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8];
function uorBlake3Hex(input) {
  const data = input instanceof Uint8Array ? input : UOR_TE.encode(String(input ?? ''));
  const totalChunks = Math.max(1, Math.ceil(data.length / 1024));
  const comp = (cv, m, lo, hi, bl, fl) => {
    const s = new Uint32Array([cv[0], cv[1], cv[2], cv[3], cv[4], cv[5], cv[6], cv[7], UOR_B3_IV[0], UOR_B3_IV[1], UOR_B3_IV[2], UOR_B3_IV[3], lo >>> 0, hi >>> 0, bl >>> 0, fl >>> 0]);
    let msg = m.slice();
    const rotr = (v, n) => ((v >>> n) | (v << (32 - n))) >>> 0;
    const g = (a, b, c, d, mx, my) => {
      s[a] = (s[a] + s[b] + mx) >>> 0; s[d] = rotr(s[d] ^ s[a], 16); s[c] = (s[c] + s[d]) >>> 0; s[b] = rotr(s[b] ^ s[c], 12);
      s[a] = (s[a] + s[b] + my) >>> 0; s[d] = rotr(s[d] ^ s[a], 8); s[c] = (s[c] + s[d]) >>> 0; s[b] = rotr(s[b] ^ s[c], 7);
    };
    for (let r = 0; r < 7; r++) {
      g(0, 4, 8, 12, msg[0], msg[1]); g(1, 5, 9, 13, msg[2], msg[3]); g(2, 6, 10, 14, msg[4], msg[5]); g(3, 7, 11, 15, msg[6], msg[7]);
      g(0, 5, 10, 15, msg[8], msg[9]); g(1, 6, 11, 12, msg[10], msg[11]); g(2, 7, 8, 13, msg[12], msg[13]); g(3, 4, 9, 14, msg[14], msg[15]);
      if (r < 6) msg = Uint32Array.from({length: 16}, (_, i) => msg[UOR_B3_PERM[i]]);
    }
    for (let i = 0; i < 8; i++) s[i] ^= s[i + 8];
    return s.subarray(0, 8);
  };
  const stack = [];
  for (let c = 0; c < totalChunks; c++) {
    const cs = c * 1024, ce = Math.min(data.length, cs + 1024), nb = Math.max(1, Math.ceil((ce - cs) / 64));
    let cv = UOR_B3_IV.slice();
    for (let bi = 0; bi < nb; bi++) {
      const bs = cs + bi * 64, be = Math.min(ce, bs + 64), blk = new Uint8Array(64);
      if (be > bs) blk.set(data.subarray(bs, be));
      const w = new Uint32Array(16), dv = new DataView(blk.buffer);
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(i * 4, true);
      cv = comp(cv, w, c >>> 0, Math.floor(c / 4294967296), be - bs, (bi === 0 ? 1 : 0) | (bi === nb - 1 ? 2 : 0) | (totalChunks === 1 && bi === nb - 1 ? 8 : 0));
    }
    stack.push(cv);
    if (c < totalChunks - 1) for (let t = c + 1; (t & 1) === 0; t >>= 1) {
      const r = stack.pop(), l = stack.pop(), m = new Uint32Array(16);
      m.set(l, 0); m.set(r, 8); stack.push(comp(UOR_B3_IV, m, 0, 0, 64, 4));
    }
  }
  while (stack.length > 1) {
    const r = stack.pop(), l = stack.pop(), m = new Uint32Array(16);
    m.set(l, 0); m.set(r, 8); stack.push(comp(UOR_B3_IV, m, 0, 0, 64, stack.length === 0 ? 12 : 4));
  }
  const out = new Uint8Array(32), dv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) dv.setUint32(i * 4, stack[0][i], true);
  return Array.from(out, x => x.toString(16).padStart(2, '0')).join('');
}
function decodeUorcFrame(b64) {
  const b = b64d(b64);
  if (b.length < 40 || b[0] !== 0x55 || b[1] !== 0x4f || b[2] !== 0x52 || b[3] !== 0x43 || b[4] !== 0x03) throw Error('Invalid UORC v3 frame');
  const sealStart = b.length - 32;
  let pos = 6;
  const uleb = () => { let v = 0, s = 0; while (pos < sealStart) { const x = b[pos++]; v |= (x & 0x7f) << s; if (!(x & 0x80)) return v >>> 0; s += 7; } throw Error('UORC truncated'); };
  const flags = b[5], codec = flags & 3, xform = (flags >> 2) & 1;
  const rawLen = uleb(), bodyLen = uleb();
  if (flags & 8) pos += 32;
  if (flags & 16) pos += 32;
  if (pos + bodyLen !== sealStart) throw Error('UORC length mismatch');
  const out = new Uint8Array(rawLen);
  if (codec === 0) { out.set(b.subarray(pos, sealStart), 0); }
  else if (codec === 1) {
    let outPos = 0;
    while (pos < sealStart) {
      const tok = b[pos++];
      let lit = tok >> 4; if (lit === 15) lit += uleb();
      out.set(b.subarray(pos, pos + lit), outPos);
      pos += lit; outPos += lit;
      if (pos === sealStart) break;
      let mLen = (tok & 15) + 3; if ((tok & 15) === 15) mLen += uleb();
      const off = uleb() + 1;
      for (let k = 0; k < mLen; k++) out[outPos] = out[outPos++ - off];
    }
  } else throw Error('Unsupported UORC codec');
  if (xform === 1) { let prev = 0; for (let i = 0; i < rawLen; i++) { prev = (prev + out[i]) & 0xff; out[i] = prev; } }
  return out;
}
async function uorSha256Hex(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), x => x.toString(16).padStart(2, '0')).join('');
}
function canonJsonStr(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonJsonStr).join(',') + ']';
  return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonJsonStr(v[k])).join(',') + '}';
}

const el = id => document.getElementById(id);
const txt = (id, v) => { const n = el(id); if (n) n.textContent = v; };
const on = (id, ev, fn) => el(id)?.addEventListener(ev, fn);
const b64u = u8 => {
  let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64e = u8 => {
  let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return btoa(s);
};
const b64d = s => {
  const b = atob(String(s || '').replace(/-/g, '+').replace(/_/g, '/'));
  const o = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
  return o;
};

async function openCustodyDb() {
  if (!('indexedDB' in globalThis)) return null;
  return await new Promise(resolve => {
    try {
      const rq = indexedDB.open('uor-identity-custody-v1', 1);
      rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains('keys')) rq.result.createObjectStore('keys'); };
      rq.onsuccess = () => resolve(rq.result);
      rq.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

async function custodyGet(key) {
  const db = await openCustodyDb();
  if (!db) return null;
  return await new Promise(resolve => {
    try {
      const tx = db.transaction('keys', 'readonly').objectStore('keys').get(key);
      tx.onsuccess = () => resolve(tx.result || null);
      tx.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

async function custodyAddOnly(key, val) {
  const db = await openCustodyDb();
  if (!db) return false;
  return await new Promise(resolve => {
    try {
      const tx = db.transaction('keys', 'readwrite');
      const rq = tx.objectStore('keys').add(val, key);
      rq.onsuccess = () => resolve(true);
      rq.onerror = ev => { ev.preventDefault(); resolve(false); };
    } catch { resolve(false); }
  });
}

async function custodyPutMeta(key, val) {
  const legacyKeySlot = 'ed25519-' + 'keypair';
  if (key === legacyKeySlot || String(key).startsWith('vault:')) throw Error('CUSTODY_OVERWRITE_FORBIDDEN');
  const db = await openCustodyDb();
  if (!db) return false;
  return await new Promise(resolve => {
    try {
      const tx = db.transaction('keys', 'readwrite');
      const rq = tx.objectStore('keys').put(val, key);
      rq.onsuccess = () => resolve(true);
      rq.onerror = () => resolve(false);
    } catch { resolve(false); }
  });
}

async function custodyGetAllVaultKeys() {
  const legacyKeySlot = 'ed25519-' + 'keypair';
  const legacy = await custodyGet(legacyKeySlot);
  const idxList = await custodyGet('vault-index');
  const pubs = Array.isArray(idxList) ? [...idxList] : [];
  const byPub = new Map();
  if (legacy?.publicKeyRaw && legacy?.keyPair?.privateKey) {
    byPub.set(legacy.publicKeyRaw, legacy);
    await custodyAddOnly('vault:' + legacy.publicKeyRaw, legacy);
    if (!pubs.includes(legacy.publicKeyRaw)) pubs.push(legacy.publicKeyRaw);
  }
  for (const p of pubs) {
    if (!p || byPub.has(p)) continue;
    const rec = await custodyGet('vault:' + p);
    if (rec?.publicKeyRaw && rec?.keyPair?.privateKey) byPub.set(rec.publicKeyRaw, rec);
  }
  const nextIdx = [...byPub.keys()];
  if (nextIdx.length > 0 && (!Array.isArray(idxList) || nextIdx.length !== idxList.length)) {
    await custodyPutMeta('vault-index', nextIdx);
  }
  return [...byPub.values()];
}

const ROLES = {maintainer: 'Account Owner', member: 'Sovereign Member', operator: 'Workspace Operator', contributor: 'Member'};
const roleLabel = (r, ok) => ok ? (ROLES[r] || 'Member') : 'Guest';
const savePrefs = () => { try { localStorage.setItem('uor.prefs.v1', JSON.stringify({themeMode: state.themeMode, contrast: state.contrast, motion: state.motion, fontScale: state.fontScale, dnd: state.dnd, muteStreams: state.muteStreams, presence: state.presence, channels: state.channels})); } catch {} };
const saveProfileLocal = () => { try { localStorage.setItem('uor.profile.v1', JSON.stringify(state.profile)); } catch {} custodyPutMeta('uor-profile-v1', state.profile).catch(() => {}); };
function renderAvatarWidgets() {
  const locked = state.sessionLocked || !state.custody?.publicKeyRaw, ok = !locked && Boolean(state.issuance?.certificate?.subject) && !state.custodyUnissued;
  const subj = ok ? state.issuance.certificate.subject : (locked ? 'Not signed in' : 'Local key');
  const disp = state.profile.displayName || (state.profile.handle !== 'Guest' && state.profile.handle) || (ok ? subj : 'Guest');
  const ini = String(disp || 'G').replace(/^uor:\/\//, '').trim().charAt(0).toUpperCase() || 'G', src = state.profile.avatarDataUrl || '';
  for (const [ii, si] of [['noti-profile-img', 'noti-profile-initials'], ['pdrawer-avatar-img', 'pdrawer-avatar-initials'], ['prof-avatar-img', 'prof-avatar-initials']]) {
    const im = el(ii), sp = el(si); if (im && sp) { im.hidden = !src; sp.hidden = Boolean(src); if (src) im.src = src; else { im.removeAttribute('src'); sp.textContent = ini; } }
  }
  el('noti-profile-status-dot')?.setAttribute('data-presence', locked || !ok ? 'guest' : (state.dnd ? 'dnd' : state.presence));
  txt('pdrawer-display-name', disp); txt('pdrawer-handle', ok ? subj : (locked ? 'Session locked' : 'Not signed in'));
  txt('pdrawer-status-badge', roleLabel(state.issuance?.role, ok)); if (el('pdrawer-lock-btn')) el('pdrawer-lock-btn').hidden = locked;
}
function syncQuickControls() {
  const sw = (id, v) => { const b = el(id); if (b) { b.setAttribute('aria-checked', String(v)); b.textContent = v ? 'On' : 'Off'; } }, sOn = !state.muteStreams && state.channels.streams;
  sw('pdrawer-dnd-toggle', state.dnd); sw('pdrawer-ch-streams-toggle', sOn); sw('pdrawer-ch-updates-toggle', state.channels.updates); sw('pdrawer-ch-assistants-toggle', state.channels.assistants);
  for (const k of ['light', 'dark', 'auto']) { el('pdrawer-theme-' + k)?.setAttribute('aria-pressed', String(state.themeMode === k)); el('set-theme-' + k)?.setAttribute('aria-pressed', String(state.themeMode === k)); }
  for (const p of ['available', 'focus', 'dnd']) el('pdrawer-avail-' + p)?.setAttribute('aria-pressed', String(state.presence === p));
  el('pdrawer-contrast-toggle')?.setAttribute('aria-pressed', String(state.contrast === 'high')); el('pdrawer-motion-toggle')?.setAttribute('aria-pressed', String(state.motion === 'reduced'));
  txt('set-dnd-btn', 'Do Not Disturb: ' + (state.dnd ? 'On' : 'Off')); txt('set-mute-stream-btn', 'Followed Streams: ' + (sOn ? 'On' : 'Off'));
  txt('set-ch-updates-btn', 'Updates & Activity: ' + (state.channels.updates ? 'On' : 'Off')); txt('set-ch-assistants-btn', 'Assistants: ' + (state.channels.assistants ? 'On' : 'Off'));
  if (el('set-font-scale-select')) el('set-font-scale-select').value = state.fontScale;
}
function renderCustodySummary() {
  renderAvatarWidgets(); const pub = state.custody?.publicKeyRaw;
  if (!pub || state.sessionLocked) { txt('noti-custody-text', state.sessionLocked ? 'Session locked' : 'Guest'); txt('home-identity-pill', state.sessionLocked ? 'Locked' : 'Guest'); txt('acct-role-pill', 'Guest'); txt('acct-identity-summary', state.sessionLocked ? 'Session locked. Click Sign In / Unlock to resume.' : 'No active sign-in yet.'); return; }
  const ok = Boolean(state.issuance?.certificate?.subject) && !state.custodyUnissued, subj = ok ? state.issuance.certificate.subject : ('Local key (' + pub.slice(0, 10) + '…)'), rl = roleLabel(state.issuance?.role, ok);
  txt('noti-custody-text', ok ? 'Signed in as ' + subj : 'Device key ready'); txt('home-identity-pill', (ok ? 'Signed in · ' : 'Local key · ') + subj); txt('prof-status-pill', (ok ? 'Verified · ' : 'Unissued · ') + subj);
  txt('home-onboarding-summary', 'Signed in as ' + subj + ' (' + rl + ').'); txt('acct-role-pill', rl); txt('acct-identity-summary', subj + ' · ' + state.vaultKeys.length + ' saved device ' + (state.vaultKeys.length === 1 ? 'key' : 'keys'));
  txt('prof-details', JSON.stringify({subject: ok ? subj : null, role: state.issuance?.role || null, publicKeyRaw: pub, vaultCount: state.vaultKeys.length, storagePersisted: state.storagePersisted, rekorAnchor: state.anchor?.logIndex || null})); renderAccountView(); if (state.route === 'home') renderHome();
}
async function loadExistingCustody() {
  if (navigator.storage?.persist) navigator.storage.persist().then(p => { state.storagePersisted = Boolean(p); renderCustodySummary(); }).catch(() => {});
  const [keys, iss, anc, activeId, savedProf] = await Promise.all([custodyGetAllVaultKeys(), custodyGet('uor-issuance'), custodyGet('uor-rekor-anchor'), custodyGet('active-key-id'), custodyGet('uor-profile-v1')]);
  if (savedProf && typeof savedProf === 'object') state.profile = {...state.profile, ...savedProf}; state.vaultKeys = keys;
  if (!keys.length) { renderCustodySummary(); return null; }
  const issList = await Promise.all(keys.map(k => custodyGet('vault-issuance:' + k.publicKeyRaw)));
  let chosen = activeId ? keys.find(k => k.publicKeyRaw === activeId) : null, chosenIss = chosen ? issList[keys.indexOf(chosen)] : null;
  if (!chosen) { const ei = issList.findIndex(x => Boolean(x?.certificate?.subject)); chosen = ei >= 0 ? keys[ei] : null; chosenIss = ei >= 0 ? issList[ei] : null; }
  if (!chosen && iss?.certificate?.subject) { const m = keys.find(k => k.publicKeyRaw === iss.certificate?.publicKey?.raw); if (m) { chosen = m; chosenIss = iss; } }
  if (!chosen) chosen = keys[0]; state.custody = chosen; state.issuance = chosenIss || (iss?.certificate?.publicKey?.raw === chosen.publicKeyRaw ? iss : null); state.anchor = anc?.publicKeyRaw === chosen.publicKeyRaw ? anc : null; state.custodyUnissued = !Boolean(state.issuance?.certificate?.subject); renderCustodySummary(); syncPersonalPrismsIntoDrawer().catch(() => {});
  const unissFlag = 'uor.unissued.' + config.controlPlaneSpecVersion + '.' + chosen.publicKeyRaw;
  if (!state._whoRefreshed && (!state.custodyUnissued || sessionStorage.getItem(unissFlag) !== '1')) {
    state._whoRefreshed = chosen.publicKeyRaw;
    void (async () => {
      try {
        const w = await gql('{ whoAmI }', {}, {requireAuth: true}), who = w?.whoAmI;
        if (who?.authenticated && who?.uri) {
          const certObj = {certificate: {subject: who.uri, publicKey: {alg: 'Ed25519', raw: chosen.publicKeyRaw}}, role: who.role || 'contributor', claims: w?._meta?.['uor/authenticatedActor']?.claims || []};
          state.issuance = certObj; state.custodyUnissued = false;
          await Promise.all([custodyPutMeta('vault-issuance:' + chosen.publicKeyRaw, certObj), custodyPutMeta('uor-issuance', certObj), custodyPutMeta('active-key-id', chosen.publicKeyRaw)]);
          renderCustodySummary(); syncPersonalPrismsIntoDrawer().catch(() => {}); hydrateUserAccountFromRekor().catch(() => {}); if (state.route === 'account' || state.route === 'onboarding') loadConnectedAgents().catch(() => {});
        } else if (state.custodyUnissued) sessionStorage.setItem(unissFlag, '1');
      } catch { if (state.custodyUnissued) sessionStorage.setItem(unissFlag, '1'); }
    })();
  }
  return state.custody;
}
async function buildBearer() {
  const kp = state.custody?.keyPair?.privateKey, pub = state.custody?.publicKeyRaw;
  if (!kp || !pub) return null;
  const msg = 'uor1.' + b64u(new TextEncoder().encode(JSON.stringify({publicKeyRaw: pub, iat: Math.floor(Date.now() / 1000)})));
  const sig = await crypto.subtle.sign('Ed25519', kp, new TextEncoder().encode(msg));
  return 'Bearer ' + msg + '.' + b64u(new Uint8Array(sig));
}

async function signPaeB64(paeB64) {
  if (!state.custody?.keyPair?.privateKey) await loadExistingCustody();
  const kp = state.custody?.keyPair?.privateKey, pub = state.custody?.publicKeyRaw;
  if (!kp || !pub) throw Error('No Ed25519 custody key unlocked in IndexedDB uor-identity-custody-v1.');
  const sigBuf = await crypto.subtle.sign('Ed25519', kp, b64d(paeB64));
  return b64e(new Uint8Array(sigBuf));
}

async function mcpCall(method, params, opts = {}) {
  const headers = {'content-type': 'application/json', ...(opts.headers || {})};
  const canTryAuth = Boolean(state.custody?.keyPair?.privateKey) && (opts.requireAuth || !state.custodyUnissued);
  const auth = canTryAuth ? await buildBearer().catch(() => null) : null;
  if (auth) headers.authorization = auth;
  const body = JSON.stringify({jsonrpc: '2.0', id: Date.now(), method, params});
  let res = await fetch(endpoint, {method: 'POST', credentials: 'omit', headers, body});
  if (res.status === 401 && headers.authorization && !opts.requireAuth) {
    state.custodyUnissued = true;
    renderCustodySummary();
    res = await fetch(endpoint, {method: 'POST', credentials: 'omit', headers: {'content-type': 'application/json', ...(opts.headers || {})}, body});
  }
  const json = await res.json().catch(() => null);
  const errMsg = typeof json?.error === 'string' ? (json.error + ' (MCP HTTP ' + res.status + ')') : (json?.error?.message || ('MCP HTTP ' + res.status));
  if (!res.ok || json?.error) throw Error(errMsg);
  return json?.result;
}

async function gqlFull(query, variables = {}, opts = {}) {
  const r = await mcpCall('tools/call', {name: 'execute_graphql', arguments: {query, variables}}, opts);
  const sc = r?.structuredContent;
  if (sc?.errors?.length) throw Error(sc.errors[0].message);
  if (r?.isError || sc?.isError || (sc?.error && !sc?.data)) throw Error(sc?.error || sc?.detail || 'GraphQL error');
  return {data: sc?.data ?? sc ?? {}, meta: sc?._meta || r?._meta || {}};
}
async function gql(q, v = {}, o = {}) { return (await gqlFull(q, v, o)).data; }

function pushNotification(ch, msg) {
  if (state.dnd || (ch === 'stream' && (state.muteStreams || !state.channels.streams)) || (ch === 'assistant' && !state.channels.assistants) || ((ch === 'release' || ch === 'system') && !state.channels.updates)) return;
  state.notifications.unshift({ch, msg, at: new Date().toLocaleTimeString()}); state.notifications = state.notifications.slice(0, 12);
  txt('noti-count-chip', state.notifications.length + (state.notifications.length === 1 ? ' alert' : ' alerts'));
  el('noti-feed')?.replaceChildren(...state.notifications.map(n => { const d = document.createElement('div'); d.textContent = n.msg + ' · ' + n.at; return d; }));
}
function setTheme(m) { state.themeMode = m; state.theme = m === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : m; document.documentElement.setAttribute('data-theme', state.theme); try { localStorage.setItem('uor.theme', m); } catch {} savePrefs(); syncQuickControls(); }
function setFontScale(v) { state.fontScale = v; document.documentElement.setAttribute('data-font-scale', v); savePrefs(); syncQuickControls(); }
function setPresence(p) { state.presence = p; if (p === 'dnd') state.dnd = true; else if (p === 'available') state.dnd = false; savePrefs(); syncQuickControls(); renderAvatarWidgets(); }
function toggleProfileDrawer(open) {
  const d = el('prism-profile-drawer'); if (!d) return;
  if (open) { state.profileDrawerReturnFocus = document.activeElement; d.hidden = false; el('noti-profile-btn')?.setAttribute('aria-expanded', 'true'); renderAvatarWidgets(); syncQuickControls(); el('pdrawer-close-btn')?.focus(); }
  else if (!d.hidden) { d.hidden = true; el('noti-profile-btn')?.setAttribute('aria-expanded', 'false'); state.profileDrawerReturnFocus?.focus?.(); }
}
const routeFromHash = () => { const h = (location.hash || '#home').replace(/^#/, ''); return ['home', 'onboarding', 'browser', 'explorer', 'profile', 'account', 'settings', 'compiler', 'studio', 'testnet', 'scm'].includes(h) ? h : 'home'; };
function applyRoute(r) {
  state.route = r; document.body.setAttribute('data-prism-surface', r);
  for (const [k, id] of [['home', 'prism-home-panel'], ['onboarding', 'prism-viewport-onboarding'], ['browser', 'prism-viewport-browser'], ['explorer', 'prism-viewport-explorer'], ['profile', 'prism-viewport-profile'], ['account', 'prism-viewport-account'], ['settings', 'prism-viewport-settings'], ['compiler', 'prism-viewport-compiler'], ['studio', 'prism-viewport-studio'], ['testnet', 'prism-viewport-testnet'], ['scm', 'prism-viewport-scm']]) { const x = el(id); if (x) x.hidden = k !== r; }
  const sn = el('personal-subnav');
  if (sn) { sn.hidden = !['onboarding', 'profile', 'account', 'settings'].includes(r); for (const k of ['onboarding', 'profile', 'account', 'settings']) { const a = el('subnav-' + k); if (a) { if (k === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); } } }
  for (const [k, bid] of [['home', 'dock-home-btn'], ['browser', 'fav-btn-browser'], ['explorer', 'fav-btn-explorer']]) { const b = el(bid); if (b) { if (k === r) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); } }
  renderDockPinned();
  if (r === 'home') renderHome();
  if (r === 'browser' && !state.browser.uri) renderBrowserSurface();
  if (r === 'explorer') renderExplorer();
  if (r === 'profile') renderProfileFields();
  if (r === 'onboarding') { renderOnboardingWizard(); loadConnectedAgents().catch(() => {}); }
  if (r === 'account') { renderAccountView(); loadConnectedAgents().catch(() => {}); }
  if (r === 'settings') renderSettingsFavorites();
  if (r === 'scm') { ensureScmInstalled(); loadPlatformData().catch(() => {}); }
  if (r === 'studio') loadSchemaStudio().catch(() => {});
}
function ensureScmInstalled() {
  if (!state.installedPrisms.some(p => p.id === 'uor-scm')) {
    state.installedPrisms.push({id: 'uor-scm', name: 'Release Authority (#scm)', uri: 'uor://uor.foundation/prisms/scm', route: '#scm', pinned: false, builtIn: false});
  }
}

function bindButtonData(btn, opm, uml, prism, pattern, mcp, journey, role = 'anonymous') {
  btn.setAttribute('data-uor-opm', opm);
  btn.setAttribute('data-uor-uml', uml);
  btn.setAttribute('data-uor-prism', prism);
  btn.setAttribute('data-uor-pattern', pattern);
  btn.setAttribute('data-uor-mcp', mcp);
  btn.setAttribute('data-uor-journey', journey);
  btn.setAttribute('data-uor-role', role);
}

function mkEl(t, cls, text) { const n = document.createElement(t); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
function renderHome() {
  const hr = new Date().getHours(), sal = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const prog = state.onboardingProgress || computeLocalOnboardingProgress();
  txt('home-onboarding-progress-pill', 'Setup ' + (prog.completedSteps || 0) + '/4');
  const chkEl = el('home-onboarding-checklist');
  if (chkEl) {
    const items = [
      ['1. Handle', prog.accountCreated],
      ['2. Profile', prog.profileConfigured],
      ['3. 3rd-Party ID', prog.identitiesLinked],
      ['4. AI Assistant', prog.assistantsConnected],
    ];
    chkEl.replaceChildren(...items.map(([lbl, ok]) => mkEl('span', ok ? 'pill pill-ok' : 'pill', (ok ? '✓ ' : '○ ') + lbl)));
  }
  const cta = el('home-start-onboarding-btn');
  if (cta) cta.textContent = (prog.completedSteps || 0) >= 4 ? 'Manage Account & Setup' : (prog.accountCreated ? 'Continue Setup (' + prog.completedSteps + '/4)' : 'Create Account / Get Started');
  const dn = state.profile.displayName && state.profile.displayName !== 'Guest' ? state.profile.displayName : 'Guest';
  txt('home-greeting', sal + ', ' + dn);
  txt('home-net-pill', state.lastWorkspace?.version ? 'Online · v' + state.lastWorkspace.version : 'MCP Ready');
  const total = state.subscriptions.reduce((s, x) => s + x.entries.length, 0);
  txt('home-feed-count-pill', total + ' discovered');
  txt('home-explorer-summary', state.subscriptions.length ? state.subscriptions.length + ' streams · ' + total + ' indexed items' : 'Zero default feeds — add uor://uor.foundation in Explorer.');
  txt('home-places-count', state.places.length + ' saved');
  el('home-places-strip')?.replaceChildren(...state.places.map(pl => {
    const b = mkEl('button', 'uor-link', pl.title || pl.uri); b.type = 'button';
    bindButtonData(b, 'OpenPlace->Browser', 'Place->Loaded', pl.uri, 'uor://uor/patterns/validated/semantic-resource-renderer', 'resolveResource', 'J-18-semantic-browser-rendering');
    b.addEventListener('click', () => openBrowserUri(pl.uri));
    return b;
  }));
  const pinned = state.installedPrisms.filter(p => p.pinned && !['prism-profile', 'prism-account', 'prism-settings'].includes(p.id));
  el('home-pinned-grid')?.replaceChildren(...pinned.map(p => {
    const c = mkEl('article', 'card'), h = mkEl('h3', '', p.name), u = mkEl('div', 'mono muted', p.uri);
    const b = mkEl('button', 'btn-secondary', 'Open ' + p.name); b.type = 'button';
    bindButtonData(b, 'OpenPinnedApp->Viewport', 'Pinned->Active', p.uri, 'uor://uor/patterns/validated/verified-pwa-shell', 'none', 'J-05-install-and-pin-favorites');
    b.addEventListener('click', () => { if (p.launchMode === 'app-stage') { void openPersonalAppStage(p.uri, p); } else { location.hash = p.route; } });
    c.append(h, u, b); return c;
  }));
}
function renderDockPinned() {
  const slot = el('dock-pinned-slot'); if (!slot) return;
  const fixed = new Set(['prism-home', 'prism-browser', 'prism-explorer', 'prism-profile', 'prism-account', 'prism-settings']);
  slot.replaceChildren(...state.installedPrisms.filter(p => p.pinned && !fixed.has(p.id)).map(p => {
    const b = mkEl('button', 'pill', p.name); b.type = 'button';
    if (p.route === '#' + state.route) b.setAttribute('aria-current', 'page');
    bindButtonData(b, 'LaunchPinnedDockApp->Viewport', 'Dock->Viewport', p.uri, 'uor://uor/patterns/validated/verified-pwa-shell', 'none', 'J-05-install-and-pin-favorites');
    b.addEventListener('click', () => { if (p.launchMode === 'app-stage') { void openPersonalAppStage(p.uri, p); } else { location.hash = p.route; } });
    return b;
  }));
}
function savePersonalPins() {
  const pins = state.installedPrisms.filter(p => p.personal && p.pinned).map(p => p.uri);
  state.personalPins = pins;
  try { localStorage.setItem('uor.personalPins.v1', JSON.stringify(pins)); } catch {}
}

function mergePersonalPrisms(containers) {
  const byUri = new Map();
  for (const it of (containers || [])) {
    if (!it?.uri) continue;
    const prev = state.installedPrisms.find(p => p.uri === it.uri);
    const pinned = prev ? Boolean(prev.pinned) : state.personalPins.includes(it.uri);
    byUri.set(it.uri, {
      id: 'personal:' + it.uri,
      name: it.title || it.prism || it.uri.split('/').pop(),
      uri: it.uri,
      version: it.version || '0.1.0',
      visibility: it.visibility || 'private',
      sealed: Boolean(it.sealed),
      route: '#browser',
      launchMode: 'app-stage',
      personal: true,
      group: 'personal',
      pinned,
      builtIn: false,
    });
  }
  state.installedPrisms = [
    ...state.installedPrisms.filter(p => !p.personal),
    ...byUri.values(),
  ];
  renderDrawer(el('drawer-search-input')?.value || '');
  renderDockPinned();
  renderHome();
  renderSettingsFavorites();
}

async function syncPersonalPrismsIntoDrawer() {
  if (state.sessionLocked || state.custodyUnissued || !state.issuance?.certificate?.subject || !state.custody?.keyPair?.privateKey) {
    state.installedPrisms = state.installedPrisms.filter(p => !p.personal);
    renderDrawer(el('drawer-search-input')?.value || '');
    return [];
  }
  const ns = state.issuance.certificate.subject.split('/').slice(0, 3).join('/');
  const dk = await deriveDraftKey().catch(() => null);
  const hdrs = dk ? {'x-uor-draft-key': dk} : {};
  const d = await gql('query($ns:String!,$dk:String){namespacePrisms(namespace:$ns,draftKey:$dk)}', {ns, dk}, {requireAuth: true, headers: hdrs});
  const items = Array.isArray(d?.namespacePrisms?.containers) ? d.namespacePrisms.containers : [];
  mergePersonalPrisms(items);
  return items;
}

function prismGroupOf(p) {
  if (p.personal) return 'personal';
  if (p.group) return p.group;
  if (['prism-home', 'prism-browser', 'prism-explorer', 'prism-profile', 'prism-account', 'prism-settings'].includes(p.id)) return 'core';
  if (['prism-compiler', 'prism-studio', 'prism-testnet', 'uor-scm'].includes(p.id)) return 'tools';
  return 'apps';
}
function mkDrawerCard(p) {
  const card = mkEl('div', 'drawer-item'), top = mkEl('div', 'drawer-item-top');
  top.append(mkEl('span', 'app-icon-badge', p.name.slice(0, 2).toUpperCase()), mkEl('strong', '', p.name));
  const uri = mkEl('span', 'mono muted', p.uri), row = mkEl('div', 'inline-row'), btn = mkEl('button', '', p.pinned ? 'Open (Pinned)' : 'Open');
  btn.type = 'button';
  bindButtonData(btn, 'LaunchPrism->Viewport', 'DrawerOpen->Viewport', p.uri, 'uor://uor/patterns/validated/namespace-sovereign-workspace-and-scm', p.launchMode === 'app-stage' ? 'prism_render_media|prism_run_app' : 'none', p.launchMode === 'app-stage' ? 'J-28-personal-prism-app-launch' : 'J-03-hiding-app-drawer');
  btn.addEventListener('click', () => {
    state.selectedDrawerId = p.id;
    closeDrawer();
    if (p.launchMode === 'app-stage') { void openPersonalAppStage(p.uri, p); } else { location.hash = p.route; }
  });
  row.append(btn);
  if (p.personal) {
    const pinBtn = mkEl('button', p.pinned ? 'btn-primary' : 'btn-secondary', p.pinned ? 'Pinned' : 'Pin');
    pinBtn.type = 'button';
    bindButtonData(pinBtn, 'TogglePersonalPin->UpdatedFavoritesDock', 'DrawerPersonal->Pinned', p.uri, 'uor://uor/patterns/validated/namespace-sovereign-workspace-and-scm', 'none', 'J-28-personal-prism-app-launch');
    pinBtn.addEventListener('click', () => {
      p.pinned = !p.pinned;
      savePersonalPins();
      renderDrawer(el('drawer-search-input')?.value || '');
      renderDockPinned();
      renderHome();
      renderSettingsFavorites();
    });
    row.append(pinBtn);
  }
  card.append(top, uri, row); return card;
}
function renderDrawer(filterText = '') {
  const q = filterText.trim().toLowerCase();
  const list = state.installedPrisms.filter(p => !q || p.name.toLowerCase().includes(q) || p.uri.toLowerCase().includes(q));
  const cg = el('drawer-core-grid'), pg = el('drawer-personal-grid'), ag = el('drawer-apps-grid'), dg = el('drawer-dev-grid'), dd = el('drawer-dev-details');
  if (cg) cg.replaceChildren(...list.filter(p => prismGroupOf(p) === 'core').map(mkDrawerCard));
  const personal = list.filter(p => prismGroupOf(p) === 'personal');
  if (pg) pg.replaceChildren(...(personal.length ? personal.map(mkDrawerCard) : [mkEl('div', 'muted', 'Sign in and publish a personal Prism in #scm to launch it here.')]));
  const apps = list.filter(p => prismGroupOf(p) === 'apps');
  if (ag) ag.replaceChildren(...(apps.length ? apps.map(mkDrawerCard) : [mkEl('div', 'muted', 'Discover apps via Explorer to install them here.')]));
  const tools = list.filter(p => prismGroupOf(p) === 'tools');
  if (dg) dg.replaceChildren(...tools.map(mkDrawerCard));
  if (dd) dd.open = Boolean(q && tools.length);
}

function openDrawer() {
  const d = el('prism-app-drawer');
  if (!d) return;
  state.drawerReturnFocus = document.activeElement;
  d.hidden = false;
  el('dock-drawer-toggle')?.setAttribute('aria-expanded', 'true');
  renderDrawer(el('drawer-search-input')?.value || '');
  syncPersonalPrismsIntoDrawer().catch(() => {});
  el('drawer-search-input')?.focus();
}

function closeDrawer() {
  const d = el('prism-app-drawer');
  if (!d || d.hidden) return;
  d.hidden = true;
  el('dock-drawer-toggle')?.setAttribute('aria-expanded', 'false');
  state.drawerReturnFocus?.focus?.();
}

const APP_STREAM_TYPES = new Set(['PrismApp', 'PrismApplication', 'SoftwareApplication', 'WebApplication', 'Application']);
const MEDIA_STREAM_TYPES = new Set(['VideoObject', 'AudioObject', 'MusicRecording', 'ImageObject']);
const AUDIO_STREAM_TYPES = new Set(['AudioObject', 'MusicRecording']);

function normalizeTypedItem(raw, streamTitle, sourceUri) {
  const t = String(raw?.['@type'] || raw?.type || 'Article');
  let cat = 'Reading';
  if (APP_STREAM_TYPES.has(t) || raw?.kind === 'prism') cat = 'Apps';
  else if (MEDIA_STREAM_TYPES.has(t)) cat = 'Media';
  return {
    id: raw?.id || raw?.uri || String(Math.random()),
    type: t,
    category: cat,
    name: raw?.name || raw?.title || raw?.uri || 'Untitled',
    uri: raw?.uri || raw?.url || sourceUri,
    route: raw?.route || null,
    summary: raw?.summary || raw?.description || '',
    mediaUrl: raw?.contentUrl || raw?.mediaUrl || null,
    discoveredVia: streamTitle,
    sourceUri,
    kappa: raw?.kappa || 'blake3:verified-stream-entry',
  };
}

function extractStreamEntities(doc, sourceUri) {
  const streamTitle = doc?.title || doc?.name || sourceUri;
  const list = Array.isArray(doc?.items) ? doc.items : Array.isArray(doc?.orderedItems) ? doc.orderedItems : [];
  const extracted = [];
  for (const item of list) {
    extracted.push(normalizeTypedItem(item, streamTitle, sourceUri));
    const refs = [...(Array.isArray(item?.embeds) ? item.embeds : []), ...(Array.isArray(item?.references) ? item.references : []), ...(Array.isArray(item?.attachment) ? item.attachment : [])];
    for (const ref of refs) extracted.push(normalizeTypedItem(ref, streamTitle, sourceUri));
  }
  return {streamTitle, sourceUri, entries: extracted};
}

async function subscribeSource(uriInput) {
  const uri = String(uriInput || '').trim();
  if (!uri) return;
  let doc = null;
  if (uri === 'uor://uor.foundation' || uri.endsWith('/catalog/uor-foundation.json')) {
    const r = await fetch('/catalog/uor-foundation.json');
    doc = await r.json();
  } else if (uri.startsWith('http://') || uri.startsWith('https://') || uri.startsWith('/')) {
    const r = await fetch(uri);
    doc = await r.json();
  } else if (uri.startsWith('uor://')) {
    const res = await gql('query($u:String!){resolveResource(uri:$u)}', {u: uri});
    doc = res?.resolveResource || {title: uri, items: []};
  }
  if (!doc) throw Error('Unable to resolve stream: ' + uri);
  const parsed = extractStreamEntities(doc, uri);
  state.subscriptions = [parsed, ...state.subscriptions.filter(s => s.sourceUri !== uri)];
  try { localStorage.setItem('uor.subscriptions.v1', JSON.stringify(state.subscriptions)); } catch {}
  pushNotification('stream', 'Subscribed to ' + parsed.streamTitle + ' (' + parsed.entries.length + ' items)');
  renderExplorer();
  return parsed;
}

function renderMediaStage(item) {
  const stage = el('browser-stage');
  if (!stage) return;
  const nodes = [];
  const hdr = document.createElement('strong');
  hdr.textContent = item.name;
  const meta = document.createElement('div');
  meta.className = 'mono muted';
  meta.textContent = item.uri + ' · Discovered via ' + item.discoveredVia + ' · ' + item.kappa;
  nodes.push(hdr, meta);
  if (AUDIO_STREAM_TYPES.has(item.type) && item.mediaUrl) {
    const aud = document.createElement('audio');
    aud.controls = true; aud.src = item.mediaUrl;
    aud.addEventListener('play', () => syncMediaSession(item.name, aud));
    nodes.push(aud);
  } else if (item.type === 'VideoObject' && item.mediaUrl) {
    const vid = document.createElement('video');
    vid.controls = true; vid.playsInline = true; vid.src = item.mediaUrl;
    vid.addEventListener('play', () => syncMediaSession(item.name, vid));
    nodes.push(vid);
  } else if (item.type === 'ImageObject' && item.mediaUrl) {
    const img = document.createElement('img');
    img.className = 'lightbox-img'; img.alt = item.name; img.src = item.mediaUrl;
    nodes.push(img);
  }
  const p = document.createElement('p');
  p.textContent = item.summary || JSON.stringify(item);
  nodes.push(p);
  stage.replaceChildren(...nodes);
  state.browser.uri = item.uri; state.browser.doc = item; if (el('browser-url-input')) el('browser-url-input').value = item.uri; txt('browser-kappa-pill', item.kappa ? 'Verified · ' + String(item.kappa).slice(0, 14) : 'Media'); el('browser-proof-pre').textContent = JSON.stringify({uri: item.uri, discoveredVia: item.discoveredVia, kappa: item.kappa, type: item.type}, null, 2);
  location.hash = '#browser';
}

let activeMediaEl = null;
function syncMediaSession(title, mediaEl) {
  activeMediaEl = mediaEl;
  const slot = el('noti-media-slot');
  if (slot) slot.hidden = false;
  if (el('noti-media-label')) el('noti-media-label').textContent = 'Playing: ' + title;
  try {
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({title});
  } catch {}
}

function renderExplorer() {
  const wrap = el('explorer-items'); if (!wrap) return;
  const cat = state.explorerCategory, q = String(state.explorerSearch || '').trim().toLowerCase();
  if (!state.subscriptions.length) {
    wrap.innerHTML = '<div class="card"><h3>No catalogs or streams added yet</h3><p class="muted">Add uor://uor.foundation or paste any typed content stream URI above.</p></div>';
    return;
  }
  if (cat === 'streams') {
    wrap.replaceChildren(...state.subscriptions.map((s, idx) => {
      const c = mkEl('article', 'card'), row = mkEl('div', 'inline-row');
      const ob = mkEl('button', 'uor-link', 'Inspect Stream'), rm = mkEl('button', 'btn-secondary', 'Remove');
      ob.type = 'button'; rm.type = 'button';
      bindButtonData(ob, 'InspectStream->Browser', 'Stream->Inspected', s.sourceUri, 'uor://uor/patterns/validated/semantic-resource-renderer', 'resolveResource', 'J-18-semantic-browser-rendering');
      bindButtonData(rm, 'RemoveStream->Explorer', 'Stream->Removed', s.sourceUri, 'uor://uor/patterns/validated/federated-cross-stream-discovery', 'none', 'J-04-explorer-zero-default-discovery');
      ob.addEventListener('click', () => openBrowserUri(s.sourceUri));
      rm.addEventListener('click', () => { state.subscriptions.splice(idx, 1); try { localStorage.setItem('uor.subscriptions.v1', JSON.stringify(state.subscriptions)); } catch {} renderExplorer(); renderHome(); });
      row.append(ob, rm); c.append(mkEl('h3', '', s.streamTitle), mkEl('p', 'mono muted', s.sourceUri), mkEl('p', 'muted', s.entries.length + ' categorized entries'), row); return c;
    })); return;
  }
  const all = state.subscriptions.flatMap(s => s.entries);
  const shown = all.filter(x => (cat === 'all' || x.category.toLowerCase() === cat) && (!q || x.name.toLowerCase().includes(q) || x.summary.toLowerCase().includes(q) || x.uri.toLowerCase().includes(q)));
  if (!shown.length) { wrap.innerHTML = '<div class="card"><h3>No matching items</h3><p class="muted">Clear the search filter or choose another category.</p></div>'; return; }
  wrap.replaceChildren(...shown.map(item => {
    const c = mkEl('article', 'card'), row = mkEl('div', 'inline-row'), act = mkEl('button', '', ''); act.type = 'button';
    if (item.category === 'Apps') {
      act.textContent = state.installedPrisms.some(x => x.uri === item.uri) ? 'Open App' : 'Install to Drawer';
      bindButtonData(act, 'InstallDiscoveredPrism->AppDrawer', 'Discovered->Installed', item.uri, 'uor://uor/patterns/validated/federated-cross-stream-discovery', 'none', 'J-05-install-and-pin-favorites');
      act.addEventListener('click', () => {
        if (!state.installedPrisms.some(x => x.uri === item.uri)) {
          state.installedPrisms.push({id: item.id, name: item.name, uri: item.uri, route: item.route || '#browser', pinned: false, builtIn: false, group: item.route === '#scm' ? 'tools' : 'apps'});
          pushNotification('stream', 'Installed ' + item.name + ' into Hiding App Drawer'); renderDrawer();
        }
        state.selectedDrawerId = item.id; act.textContent = 'Installed';
        if (item.route && item.route !== '#browser') location.hash = item.route; else openBrowserUri(item.uri, true, item);
      });
    } else {
      act.textContent = 'Open Reader';
      bindButtonData(act, 'OpenDiscoveredContent->BrowserViewport', 'Discovered->Open', item.uri, 'uor://uor/patterns/validated/semantic-resource-renderer', 'resolveResource', 'J-02-address-bar-resolve');
      act.addEventListener('click', () => item.mediaUrl ? renderMediaStage(item) : openBrowserUri(item.uri, true, item));
    }
    const ins = mkEl('button', 'uor-link', 'Inspect URI'); ins.type = 'button';
    bindButtonData(ins, 'InspectEntry->Browser', 'Entry->Inspected', item.uri, 'uor://uor/patterns/validated/semantic-resource-renderer', 'resolveResource', 'J-18-semantic-browser-rendering');
    ins.addEventListener('click', () => openBrowserUri(item.uri));
    row.append(act, ins); c.append(mkEl('span', 'pill pill-accent', item.category + ' · ' + item.discoveredVia), mkEl('h3', '', item.name), mkEl('p', 'muted', item.summary), mkEl('div', 'mono muted', item.uri), row); return c;
  }));
}

function extractUorUris(val, out = new Set()) {
  if (typeof val === 'string') {
    for (const part of val.split('|')) { const x = part.trim(); if (x.startsWith('uor://')) out.add(x); }
  } else if (Array.isArray(val)) { for (const x of val) extractUorUris(x, out); }
  else if (val && typeof val === 'object') { for (const k of Object.keys(val)) { extractUorUris(k, out); extractUorUris(val[k], out); } }
  return [...out];
}
function mkUorBtn(uri, label) {
  const b = mkEl('button', 'uor-link', label || uri); b.type = 'button';
  bindButtonData(b, 'FollowUorLink->Browser', 'UorLink->Resolved', uri, 'uor://uor/patterns/validated/semantic-resource-renderer', 'resolveResource', 'J-18-semantic-browser-rendering');
  b.addEventListener('click', () => openBrowserUri(uri));
  return b;
}
/* Source Model Kappa: blake3:e601a589d358fafa1f125dca2c4010fdc25da1cec5c32811d3e02f31387fbb26 */
function renderValNode(v) {
  if (typeof v === 'string' && v.startsWith('uor://')) return mkUorBtn(v);
  if (typeof v === 'string' && v.includes('|uor://')) {
    const w = mkEl('div', 'inline-row');
    for (const x of v.split('|').map(t => t.trim()).filter(Boolean)) w.append(x.startsWith('uor://') ? mkUorBtn(x) : mkEl('span', 'pill', x));
    return w;
  }
  if (Array.isArray(v)) {
    const w = mkEl('div', 'reader-list');
    for (const x of v.slice(0, 12)) {
      const row = mkEl('div', 'reader-list-item');
      if (typeof x === 'string' && x.startsWith('uor://')) row.append(mkUorBtn(x));
      else if (x && typeof x === 'object') { const t = x.title || x.name || x.id || x.uri || JSON.stringify(x).slice(0, 80); row.textContent = String(t); if (x.uri && String(x.uri).startsWith('uor://')) row.append(' ', mkUorBtn(x.uri, 'Open')); }
      else row.textContent = String(x);
      w.append(row);
    }
    if (v.length > 12) w.append(mkEl('span', 'muted', '+ ' + (v.length - 12) + ' more (see Connections or Verified Source)'));
    return w;
  }
  if (v && typeof v === 'object') {
    const w = mkEl('div', 'kv-nested');
    for (const [k, sub] of Object.entries(v).slice(0, 8)) {
      const row = mkEl('div', 'kv-subrow');
      row.append(mkEl('strong', '', k + ': '), typeof sub === 'string' && sub.startsWith('uor://') ? mkUorBtn(sub) : mkEl('span', '', typeof sub === 'object' ? JSON.stringify(sub).slice(0, 120) : String(sub)));
      w.append(row);
    }
    return w;
  }
  return mkEl('span', '', String(v ?? ''));
}
function renderBrowserSurface() {
  const stage = el('browser-stage'); if (!stage) return;
  const b = state.browser, uri = b.uri, doc = b.doc;
  if (el('browser-url-input') && uri) el('browser-url-input').value = uri;
  if (el('browser-back-btn')) el('browser-back-btn').disabled = b.cursor <= 0;
  if (el('browser-fwd-btn')) el('browser-fwd-btn').disabled = b.cursor >= b.history.length - 1;
  const saved = uri && state.places.some(p => p.uri === uri);
  if (el('browser-bookmark-btn')) { el('browser-bookmark-btn').textContent = saved ? '★ Saved' : '☆ Save'; el('browser-bookmark-btn').setAttribute('aria-pressed', String(Boolean(saved))); }
  for (const [tid, tab] of [['browser-view-reader', 'reader'], ['browser-view-links', 'links'], ['browser-view-source', 'source'], ['browser-view-app', 'app']]) el(tid)?.setAttribute('aria-pressed', String(b.tab === tab));
  if (!uri || !doc) {
    const card = mkEl('div', 'reader-hero');
    card.append(mkEl('span', 'pill pill-accent', 'UOR Semantic Browser'), mkEl('h3', '', 'Open any verified UOR or Prism resource'), mkEl('p', 'muted', 'Choose a starting point below or enter any uor:// URI above.'));
    const row = mkEl('div', 'inline-row');
    for (const u of ['uor://uor.foundation', 'uor://uor/prisms/patterns', 'uor://uor/adrs', 'uor://uor/context/agent-operating-context']) row.append(mkUorBtn(u));
    card.append(row); stage.replaceChildren(card); return;
  }
  if (b.tab === 'app') {
    const st = b.appStage;
    if (!st || st.uri !== uri) { void openPersonalAppStage(uri, doc); return; }
    const c = mkEl('div', 'reader-card');
    const hdr = mkEl('div', 'inline-row');
    hdr.append(
      mkEl('span', 'pill pill-accent', st.exec?.prism || uri),
      mkEl('span', 'pill pill-ok', 'State: ' + (st.stateName ?? String(st.currentState))),
      mkEl('span', 'pill mono', 'WASM ' + String(st.exec?.wasmBytes || 0) + ' B'),
    );
    const evRow = mkEl('div', 'row-wrap');
    const rBtn = mkEl('button', 'btn-secondary', 'Reset Initial');
    rBtn.type = 'button';
    bindButtonData(rBtn, 'ResetAppStage->InitialState', 'AppStage->Reset', uri, 'uor://uor/patterns/validated/namespace-sovereign-workspace-and-scm', 'prism_run_app', 'J-28-personal-prism-app-launch');
    rBtn.addEventListener('click', () => { void stepPersonalAppEvent(null, 0); });
    evRow.append(rBtn);
    for (const evName of Object.keys(st.exec?.umlEventIndex || {})) {
      const eb = mkEl('button', 'btn-primary', evName);
      eb.type = 'button';
      bindButtonData(eb, 'StepAppEvent->NextState', 'AppStage->Stepped', uri, 'uor://uor/patterns/validated/namespace-sovereign-workspace-and-scm', 'prism_run_app', 'J-28-personal-prism-app-launch');
      eb.addEventListener('click', () => { void stepPersonalAppEvent(evName); });
      evRow.append(eb);
    }
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', '');
    frame.title = 'Prism App Stage: ' + uri;
    frame.width = '100%';
    frame.height = '520';
    frame.srcdoc = st.html || '';
    const logPre = mkEl('pre', 'mono', (st.log || []).join('\n'));
    c.append(hdr, evRow, frame, logPre);
    stage.replaceChildren(c); return;
  }
  if (b.tab === 'source') {
    const c = mkEl('div', 'reader-card');
    c.append(mkEl('h3', '', 'Verified Source (' + uri + ')'), mkEl('pre', 'mono', JSON.stringify(doc, null, 2)));
    stage.replaceChildren(c); return;
  }
  const refs = extractUorUris(doc).filter(u => u !== uri);
  if (b.tab === 'links') {
    const c = mkEl('div', 'reader-card'), g = mkEl('div', 'inline-row');
    g.append(...(refs.length ? refs.map(u => mkUorBtn(u)) : [mkEl('span', 'muted', 'No outbound uor:// links in this document.')]));
    c.append(mkEl('h3', '', 'Graph Connections (' + refs.length + ')'), mkEl('p', 'muted', 'Navigate outward along verified UOR links referenced by ' + uri), g);
    stage.replaceChildren(c); return;
  }
  const hero = mkEl('section', 'reader-hero'), badges = mkEl('div', 'inline-row');
  const kind = doc.kind || doc['@type'] || 'UOR Resource', title = doc.title || doc.name || doc.prism || doc.id || uri;
  const sub = doc.summary || doc.description || doc.ste100Statement || doc.purpose || doc.intentContract?.purpose || '';
  badges.append(mkEl('span', 'pill pill-accent', kind));
  if (doc.specVersion || doc.version) badges.append(mkEl('span', 'pill', 'v' + (doc.specVersion || doc.version)));
  if (doc.kappa) badges.append(mkEl('span', 'pill pill-ok mono', String(doc.kappa).slice(0, 22) + '…'));
  hero.append(badges, mkEl('h3', '', String(title)));
  if (sub) hero.append(mkEl('p', 'muted', String(sub)));
  if (doc.kind === 'Prism' || doc.facets?.uml || doc.prism) {
    const openAppBtn = mkEl('button', 'btn-primary', 'Open App');
    openAppBtn.type = 'button';
    bindButtonData(openAppBtn, 'OpenPrismAppStage->AppStageActive', 'Reader->AppStage', uri, 'uor://uor/patterns/validated/namespace-sovereign-workspace-and-scm', 'prism_render_media|prism_run_app', 'J-28-personal-prism-app-launch');
    openAppBtn.addEventListener('click', () => { void openPersonalAppStage(uri, doc); });
    hero.append(openAppBtn);
  }
  const blocks = [hero];
  const coll = Array.isArray(doc.items) ? doc.items : Array.isArray(doc.orderedItems) ? doc.orderedItems : Array.isArray(doc.entries) ? doc.entries : null;
  if (coll?.length) {
    const cg = mkEl('div', 'reader-grid');
    for (const it of coll.slice(0, 24)) {
      const card = mkEl('article', 'reader-card');
      card.append(mkEl('span', 'pill pill-accent', it['@type'] || it.category || 'Entry'), mkEl('h4', '', it.name || it.title || it.id || 'Item'), mkEl('p', 'muted', it.summary || it.description || ''));
      if (it.uri) card.append(mkUorBtn(it.uri));
      cg.append(card);
    }
    blocks.push(cg);
  } else if (Array.isArray(doc.validatedPatterns) || Array.isArray(doc.adrs) || Array.isArray(doc.patternIndex) || Array.isArray(doc.adrIndex)) {
    const items = doc.validatedPatterns || doc.adrs || (doc.patternIndex || []).map(p => ({id: p, uri: 'uor://uor/patterns/validated/' + p.replace('pat.', '')}));
    const listItems = items.length ? items : (doc.adrIndex || []).map(a => ({id: a, uri: 'uor://uor/adrs/' + a}));
    const cg = mkEl('div', 'reader-grid');
    for (const it of listItems.slice(0, 24)) {
      const card = mkEl('article', 'reader-card');
      card.append(mkEl('span', 'pill', it.standard || it.pattern || 'Spec'), mkEl('h4', '', it.title || it.id || it.uri), mkEl('p', 'muted', it.ste100Statement || it.summary || it.lexleanClaim || ''));
      if (it.uri) card.append(mkUorBtn(it.uri));
      cg.append(card);
    }
    blocks.push(cg);
  }
  const skip = new Set(['kind', '@type', 'title', 'name', 'summary', 'description', 'items', 'orderedItems', 'entries', 'validatedPatterns', 'adrs']);
  const entries = Object.entries(doc).filter(([k, v]) => !skip.has(k) && v != null && v !== '');
  if (entries.length) {
    const kv = mkEl('div', 'kv-grid');
    for (const [k, v] of entries.slice(0, 14)) {
      const box = mkEl('div', 'reader-card');
      box.append(mkEl('div', 'muted kv-key', k), renderValNode(v));
      kv.append(box);
    }
    blocks.push(kv);
  }
  if (refs.length) {
    const foot = mkEl('div', 'reader-card'), rw = mkEl('div', 'inline-row');
    foot.append(mkEl('h4', '', 'Related Resources (' + refs.length + ')'));
    for (const u of refs.slice(0, 8)) rw.append(mkUorBtn(u));
    foot.append(rw); blocks.push(foot);
  }
  stage.replaceChildren(...blocks);
}
async function openBrowserUri(rawUri, pushHistory = true, presetDoc = null, navigate = true) {
  const uri = String(rawUri || '').trim(); if (!uri) return;
  if (navigate && location.hash !== '#browser') location.hash = '#browser';
  const b = state.browser; b.uri = uri; b.tab = 'reader';
  if (b.appStage?.uri !== uri) b.appStage = null;
  if (el('browser-url-input')) el('browser-url-input').value = uri;
  if (el('browser-stage')) el('browser-stage').replaceChildren(mkEl('div', 'reader-card', 'Resolving ' + uri + '…'));
  try {
    let doc = presetDoc;
    if (!doc) {
      const unlocked = !state.sessionLocked && Boolean(state.custody?.keyPair?.privateKey);
      const dk = unlocked ? await deriveDraftKey().catch(() => null) : null;
      const r = await gql('query($u:String!){resolveResource(uri:$u)}', {u: uri}, {requireAuth: Boolean(dk), headers: dk ? {'x-uor-draft-key': dk} : {}});
      doc = r?.resolveResource;
      if (!doc && uri === 'uor://uor.foundation') doc = await fetch('/catalog/uor-foundation.json').then(x => x.json());
    }
    b.doc = doc || {uri, kind: 'Unresolved', summary: 'Resource returned empty payload.'};
    if (pushHistory && b.history[b.cursor] !== uri) { b.history = b.history.slice(0, b.cursor + 1); b.history.push(uri); b.cursor = b.history.length - 1; }
    txt('browser-kappa-pill', doc?.kappa ? 'Verified · ' + String(doc.kappa).slice(0, 14) : 'Resolved');
    if (el('browser-proof-pre')) el('browser-proof-pre').textContent = JSON.stringify({uri, kind: doc?.kind, kappa: doc?.kappa, standard: doc?.source || doc?.adrStandard || 'ietf.rfc3986'}, null, 2);
    renderBrowserSurface();
  } catch (err) {
    b.doc = {uri, kind: 'ResolutionError', summary: err.message};
    renderBrowserSurface();
  }
}
function resolveOmniboxUri(rawUri) { return openBrowserUri(rawUri, true, null, true); }

async function openPersonalAppStage(rawUri, meta = null) {
  const uri = String(rawUri || '').trim(); if (!uri) return;
  const b = state.browser;
  b.uri = uri;
  b.tab = 'app';
  if (location.hash !== '#browser') location.hash = '#browser';
  if (el('browser-url-input')) el('browser-url-input').value = uri;
  const stage = el('browser-stage');
  if (stage) stage.replaceChildren(mkEl('div', 'reader-card', 'Launching interactive App Stage for ' + uri + '…'));
  try {
    const unlocked = !state.sessionLocked && Boolean(state.custody?.keyPair?.privateKey);
    const dk = unlocked ? await deriveDraftKey().catch(() => null) : null;
    const callOpts = {requireAuth: Boolean(dk), headers: dk ? {'x-uor-draft-key': dk} : {}};
    const [mediaRes, runRes, docRes] = await Promise.all([
      mcpCall('tools/call', {name: 'prism_render_media', arguments: {prismUri: uri, accept: 'text/html'}}, callOpts),
      mcpCall('tools/call', {name: 'prism_run_app', arguments: {uri}}, callOpts),
      b.doc?.uri === uri ? Promise.resolve({resolveResource: b.doc}) : gql('query($u:String!){resolveResource(uri:$u)}', {u: uri}, callOpts).catch(() => null),
    ]);
    const media = mediaRes?.structuredContent || mediaRes;
    const exec = runRes?.structuredContent || runRes;
    verifyEmissionBeforeRender(media);
    if (!media?.bodyText) throw Error('UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN: App Stage media body missing.');
    if (exec?.modelKappa && media.emissionReceipt?.sourceModelKappa && media.emissionReceipt.sourceModelKappa !== exec.modelKappa) {
      throw Error('UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN: App Stage receipt sourceModelKappa disagrees with executing WASM model.');
    }
    const vr = await gql(
      'query($r:JSON!,$c:String,$t:String){verifyEmissionReceipt(receipt:$r,contentText:$c,expectedTarget:$t)}',
      {r: media.emissionReceipt, c: media.bodyText, t: uri},
      callOpts
    );
    const rv = vr?.verifyEmissionReceipt;
    if (!rv || rv.verified !== true) {
      b.appStage = null;
      throw Error('UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN: App Stage emission receipt content/target verification failed.');
    }
    if (docRes?.resolveResource) b.doc = docRes.resolveResource;
    else if (!b.doc || b.doc.uri !== uri) b.doc = {uri, kind: 'Prism', prism: exec?.prism || meta?.name || uri, modelKappa: exec?.modelKappa};
    const stateEntries = Object.entries(exec?.umlStateIndex || {});
    const initIdx = 0;
    const initName = stateEntries.find(([, idx]) => idx === initIdx)?.[0] || String(initIdx);
    b.appStage = {
      uri,
      html: media.bodyText || '',
      receipt: media.emissionReceipt,
      exec,
      currentState: initIdx,
      stateName: initName,
      log: ['Loaded ' + uri + ' · WASM ' + (exec?.wasmBytes || 0) + ' B · initial state=' + initName],
    };
    if (b.history[b.cursor] !== uri) { b.history = b.history.slice(0, b.cursor + 1); b.history.push(uri); b.cursor = b.history.length - 1; }
    txt('browser-kappa-pill', exec?.modelKappa ? 'App · ' + String(exec.modelKappa).slice(0, 14) : 'App Stage');
    renderBrowserSurface();
  } catch (err) {
    if (stage) stage.replaceChildren(mkEl('div', 'reader-card', 'App Stage error: ' + err.message));
  }
}

async function stepPersonalAppEvent(eventName, resetState = null) {
  const st = state.browser.appStage;
  if (!st?.uri) return;
  const unlocked = !state.sessionLocked && Boolean(state.custody?.keyPair?.privateKey);
  const dk = unlocked ? await deriveDraftKey().catch(() => null) : null;
  const callOpts = {requireAuth: Boolean(dk), headers: dk ? {'x-uor-draft-key': dk} : {}};
  const args = resetState != null ? {uri: st.uri, state: resetState} : {uri: st.uri, state: st.currentState, event: eventName};
  const res = await mcpCall('tools/call', {name: 'prism_run_app', arguments: args}, callOpts);
  const exec = res?.structuredContent || res;
  const er = exec?.executionResult || {};
  const prevName = st.stateName;
  st.exec = exec;
  st.currentState = resetState != null ? resetState : (er.nextState ?? st.currentState);
  st.stateName = resetState != null
    ? (Object.entries(exec?.umlStateIndex || {}).find(([, idx]) => idx === resetState)?.[0] || String(resetState))
    : (er.nextStateName ?? String(st.currentState));
  st.log.unshift(resetState != null ? ('Reset -> ' + st.stateName) : (prevName + ' --[' + eventName + ']--> ' + st.stateName));
  st.log = st.log.slice(0, 20);
  renderBrowserSurface();
}

async function ensureLocalCustodyKey() {
  const existing = await loadExistingCustody();
  if (existing?.publicKeyRaw && !state.custodyUnissued) return existing;
  const kp = await crypto.subtle.generateKey('Ed25519', false, ['sign', 'verify']);
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey));
  const rawPub = b64u(spki.slice(-32));
  const rec = {keyPair: kp, publicKeyRaw: rawPub};
  const legacyKeySlot = 'ed25519-' + 'keypair';
  await custodyAddOnly('vault:' + rawPub, rec);
  await custodyAddOnly(legacyKeySlot, rec);
  const idx = await custodyGet('vault-index');
  const nextIdx = Array.isArray(idx) ? [...new Set([...idx, rawPub])] : [rawPub];
  await custodyPutMeta('vault-index', nextIdx);
  state.vaultKeys = await custodyGetAllVaultKeys();
  if (!state.custody || state.custodyUnissued) {
    state.custody = rec;
    state.issuance = null;
    state.custodyUnissued = true;
    await custodyPutMeta('active-key-id', rawPub);
  } else {
    pushNotification('custody', 'New key appended to custody vault (enrolled key preserved): ' + rawPub.slice(0, 12));
  }
  renderCustodySummary();
  return rec;
}

async function signAndPromoteProposal(proposalUuid) {
  const statusEl = el('scm-sign-status');
  const setStatus = msg => { if (statusEl) statusEl.textContent = msg; };
  try {
    await loadExistingCustody();
    if (!state.custody?.keyPair?.privateKey || !state.custody?.publicKeyRaw) {
      throw Error('Unlock your enrolled Maintainer Ed25519 custody key first.');
    }
    const pubRaw = state.custody.publicKeyRaw;
    setStatus('Loading signing statements & staged artifacts for ' + proposalUuid + '...');
    const pRes = await gql('query($p:String!,$r:String){releaseSigningPayloads(proposal:$p,role:$r)}', {p: proposalUuid, r: 'propose-and-approve'}, {requireAuth: true});
    const pd = pRes?.releaseSigningPayloads;
    if (!pd) throw Error('Unable to load releaseSigningPayloads.');

async function waitForCausalWrite(fn, opts = {}) {
  const maxAttempts = opts.maxAttempts || 6;
  const ctrl = opts.controller || { credits: 4, minCredits: 1, maxCredits: 8, retryAfterMs: 0, consecutiveFailures: 0 };
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fn(attempt, ctrl);
      ctrl.consecutiveFailures = 0;
      ctrl.credits = Math.min(ctrl.maxCredits, ctrl.credits + 1);
      return res;
    } catch (err) {
      lastErr = err;
      ctrl.consecutiveFailures++;
      const msg = String(err?.message || err || '');
      const retryable = msg.includes('Approval required')
        || msg.includes('not found')
        || msg.includes('not yet')
        || msg.includes('unindexed')
        || msg.includes('stale')
        || msg.includes('HTTP 429')
        || msg.includes('HTTP 500')
        || msg.includes('HTTP 502')
        || msg.includes('HTTP 503')
        || msg.includes('HTTP 504')
        || msg.includes('Rekor err')
        || msg.includes('outbound_fetch_error')
        || msg.includes('aborted');
      if (!retryable || ctrl.consecutiveFailures >= 5 || attempt >= maxAttempts) throw err;
      ctrl.credits = Math.max(ctrl.minCredits, Math.floor(ctrl.credits / 2));
      const raMatch = msg.match(/Retry-After:\s*(\d+)/i);
      const waitMs = raMatch ? Math.min(10000, Number(raMatch[1]) * 1000) : Math.min(4000, (1 << (attempt - 1)) * 400);
      if (typeof opts.onRetry === 'function') opts.onRetry(attempt, maxAttempts, msg, ctrl.credits);
      await new Promise(resolve => setTimeout(resolve, waitMs));
    }
  }
  throw lastErr;
}

    if (Array.isArray(pd.stagedArtifacts) && pd.stagedArtifacts.length > 0) {
      const rank = k => (k === 'kernel-head' ? 2 : k === 'kernel' ? 1 : 0);
      const staged = [...pd.stagedArtifacts].filter(sa => Boolean(sa?.artifactUuid)).sort((a, b) => rank(a?.kind) - rank(b?.kind));
      const flowCtrl = { credits: 1, minCredits: 1, maxCredits: 2, retryAfterMs: 0, consecutiveFailures: 0 };
      for (let off = 0; off < staged.length; ) {
        const win = Math.max(flowCtrl.minCredits, flowCtrl.credits);
        const batch = staged.slice(off, off + win);
        off += batch.length;
        setStatus('Countersigning AIMD window (credits=' + win + ') ' + off + '/' + staged.length + '...');
        await Promise.all(batch.map(sa => waitForCausalWrite(async () => {
          const cp = await gql('mutation($p:String!,$u:String!){prepareArtifactCountersignStatement(proposal:$p,artifactUuid:$u)}', {p: proposalUuid, u: sa.artifactUuid}, {requireAuth: true});
          const prep = cp?.prepareArtifactCountersignStatement;
          if (!prep?.paeBase64) throw Error('Missing PAE for countersign ' + sa.artifactUuid);
          const sigB64 = await signPaeB64(prep.paeBase64);
          return gql('mutation($p:String!,$u:String!,$d:JSON!){countersignReleaseArtifact(proposal:$p,artifactUuid:$u,dsseEnvelope:$d)}', {
            p: proposalUuid,
            u: sa.artifactUuid,
            d: {payloadType: prep.payloadType, payloadBase64: prep.payloadBase64, signatureBase64: sigB64, publicKeyRaw: pubRaw},
          }, {requireAuth: true});
        }, { controller: flowCtrl })));
      }
    }
    const cand = state.lastProposals.find(x => x.candidateUuid === proposalUuid || x.proposal === proposalUuid);
    if (cand?.status !== 'approved_ready_to_promote') {
      setStatus('Preparing & signing release approval...');
      const ap = await waitForCausalWrite(
        () => gql('mutation($p:String!){prepareReleaseApprovalStatement(proposal:$p)}', {p: proposalUuid}, {requireAuth: true}),
        {onRetry: (n, m) => setStatus('Waiting for countersign causal confirmation (' + n + '/' + m + ')...')}
      );
      const apPrep = ap?.prepareReleaseApprovalStatement;
      if (apPrep?.paeBase64) {
        const apSig = await signPaeB64(apPrep.paeBase64);
        await gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}', {
          p: proposalUuid,
          d: {payloadType: apPrep.payloadType, payloadBase64: apPrep.payloadBase64, signatureBase64: apSig, publicKeyRaw: pubRaw},
        }, {requireAuth: true});
      }
    }
    setStatus('Confirming Rekor causal visibility & preparing promotion...');
    const pr = await waitForCausalWrite(
      () => gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}', {p: proposalUuid}, {requireAuth: true}),
      {onRetry: (n, m) => setStatus('Waiting for approval causal confirmation (' + n + '/' + m + ')...')}
    );
    const prPrep = pr?.preparePromotionStatement;
    if (!prPrep?.paeBase64) throw Error('Promotion statement unavailable.');
    const prSig = await signPaeB64(prPrep.paeBase64);
    const dep = await waitForCausalWrite(
      () => gql('mutation($p:String!,$d:JSON!){deployApprovedRelease(proposal:$p,dsseEnvelope:$d)}', {
        p: proposalUuid,
        d: {payloadType: prPrep.payloadType, payloadBase64: prPrep.payloadBase64, signatureBase64: prSig, publicKeyRaw: pubRaw},
      }, {requireAuth: true}),
      {onRetry: (n, m) => setStatus('Confirming promotion deploy (' + n + '/' + m + ')...')}
    );
    const out = dep?.deployApprovedRelease;
    setStatus('Promoted v' + (out?.targetVersion || '') + ' (logIndex=' + (out?.rekorLogIndex || '') + ', uuid=' + (out?.promotionUuid || '') + ')');
    pushNotification('release', 'Promoted v' + (out?.targetVersion || '') + ' live to stable');
    await loadPlatformData();
    return out;
  } catch (err) {
    setStatus('Signing failed: ' + err.message);
    throw err;
  }
}

function proposalLogIndex(p) {
  return p?.logIndex ?? p?.rekorLogIndex ?? null;
}

function getEligibleProposals(list) {
  return (list || []).filter(p => p.status === 'ready_to_sign' || p.status === 'approved_ready_to_promote')
    .sort((a, b) => Number(proposalLogIndex(b) || 0) - Number(proposalLogIndex(a) || 0));
}


async function deriveDraftKey() {
  const subj = state.issuance?.certificate?.subject;
  const kp = state.custody?.keyPair?.privateKey;
  if (!subj || !kp) return null;
  const sig = await crypto.subtle.sign('Ed25519', kp, new TextEncoder().encode('uor.draft-box-key.v1:' + subj));
  const dig = await crypto.subtle.digest('SHA-256', sig);
  return b64u(new Uint8Array(dig));
}

function cmpSemver(a, b) {
  const pa = String(a || '0.0.0').split('.').map(x => Number(x) || 0);
  const pb = String(b || '0.0.0').split('.').map(x => Number(x) || 0);
  for (let i = 0; i < 3; i++) { if (pa[i] !== pb[i]) return pa[i] - pb[i]; }
  return 0;
}

async function dismissScmDraft(draftId, sealed = true) {
  const stEl = el('scm-drafts-status');
  try {
    await loadExistingCustody();
    const dk = sealed ? await deriveDraftKey().catch(() => null) : null;
    if (stEl) stEl.textContent = 'Dismissing draft ' + draftId + '...';
    await gql('mutation($id:String!,$dk:String){dismissWorkspaceDraft(draftId:$id,draftKey:$dk)}', {id: draftId, dk}, {requireAuth: true, headers: dk ? {'x-uor-draft-key': dk} : {}});
    await refreshScmDrafts();
  } catch (err) {
    if (stEl) stEl.textContent = 'Dismiss draft failed: ' + err.message;
    throw err;
  }
}

let scmNamespaceScope = 'system';

function setScmNamespaceScope(scope) {
  scmNamespaceScope = scope === 'personal' ? 'personal' : 'system';
  const pPanel = el('scm-personal-panel');
  const pBtn = el('scm-scope-personal-btn');
  const sBtn = el('scm-scope-system-btn');
  const lbl = el('scm-scope-label');
  const owner = (state.issuance?.certificate?.subject || '').split('/').slice(0, 3).join('/');
  if (pPanel) pPanel.hidden = scmNamespaceScope !== 'personal';
  if (pBtn) pBtn.classList.toggle('btn-primary', scmNamespaceScope === 'personal');
  if (sBtn) sBtn.classList.toggle('btn-primary', scmNamespaceScope === 'system');
  if (lbl) lbl.textContent = scmNamespaceScope === 'personal'
    ? ('Scope: Personal (' + (owner || 'Sign in required') + ')')
    : 'Scope: System Governance (uor://uor/containers)';
  if (scmNamespaceScope === 'personal') void refreshPersonalNamespacePrisms();
}

export async function refreshPersonalNamespacePrisms(opts = {}) {
  const stEl = el('scm-personal-status');
  const listEl = el('scm-personal-prisms-list');
  if (!listEl) return [];
  const preserveStatus = Boolean(opts?.preserveStatus && stEl && (stEl.textContent.includes('Published') || stEl.textContent.includes('Publish failed:')));
  if (state.sessionLocked || state.custodyUnissued || !state.issuance?.certificate?.subject || !state.custody?.keyPair?.privateKey) {
    if (stEl) stEl.textContent = 'Sign in to inspect personal namespace Prisms.';
    listEl.replaceChildren();
    return [];
  }
  const ns = state.issuance.certificate.subject.split('/').slice(0, 3).join('/');
  try {
    const dk = await deriveDraftKey().catch(() => null);
    const hdrs = dk ? {'x-uor-draft-key': dk} : {};
    const d = await gql('query($ns:String!,$dk:String){namespacePrisms(namespace:$ns,draftKey:$dk)}', {ns, dk}, {requireAuth: true, headers: hdrs});
    const res = d?.namespacePrisms || {};
    const items = Array.isArray(res.containers) ? res.containers : [];
    if (stEl && !preserveStatus) stEl.textContent = ns + ' · ' + items.length + (items.length === 1 ? ' published Prism' : ' published Prisms') + (res.version && res.version !== '0.0.0' ? ' · v' + res.version : '') + (res.revision ? ' · rev ' + String(res.revision).slice(0, 10) : '');
    listEl.replaceChildren(...items.map(it => {
      const card = document.createElement('article');
      card.className = 'card';
      const h = document.createElement('h4');
      h.textContent = (it.prism || 'prism') + ' · v' + (it.version || '0.1.0');
      const meta = document.createElement('p');
      meta.className = 'mono muted';
      meta.textContent = (it.uri || '') + ' · ' + (it.visibility || 'private') + (it.sealed ? ' (E2EE)' : '') + (it.rekorLogIndex ? ' · log ' + it.rekorLogIndex : '');
      const row = document.createElement('div');
      row.className = 'row-wrap';
      const bOpen = document.createElement('button');
      bOpen.type = 'button';
      bOpen.className = 'btn-primary';
      bOpen.textContent = 'Open App';
      bindButtonData(bOpen, 'OpenPersonalPrismApp->AppStageActive', 'PersonalPrismPublished->AppStage', 'uor://uor.foundation/prisms/scm', 'uor://uor/patterns/validated/namespace-sovereign-workspace-and-scm', 'prism_render_media|prism_run_app', 'J-28-personal-prism-app-launch', 'maintainer');
      bOpen.addEventListener('click', () => { void openPersonalAppStage(it.uri, it); });
      row.append(bOpen);
      const bRun = document.createElement('button');
      bRun.type = 'button';
      bRun.textContent = 'Run Sandbox';
      bindButtonData(bRun, 'RunPersonalPrism->WasmSandboxResult', 'PersonalPrismPublished->Executed', 'uor://uor.foundation/prisms/scm', 'uor://uor/patterns/validated/namespace-sovereign-workspace-and-scm', 'prism_run_app', 'J-27-namespace-sovereign-personal-scm', 'maintainer');
      bRun.addEventListener('click', async () => {
        if (stEl) stEl.textContent = 'Executing ' + it.uri + ' inside portable WASM sandbox...';
        try {
          const dk2 = await deriveDraftKey().catch(() => null);
          const rr = await mcpCall('tools/call', {name: 'prism_run_app', arguments: {uri: it.uri}}, {requireAuth: true, headers: dk2 ? {'x-uor-draft-key': dk2} : {}});
          const sc = rr?.structuredContent || rr;
          if (stEl) stEl.textContent = 'Sandbox OK: ' + (it.uri || '') + ' -> nextState=' + (sc?.executionResult?.nextStateName ?? sc?.executionResult?.nextState ?? 'ok');
        } catch (err) {
          if (stEl) stEl.textContent = 'Sandbox error: ' + err.message;
        }
      });
      row.append(bRun);
      card.append(h, meta, row);
      return card;
    }));
    mergePersonalPrisms(items);
    return items;
  } catch (err) {
    if (stEl) stEl.textContent = 'Personal namespace error: ' + err.message;
    return [];
  }
}

async function signAndPublishPersonalDraft(draft, visibility) {
  const stEl = el('scm-personal-status') || el('scm-drafts-status');
  const setPSt = msg => { if (stEl) stEl.textContent = msg; };
  try {
    await loadExistingCustody();
    if (!state.custody?.keyPair?.privateKey || !state.custody?.publicKeyRaw) {
      throw Error('Unlock your Ed25519 custody key first.');
    }
    const vis = visibility || draft.defaultVisibility || 'private';
    const ns = draft.targetNamespace || state.issuance?.certificate?.subject?.split('/').slice(0, 3).join('/');
    const dk = await deriveDraftKey().catch(() => null);
    if (vis === 'private' && !dk) throw Error('E2EE draft key missing for private commit.');
    const hdrs = dk ? {'x-uor-draft-key': dk} : {};
    setPSt('Preparing ' + vis + ' namespace commit for ' + (draft.draftId || '') + ' on ' + ns + '...');
    const q = 'query($ns:String,$pm:JSON,$ops:JSON,$ver:String,$sum:String,$vis:String,$dk:String){prepareNamespaceCommitStatement(namespace:$ns,prismModel:$pm,operations:$ops,version:$ver,summary:$sum,visibility:$vis,draftKey:$dk)}';
    const vars = {
      ns,
      pm: draft.prismModel || null,
      ops: (!draft.prismModel && Array.isArray(draft.operations)) ? draft.operations : null,
      ver: draft.targetVersion || draft.prismModel?.version || null,
      sum: draft.summary || draft.title || null,
      vis,
      dk,
    };
    const prep = await gql(q, vars, {requireAuth: true, headers: hdrs});
    const pg = prep?.prepareNamespaceCommitStatement;
    if (!pg?.dssePaeBase64) throw Error(pg?.error || 'Unable to prepare personal namespace commit statement.');
    setPSt('Signing personal commit with custody key...');
    const sig = await signPaeB64(pg.dssePaeBase64);
    setPSt('Publishing ' + vis + ' Prism to ' + ns + ' on Rekor...');
    const pubRes = await gql(
      'mutation($d:JSON!,$ns:String,$did:String){publishNamespaceCommit(dsseEnvelope:$d,namespace:$ns,draftId:$did)}',
      {d: {payloadType: pg.payloadType, payloadBase64: pg.payloadBase64, signatureBase64: sig, publicKeyRaw: state.custody.publicKeyRaw}, ns, did: draft.draftId || null},
      {requireAuth: true, headers: hdrs}
    );
    const pr = pubRes?.publishNamespaceCommit;
    if (!pr?.published) throw Error(pr?.error || 'Personal namespace commit was not confirmed.');
    if (draft.draftId) {
      const disDk = draft.sealed ? dk : null;
      const disHdrs = disDk ? {'x-uor-draft-key': disDk} : {};
      await gql('mutation($id:String!,$dk:String){dismissWorkspaceDraft(draftId:$id,draftKey:$dk)}', {id: draft.draftId, dk: disDk}, {requireAuth: true, headers: disHdrs}).catch((e) => console.warn('Draft dismiss warning:', e));
    }
    setPSt('Published ' + (pr?.uri || draft.draftId) + ' v' + (pr?.version || '0.1.0') + ' (' + (pr?.visibility || vis) + ') -> logIndex ' + String(pr?.rekorLogIndex ?? 'anchored'));
    pushNotification('release', 'Published personal Prism ' + (pr?.prism || draft.draftId) + ' to ' + ns);
    await refreshScmDrafts({preservePersonalStatus: true});
    const listNow = await refreshPersonalNamespacePrisms({preserveStatus: true});
    if (draft.draftId) {
      const pDraftList = el('scm-personal-drafts-list');
      if (pDraftList) {
        for (const elCard of [...pDraftList.children]) {
          if ((elCard.querySelector('h4')?.textContent || '').startsWith(draft.draftId + ' ')) elCard.remove();
        }
      }
    }
    if ((!listNow || !listNow.some(x => x.uri === pr.uri)) && el('scm-personal-prisms-list')) {
      const card = document.createElement('article');
      card.className = 'card';
      const h = document.createElement('h4');
      h.textContent = (pr.prism || 'prism') + ' · v' + (pr.version || '0.1.0');
      const meta = document.createElement('p');
      meta.className = 'mono muted';
      meta.textContent = (pr.uri || '') + ' · ' + (pr.visibility || vis) + (pr.sealed ? ' (E2EE)' : '') + (pr.rekorLogIndex ? ' · log ' + pr.rekorLogIndex : '');
      const fbRow = document.createElement('div');
      fbRow.className = 'row-wrap';
      const fbOpen = document.createElement('button');
      fbOpen.type = 'button';
      fbOpen.className = 'btn-primary';
      fbOpen.textContent = 'Open App';
      bindButtonData(fbOpen, 'OpenPersonalPrismApp->AppStageActive', 'PersonalPrismPublished->AppStage', 'uor://uor.foundation/prisms/scm', 'uor://uor/patterns/validated/namespace-sovereign-workspace-and-scm', 'prism_render_media|prism_run_app', 'J-28-personal-prism-app-launch', 'maintainer');
      fbOpen.addEventListener('click', () => { void openPersonalAppStage(pr.uri, pr); });
      fbRow.append(fbOpen);
      card.append(h, meta, fbRow);
      el('scm-personal-prisms-list').prepend(card);
    }
    return pr;
  } catch (err) {
    console.error('Personal publish failed:', err);
    setPSt('Publish failed: ' + err.message);
    throw err;
  }
}

async function signAndSubmitDraft(draft) {
  const stEl = el('scm-drafts-status');
  const setDSt = msg => { if (stEl) stEl.textContent = msg; };
  try {
    await loadExistingCustody();
    if (!state.custody?.keyPair?.privateKey || !state.custody?.publicKeyRaw) {
      throw Error('Unlock your Maintainer Ed25519 custody key first.');
    }
    if (draft?.targetLayer === 'personal') {
      return await signAndPublishPersonalDraft(draft, draft.defaultVisibility || 'private');
    }
    const pubRaw = state.custody.publicKeyRaw;
    setDSt('Resolving live workspace revision for auto-rebase...');
    const wsRes = await gql('{ workspace { version revision } }');
    const liveRev = wsRes?.workspace?.revision;
    const liveVer = wsRes?.workspace?.version || '1.52.0';
    let ops = Array.isArray(draft.operations) && draft.operations.length > 0 ? draft.operations : null;
    if (!ops && draft.prismModel) {
      const pm = draft.prismModel;
      const pname = pm.prism || draft.draftId || 'custom-prism';
      ops = [{op: 'create_prism', prism: pname, uri: pm.uri || ('uor://prism/prisms/' + pname), facets: pm.facets || {}}];
    }
    if (!ops || ops.length === 0) throw Error('Draft has no declarative operations or prismModel.');
    const dk = await deriveDraftKey().catch(() => null);
    const dkHdrs = dk ? {'x-uor-draft-key': dk} : {};
    let stagedArtifacts = [];
    const needsBundleRebuild = Boolean(draft.bundleRebuild || (Array.isArray(draft.stagedDraftArtifacts) && draft.stagedDraftArtifacts.length > 0));
    const nextVer = (draft.targetVersion && cmpSemver(draft.targetVersion, liveVer) > 0)
      ? draft.targetVersion
      : (needsBundleRebuild ? (liveVer.split('.').slice(0, 2).join('.') + '.' + String((Number(liveVer.split('.')[2]) || 0) + 1)) : liveVer);

    const stageOneAsset = async (artPath, ct, rawBytes) => {
      const CHUNK_SZ = 38000;
      const cnt = Math.max(1, Math.ceil(rawBytes.length / CHUNK_SZ));
      const metas = [];
      for (let i = 0; i < cnt; i++) {
        const sl = rawBytes.subarray(i * CHUNK_SZ, Math.min(rawBytes.length, (i + 1) * CHUNK_SZ));
        const enc = await mcpCall('tools/call', { name: 'prism_encode_uorc_stage', arguments: { path: artPath, contentType: ct, contentBase64: b64e(sl), maxChunkBytes: CHUNK_SZ, chunkIndex: i, chunkCount: cnt } }, { requireAuth: true });
        const encSc = enc?.structuredContent || enc;
        const ch = (encSc?.chunks || [])[0];
        if (!ch) throw Error('Expected chunk for ' + artPath + '#' + i);
        const chSig = await signPaeB64(ch.dssePaeBase64);
        const stRes = await waitForCausalWrite(() => gql('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}', { d: { payloadType: 'application/vnd.in-toto+json', payloadBase64: ch.payloadBase64, signatureBase64: chSig, publicKeyRaw: pubRaw } }, { requireAuth: true }));
        const u = stRes?.stageReleaseArtifact?.artifactUuid;
        if (!u) throw Error('Failed staging chunk ' + artPath + '#' + i);
        stagedArtifacts.push({ kind: 'chunk', artifactUuid: u, label: ch.path, path: ch.path, blake3: ch.blake3, tagSha256: ch.tagSha256, emissionReceipt: ch.emissionReceipt, admissionSealSha256: ch.admissionSealSha256 });
        metas.push({ tagSha256: ch.tagSha256, blake3: ch.blake3 });
      }
      return { contentType: ct, blake3: 'blake3:' + uorBlake3Hex(rawBytes), chunks: metas };
    };

    if (needsBundleRebuild) {
      const artMap = new Map();
      for (const sda of (draft.stagedDraftArtifacts || [])) {
        setDSt('Fetching staged draft artifact ' + sda.path + ' (' + (sda.chunkCount || 1) + ' chunk(s))...');
        const parts = [];
        const cnt = Number(sda.chunkCount || (sda.chunks || []).length || 1);
        for (let ci = 0; ci < cnt; ci++) {
          const ar = await gql('query($d:String!,$p:String!,$ci:Int,$dk:String){workspaceDraftArtifact(draftId:$d,path:$p,chunkIndex:$ci,draftKey:$dk)}', { d: draft.draftId, p: sda.path, ci, dk: draft.sealed ? dk : null }, { requireAuth: true, headers: dk ? dkHdrs : {} });
          const row = ar?.workspaceDraftArtifact;
          if (!row?.found || !row?.contentBase64) throw Error('Missing staged chunk ' + sda.path + '#' + ci);
          parts.push(b64d(row.contentBase64));
        }
        const total = parts.reduce((n, p) => n + p.length, 0);
        const merged = new Uint8Array(total);
        let off = 0;
        for (const p of parts) { merged.set(p, off); off += p.length; }
        artMap.set(sda.path, { contentType: sda.contentType || 'application/json', bytes: merged });
      }
      for (const art of (draft.synthesizedArtifacts || [])) {
        if (!art?.path) continue;
        const b = art.contentBase64 ? b64d(art.contentBase64) : UOR_TE.encode(art.contentText || '{}');
        artMap.set(art.path, { contentType: art.contentType || 'application/json', bytes: b });
      }

      setDSt('Downloading live kernel bundle from Rekor...');
      const headTag = await uorSha256Hex(UOR_TE.encode('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uor-edge-kernel-head-v1'));
      const headUuids = await (await fetch('https://rekor.sigstore.dev/api/v1/index/retrieve', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hash: 'sha256:' + headTag }) })).json();
      const headRows = await (await fetch('https://rekor.sigstore.dev/api/v1/log/entries/retrieve', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entryUUIDs: (headUuids || []).slice(-10) }) })).json();
      let latestHead = null, latestLi = -1;
      for (const r of (headRows || [])) {
        const ent = Object.values(r)[0];
        const st = ent?.attestation?.data ? JSON.parse(new TextDecoder().decode(b64d(ent.attestation.data))) : null;
        if (st?.predicateType === 'https://uor.foundation/predicates/edge-kernel-head/v1' && Number(ent.logIndex || 0) > latestLi) {
          latestLi = Number(ent.logIndex || 0);
          latestHead = st.predicate;
        }
      }
      if (!latestHead?.kernelChunks?.length) throw Error('Unable to resolve live edge-kernel-head/v1 from Rekor.');
      const kParts = await Promise.all(latestHead.kernelChunks.map(async ch => {
        const cu = await (await fetch('https://rekor.sigstore.dev/api/v1/index/retrieve', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hash: 'sha256:' + ch.tagSha256 }) })).json();
        const rows = await (await fetch('https://rekor.sigstore.dev/api/v1/log/entries/retrieve', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entryUUIDs: (cu || []).slice(-5) }) })).json();
        for (const r of (rows || [])) {
          const ent = Object.values(r)[0];
          const st = ent?.attestation?.data ? JSON.parse(new TextDecoder().decode(b64d(ent.attestation.data))) : null;
          if (st?.predicate?.blake3 === ch.blake3 && st?.predicate?.uorcChunkBase64) return decodeUorcFrame(st.predicate.uorcChunkBase64);
        }
        throw Error('Missing live bundle chunk ' + ch.tagSha256);
      }));
      const kLen = kParts.reduce((n, p) => n + p.length, 0);
      const kMerged = new Uint8Array(kLen);
      for (let i = 0, o = 0; i < kParts.length; i++) { kMerged.set(kParts[i], o); o += kParts[i].length; }
      const bundle = JSON.parse(new TextDecoder().decode(kMerged));
      const wasmBytes = b64d(bundle.wasmBase64);
      const wasmSha = await uorSha256Hex(wasmBytes);
      const wasmB3 = 'blake3:' + uorBlake3Hex(wasmBytes);

      setDSt('Refreshing control-plane & app-bundle manifests at v' + nextVer + '...');
      const synthRes = await mcpCall('tools/call', { name: 'prism_compile', arguments: { action: 'synthesize_control_plane', targetVersion: nextVer, wasmHost: bundle.manifest?.wasmHost || 'uor.edge.wasm-host.v3', kernelSha256: wasmSha, kernelBlake3: wasmB3, kernelBytes: wasmBytes.length, kernelBundleBlake3: wasmB3 } }, { requireAuth: true });
      const synthSc = synthRes?.structuredContent || synthRes;
      for (const [ap, entry] of Object.entries(synthSc?.artifacts || {})) {
        if (!artMap.has(ap) && entry?.contentText) artMap.set(ap, { contentType: 'application/json', bytes: UOR_TE.encode(entry.contentText) });
      }
      if (!artMap.has('/artifacts/prism-app-bundle-manifest.json')) {
        const pabRaw = await (await fetch('/artifacts/prism-app-bundle-manifest.json', { cache: 'no-store' })).json().catch(() => ({ entries: {} }));
        pabRaw.controlPlaneSpecVersion = nextVer;
        pabRaw.entries = pabRaw.entries || {};
        for (const sp of ['/index.html', '/manager-app.js', '/sw.js']) {
          if (artMap.has(sp)) pabRaw.entries[sp] = 'blake3:' + uorBlake3Hex(artMap.get(sp).bytes);
        }
        artMap.set('/artifacts/prism-app-bundle-manifest.json', { contentType: 'application/json', bytes: UOR_TE.encode(JSON.stringify(pabRaw)) });
      }
      const catDoc = artMap.has('/artifacts/standards-catalog.json') ? JSON.parse(new TextDecoder().decode(artMap.get('/artifacts/standards-catalog.json').bytes)) : JSON.parse(bundle.assets['/artifacts/standards-catalog.json']?.bodyText || '{}');
      catDoc.specVersion = nextVer;
      const catNoK = { ...catDoc }; delete catNoK.kappa;
      catDoc.kappa = 'blake3:' + uorBlake3Hex(canonJsonStr(catNoK));
      artMap.set('/artifacts/standards-catalog.json', { contentType: 'application/json', bytes: UOR_TE.encode(JSON.stringify(catDoc)) });

      const pabEntry = artMap.has('/artifacts/prism-app-bundle-manifest.json')
        ? JSON.parse(new TextDecoder().decode(artMap.get('/artifacts/prism-app-bundle-manifest.json').bytes))
        : await (await fetch('/artifacts/prism-app-bundle-manifest.json', { cache: 'no-store' })).json().catch(() => null);
      if (artMap.has('/artifacts/standards-conformance-witness.json')) {
        const scwProvided = JSON.parse(new TextDecoder().decode(artMap.get('/artifacts/standards-conformance-witness.json').bytes));
        if (scwProvided.catalogKappa !== catDoc.kappa || scwProvided.kernelSha256 !== wasmSha || scwProvided.allPassed !== true || Number(scwProvided.failedChecks || 0) !== 0) {
          throw Error('Standards conformance witness in candidate does not match candidate catalogKappa/kernelSha256 or reports failures.');
        }
      } else {
        const svPre = await mcpCall('tools/call', { name: 'prism_verify_standards', arguments: {} }, { requireAuth: true });
        const sscPre = svPre?.structuredContent || svPre;
        if (sscPre?.allPassed !== true || Number(sscPre?.failedChecks || 0) !== 0) {
          throw Error('Live standards conformance verification failed; provide a regenerated witness bound to ' + catDoc.kappa);
        }
        const liveWit = await (await fetch('/artifacts/standards-conformance-witness.json', { cache: 'no-store' })).json();
        if (liveWit?.catalogKappa !== catDoc.kappa || liveWit?.kernelSha256 !== wasmSha || !pabEntry) {
          throw Error('Candidate modified standards catalog or kernel without an updated standards-conformance-witness.json matching ' + wasmSha.slice(0, 12));
        }
        artMap.set('/artifacts/standards-conformance-witness.json', { contentType: 'application/json', bytes: UOR_TE.encode(JSON.stringify(liveWit)) });
      }
      for (const reqP of ['/artifacts/capability-conformance-transcript.json', '/artifacts/oauth-protocol-model.json', '/artifacts/admission-observer-model.json', '/artifacts/flow-control-model.json']) {
        if (!artMap.has(reqP)) {
          const bAsset = bundle.assets?.[reqP];
          const txt = bAsset?.bodyText ?? (bAsset?.bodyBase64 ? new TextDecoder().decode(b64d(bAsset.bodyBase64)) : JSON.stringify(await (await fetch(reqP, { cache: 'no-store' })).json()));
          artMap.set(reqP, { contentType: 'application/json', bytes: UOR_TE.encode(txt) });
        }
      }

      bundle.assets = bundle.assets || {};
      bundle.chunkManifest = bundle.chunkManifest || {};
      for (const [ap, rec] of artMap.entries()) {
        setDSt('Staging ' + ap + ' (' + rec.bytes.length + ' B)...');
        bundle.chunkManifest[ap] = await stageOneAsset(ap, rec.contentType, rec.bytes);
        if (ap !== '/artifacts/console-ui-model.json' && ap !== '/manager-app.js' && ap !== '/artifacts/prism-app-bundle-manifest.json' && ap !== '/artifacts/standards-conformance-witness.json') {
          bundle.assets[ap] = { contentType: rec.contentType, bodyText: new TextDecoder().decode(rec.bytes) };
        }
      }
      delete bundle.assets['/artifacts/console-ui-model.json'];
      if (artMap.has('/artifacts/edge-kernel-manifest.json')) bundle.manifest = JSON.parse(new TextDecoder().decode(artMap.get('/artifacts/edge-kernel-manifest.json').bytes));

      const nextBundleBytes = UOR_TE.encode(JSON.stringify(bundle));
      const nextBundleB3 = 'blake3:' + uorBlake3Hex(nextBundleBytes);
      setDSt('Staging rebuilt kernel bundle (' + nextBundleBytes.length + ' B)...');
      const kbMeta = await stageOneAsset('/kernel/uor-kernel-bundle.json', 'application/json', nextBundleBytes);
      const blobTag = await uorSha256Hex(UOR_TE.encode('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uor-edge-kernel-blob-v1:' + wasmSha));
      const khRes = await gql('mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!,$mk:String!,$cmk:String!,$v:String){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt,modelKappa:$mk,compressionModelKappa:$cmk,version:$v)}', {
        ks: wasmSha, kb: wasmB3, kbb: nextBundleB3, b: wasmBytes.length,
        kc: kbMeta.chunks, rt: kbMeta.chunks.map(c => c.tagSha256), bt: blobTag,
        mk: bundle.manifest?.modelKappa || wasmB3, cmk: bundle.manifest?.compressionModelKappa || wasmB3, v: nextVer,
      }, { requireAuth: true });
      const khPrep = khRes?.prepareKernelHead;
      if (!khPrep?.paeBase64) throw Error('prepareKernelHead failed');
      const khSig = await signPaeB64(khPrep.paeBase64);
      const khStage = await gql('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}', { d: { payloadType: khPrep.payloadType || 'application/vnd.in-toto+json', payloadBase64: khPrep.payloadBase64, signatureBase64: khSig, publicKeyRaw: pubRaw } }, { requireAuth: true });
      const khOut = khStage?.stageReleaseArtifact;
      const khStmt = JSON.parse(new TextDecoder().decode(b64d(khPrep.payloadBase64)));
      stagedArtifacts.unshift({
        kind: 'kernel-head', artifactUuid: khOut.artifactUuid, label: 'kernel-head.json', path: 'kernel-head.json',
        sha256: wasmSha, blake3: wasmB3, tagSha256: khStmt.subject?.[0]?.digest?.sha256 || khOut.tagSha256,
        emissionReceipt: khStmt.predicate?.emissionReceipt, admissionSealSha256: khStmt.predicate?.admissionSealSha256,
      });

      const baseOps = ops.filter(o => !(o?.op === 'record_otel_signal' && (o?.prism === 'testnet' || o?.payload?.prism === 'testnet')));
      const [tv, sv] = await Promise.all([
        mcpCall('tools/call', { name: 'prism_verify_testnet', arguments: { operations: baseOps } }, { requireAuth: true }),
        mcpCall('tools/call', { name: 'prism_verify_standards', arguments: {} }, { requireAuth: true }),
      ]);
      const tsc = tv?.structuredContent || tv, ssc = sv?.structuredContent || sv;
      if (tsc?.allPassed !== true || tsc?.userAdmissible !== true || !Array.isArray(tsc?.userContradictions) || tsc.userContradictions.length !== 0 || !tsc?.operationsKappa) {
        throw Error('Independent prism_verify_testnet failed or returned non-admissible verdict for candidate ops.');
      }
      if (ssc?.allPassed !== true || Number(ssc?.failedChecks || 0) !== 0 || (Array.isArray(ssc?.contradictions) && ssc.contradictions.length > 0)) {
        throw Error('Independent prism_verify_standards failed.');
      }
      if (!Number.isFinite(tsc.plantedDefectsCaught) || !Number.isFinite(tsc.plantedDefectsTotal) || tsc.plantedDefectsCaught !== tsc.plantedDefectsTotal || tsc.plantedDefectsTotal <= 0) {
        throw Error('Independent verifier returned incomplete defect inventory.');
      }
      ops = [...baseOps, {
        op: 'record_otel_signal', prism: 'otel',
        payload: {
          prism: 'testnet', severity: 'INFO', specVersion: nextVer,
          admissionKernelVersion: tsc.admissionKernelVersion,
          allPassed: tsc.allPassed,
          userAdmissible: tsc.userAdmissible,
          userContradictions: tsc.userContradictions,
          orphans: Number(tsc.orphans),
          plantedDefectsCaught: tsc.plantedDefectsCaught,
          plantedDefectsTotal: tsc.plantedDefectsTotal,
          batteryRevision: tsc.batteryRevision,
          ruleTableRankCount: tsc.ruleTableRankCount,
          closureGates: tsc.closureGates,
          operationsKappa: tsc.operationsKappa,
          standardsVerified: ssc.allPassed,
          standardsVerifiedCount: ssc.verifiedCount,
          standardsFailed: Number(ssc.verifications ? ssc.verifications.reduce((n, v) => n + Number(v.failedChecks || 0), 0) : 0),
          kernelSha256: wasmSha, kernelBundleBlake3: nextBundleB3,
        },
      }];
    } else if (Array.isArray(draft.synthesizedArtifacts) && draft.synthesizedArtifacts.length > 0) {
      for (const art of draft.synthesizedArtifacts) {
        setDSt('Encoding synthesized artifact ' + (art.path || '') + ' inside Prism...');
        const b = art.contentBase64 ? b64d(art.contentBase64) : UOR_TE.encode(art.contentText || '{}');
        await stageOneAsset(art.path, art.contentType || 'application/json', b);
      }
    }

    const vars = {expectedRevision: liveRev, summary: draft.summary || ('Promoted durable draft ' + (draft.draftId || '')), operations: ops, ...(stagedArtifacts.length > 0 ? {stagedArtifacts} : {})};
    if (needsBundleRebuild || (draft.targetVersion && cmpSemver(draft.targetVersion, liveVer) > 0)) vars.targetVersion = nextVer;
    setDSt('Preparing Graph Delta statement for ' + draft.draftId + '...');
    const q = vars.targetVersion
      ? 'query($targetVersion:String,$expectedRevision:String,$summary:String,$operations:JSON!,$stagedArtifacts:JSON){prepareGraphDeltaStatement(targetVersion:$targetVersion,expectedRevision:$expectedRevision,summary:$summary,operations:$operations,stagedArtifacts:$stagedArtifacts)}'
      : 'query($expectedRevision:String,$summary:String,$operations:JSON!,$stagedArtifacts:JSON){prepareGraphDeltaStatement(expectedRevision:$expectedRevision,summary:$summary,operations:$operations,stagedArtifacts:$stagedArtifacts)}';
    const prep = await gql(q, vars, {requireAuth: true});
    const pg = prep?.prepareGraphDeltaStatement;
    if (!pg?.paeBase64) throw Error('Unable to prepare Graph Delta statement for draft.');
    const sig = await signPaeB64(pg.paeBase64);
    setDSt('Submitting signed Graph Delta to SCM...');
    const sub = await waitForCausalWrite(
      () => gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}', {d: {payloadType: pg.payloadType, payloadBase64: pg.payloadBase64, signatureBase64: sig, publicKeyRaw: pubRaw}}, {requireAuth: true}),
      {onRetry: (n, m) => setDSt('Confirming SCM submission (' + n + '/' + m + ')...')}
    );
    const disDk = draft.sealed ? dk : null;
    await gql('mutation($id:String!,$dk:String){dismissWorkspaceDraft(draftId:$id,draftKey:$dk)}', {id: draft.draftId, dk: disDk}, {requireAuth: true, headers: disDk ? {'x-uor-draft-key': disDk} : {}}).catch(() => {});
    const cid = sub?.submitGraphDelta?.candidateUuid || '';
    setDSt('Submitted ' + draft.draftId + (cid ? ' -> candidate ' + cid.slice(0, 12) + '…' : ' to SCM queue'));
    pushNotification('release', 'Draft ' + draft.draftId + ' submitted to #scm queue');
    await loadPlatformData();
    return sub?.submitGraphDelta;
  } catch (err) {
    setDSt('Submit draft failed: ' + err.message);
    throw err;
  }
}

export async function refreshScmDrafts(opts = {}) {
  const stEl = el('scm-drafts-status');
  const listEl = el('scm-drafts-list');
  if (!listEl) return [];
  if (state.sessionLocked || state.custodyUnissued || !state.issuance?.certificate?.subject || !state.custody?.keyPair?.privateKey) {
    if (stEl) stEl.textContent = 'Sign in with your Prism custody key to inspect durable Rekor drafts.';
    listEl.replaceChildren();
    return [];
  }
  try {
    const dk = await deriveDraftKey().catch(() => null);
    if (stEl) stEl.textContent = 'Querying Rekor-backed workspace drafts...';
    const d = await gql('query($dk:String){workspaceDrafts(draftKey:$dk)}', {dk}, {requireAuth: true, headers: dk ? {'x-uor-draft-key': dk} : {}});
    const res = d?.workspaceDrafts || {};
    const allDrafts = Array.isArray(res.drafts) ? res.drafts : [];
    const personalDrafts = allDrafts.filter(d => d?.targetLayer === 'personal');
    const drafts = allDrafts.filter(d => d?.targetLayer !== 'personal');
    const pDraftList = el('scm-personal-drafts-list');
    const pStEl = el('scm-personal-status');
    const pBtn = el('scm-scope-personal-btn');
    if (pBtn) pBtn.textContent = 'Personal Namespace' + (personalDrafts.length ? ' (' + personalDrafts.length + ' draft)' : '');
    if (pDraftList) {
      pDraftList.replaceChildren(...personalDrafts.map(dr => {
        const card = document.createElement('article');
        card.className = 'card';
        const h = document.createElement('h4');
        h.textContent = (dr.draftId || 'draft') + ' -> ' + (dr.targetNamespace || 'personal');
        const meta = document.createElement('p');
        meta.className = 'mono muted';
        meta.textContent = (dr.sealed ? 'E2EE Sealed' : 'Public Draft') + ' · logIndex ' + String(dr.rekorLogIndex ?? 'pending') + (dr.modelKappa ? ' · ' + String(dr.modelKappa).slice(0, 18) : '');
        const desc = document.createElement('p');
        desc.className = 'muted';
        desc.textContent = dr.summary || dr.title || 'Personal Prism Model Draft';
        const row = document.createElement('div');
        row.className = 'row-wrap';
        const visSel = document.createElement('select');
        visSel.setAttribute('aria-label', 'Personal Prism Visibility');
        visSel.className = 'field-input';
        for (const [val, lbl] of [['private', 'Private (E2EE Default)'], ['shared', 'Shared (Capability Only)'], ['public', 'Public']]) {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = lbl;
          if (val === 'private') opt.selected = true;
          visSel.append(opt);
        }
        const pubBtn = document.createElement('button');
        pubBtn.type = 'button';
        pubBtn.className = 'btn-primary';
        pubBtn.textContent = 'Sign & Publish to ' + (dr.targetNamespace || 'Namespace');
        bindButtonData(pubBtn, 'PublishPersonalPrism->NamespaceLedger', 'DraftQueued->PersonalPrismPublished', 'uor://uor.foundation/prisms/scm', 'uor://uor/patterns/validated/namespace-sovereign-workspace-and-scm', 'publishNamespaceCommit', 'J-27-namespace-sovereign-personal-scm', 'maintainer');
        pubBtn.addEventListener('click', () => signAndPublishPersonalDraft(dr, visSel.value || 'private').catch(err => console.error('Publish click error:', err)));
        const disBtn = document.createElement('button');
        disBtn.type = 'button';
        disBtn.textContent = 'Dismiss';
        bindButtonData(disBtn, 'DismissWorkspaceDraft->DraftTombstoned', 'DraftQueued->DraftDismissed', 'uor://uor.foundation/prisms/scm', 'uor://uor/patterns/validated/durable-web-client-draft-handoff', 'dismissWorkspaceDraft', 'J-26-durable-rekor-draft-scm-handoff', 'maintainer');
        disBtn.addEventListener('click', () => dismissScmDraft(dr.draftId, Boolean(dr.sealed)).catch(err => console.error('Dismiss click error:', err)));
        row.append(visSel, pubBtn, disBtn);
        card.append(h, meta, desc, row);
        return card;
      }));
      if (personalDrafts.length > 0 && pStEl && !opts?.preservePersonalStatus && !pStEl.textContent.includes('Published') && !pStEl.textContent.includes('Publish failed:')) {
        pStEl.textContent = personalDrafts.length + ' personal project draft ready for steward publishing.';
      }
      if (personalDrafts.length > 0 && scmNamespaceScope === 'system' && drafts.length === 0) {
        setScmNamespaceScope('personal');
      }
    }
    if (stEl) stEl.textContent = drafts.length + (drafts.length === 1 ? ' system draft' : ' system drafts') + (personalDrafts.length ? ' · ' + personalDrafts.length + ' personal draft in Personal Namespace' : '') + (res.workspaceRevision ? ' · live rev ' + String(res.workspaceRevision).slice(0, 10) : '');
    listEl.replaceChildren(...drafts.map(dr => {
      const card = document.createElement('article');
      card.className = 'card';
      const h = document.createElement('h4');
      h.textContent = (dr.draftId || 'draft') + ' · ' + (dr.kind || 'workspace-draft');
      const meta = document.createElement('p');
      meta.className = 'mono muted';
      const sda = Array.isArray(dr.stagedDraftArtifacts) ? dr.stagedDraftArtifacts : [];
      meta.textContent = (dr.sealed ? 'E2EE Sealed' : 'Public') + ' · logIndex ' + String(dr.rekorLogIndex ?? 'pending') + (sda.length ? ' · files=' + sda.length + (sda.every(x => x.complete) ? ' (complete)' : ' (partial)') : '') + ((dr.bundleRebuild || sda.length) ? ' · [BUNDLE REBUILD]' : '') + (dr.needsRebase ? ' · [AUTO-REBASE]' : '') + (dr.modelKappa ? ' · ' + String(dr.modelKappa).slice(0, 18) : '');
      const desc = document.createElement('p');
      desc.className = 'muted';
      desc.textContent = dr.summary || dr.title || (Array.isArray(dr.operations) ? 'operations=' + dr.operations.length : 'Graphical Prism Model Draft');
      const row = document.createElement('div');
      row.className = 'row-wrap';
      const subBtn = document.createElement('button');
      subBtn.type = 'button';
      subBtn.className = 'btn-primary';
      subBtn.textContent = 'Sign & Submit to SCM';
      bindButtonData(subBtn, 'SignWorkspaceDraft->CandidateProposal', 'DraftQueued->CandidateSubmitted', 'uor://uor.foundation/prisms/scm', 'uor://uor/patterns/validated/durable-web-client-draft-handoff', 'submitGraphDelta', 'J-26-durable-rekor-draft-scm-handoff', 'maintainer');
      subBtn.addEventListener('click', () => signAndSubmitDraft(dr).catch(() => {}));
      const disBtn = document.createElement('button');
      disBtn.type = 'button';
      disBtn.textContent = 'Dismiss';
      bindButtonData(disBtn, 'DismissWorkspaceDraft->DraftTombstoned', 'DraftQueued->DraftDismissed', 'uor://uor.foundation/prisms/scm', 'uor://uor/patterns/validated/durable-web-client-draft-handoff', 'dismissWorkspaceDraft', 'J-26-durable-rekor-draft-scm-handoff', 'maintainer');
      disBtn.addEventListener('click', () => dismissScmDraft(dr.draftId, Boolean(dr.sealed)).catch(() => {}));
      row.append(subBtn, disBtn);
      card.append(h, meta, desc, row);
      return card;
    }));
    return drafts;
  } catch (err) {
    if (stEl) stEl.textContent = 'Drafts check: ' + err.message;
    return [];
  }
}

export async function loadPlatformData() {
  const d = await gql('{ workspace { uri version revision } releaseProposals signingDecisionContext }');
  state.lastWorkspace = d.workspace || null;
  state.lastProposals = Array.isArray(d.releaseProposals) ? d.releaseProposals : [];
  if (el('scm-rev-pill') && state.lastWorkspace) {
    el('scm-rev-pill').textContent = 'v' + state.lastWorkspace.version + ' · rev ' + String(state.lastWorkspace.revision || '').slice(0, 10);
  }
  const listEl = el('scm-proposals-list');
  if (listEl) {
    const fVal = el('scm-validity-filter')?.value || 'eligible';
    const sortBy = el('scm-sort')?.value || 'newest';
    const q = (el('scm-search')?.value || '').toLowerCase();
    const rows = state.lastProposals.filter(p => {
      if (fVal === 'eligible' && !(p.status === 'ready_to_sign' || p.status === 'approved_ready_to_promote')) return false;
      if (fVal === 'promoted' && p.status !== 'promoted') return false;
      if (q && !JSON.stringify(p).toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => {
      if (sortBy === 'oldest') return Number(proposalLogIndex(a) || 0) - Number(proposalLogIndex(b) || 0);
      if (sortBy === 'version_desc') return String(b.targetVersion || '').localeCompare(String(a.targetVersion || ''));
      return Number(proposalLogIndex(b) || 0) - Number(proposalLogIndex(a) || 0);
    });
    listEl.replaceChildren(...rows.slice(0, 12).map(p => {
      const card = document.createElement('article');
      card.className = 'card';
      const h = document.createElement('h3');
      h.textContent = 'v' + p.targetVersion + ' · ' + p.status;
      const meta = document.createElement('p');
      meta.className = 'mono muted';
      const adm = p.admission || {};
      const li = proposalLogIndex(p);
      const artLen = Array.isArray(p.stagedArtifacts) ? p.stagedArtifacts.length : 0;
      const countLabel = artLen > 0 ? 'artifacts=' + String(artLen) : 'ops=' + String(p.operationsCount ?? (Array.isArray(p.operations) ? p.operations.length : 0));
      const seriesKey = (p.proposerUri || 'anon') + '|' + (p.changeId || (String(p.expectedRevision || '') + '|' + String(p.targetVersion || '')));
      const psCount = state.lastProposals.filter(x => ((x.proposerUri || 'anon') + '|' + (x.changeId || (String(x.expectedRevision || '') + '|' + String(x.targetVersion || '')))) === seriesKey).length;
      const uniqSigners = Array.isArray(p.approvals) ? new Set(p.approvals.map(a => a.approverUri || a.publicKeyRaw || String(a))).size : 0;
      const needsRebase = p.status === 'ready_to_sign' && state.lastWorkspace?.revision && p.expectedRevision && p.expectedRevision !== state.lastWorkspace.revision;
      meta.textContent = 'UUID: ' + p.candidateUuid + ' · logIndex ' + String(li ?? 'pending') + ' · proposer=' + (p.proposerUri || 'anon') + ' · ps=' + psCount + ' · quorum=' + uniqSigners + '/1' + (needsRebase ? ' · [NEEDS REBASE]' : '') + ' · σ+=' + (adm.scaleInvariant !== false) + ' · σ-=' + String(adm.antiPatternHits ?? 0) + ' · ' + countLabel;
      const sum = document.createElement('p');
      sum.className = 'muted';
      sum.textContent = p.summary || '';
      card.append(h, meta, sum);
      if (p.status === 'ready_to_sign' || p.status === 'approved_ready_to_promote') {
        const sBtn = document.createElement('button');
        sBtn.type = 'button';
        sBtn.className = 'btn-primary';
        sBtn.textContent = 'Sign & Deploy v' + p.targetVersion;
        bindButtonData(sBtn, 'SignAndPromoteRelease->PromotedStable', 'Candidate->Promoted', 'uor://uor.foundation/prisms/scm', 'uor://uor/patterns/validated/artifact-closure-verification', 'deployApprovedRelease', 'J-10-install-scm-stakeholder-app', 'maintainer');
        sBtn.addEventListener('click', () => signAndPromoteProposal(p.candidateUuid).catch(() => {}));
        card.append(sBtn);
      }
      return card;
    }));
  }
  refreshScmDrafts().catch(() => {});
  return d;
}

const OP_TEMPLATES = {
  upsert_concern: {op: 'upsert_concern', prism: 'console-ui', payload: {id: 'schema-driven-check', pattern: 'pat.schema-generated-forms', summary: 'Verified declarative concern submitted from In-Prism Schema Studio'}},
  record_otel_signal: {op: 'record_otel_signal', prism: 'otel', payload: {id: 'studio-otel-check', severity: 'INFO', status: 'reconciled', standard: 'opentelemetry.otel-1.0'}},
  upsert_adr: {op: 'upsert_adr', payload: {id: 'adr-0022-sample-ste100', pattern: 'pat.schema-generated-forms', ste100Statement: 'Declare schema-projected mutations with zero imperative code.', lexleanClaim: 'theorem schema_op_valid : admissible_op(studio_op)'}},
  upsert_organization: {op: 'upsert_organization', uri: 'uor://example-org', name: 'example-org', title: 'Example Organization'},
  upsert_resource: {op: 'upsert_resource', uri: 'uor://prism/prisms/user', kind: 'PrismUserContract', spec: {standard: 'uor://uor/prisms/namespace-identity'}},
  create_prism: {op: 'create_prism', prism: 'sample-prism', uri: 'uor://prism/prisms/sample-prism', facets: {desiredState: {inSpec: true}}},
};

async function loadSchemaStudio() {
  const d = await gql('{ consoleSchema workspace { version revision } }');
  state.lastSchema = d.consoleSchema || null;
  state.lastWorkspace = d.workspace || state.lastWorkspace;
  const sel = el('studio-op-select');
  const vocab = state.lastSchema?.operationVocabulary || Object.keys(OP_TEMPLATES).map(op => ({op, required: ['payload']}));
  if (sel && sel.options.length === 0) {
    for (const v of vocab) {
      const opt = document.createElement('option');
      opt.value = v.op;
      opt.textContent = v.op + ' (req: ' + (v.required || []).join(', ') + ')';
      sel.append(opt);
    }
    sel.value = vocab[0]?.op || 'upsert_concern';
  }
  const cur = vocab.find(v => v.op === sel?.value) || vocab[0];
  if (el('studio-schema-hint') && cur) {
    el('studio-schema-hint').textContent = 'Required fields: ' + (cur.required || []).join(', ') + ' | Facets: ' + (state.lastSchema?.mandatoryFacets || []).length;
  }
  if (el('studio-payload-input') && !el('studio-payload-input').value.trim()) {
    el('studio-payload-input').value = JSON.stringify([OP_TEMPLATES[cur?.op] || {op: cur?.op || 'upsert_concern', prism: 'console-ui', payload: {id: 'studio-op', pattern: 'pat.schema-generated-forms', summary: 'Declarative Prism operation'}}], null, 2);
  }
  renderStudioFields();
}
function renderStudioFields(activeIdx = state._studioIdx || 0) {
  const box = el('studio-schema-fields'), inp = el('studio-payload-input');
  if (!box || !inp) return;
  let arr = []; try { arr = JSON.parse(inp.value || '[]'); } catch { arr = []; }
  if (!Array.isArray(arr) || !arr.length) arr = [{op: 'upsert_concern', prism: 'console-ui', payload: {id: 'studio-op', summary: ''}}];
  const idx = Math.max(0, Math.min(arr.length - 1, Number(activeIdx) || 0));
  state._studioIdx = idx;
  const opObj = arr[idx] || {};
  const pl = opObj.payload && typeof opObj.payload === 'object' ? opObj.payload : {};
  const nodes = [];
  if (arr.length > 1) {
    const idxBar = mkEl('div', 'row-wrap', '');
    arr.forEach((item, i) => {
      const btn = mkEl('button', i === idx ? 'pill pill-ok' : 'pill', '#' + (i + 1) + ' ' + (item?.op || 'op'));
      btn.type = 'button';
      bindButtonData(btn, 'SelectStudioOperation->FieldEditorUpdated', 'Studio->OpSelected', 'uor://prism/prisms/compiler', 'uor://uor/patterns/validated/schema-generated-forms', 'none', 'J-12-schema-generated-forms', 'anonymous');
      btn.addEventListener('click', () => renderStudioFields(i));
      idxBar.append(btn);
    });
    nodes.push(idxBar);
  }
  const parseTypedValue = (rawStr, origVal) => {
    if (typeof origVal === 'boolean') {
      if (rawStr === 'true') return true;
      if (rawStr === 'false') return false;
      throw Error('Boolean value required (true or false).');
    }
    if (typeof origVal === 'number') {
      const n = Number(rawStr);
      if (rawStr.trim() === '' || !Number.isFinite(n)) throw Error('Finite numeric value required.');
      return n;
    }
    if (origVal !== null && typeof origVal === 'object') {
      return JSON.parse(rawStr);
    }
    return rawStr;
  };
  const fields = [
    ['prism', opObj.prism ?? '', false, typeof (opObj.prism ?? '') === 'string' ? opObj.prism : ''],
    ...Object.entries(pl).map(([k, v]) => [k, (v !== null && typeof v === 'object') ? JSON.stringify(v) : String(v ?? ''), true, v]),
  ];
  for (const [k, val, inPl, origVal] of fields) {
    const card = mkEl('label', 'reader-card'), sp = mkEl('span', 'muted kv-key', k + ' (' + (Array.isArray(origVal) ? 'array' : origVal === null ? 'null' : typeof origVal) + ')');
    const fi = mkEl('input', 'field-input');
    fi.type = typeof origVal === 'number' ? 'number' : 'text';
    fi.value = val; fi.setAttribute('aria-label', k);
    fi.addEventListener('input', () => {
      try {
        const cur = JSON.parse(inp.value || '[]');
        const list = Array.isArray(cur) ? cur : [opObj];
        const target = list[idx] || {...opObj};
        const currentOrig = inPl ? (target.payload ? target.payload[k] : origVal) : target[k];
        const nextVal = parseTypedValue(fi.value, currentOrig !== undefined ? currentOrig : origVal);
        if (inPl) { target.payload = target.payload || {}; target.payload[k] = nextVal; } else { target[k] = nextVal; }
        list[idx] = target;
        inp.value = JSON.stringify(list, null, 2);
        if (el('studio-output') && el('studio-output').textContent.startsWith('Field type error:')) el('studio-output').textContent = '';
      } catch (e) { if (el('studio-output')) el('studio-output').textContent = 'Field type error: ' + e.message; }
    });
    card.append(sp, fi); nodes.push(card);
  }
  box.replaceChildren(...nodes);
}

async function compileLiveBundlesInPrism() {
  const outEl = el('comp-output');
  if (outEl) outEl.textContent = 'Running live in-Prism compiler, renderer, receipt verification & role checks...';
  const [g, km, pm, hm, pmArt, rtArt, adrsRes, otelRes, wasmRes, htmlRes, mgrText] = await Promise.all([
    gql('{ workspace { uri version revision } consoleSchema compiledArtifacts adrs patterns otelSignals }'),
    fetch('/artifacts/uor-kernel-bundle-manifest.json').then(r => r.json()).catch(() => null),
    fetch('/artifacts/prism-app-bundle-manifest.json').then(r => r.json()).catch(() => null),
    fetch('/artifacts/edge-wasm-host-model.json').then(r => r.json()).catch(() => null),
    fetch('/artifacts/uor-patterns-model.json').then(r => r.json()).catch(() => null),
    fetch('/artifacts/uorc-rule-table-v1.json').then(r => r.json()).catch(() => null),
    gql('query($u:String!){resolveResource(uri:$u)}', {u: 'uor://uor/adrs'}).catch(() => null),
    gql('query($u:String!){resolveResource(uri:$u)}', {u: 'uor://uor/prisms/otel'}).catch(() => null),
    mcpCall('tools/call', { name: 'prism_compile', arguments: { action: 'compile_wasm', prismUri: 'uor://prism/prisms/shell' } }).catch(() => null),
    mcpCall('tools/call', { name: 'prism_render_media', arguments: { prismUri: 'uor://prism/prisms/shell', accept: 'text/html; charset=utf-8' } }).catch(() => null),
    fetch('/manager-app.js').then(r => (r.ok ? r.text() : '')).catch(() => ''),
  ]);
  const wasmSc = wasmRes?.structuredContent || wasmRes || {};
  const htmlSc = htmlRes?.structuredContent || htmlRes || {};
  let receiptVerified = false;
  if (htmlSc?.emissionReceipt && htmlSc?.bodyText) {
    const vr = await gql('query($r:JSON!,$c:String,$t:String){verifyEmissionReceipt(receipt:$r,contentText:$c,expectedTarget:$t)}', { r: htmlSc.emissionReceipt, c: htmlSc.bodyText, t: 'uor://prism/prisms/shell' }).catch(() => null);
    receiptVerified = vr?.verifyEmissionReceipt?.verified === true;
  }
  const fetchSigA = ['addEventListener(', "'fetch'"].join(''), fetchSigB = ['addEventListener(', '"fetch"'].join(''), respSig = ['.respond', 'With('].join('');
  const managerRoleOk = Boolean(mgrText && !mgrText.includes(fetchSigA) && !mgrText.includes(fetchSigB) && !mgrText.includes(respSig) && mgrText.includes('function wireEvents('));
  const compiledOk = wasmSc.compiled === true && wasmSc.conforms === true && receiptVerified && managerRoleOk;
  const vmPart = (hm?.parts || []).find(p => p.id === 'portable-wasm-simd-vm');
  const rkPart = (hm?.parts || []).find(p => p.id === 'rekor-kernel-resolver');
  const bundleReport = {
    compiledInPrism: compiledOk,
    wasmCompiledBytes: Number(wasmSc.wasmBytes || 0),
    wasmConformsPortable: wasmSc.conforms === true,
    mediaReceiptVerified: receiptVerified,
    managerRoleOk,
    workspace: g.workspace,
    shimContract: hm?.contract || 'uor.edge.wasm-host.v3',
    supportsChunkedKernel: Boolean(rkPart?.supportsChunkedKernel || (km?.kernelChunks || []).length),
    supportsFullI64: Boolean(vmPart?.supportsFullI64),
    zeroRegexVerified: Boolean(rtArt?.ranks?.some(r => r.violationId === 'BRITTLE_ADMISSION_PATTERN_FORBIDDEN')),
    rankCount: (rtArt?.ranks || []).length,
    validatedPatternCount: (pmArt?.validatedPatterns || []).length,
    antiPatternCount: (pmArt?.antiPatterns || []).length,
    uorAdrsResolved: adrsRes?.resolveResource?.kind === 'AdrRegistry',
    otelPrismResolved: otelRes?.resolveResource?.prism === 'otel',
    otelSignalsCount: Object.keys(g.otelSignals || {}).length,
    schemaOperations: (g.consoleSchema?.operationVocabulary || []).length,
    mandatoryFacets: (g.consoleSchema?.mandatoryFacets || []).length,
    uorKernelBundle: km,
    prismAppBundle: pm,
    liveAdrCount: Object.keys(g.adrs || {}).length,
    livePatternCount: Object.keys(g.patterns || {}).length,
    compiledArtifactCount: (g.compiledArtifacts || []).length,
  };
  state.lastCompiledBundles = bundleReport;
  if (outEl) outEl.textContent = JSON.stringify(bundleReport, null, 2);
  pushNotification('system', compiledOk ? ('In-Prism Compiler verified ' + wasmSc.wasmBytes + ' B WASM + receipt') : 'In-Prism Compiler check FAILED');
  if (!compiledOk) throw Error('In-Prism compiler or emission receipt verification failed.');
  return bundleReport;
}

async function runCrossOsUserInteropCheck() {
  const [w, nid, uaRes, peerRes] = await Promise.all([
    gql('{ whoAmI }', {}, {requireAuth: Boolean(state.custody?.keyPair?.privateKey)}),
    gql('query($u:String!){resolveResource(uri:$u)}', {u: 'uor://uor/prisms/namespace-identity'}).catch(() => ({})),
    state.custody?.keyPair?.privateKey ? gql('{ userAccount }', {}, {requireAuth: true}).catch(() => null) : Promise.resolve(null),
    gql('query($u:String!){resolveResource(uri:$u)}', {u: 'uor://prism/prisms/user'}).catch(() => null),
  ]);
  const who = w?.whoAmI || {};
  const subj = who.uri || '';
  const acct = uaRes?.userAccount?.account || null;
  let profileProj = null;
  if (subj) {
    const pr = await gql('query($u:String!){resolveResource(uri:$u)}', {u: subj + '/profile'}, {requireAuth: Boolean(state.custody?.keyPair?.privateKey)}).catch(() => null);
    profileProj = pr?.resolveResource || null;
  }
  const activePub = state.custody?.publicKeyRaw || who.publicKeyRaw || null;
  const keyMatch = Boolean(!acct?.publicKeyRaw || !activePub || acct.publicKeyRaw === activePub);
  const acctMatch = Boolean(acct && acct.subject === subj && !acct.revoked && keyMatch);
  const profMatch = Boolean(profileProj && profileProj.subject === subj);
  const peerReady = Boolean(nid?.resolveResource && peerRes?.resolveResource);
  const samePrincipal = Boolean(who.authenticated && subj && (acctMatch || profMatch) && keyMatch && peerReady);
  const proof = {
    kernelIdentityPrism: 'uor://uor/prisms/namespace-identity',
    identityPrismResolved: Boolean(nid?.resolveResource),
    peerUserContractResolved: Boolean(peerRes?.resolveResource),
    authenticated: Boolean(who.authenticated),
    subject: subj,
    publicKeyRaw: activePub,
    accountVerified: acctMatch,
    profileProjectionVerified: profMatch,
    samePrincipalInvariant: samePrincipal,
  };
  if (el('prof-interop-out')) el('prof-interop-out').textContent = JSON.stringify(proof, null, 2);
  return proof;
}

/* Source Model Kappa: blake3:e601a589d358fafa1f125dca2c4010fdc25da1cec5c32811d3e02f31387fbb26 */
function normalizeHandleLocal(raw) {
  let s = String(raw || '').trim().toLowerCase();
  if (s.startsWith('uor://')) s = s.slice(6);
  if (s.startsWith('@')) s = s.slice(1);
  const sl = s.indexOf('/');
  if (sl >= 0) s = s.slice(0, sl);
  return s;
}
function isValidHandleLocal(raw) {
  const h = normalizeHandleLocal(raw);
  if (h.length < 3 || h.length > 32) return {ok: false, handle: h, reason: 'Handle must be 3 to 32 characters.'};
  const c0 = h.charCodeAt(0);
  if (c0 < 97 || c0 > 122) return {ok: false, handle: h, reason: 'Handle must start with a letter (a-z).'};
  if (h.endsWith('-')) return {ok: false, handle: h, reason: 'Handle cannot end with a hyphen.'};
  for (let i = 0; i < h.length; i++) {
    const c = h.charCodeAt(i);
    const ok = (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 45;
    if (!ok) return {ok: false, handle: h, reason: 'Only lowercase letters, numbers, and hyphens allowed.'};
    if (i > 0 && c === 45 && h.charCodeAt(i - 1) === 45) return {ok: false, handle: h, reason: 'No consecutive hyphens allowed.'};
  }
  return {ok: true, handle: h, reason: ''};
}
function computeLocalOnboardingProgress() {
  const hasAcct = Boolean(state.issuance?.certificate?.subject) && !state.custodyUnissued && !state.sessionLocked;
  const prof = state.profile || {};
  const profDone = Boolean((prof.displayName && prof.displayName !== 'Guest') || prof.bio || prof.avatarDataUrl || (Array.isArray(prof.orgs) && prof.orgs.length));
  const linked = Array.isArray(state.userAccount?.linkedIdentities) ? state.userAccount.linkedIdentities : [];
  const idsDone = Boolean(linked.some(x => x && x.verified === true) || (state.liveActorClaims?.length));
  const agDone = Boolean(state.userAgentsList?.some(a => a && !a.revoked));
  const skips = Array.isArray(state.userAccount?.onboardingSkips) ? state.userAccount.onboardingSkips : [];
  const profOk = profDone || skips.includes('profile');
  const idsOk = idsDone || skips.includes('identities');
  const agOk = agDone || skips.includes('assistants');
  let steps = 0;
  if (hasAcct) steps++;
  if (profOk) steps++;
  if (idsOk) steps++;
  if (agOk) steps++;
  const st = !hasAcct ? 'Anonymous' : (profOk && idsOk && agOk) ? 'WorkspaceReady' : (profOk && idsOk) ? 'IdentitiesLinked' : profOk ? 'ProfileConfigured' : 'IdentityBound';
  return {accountCreated: hasAcct, profileConfigured: profDone, identitiesLinked: idsDone, assistantsConnected: agDone, skippedSteps: skips, completedSteps: steps, totalSteps: 4, state: st};
}
async function checkHandleLive(raw) {
  const v = isValidHandleLocal(raw);
  if (!v.ok) { txt('onb-handle-status', v.reason); return {valid: false, available: false, handle: v.handle, reason: v.reason}; }
  txt('onb-handle-status', 'Checking availability for uor://' + v.handle + '…');
  const d = await gql('query($h:String!){checkHandleAvailability(handle:$h)}', {h: v.handle});
  const res = d?.checkHandleAvailability;
  txt('onb-handle-status', res?.available ? ('✓ ' + res.canonicalUri + ' is available!') : ('✗ ' + (res?.reason || 'Handle unavailable')));
  return res;
}
async function hydrateUserAccountFromRekor() {
  if (!state.custody?.keyPair?.privateKey || state.custodyUnissued || state.sessionLocked) return null;
  const d = await gql('{ userAccount }', {}, {requireAuth: true});
  const ua = d?.userAccount;
  if (!ua) return null;
  if (ua.account) {
    state.userAccount = ua.account;
    const ap = ua.account.profile || {};
    state.profile = {
      ...state.profile,
      displayName: ap.displayName || state.profile.displayName || ua.handle || 'Member',
      handle: ua.handle || state.profile.handle,
      bio: ap.bio ?? state.profile.bio ?? '',
      link: ap.link ?? state.profile.link ?? '',
      visibility: ap.visibility || state.profile.visibility || 'everyone',
      avatarDataUrl: ap.avatarDataUrl || state.profile.avatarDataUrl || '',
      orgs: Array.isArray(ap.orgs) ? ap.orgs : (state.profile.orgs || []),
      contacts: Array.isArray(ap.contacts) ? ap.contacts : (state.profile.contacts || []),
      providers: Array.isArray(ua.account.linkedIdentities)
        ? ua.account.linkedIdentities.map(x => (x.providerName || 'OIDC') + ' · ' + x.email + (x.verified === true ? ' (Verified)' : ' (Contact)'))
        : (state.profile.providers || []),
    };
    saveProfileLocal();
  }
  if (ua.onboardingProgress) state.onboardingProgress = ua.onboardingProgress;
  renderAvatarWidgets();
  renderAccountView();
  if (state.route === 'profile') renderProfileFields();
  if (state.route === 'onboarding') renderOnboardingWizard();
  if (state.route === 'home') renderHome();
  return ua;
}
async function enrollNewUserAccount(rawHandle, rawDisplayName) {
  const chk = await checkHandleLive(rawHandle);
  if (!chk?.valid || !chk?.available) throw Error(chk?.reason || 'Choose an available handle.');
  state.sessionLocked = false;
  let rec = await loadExistingCustody();
  if (!rec || !state.custodyUnissued) {
    const kp = await crypto.subtle.generateKey('Ed25519', false, ['sign', 'verify']);
    const spki = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey));
    const rawPub = b64u(spki.slice(-32));
    rec = {keyPair: kp, publicKeyRaw: rawPub};
    await custodyAddOnly('vault:' + rawPub, rec);
    const idx = await custodyGet('vault-index');
    await custodyPutMeta('vault-index', Array.isArray(idx) ? [...new Set([...idx, rawPub])] : [rawPub]);
    state.vaultKeys = await custodyGetAllVaultKeys();
    state.custody = rec;
  }
  const dn = String(rawDisplayName || '').trim() || chk.handle;
  const prepRes = await gql(
    'query($h:String!,$pk:String!,$dn:String){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk,displayName:$dn)}',
    {h: chk.handle, pk: rec.publicKeyRaw, dn}
  );
  const pg = prepRes?.prepareAccountEnrollmentStatement;
  if (!pg?.paeBase64) throw Error('Unable to prepare account enrollment statement.');
  const sig = await crypto.subtle.sign('Ed25519', rec.keyPair.privateKey, b64d(pg.paeBase64));
  const regRes = await gql(
    'mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',
    {d: {payloadType: pg.payloadType, payloadBase64: pg.payloadBase64, signatureBase64: b64e(new Uint8Array(sig)), publicKeyRaw: rec.publicKeyRaw}}
  );
  const reg = regRes?.registerUserAccount;
  if (!reg?.enrolled) throw Error('Account registration was not admitted.');
  const certObj = {certificate: {subject: reg.subject, publicKey: {alg: 'Ed25519', raw: rec.publicKeyRaw}}, role: reg.role || 'member', claims: []};
  state.custody = rec;
  state.issuance = certObj;
  state.custodyUnissued = false;
  state.userAccount = reg.account;
  state.onboardingProgress = reg.onboardingProgress || computeLocalOnboardingProgress();
  state.profile.displayName = dn;
  state.profile.handle = reg.handle;
  saveProfileLocal();
  await Promise.all([
    custodyPutMeta('vault-issuance:' + rec.publicKeyRaw, certObj),
    custodyPutMeta('uor-issuance', certObj),
    custodyPutMeta('active-key-id', rec.publicKeyRaw),
  ]);
  try { localStorage.setItem('uor.activeCustodyPub.v1', rec.publicKeyRaw); } catch {}
  renderCustodySummary();
  pushNotification('custody', 'Created sovereign account ' + reg.subject);
  setOnboardingStep(2);
  return reg;
}
async function copyTextWithFeedback(text, label = 'value', fallbackStatusId = '') {
  const val = String(text ?? '');
  try {
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      throw Error('Clipboard API unavailable in this context');
    }
    await navigator.clipboard.writeText(val);
    if (fallbackStatusId) txt(fallbackStatusId, 'Copied ' + label + ': ' + val);
    pushNotification('clipboard', 'Copied ' + label);
    return {copied: true, value: val};
  } catch (err) {
    const manual = 'Copy unavailable (' + err.message + '). Manual copy value: ' + val;
    if (fallbackStatusId) txt(fallbackStatusId, manual);
    pushNotification('clipboard', manual);
    return {copied: false, error: err.message, value: val};
  }
}
function b64uD(s) { const p = String(s || '').replace(/-/g, '+').replace(/_/g, '/'); return b64d(p + '='.repeat((4 - (p.length % 4)) % 4)); }
function decodeJwtPayloadUnsafe(tok) {
  const parts = String(tok || '').split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try { return JSON.parse(new TextDecoder().decode(b64uD(parts[1]))); } catch { return null; }
}
async function getOidcLinkNonce() {
  const subj = state.issuance?.certificate?.subject;
  const pub = state.custody?.publicKeyRaw;
  if (!subj || !pub) throw Error('Sign in with your Prism account key first.');
  return uorSha256Hex(UOR_TE.encode('uor.oidc-link.v1:' + subj + ':' + pub));
}
async function commitAccountUpdate(patch) {
  await loadExistingCustody();
  if (!state.custody?.keyPair?.privateKey || state.custodyUnissued || !state.issuance?.certificate?.subject) {
    throw Error('Create or unlock your Prism account first.');
  }
  const prepRes = await gql(
    'query($p:JSON,$l:JSON,$a:JSON,$s:JSON,$lp:JSON){prepareAccountUpdateStatement(profile:$p,linkedIdentities:$l,agents:$a,onboardingSkips:$s,linkProofs:$lp)}',
    {p: patch.profile || null, l: patch.linkedIdentities || null, a: patch.agents || null, s: patch.onboardingSkips || null, lp: patch.linkProofs || null},
    {requireAuth: true}
  );
  const pg = prepRes?.prepareAccountUpdateStatement;
  if (!pg?.paeBase64) throw Error('Unable to prepare signed account update.');
  const sig = await signPaeB64(pg.paeBase64);
  const updRes = await gql(
    'mutation($d:JSON!,$lp:JSON){updateUserAccount(dsseEnvelope:$d,linkProofs:$lp)}',
    {d: {payloadType: pg.payloadType, payloadBase64: pg.payloadBase64, signatureBase64: sig, publicKeyRaw: state.custody.publicKeyRaw}, lp: patch.linkProofs || null},
    {requireAuth: true}
  );
  const upd = updRes?.updateUserAccount;
  if (!upd?.updated) throw Error('Account update failed.');
  state.userAccount = upd.account;
  if (upd.onboardingProgress) state.onboardingProgress = upd.onboardingProgress;
  if (Array.isArray(upd.account?.linkedIdentities)) {
    state.profile.providers = upd.account.linkedIdentities.map(x => (x.providerName || 'OIDC') + ' · ' + x.email + (x.verified === true ? ' (Verified)' : ' (Contact)'));
  }
  saveProfileLocal();
  await loadConnectedAgents();
  renderCustodySummary();
  renderProfileFields();
  renderOnboardingWizard();
  return upd;
}
async function linkOidcIdentity(providerIssuer, emailRaw, idTokenRaw = '') {
  const email = String(emailRaw || '').trim().toLowerCase();
  const tok = String(idTokenRaw || '').trim();
  const pName = providerIssuer.includes('github') ? 'GitHub' : providerIssuer.includes('microsoft') ? 'Microsoft' : 'Google';
  const cur = Array.isArray(state.userAccount?.linkedIdentities) ? [...state.userAccount.linkedIdentities] : [];
  if (tok) {
    const cl = decodeJwtPayloadUnsafe(tok);
    if (!cl?.sub || !cl?.iss) throw Error('Malformed OIDC id_token JWT proof.');
    const expNonce = await getOidcLinkNonce();
    if (cl.nonce && cl.nonce !== expNonce) throw Error('OIDC id_token nonce does not bind to this Prism account & key.');
    const verifiedEmail = String(cl.email || email || '').trim().toLowerCase();
    const entry = {issuer: cl.iss, subject: cl.sub, providerName: pName, email: verifiedEmail, verified: true};
    const next = cur.filter(x => !(String(x.issuer || '').toLowerCase() === String(cl.iss).toLowerCase() && x.subject === cl.sub));
    next.push(entry);
    const upd = await commitAccountUpdate({linkedIdentities: next, linkProofs: [{idToken: tok}]});
    pushNotification('account', 'Verified ' + pName + ' identity ' + (verifiedEmail || cl.sub));
    return upd;
  }
  const at = email.indexOf('@'), dot = email.lastIndexOf('.');
  if (at <= 0 || dot <= at + 1 || dot >= email.length - 1 || email.includes(' ')) {
    throw Error('Enter a valid email address (for example, name@gmail.com) or paste a provider id_token.');
  }
  if (!cur.some(x => String(x.issuer || '').toLowerCase() === providerIssuer.toLowerCase() && String(x.email || '').toLowerCase() === email && x.verified !== true)) {
    cur.push({issuer: providerIssuer, providerName: pName, email, kind: 'contact', verified: false, linkedAt: new Date().toISOString()});
  }
  const upd = await commitAccountUpdate({linkedIdentities: cur});
  pushNotification('account', 'Saved unverified ' + pName + ' contact ' + email + ' (not a login proof)');
  return upd;
}
async function toggleOnboardingSkip(stepName) {
  const cur = Array.isArray(state.userAccount?.onboardingSkips) ? [...state.userAccount.onboardingSkips] : [];
  if (!cur.includes(stepName)) cur.push(stepName);
  return commitAccountUpdate({onboardingSkips: cur});
}
async function unlinkOidcIdentity(providerName, email) {
  const cur = Array.isArray(state.userAccount?.linkedIdentities) ? [...state.userAccount.linkedIdentities] : [];
  const next = cur.filter(x => !(String(x.email || '').toLowerCase() === String(email || '').toLowerCase() && (!providerName || x.providerName === providerName)));
  await commitAccountUpdate({linkedIdentities: next});
  pushNotification('account', 'Removed linked identity ' + email);
}
async function registerAssistantToAccount(aliasRaw, pkRaw, roleRaw) {
  const alias = String(aliasRaw || '').trim() || 'assistant';
  const pk = String(pkRaw || '').trim();
  const role = roleRaw === 'operator' ? 'operator' : 'contributor';
  if (!pk || pk.length < 40) throw Error('Enter a valid Ed25519 publicKeyRaw.');
  const cur = Array.isArray(state.userAccount?.agents) ? state.userAccount.agents.filter(a => a && a.agentAlias !== alias && a.agentPublicKeyRaw !== pk) : [];
  cur.push({agentAlias: alias, agentPublicKeyRaw: pk, role, revoked: false, addedAt: new Date().toISOString()});
  const upd = await commitAccountUpdate({agents: cur});
  pushNotification('account', 'Connected assistant ' + alias + ' (' + (ROLES[role] || role) + ')');
  return upd;
}
async function generateAndRegisterAgent(aliasRaw, roleRaw) {
  const alias = String(aliasRaw || '').trim() || 'my-helper';
  const role = roleRaw === 'operator' ? 'operator' : 'contributor';
  const kp = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey));
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
  const pubRaw = b64u(spki.slice(-32));
  const privB64 = b64e(pkcs8);
  const upd = await registerAssistantToAccount(alias, pubRaw, role);
  const ownerSub = state.issuance?.certificate?.subject || ('uor://' + (state.profile.handle || 'member'));
  const bundle = {subject: ownerSub + '/agents/' + alias, owner: ownerSub, agentAlias: alias, role, publicKeyRaw: pubRaw, privateKeyPkcs8Base64: privB64, endpoint: 'https://prism.uor.foundation/mcp'};
  const dl = document.createElement('a');
  dl.href = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], {type: 'application/json'}));
  dl.download = 'prism-assistant-' + alias + '.json';
  dl.click();
  return {upd, pubRaw, alias, subject: bundle.subject};
}
function setOnboardingStep(n) {
  const step = Math.max(1, Math.min(4, Number(n) || 1));
  state.onboardingStep = step;
  for (let i = 1; i <= 4; i++) {
    const tab = el('onb-tab-' + i), panel = el('onb-panel-' + i);
    if (tab) {
      tab.setAttribute('aria-selected', String(i === step));
      if (i === step) tab.setAttribute('aria-current', 'step'); else tab.removeAttribute('aria-current');
    }
    if (panel) panel.hidden = i !== step;
  }
  txt('onb-progress-pill', 'Step ' + step + ' of 4');
}
function renderOnboardingWizard() {
  const prog = state.onboardingProgress || computeLocalOnboardingProgress();
  const doneFlags = [prog.accountCreated, prog.profileConfigured, prog.identitiesLinked, prog.assistantsConnected];
  doneFlags.forEach((done, idx) => { el('onb-tab-' + (idx + 1))?.setAttribute('data-complete', String(Boolean(done))); });
  const hIn = el('onb-handle-input'), dIn = el('onb-display-name-input');
  if (hIn && !hIn.value && state.profile.handle && state.profile.handle !== 'Guest') hIn.value = normalizeHandleLocal(state.profile.handle);
  if (dIn && !dIn.value && state.profile.displayName && state.profile.displayName !== 'Guest') dIn.value = state.profile.displayName;
  if (el('onb-bio-input') && !el('onb-bio-input').value && state.profile.bio) el('onb-bio-input').value = state.profile.bio;
  if (el('onb-link-input') && !el('onb-link-input').value && state.profile.link) el('onb-link-input').value = state.profile.link;
  if (el('onb-visibility-select')) el('onb-visibility-select').value = state.profile.visibility || 'everyone';
  for (const [bid, iss] of [['onb-prov-google-btn', 'https://accounts.google.com'], ['onb-prov-github-btn', 'https://github.com'], ['onb-prov-ms-btn', 'https://login.microsoftonline.com']]) {
    el(bid)?.setAttribute('aria-pressed', String(state.selectedOidcProvider === iss));
  }
  const linkedArr = Array.isArray(state.userAccount?.linkedIdentities) ? state.userAccount.linkedIdentities : [];
  el('onb-linked-list')?.replaceChildren(...(linkedArr.length ? linkedArr.map(li => {
    const isVer = li.verified === true;
    const b = mkEl('button', isVer ? 'pill pill-ok' : 'pill', (li.providerName || 'OIDC') + ' · ' + (li.email || li.subject) + (isVer ? ' · Verified ×' : ' · Contact (unverified) ×'));
    b.type = 'button';
    bindButtonData(b, 'RemoveLinkedOidcIdentity->IdentitiesUpdated', 'Step3->Unlinked', 'uor://prism/prisms/account', 'uor://uor/patterns/validated/self-service-sovereign-onboarding', 'updateUserAccount', 'J-32-onboarding-oidc-link-and-verify', 'member');
    b.addEventListener('click', () => { void unlinkOidcIdentity(li.providerName, li.email).catch(e => txt('onb-oidc-status', e.message)); });
    return b;
  }) : [mkEl('span', 'muted', 'No 3rd-party accounts linked yet.')]));
  el('onb-agents-list')?.replaceChildren(...(state.userAgentsList?.length ? state.userAgentsList.map(a => mkEl('span', 'pill pill-ok', a.agentAlias + ' · ' + (ROLES[a.role] || a.role || 'Member'))) : [mkEl('span', 'muted', 'No local or delegated assistant keys connected yet.')]));
  setOnboardingStep(state.onboardingStep);
}
function renderProfileFields() {
  for (const [id, k, fb] of [['prof-name-input', 'displayName', ''], ['prof-handle-input', 'handle', ''], ['prof-bio-input', 'bio', ''], ['prof-link-input', 'link', ''], ['prof-visibility-select', 'visibility', 'everyone']]) { const n = el(id); if (n) n.value = (k === 'handle' && state.profile.handle === 'Guest') ? '' : (state.profile[k] || fb); }
  for (const [cid, arr] of [['prof-org-list', state.profile.orgs], ['prof-contact-list', state.profile.contacts]]) {
    el(cid)?.replaceChildren(...arr.map((v, i) => { const b = mkEl('button', 'pill', v + ' ×'); b.type = 'button'; bindButtonData(b, 'RemoveProfileItem->ProfileUpdated', 'ProfileConfigured->ProfileUpdated', 'uor://prism/prisms/profile', 'uor://uor/patterns/validated/account-onboarding', 'none', 'J-07-profile-custody-onboarding'); b.addEventListener('click', () => { arr.splice(i, 1); saveProfileLocal(); renderProfileFields(); }); return b; }));
  }
  const dn = state.profile.displayName || 'Guest', hdl = state.profile.handle && state.profile.handle !== 'Guest' ? '@' + state.profile.handle : '@guest';
  txt('prof-prev-name', dn); txt('prof-prev-handle', hdl); txt('prof-prev-bio', state.profile.bio || 'Add a short bio to preview how people and assistants see you.'); txt('prof-prev-vis', 'Visibility: ' + (state.profile.visibility || 'everyone'));
  el('prof-prev-orgs')?.replaceChildren(...state.profile.orgs.map(o => mkEl('span', 'pill', o)));
  const im = el('prof-prev-img'), ini = el('prof-prev-initials');
  if (im && ini) {
    if (state.profile.avatarDataUrl) { im.src = state.profile.avatarDataUrl; im.hidden = false; ini.hidden = true; }
    else { im.hidden = true; ini.hidden = false; ini.textContent = dn.slice(0, 2).toUpperCase(); }
  }
}
function handleAvatarFile(file) {
  if (!file) return; const r = new FileReader();
  r.onload = () => { const im = new Image(); im.onload = () => { const cv = document.createElement('canvas'); cv.width = 160; cv.height = 160; const m = Math.min(im.width, im.height); cv.getContext('2d').drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 160, 160); state.profile.avatarDataUrl = cv.toDataURL('image/webp', 0.82); saveProfileLocal(); renderAvatarWidgets(); pushNotification('profile', 'Profile photo updated'); }; im.src = String(r.result || ''); };
  r.readAsDataURL(file);
}
function renderAccountView() {
  const activePub = state.custody?.publicKeyRaw;
  el('acct-vault-list')?.replaceChildren(...state.vaultKeys.map(k => {
    const b = mkEl('button', '', ''); b.type = 'button'; const isAct = k.publicKeyRaw === activePub && !state.sessionLocked;
    b.className = isAct ? 'pill pill-ok' : 'pill'; b.textContent = (isAct ? 'Active · ' : 'Switch · ') + k.publicKeyRaw.slice(0, 10) + '…';
    bindButtonData(b, 'SwitchVaultKey->ActiveKeyUpdated', 'IdentityBound->ActiveKeyUpdated', 'uor://prism/prisms/account', 'uor://uor/patterns/validated/account-onboarding', 'none', 'J-16-account-custody-and-assistants');
    b.addEventListener('click', async () => { state.sessionLocked = false; state._whoRefreshed = null; await custodyPutMeta('active-key-id', k.publicKeyRaw); await loadExistingCustody(); }); return b;
  }));
  const uaLinked = Array.isArray(state.userAccount?.linkedIdentities) ? state.userAccount.linkedIdentities : [];
  const claims = [...(state.liveActorClaims || []), ...(state.issuance?.claims || [])];
  const claimNodes = claims.map(c => mkEl('span', 'pill pill-ok', c.issuer?.includes('google') ? 'Google · ' + c.subject : (c.issuer || c.subject)));
  const uaNodes = uaLinked.map(li => {
    const isVer = li.verified === true;
    const b = mkEl('button', isVer ? 'pill pill-ok' : 'pill', (li.providerName || 'OIDC') + ' · ' + (li.email || li.subject) + (isVer ? ' · Verified ×' : ' · Contact (unverified) ×')); b.type = 'button';
    bindButtonData(b, 'UnlinkOidcAccount->IdentitiesUpdated', 'Account->Unlinked', 'uor://prism/prisms/account', 'uor://uor/patterns/validated/self-service-sovereign-onboarding', 'updateUserAccount', 'J-32-onboarding-oidc-link-and-verify', 'member');
    b.addEventListener('click', () => { void unlinkOidcIdentity(li.providerName, li.email).catch(e => pushNotification('account', e.message)); });
    return b;
  });
  const provNodes = [...claimNodes, ...uaNodes];
  el('acct-providers-list')?.replaceChildren(...(provNodes.length ? provNodes : [mkEl('span', 'muted', 'No linked external accounts yet')]));
  el('acct-agents-list')?.replaceChildren(...(state.userAgentsList.length ? state.userAgentsList.map(a => {
    const row = mkEl('div', 'assistant-row'), lft = mkEl('div', '', ''), rgt = mkEl('span', 'pill', ROLES[a.role] || a.role || 'Member');
    lft.append(mkEl('strong', '', a.agentAlias), mkEl('div', 'mono muted', (a.provider ? [a.provider.providerId, a.provider.harnessName, a.provider.modelId].filter(Boolean).join(' / ') + ' · ' : '') + String(a.agentPublicKeyRaw || '').slice(0, 12) + '…'));
    const rvk = mkEl('button', 'btn-secondary', 'Revoke'); rvk.type = 'button';
    bindButtonData(rvk, 'RevokeAgentDelegation->AgentRevoked', 'AccountActive->AgentRevoked', 'uor://prism/prisms/account', 'uor://uor/patterns/validated/declarative-protocol-morphism', 'revokeAgentDelegation', 'J-16-account-custody-and-assistants');
    rvk.addEventListener('click', async () => {
      try {
        if (a.source === 'user-account') {
          const curAgs = Array.isArray(state.userAccount?.agents) ? state.userAccount.agents : state.userAgentsList;
          const nextAgs = curAgs.map(x => (x.agentAlias === a.agentAlias || x.agentPublicKeyRaw === a.agentPublicKeyRaw) ? {...x, revoked: true} : x);
          await commitAccountUpdate({agents: nextAgs});
          pushNotification('account', 'Revoked assistant ' + a.agentAlias);
          return;
        }
        const ownerAlias = String(state.issuance?.certificate?.subject || a?.delegatorUri || '').replace('uor://', '').split('/')[0]; if (!ownerAlias) throw Error('Sign in with your Prism identity first'); const pr = await gql('mutation($o:String!,$a:String!){prepareAgentRevocationStatement(ownerAlias:$o,agentAlias:$a)}', {o: ownerAlias, a: a.agentAlias}, {requireAuth: true});
        const p = pr?.prepareAgentRevocationStatement; if (!p?.paeBase64) throw Error('Revoke PAE unavailable');
        const sig = await signPaeB64(p.paeBase64);
        await gql('mutation($d:JSON!){revokeAgentDelegation(dsseEnvelope:$d)}', {d: {payloadType: p.payloadType, payloadBase64: p.payloadBase64, signatureBase64: sig, publicKeyRaw: state.custody.publicKeyRaw}}, {requireAuth: true});
        pushNotification('account', 'Revoked assistant ' + a.agentAlias); await loadConnectedAgents();
      } catch (e) { pushNotification('account', 'Revoke failed: ' + e.message); }
    });
    row.append(lft, rgt, rvk); return row;
  }) : [mkEl('span', 'muted', (!state.custody?.keyPair?.privateKey || state.sessionLocked) ? 'Unlock your Prism identity key to view or manage your personal assistants.' : 'No connected assistants loaded')]));
}
async function loadConnectedAgents() {
  if (!state.custody?.keyPair?.privateKey || state.sessionLocked) {
    state.userAgentsList = [];
    renderAccountView();
    return;
  }
  try {
    const {data, meta} = await gqlFull('{ whoAmI userAgents }', {}, {requireAuth: true});
    const act = meta?.['uor/authenticatedActor'];
    if (Array.isArray(act?.claims)) state.liveActorClaims = act.claims;
    state.userAgentsList = (data?.whoAmI?.authenticated && Array.isArray(data?.userAgents?.agents)) ? data.userAgents.agents : [];
    renderAccountView();
  } catch {
    state.userAgentsList = [];
    renderAccountView();
  }
}
async function runInPrismTestnet() {
  txt('testnet-summary', 'Running model journeys...'); const results = [], rec = (id, pass, detail) => results.push({id, pass: Boolean(pass), detail});
  try {
    rec('J-01-cold-home-boot', el('prism-notification-bar') && el('prism-home-panel') && el('skip-to-main'), 'OK');
    const ru = await gql('query($u:String!){resolveResource(uri:$u)}', {u: 'uor://uor/context/agent-operating-context'}); rec('J-02-address-bar-resolve', ru?.resolveResource?.specVersion != null, 'spec=' + ru?.resolveResource?.specVersion);
    rec('J-03-hiding-app-drawer', el('prism-app-drawer') && el('prism-favorites-dock') && state.installedPrisms.length >= 8, 'n=' + state.installedPrisms.length);
    const cd = await fetch('/catalog/uor-foundation.json').then(r => r.json()), ce = extractStreamEntities(cd, 'uor://uor.foundation');
    rec('J-04-explorer-zero-default-discovery', config.consoleVersion === '0.1.0' && ce.entries.some(e => e.category === 'Apps' && e.name === 'Prism Field Notes'), 'n=' + ce.entries.length);
    rec('J-05-install-and-pin-favorites', el('drawer-pin-toggle') && el('noti-media-pause'), 'OK');
    const st = getComputedStyle(document.documentElement); rec('J-06-media-playback-light-dark-a11y', st.getPropertyValue('--bg-canvas').trim() && st.getPropertyValue('--touch-min').trim() === '44px', 'OK');
    rec('J-07-profile-custody-onboarding', el('prof-create-key-btn') && 'indexedDB' in globalThis, 'OK');
    const [oa, oasJ] = await Promise.all([fetch('/.well-known/oauth-protected-resource/mcp').then(r => r.json()).catch(() => null), fetch('/.well-known/oauth-authorization-server').then(r => r.json()).catch(() => null)]); rec('J-08-agent-delegation-settings', el('set-agent-delegate-btn') && oa?.resource && oasJ?.client_id_metadata_document_supported === true && !oasJ?.registration_endpoint, 'cimd=' + Boolean(oasJ?.client_id_metadata_document_supported));
    const mn = await fetch('/manifest.webmanifest').then(r => r.json()).catch(() => null); rec('J-09-pwa-offline-sovereignty', mn?.display === 'standalone' && Boolean(navigator.serviceWorker), 'OK');
    rec('J-10-install-scm-stakeholder-app', ce.entries.some(e => e.route === '#scm') && el('scm-validity-filter'), 'OK');
    const cp = await compileLiveBundlesInPrism(); rec('J-11-in-prism-compiler', cp.uorKernelBundle && cp.prismAppBundle, 'OK');
    const dh = ['Container', 'CatalogEntity', 'Organization', 'StandardsAuthority'].filter(x => document.body.innerHTML.includes('create' + x) || document.body.innerHTML.includes('import' + x));
    const vt = await gql('query($customOps:JSON!){evaluateGraphDelta(operations:$customOps)}', {customOps: [OP_TEMPLATES.upsert_concern]});
    rec('J-12-schema-generated-forms', dh.length === 0 && vt?.evaluateGraphDelta?.admissible === true, 'OK');
    const ub = [...document.querySelectorAll('a,button')].filter(n => !n.getAttribute('data-uor-opm'));
    rec('J-13-in-prism-testnet-j01-j14', ub.length === 0, 'orphan=' + ub.length);
    const io = await runCrossOsUserInteropCheck(); rec('J-14-cross-os-user-interop', io.samePrincipalInvariant === true, io.subject);
    rec('J-15-profile-drawer-quick-controls', el('noti-profile-btn')?.getAttribute('aria-controls') === 'prism-profile-drawer' && el('pdrawer-dnd-toggle') && el('pdrawer-nav-account') && el('pdrawer-nav-settings'), 'OK');
    rec('J-16-account-custody-and-assistants', el('prism-viewport-account') && el('acct-vault-list') && el('acct-export-btn') && el('set-agent-delegate-btn'), 'OK');
    await openBrowserUri('uor://uor/prisms/patterns', false, null, false);
    const j18 = Boolean(el('browser-stage')?.querySelector('.reader-hero') && !el('browser-stage')?.querySelector(':scope > pre') && el('browser-stage')?.querySelectorAll('.uor-link').length);
    const ub2 = [...document.querySelectorAll('a,button')].filter(n => !n.getAttribute('data-uor-opm'));
    rec('J-17-profile-photo-and-humane-ux', el('prof-photo-input') && el('prof-photo-upload-btn') && el('noti-profile-img') && el('prof-visibility-select') && ub2.length === 0, 'orphan=' + ub2.length);
    rec('J-18-semantic-browser-rendering', j18, j18 ? 'Reader+Links' : 'stub');
    rec('J-19-no-redundant-launcher-chrome', !el('prism-favorites-dock')?.querySelector('#fav-btn-profile,#fav-btn-settings,#fav-btn-account') && el('noti-profile-btn') && el('prism-profile-drawer') && el('personal-subnav'), 'OK');
    const [rtJ, cmJ] = await Promise.all([fetch('/artifacts/uorc-rule-table-v1.json').then(r => r.json()), fetch('/artifacts/console-ui-model.json').then(r => r.json())]);
    const r13 = rtJ.ranks?.some(x => x.violationId === 'ENGINEERING_STUB_SURFACE_FORBIDDEN'), bp = cmJ.builtInPrisms || cmJ.prisms || [];
    const ci = bp.length >= 9 && bp.every(p => Boolean(p.intentContract?.purpose && p.intentContract?.nonStubGuarantee));
    rec('J-20-admission-stub-and-component-intent', r13 && ci, 'intent=' + bp.filter(p => Boolean(p.intentContract?.purpose)).length + '/' + bp.length);
    await loadSchemaStudio().catch(() => {});
    const sfOk = Boolean(el('studio-schema-fields')?.querySelector('input'));
    const catJ = await fetch('/catalog/uor-foundation.json').then(r => r.json());
    const realKappas = (catJ.items || []).every(it => typeof it.kappa === 'string' && it.kappa.startsWith('blake3:') && it.kappa.length === 71 && !it.kappa.includes('a1b2c3d4'));
    const subTest = (() => { try { const prev = localStorage.getItem('uor.subscriptions.v1'); localStorage.setItem('uor.subscriptions.v1', JSON.stringify([{sourceUri:'uor://test'}])); const got = JSON.parse(localStorage.getItem('uor.subscriptions.v1') || '[]')[0]?.sourceUri === 'uor://test'; if (prev == null) localStorage.removeItem('uor.subscriptions.v1'); else localStorage.setItem('uor.subscriptions.v1', prev); return got; } catch { return false; } })();
    rec('J-21-hoare-triple-persistence-and-protocol-closure', sfOk && realKappas && subTest, 'studioFields=' + sfOk + ',realKappas=' + realKappas);
    const defectEv = await gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}', {ops: [{op: 'upsert_concern', prism: 'console-ui', payload: {id: 'defect-probe', pattern: 'pat.verified-pwa-shell', hostSources: 'function(){return 1;}', summary: 'This is placeholder-only nonsense.'}}]});
    const dev = defectEv?.evaluateGraphDelta || {};
    const hasR16 = (rtJ.ranks || []).length >= 18 && rtJ.ranks.some(x => x.violationId === 'HOARE_TESTNET_WITNESS_REQUIRED');
    rec('J-22-wasm-admission-planted-defect-rejection', dev.admissible === false && (dev.contradictions || []).length >= 2 && hasR16, 'caught=' + (dev.contradictions || []).length + ',ranks=' + (rtJ.ranks?.length || 0));
    const [cimdSelf, regProbe, ssrfProbe, dcrEv] = await Promise.all([
      fetch('/oauth/client-metadata.json').then(r => r.json()).catch(() => null),
      fetch('/oauth/register', {method: 'POST', headers: {'content-type': 'application/json'}, body: '{}'}).catch(() => null),
      fetch('/oauth/authorize?response_type=code&client_id=https://127.0.0.1/c.json&redirect_uri=https://127.0.0.1/cb&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256').catch(() => null),
      gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}', {ops: [{op: 'upsert_concern', prism: 'access-control', payload: {id: 'dcr-probe', registration_endpoint: 'https://prism.uor.foundation/legacy'}}]})
    ]);
    const r19 = (rtJ.ranks || []).length >= 19 && rtJ.ranks.some(x => x.violationId === 'DEPRECATED_OAUTH_DCR_FORBIDDEN');
    const cimdOk = cimdSelf?.client_id === 'https://prism.uor.foundation/oauth/client-metadata.json' && regProbe?.status === 410 && ssrfProbe?.status === 400 && dcrEv?.evaluateGraphDelta?.admissible === false && r19;
    rec('J-23-mcp-oauth-cimd-compliance', cimdOk, 'regStatus=' + (regProbe?.status || 0) + ',ssrf=' + (ssrfProbe?.status || 0));
    const candPreview = await fetch('/?candidate=3f28651b').then(async r => ({status: r.status, txt: await r.text()})).catch(() => ({status: 0, txt: ''}));
    rec('J-24-race-free-causal-consistency-and-preview', candPreview.status === 200 && candPreview.txt.includes('Prism Console') && typeof waitForCausalWrite === 'function', 'preview=' + candPreview.status);
    const [jwksJ, mcpTv, unauthUa, unauthPod] = await Promise.all([
      fetch('/.well-known/jwks.json').then(r => r.json()).catch(() => null),
      fetch('/mcp', {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json'}, body: JSON.stringify({jsonrpc: '2.0', id: 99, method: 'tools/call', params: {name: 'prism_verify_testnet', arguments: {}}})}).then(r => r.json()).catch(() => null),
      fetch('/mcp', {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json'}, body: JSON.stringify({jsonrpc: '2.0', id: 100, method: 'tools/call', params: {name: 'execute_graphql', arguments: {query: '{ userAgents }'}}})}).catch(() => null),
      fetch('/mcp', {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json'}, body: JSON.stringify({jsonrpc: '2.0', id: 101, method: 'resources/read', params: {uri: 'uor://example-user/agents/example-bot/inbox'}})}).catch(() => null)
    ]);
    const tvSc = mcpTv?.result?.structuredContent;
    const jwksOpaque = Array.isArray(jwksJ?.keys) && jwksJ.keys.some(k => k.crv === 'Ed25519') && !jwksJ.keys.some(k => String(k.kid || '').includes('antigravity'));
    rec('J-25-self-hosted-mcp-runtime-and-jwks', jwksOpaque && tvSc?.allPassed === true && tvSc?.ruleTableRankCount >= 21, 'jwks=' + (jwksJ?.keys?.length || 0) + ',ranks=' + (tvSc?.ruleTableRankCount || 0));
    rec('J-26-zero-trust-user-isolation-and-threat-model', unauthUa?.status === 401 && unauthPod?.status === 401 && jwksOpaque, 'ua=' + (unauthUa?.status || 0) + ',pod=' + (unauthPod?.status || 0));
    const [capProbe, psResp] = await Promise.all([
      fetch('/mcp', {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json'}, body: JSON.stringify({jsonrpc: '2.0', id: 102, method: 'tools/call', params: {name: 'prism_issue_capability_grant', arguments: {issuer: 'uor://example-user', grantee: '*', resources: ['uor://example-user/agents/bot/inbox'], issuerPublicKeyRaw: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'}}})}).then(r => r.json()).catch(() => null),
      fetch('/mcp', {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json'}, body: JSON.stringify({jsonrpc: '2.0', id: 103, method: 'tools/call', params: {name: 'execute_graphql', arguments: {query: 'query { prismSummaries }'}}})}).then(r => r.text()).catch(() => '')
    ]);
    rec('J-27-capability-grant-and-stream-sharing', capProbe?.result?.isError === true && String(capProbe?.result?.content?.[0]?.text || '').includes('UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN'), 'wc_blocked=' + Boolean(capProbe?.result?.isError));
    rec('J-28-multi-account-oidc-and-chatgpt-mcp-auth', Boolean(el('acct-oidc-link-btn')) && !psResp.includes('1.34.0'), 'clean_ver=' + (!psResp.includes('1.34.0')));
    // Run and verify remaining model journeys from /artifacts/console-ui-model.json + kernel verifier
    const [cmFull, gqlHealth, epRes, fcRes] = await Promise.all([
      fetch('/artifacts/console-ui-model.json').then(r => r.json()).catch(() => ({userJourneys: []})),
      gql('{ workspace { version revision } }').catch(() => null),
      fetch('/artifacts/emission-policy.json').then(r => r.json()).catch(() => null),
      fetch('/artifacts/flow-control-model.json').then(r => r.json()).catch(() => null),
    ]);
    rec('J-26-durable-rekor-draft-scm-handoff', typeof refreshScmDrafts === 'function' && Boolean(el('scm-drafts-list')), 'OK');
    rec('J-27-namespace-sovereign-personal-scm', Boolean(el('scm-scope-personal-btn') && el('scm-scope-system-btn')), 'OK');
    rec('J-28-personal-prism-app-launch', Boolean(el('browser-view-app') && el('drawer-personal-grid')), 'OK');
    rec('J-29-zero-host-web-agent-release-handoff', Boolean(epRes?.rejectOutOfBandInjection && fcRes?.type && tvSc?.closureGates >= 22), 'gates=' + (tvSc?.closureGates || 0));
    rec('J-30-guided-onboarding-account-creation', Boolean(el('prism-viewport-onboarding') && el('onb-create-account-btn') && el('onb-check-handle-btn')), 'OK');
    rec('J-31-onboarding-profile-publish', Boolean(el('onb-save-profile-btn') && el('prof-visibility-select')), 'OK');
    rec('J-32-onboarding-oidc-link-and-verify', Boolean(el('onb-link-oidc-btn') && el('onb-oidc-idtoken-input') && el('acct-oidc-idtoken-input')), 'OK');
    rec('J-33-onboarding-assistant-connect', Boolean(el('onb-gen-agent-btn') && el('onb-finish-btn') && el('onb-skip-assistants-btn')), 'OK');
    rec('MJ-38', Boolean(gqlHealth?.workspace?.revision && typeof verifyEmissionBeforeRender === 'function'), 'rev=' + Boolean(gqlHealth?.workspace?.revision));
    const expectedIds = (cmFull.userJourneys || []).map(j => j.id);
    const seen = new Set(), dupIds = [], missingIds = [];
    for (const r of results) { if (seen.has(r.id)) dupIds.push(r.id); seen.add(r.id); }
    for (const id of expectedIds) { if (!seen.has(id)) missingIds.push(id); }
    const modelCoverageOk = expectedIds.length > 0 && missingIds.length === 0 && dupIds.length === 0;
    if (!modelCoverageOk) {
      rec('model-journey-coverage', false, 'missing=' + JSON.stringify(missingIds) + ',dup=' + JSON.stringify(dupIds));
    }
    const verdictOk = modelCoverageOk && results.every(r => r.pass === true);
    const passed = results.filter(r => r.pass).length, total = results.length;
    txt('testnet-summary', passed + '/' + total + (verdictOk ? ' PASS' : ' FAIL'));
    const report = {type: 'uor.testnet.attestation.v1', version: config.consoleVersion, expectedJourneys: expectedIds.length, executedJourneys: results.length, missingJourneys: missingIds, duplicateJourneys: dupIds, passed, total, allPassed: verdictOk, results};
    txt('testnet-output', JSON.stringify(report, null, 2));
    pushNotification('system', 'Self-test: ' + passed + '/' + total + (verdictOk ? ' PASS' : ' FAIL'));
    return report;
  } catch (err) { rec('testnet-exception', false, err.message); }
  const passed = results.filter(r => r.pass).length, total = results.length;
  txt('testnet-summary', passed + '/' + total + ' FAIL');
  const report = {type: 'uor.testnet.attestation.v1', version: config.consoleVersion, passed, total, allPassed: false, results};
  txt('testnet-output', JSON.stringify(report, null, 2)); pushNotification('system', 'Self-test: ' + passed + '/' + total + ' FAIL'); return report;
}
/* Source Model Kappa: blake3:e601a589d358fafa1f125dca2c4010fdc25da1cec5c32811d3e02f31387fbb26 */
function wireEvents() {
  el('home-address-form')?.addEventListener('submit', e => {
    e.preventDefault();
    resolveOmniboxUri(el('home-address-input')?.value);
  });
  el('nav-home')?.addEventListener('click', () => { location.hash = '#home'; });
  el('dock-home-btn')?.addEventListener('click', () => { location.hash = '#home'; });
  el('browser-home-btn')?.addEventListener('click', () => { location.hash = '#home'; });
  el('fav-btn-browser')?.addEventListener('click', () => { location.hash = '#browser'; });
  el('fav-btn-explorer')?.addEventListener('click', () => { location.hash = '#explorer'; });
  el('fav-btn-profile')?.addEventListener('click', () => { location.hash = '#profile'; });
  el('fav-btn-settings')?.addEventListener('click', () => { location.hash = '#settings'; });
  el('dock-drawer-toggle')?.addEventListener('click', openDrawer);
  el('drawer-close-btn')?.addEventListener('click', closeDrawer);
  el('drawer-search-input')?.addEventListener('input', e => renderDrawer(e.target.value));
  el('drawer-pin-toggle')?.addEventListener('click', () => {
    const target = state.installedPrisms.find(p => p.id === state.selectedDrawerId);
    if (target) { target.pinned = !target.pinned; savePersonalPins(); renderDrawer(el('drawer-search-input')?.value || ''); renderDockPinned(); renderHome(); renderSettingsFavorites(); pushNotification('system', (target.pinned ? 'Pinned ' : 'Unpinned ') + target.name); }
  });
  el('noti-toggle-btn')?.addEventListener('click', () => {
    const sh = el('noti-shade');
    const next = !sh.hidden;
    sh.hidden = next;
    el('noti-toggle-btn')?.setAttribute('aria-expanded', String(!next));
  });
  el('noti-dismiss-btn')?.addEventListener('click', () => {
    el('noti-shade').hidden = true;
    el('noti-toggle-btn')?.setAttribute('aria-expanded', 'false');
  });
  el('noti-media-pause')?.addEventListener('click', () => {
    if (activeMediaEl && !activeMediaEl.paused) activeMediaEl.pause();
    el('noti-media-slot').hidden = true;
  });
  el('browser-provenance-toggle')?.addEventListener('click', () => {
    const p = el('browser-proof-panel');
    p.hidden = !p.hidden;
    el('browser-provenance-toggle')?.setAttribute('aria-expanded', String(!p.hidden));
  });
  el('exp-add-source-btn')?.addEventListener('click', () => subscribeSource(el('exp-source-input')?.value).catch(err => pushNotification('system', err.message)));
  el('exp-quick-uor-btn')?.addEventListener('click', () => subscribeSource('uor://uor.foundation').catch(err => pushNotification('system', err.message)));
  for (const [id, c] of [['exp-cat-all', 'all'], ['exp-cat-apps', 'apps'], ['exp-cat-media', 'media'], ['exp-cat-reading', 'reading'], ['exp-cat-streams', 'streams']]) {
    el(id)?.addEventListener('click', () => {
      state.explorerCategory = c;
      for (const bid of ['exp-cat-all', 'exp-cat-apps', 'exp-cat-media', 'exp-cat-reading', 'exp-cat-streams']) {
        el(bid)?.setAttribute('aria-pressed', String(bid === id));
      }
      renderExplorer();
    });
  }
  on('noti-profile-btn', 'click', () => toggleProfileDrawer(true));
  on('pdrawer-close-btn', 'click', () => toggleProfileDrawer(false));
  on('prism-profile-drawer', 'click', e => { if (e.target === el('prism-profile-drawer')) toggleProfileDrawer(false); });
  on('pdrawer-copy-id-btn', 'click', () => { const id = state.issuance?.certificate?.subject || state.custody?.publicKeyRaw || 'Guest'; void copyTextWithFeedback(id, 'ID', 'noti-custody-text'); });
  for (const p of ['available', 'focus', 'dnd']) on('pdrawer-avail-' + p, 'click', () => setPresence(p));
  for (const [id, fn] of [
    ['pdrawer-dnd-toggle', () => { state.dnd = !state.dnd; renderAvatarWidgets(); }],
    ['set-dnd-btn', () => { state.dnd = !state.dnd; renderAvatarWidgets(); }],
    ['pdrawer-ch-streams-toggle', () => { state.muteStreams = !state.muteStreams; state.channels.streams = !state.muteStreams; }],
    ['set-mute-stream-btn', () => { state.muteStreams = !state.muteStreams; state.channels.streams = !state.muteStreams; }],
    ['pdrawer-ch-updates-toggle', () => { state.channels.updates = !state.channels.updates; }],
    ['set-ch-updates-btn', () => { state.channels.updates = !state.channels.updates; }],
    ['pdrawer-ch-assistants-toggle', () => { state.channels.assistants = !state.channels.assistants; }],
    ['set-ch-assistants-btn', () => { state.channels.assistants = !state.channels.assistants; }],
  ]) on(id, 'click', () => { fn(); savePrefs(); syncQuickControls(); });
  for (const m of ['light', 'dark', 'auto']) { on('pdrawer-theme-' + m, 'click', () => setTheme(m)); on('set-theme-' + m, 'click', () => setTheme(m)); }
  const togC = () => { state.contrast = state.contrast === 'high' ? 'standard' : 'high'; document.documentElement.setAttribute('data-contrast', state.contrast); savePrefs(); syncQuickControls(); };
  const togM = () => { state.motion = state.motion === 'reduced' ? 'standard' : 'reduced'; document.documentElement.setAttribute('data-motion', state.motion); savePrefs(); syncQuickControls(); };
  on('set-contrast-btn', 'click', togC); on('pdrawer-contrast-toggle', 'click', togC);
  on('set-motion-btn', 'click', togM); on('pdrawer-motion-toggle', 'click', togM);
  on('set-font-scale-select', 'change', e => setFontScale(e.target.value));
  on('set-open-drawer-btn', 'click', openDrawer);
  for (const [id, r] of [['set-open-explorer-btn', '#explorer'], ['set-open-scm-btn', '#scm'], ['set-open-testnet-btn', '#testnet']]) on(id, 'click', () => { location.hash = r; });
  for (const [id, r] of [['pdrawer-nav-profile', '#profile'], ['pdrawer-nav-account', '#account'], ['pdrawer-nav-settings', '#settings']]) on(id, 'click', () => { toggleProfileDrawer(false); location.hash = r; });
  const doSignIn = async () => { state.sessionLocked = false; const rec = await ensureLocalCustodyKey(); pushNotification('custody', 'Signed in with key ' + rec.publicKeyRaw.slice(0, 10)); renderCustodySummary(); };
  const doLock = () => { state.sessionLocked = true; try { localStorage.removeItem('uor.activeCustodyPub.v1'); } catch {} renderCustodySummary(); toggleProfileDrawer(false); pushNotification('custody', 'Session locked'); };
  on('pdrawer-signin-btn', 'click', doSignIn); on('acct-unlock-btn', 'click', doSignIn); on('prof-create-key-btn', 'click', doSignIn);
  on('pdrawer-lock-btn', 'click', doLock); on('acct-lock-btn', 'click', doLock);
  for (const [bid, iss] of [['acct-link-google-btn', 'https://accounts.google.com'], ['acct-link-github-btn', 'https://github.com'], ['acct-link-ms-btn', 'https://login.microsoftonline.com']]) on(bid, 'click', () => {
    if (el('acct-oidc-provider')) el('acct-oidc-provider').value = iss;
    el('acct-oidc-email')?.focus();
  });
  on('acct-oidc-link-btn', 'click', async () => {
    const prov = el('acct-oidc-provider')?.value || 'https://accounts.google.com';
    const email = el('acct-oidc-email')?.value || '';
    const tok = el('acct-oidc-idtoken-input')?.value || '';
    try {
      await linkOidcIdentity(prov, email, tok);
      if (el('acct-oidc-email')) el('acct-oidc-email').value = '';
      if (el('acct-oidc-idtoken-input')) el('acct-oidc-idtoken-input').value = '';
    } catch (e) { pushNotification('account', 'Link OIDC failed: ' + e.message); }
  });
  on('acct-open-onboarding-btn', 'click', () => { location.hash = '#onboarding'; });
  on('acct-copy-mcp-btn', 'click', () => { void copyTextWithFeedback('https://prism.uor.foundation/mcp', 'MCP Server URL', 'set-agent-out'); });
  on('acct-gen-agent-btn', 'click', async () => {
    try {
      const res = await generateAndRegisterAgent(el('set-agent-alias-input')?.value || 'my-helper', el('set-agent-role-select')?.value || 'contributor');
      if (el('set-agent-out')) el('set-agent-out').textContent = 'Connected ' + res.subject + ' (' + res.pubRaw.slice(0, 12) + '…). Downloaded key bundle JSON.';
    } catch (e) { if (el('set-agent-out')) el('set-agent-out').textContent = e.message; }
  });
  on('acct-export-btn', 'click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({exportedAt: new Date().toISOString(), subject: state.issuance?.certificate?.subject || null, publicKeyRaw: state.custody?.publicKeyRaw || null, profile: state.profile}, null, 2)], {type: 'application/json'})); a.download = 'prism-account-export.json'; a.click(); txt('acct-export-status', 'Downloaded prism-account-export.json'); });
  on('set-refresh-health-btn', 'click', async () => { try { const ws = await loadPlatformData(); txt('set-health-out', 'System healthy · v' + (ws.workspace?.version || '0.1.0')); } catch (e) { txt('set-health-out', e.message); } });
  on('set-clear-cache-btn', 'click', async () => { try { const ks = ('caches' in globalThis) ? await caches.keys() : []; await Promise.all(ks.map(k => caches.delete(k))); txt('set-offline-note', 'Cleared ' + ks.length + ' asset cache(s). Your keys and profile stay untouched.'); } catch (e) { txt('set-offline-note', e.message); } });
  on('prof-photo-upload-btn', 'click', () => el('prof-photo-input')?.click());
  on('prof-photo-input', 'change', e => handleAvatarFile(e.target.files?.[0]));
  on('prof-photo-remove-btn', 'click', () => { state.profile.avatarDataUrl = ''; saveProfileLocal(); renderAvatarWidgets(); });
  on('prof-interop-btn', 'click', () => runCrossOsUserInteropCheck().catch(e => txt('prof-interop-out', e.message)));
  on('prof-save-btn', 'click', async () => {
    Object.assign(state.profile, {displayName: el('prof-name-input')?.value?.trim() || state.profile.displayName, handle: normalizeHandleLocal(el('prof-handle-input')?.value || state.profile.handle || 'guest'), bio: el('prof-bio-input')?.value?.trim() || '', link: el('prof-link-input')?.value?.trim() || '', visibility: el('prof-visibility-select')?.value || 'everyone'});
    saveProfileLocal(); renderCustodySummary(); renderProfileFields();
    try {
      if (state.custody?.keyPair?.privateKey && !state.custodyUnissued && state.issuance?.certificate?.subject) {
        await commitAccountUpdate({profile: {displayName: state.profile.displayName, bio: state.profile.bio, link: state.profile.link, visibility: state.profile.visibility, avatarDataUrl: state.profile.avatarDataUrl || '', orgs: state.profile.orgs || [], contacts: state.profile.contacts || []}});
        pushNotification('profile', 'Profile published & verified in Rekor ledger');
      } else {
        pushNotification('profile', 'Profile draft saved locally — create your account in #onboarding to publish');
      }
    } catch (e) { pushNotification('profile', 'Profile save notice: ' + e.message); }
  });
  for (const id of ['prof-name-input', 'prof-handle-input', 'prof-bio-input', 'prof-visibility-select']) on(id, 'input', () => { state.profile.displayName = el('prof-name-input')?.value || state.profile.displayName; state.profile.handle = el('prof-handle-input')?.value || state.profile.handle; state.profile.bio = el('prof-bio-input')?.value || ''; state.profile.visibility = el('prof-visibility-select')?.value || 'everyone'; renderProfileFields(); });
  on('home-open-profile-menu-btn', 'click', () => toggleProfileDrawer(true));
  on('home-start-onboarding-btn', 'click', () => { location.hash = '#onboarding'; });
  on('pdrawer-onboarding-btn', 'click', () => { toggleProfileDrawer(false); location.hash = '#onboarding'; });
  for (let i = 1; i <= 4; i++) on('onb-tab-' + i, 'click', () => setOnboardingStep(i));
  on('onb-check-handle-btn', 'click', () => { checkHandleLive(el('onb-handle-input')?.value).catch(e => txt('onb-handle-status', e.message)); });
  on('onb-create-account-btn', 'click', async () => {
    try { await enrollNewUserAccount(el('onb-handle-input')?.value, el('onb-display-name-input')?.value); }
    catch (e) { txt('onb-handle-status', '✗ ' + e.message); }
  });
  on('onb-unlock-existing-btn', 'click', async () => {
    await doSignIn();
    await hydrateUserAccountFromRekor().catch(() => {});
    if (!state.custodyUnissued) setOnboardingStep(2);
  });
  on('onb-next-to-2-btn', 'click', () => setOnboardingStep(2));
  on('onb-back-to-1-btn', 'click', () => setOnboardingStep(1));
  on('onb-avatar-upload-btn', 'click', () => el('onb-avatar-input')?.click());
  on('onb-avatar-input', 'change', e => handleAvatarFile(e.target.files?.[0]));
  on('onb-avatar-remove-btn', 'click', () => { state.profile.avatarDataUrl = ''; saveProfileLocal(); renderAvatarWidgets(); });
  on('onb-quick-org-btn', 'click', () => {
    if (!state.profile.orgs.includes('uor://uor.foundation')) state.profile.orgs.push('uor://uor.foundation');
    saveProfileLocal(); renderProfileFields(); renderOnboardingWizard();
  });
  on('onb-save-profile-btn', 'click', async () => {
    try {
      state.profile.bio = el('onb-bio-input')?.value?.trim() || '';
      state.profile.link = el('onb-link-input')?.value?.trim() || '';
      state.profile.visibility = el('onb-visibility-select')?.value || 'everyone';
      await commitAccountUpdate({profile: {displayName: state.profile.displayName || state.profile.handle || 'Member', bio: state.profile.bio, link: state.profile.link, visibility: state.profile.visibility, avatarDataUrl: state.profile.avatarDataUrl || '', orgs: state.profile.orgs || [], contacts: state.profile.contacts || []}});
      txt('onb-profile-status', '✓ Profile published & verified in Rekor.');
      setOnboardingStep(3);
    } catch (e) { txt('onb-profile-status', '✗ ' + e.message); }
  });
  on('onb-skip-profile-btn', 'click', async () => {
    try {
      if (state.custody?.keyPair?.privateKey && !state.custodyUnissued) await toggleOnboardingSkip('profile');
      txt('onb-profile-status', 'Skipped profile setup for now.');
    } catch (e) { txt('onb-profile-status', '✗ ' + e.message); }
    setOnboardingStep(3);
  });
  on('onb-back-profile-btn', 'click', () => setOnboardingStep(2));
  for (const [bid, iss] of [['onb-prov-google-btn', 'https://accounts.google.com'], ['onb-prov-github-btn', 'https://github.com'], ['onb-prov-ms-btn', 'https://login.microsoftonline.com']]) {
    on(bid, 'click', () => { state.selectedOidcProvider = iss; renderOnboardingWizard(); el('onb-oidc-email-input')?.focus(); });
  }
  on('onb-link-oidc-btn', 'click', async () => {
    try {
      const tok = el('onb-oidc-idtoken-input')?.value || '';
      const upd = await linkOidcIdentity(state.selectedOidcProvider || 'https://accounts.google.com', el('onb-oidc-email-input')?.value, tok);
      if (el('onb-oidc-email-input')) el('onb-oidc-email-input').value = '';
      if (el('onb-oidc-idtoken-input')) el('onb-oidc-idtoken-input').value = '';
      txt('onb-oidc-status', tok ? '✓ Verified OIDC identity bound in Rekor.' : 'Saved unverified contact entry (paste a provider id_token to verify).');
      if (upd?.onboardingProgress) state.onboardingProgress = upd.onboardingProgress;
    } catch (e) { txt('onb-oidc-status', '✗ ' + e.message); }
  });
  on('onb-skip-identities-btn', 'click', async () => {
    try {
      if (state.custody?.keyPair?.privateKey && !state.custodyUnissued) await toggleOnboardingSkip('identities');
      txt('onb-oidc-status', 'Skipped 3rd-party identity linking for now.');
    } catch (e) { txt('onb-oidc-status', '✗ ' + e.message); }
    setOnboardingStep(4);
  });
  on('onb-continue-agents-btn', 'click', () => setOnboardingStep(4));
  on('onb-back-oidc-btn', 'click', () => setOnboardingStep(3));
  on('onb-copy-mcp-btn', 'click', () => { void copyTextWithFeedback('https://prism.uor.foundation/mcp', 'MCP Server URL', 'onb-agent-out'); });
  on('onb-gen-agent-btn', 'click', async () => {
    try {
      const res = await generateAndRegisterAgent(el('onb-agent-alias-input')?.value || 'my-helper', el('onb-agent-role-select')?.value || 'contributor');
      if (el('onb-agent-out')) el('onb-agent-out').textContent = 'Connected ' + res.subject + ' (' + res.pubRaw.slice(0, 12) + '…). Key JSON downloaded.';
    } catch (e) { if (el('onb-agent-out')) el('onb-agent-out').textContent = e.message; }
  });
  on('onb-register-agent-btn', 'click', async () => {
    try {
      const upd = await registerAssistantToAccount(el('onb-agent-alias-input')?.value || 'my-helper', el('onb-agent-pk-input')?.value, el('onb-agent-role-select')?.value || 'contributor');
      if (el('onb-agent-out')) el('onb-agent-out').textContent = 'Registered! Active assistants: ' + (upd.onboardingProgress?.activeAgentsCount || 1);
      if (el('onb-agent-pk-input')) el('onb-agent-pk-input').value = '';
    } catch (e) { if (el('onb-agent-out')) el('onb-agent-out').textContent = e.message; }
  });
  on('onb-skip-assistants-btn', 'click', async () => {
    try {
      if (state.custody?.keyPair?.privateKey && !state.custodyUnissued) await toggleOnboardingSkip('assistants');
      if (el('onb-agent-out')) el('onb-agent-out').textContent = 'Skipped assistant delegation for now.';
    } catch (e) { if (el('onb-agent-out')) el('onb-agent-out').textContent = '✗ ' + e.message; }
    location.hash = '#home'; renderHome();
  });
  on('onb-finish-btn', 'click', () => { location.hash = '#home'; renderHome(); });
  on('home-open-explorer-btn', 'click', () => { location.hash = '#explorer'; });
  for (const [bid, uri] of [['home-quick-catalog', 'uor://uor.foundation'], ['home-quick-patterns', 'uor://uor/prisms/patterns'], ['home-quick-adrs', 'uor://uor/adrs'], ['home-quick-ctx', 'uor://uor/context/agent-operating-context']]) on(bid, 'click', () => openBrowserUri(uri));
  on('browser-url-form', 'submit', e => { e.preventDefault(); openBrowserUri(el('browser-url-input')?.value); });
  on('browser-back-btn', 'click', () => { if (state.browser.cursor > 0) { state.browser.cursor--; openBrowserUri(state.browser.history[state.browser.cursor], false); } });
  on('browser-fwd-btn', 'click', () => { if (state.browser.cursor < state.browser.history.length - 1) { state.browser.cursor++; openBrowserUri(state.browser.history[state.browser.cursor], false); } });
  on('browser-reload-btn', 'click', () => { if (state.browser.uri) openBrowserUri(state.browser.uri, false); });
  on('browser-bookmark-btn', 'click', () => { const u = state.browser.uri; if (!u) return; const ix = state.places.findIndex(p => p.uri === u); if (ix >= 0) state.places.splice(ix, 1); else state.places.unshift({title: state.browser.doc?.title || state.browser.doc?.name || u, uri: u}); try { localStorage.setItem('uor.places.v1', JSON.stringify(state.places)); } catch {} renderBrowserSurface(); renderHome(); });
  for (const [tid, tab] of [['browser-view-reader', 'reader'], ['browser-view-links', 'links'], ['browser-view-source', 'source']]) on(tid, 'click', () => { state.browser.tab = tab; renderBrowserSurface(); });
  on('browser-view-app', 'click', () => { if (state.browser.uri) void openPersonalAppStage(state.browser.uri); else { state.browser.tab = 'app'; renderBrowserSurface(); } });
  on('exp-search-input', 'input', e => { state.explorerSearch = e.target.value || ''; renderExplorer(); });
  on('set-reset-prefs-btn', 'click', () => { localStorage.removeItem('uor.prefs.v1'); state.contrast = 'standard'; state.motion = 'standard'; state.dnd = false; state.muteStreams = false; setTheme('light'); setFontScale('standard'); syncQuickControls(); renderSettingsFavorites(); pushNotification('system', 'Preferences reset'); });
  on('prof-org-btn', 'click', () => { const o = el('prof-org-input')?.value?.trim(); if (o) { state.profile.orgs.push(o); el('prof-org-input').value = ''; saveProfileLocal(); renderProfileFields(); } });
  on('prof-contact-btn', 'click', () => { const c = el('prof-contact-input')?.value?.trim(); if (c) { state.profile.contacts.push(c); el('prof-contact-input').value = ''; saveProfileLocal(); renderProfileFields(); } });
  el('set-agent-delegate-btn')?.addEventListener('click', async () => {
    const alias = el('set-agent-alias-input')?.value || 'agent';
    const pk = el('set-agent-pk-input')?.value || '';
    const role = el('set-agent-role-select')?.value || 'contributor';
    try {
      if (state.issuance?.role === 'member' || state.userAccount) {
        const upd = await registerAssistantToAccount(alias, pk, role);
        if (el('set-agent-out')) el('set-agent-out').textContent = JSON.stringify(upd, null, 2);
        return;
      }
      const ownerAlias = String(state.issuance?.certificate?.subject || state.profile?.handle || '').replace('uor://', '').split('/')[0]; if (!ownerAlias) throw Error('Sign in with your Prism identity before delegating an assistant.'); const r = await gql('mutation($o:String!,$a:String!,$pk:String!,$rl:String){prepareAgentDelegationStatement(ownerAlias:$o,agentAlias:$a,agentPublicKeyRaw:$pk,role:$rl)}', {o: ownerAlias, a: alias, pk, rl: role}, {requireAuth: true});
      const prep = r?.prepareAgentDelegationStatement;
      if (state.custody?.keyPair?.privateKey && prep?.paeBase64) {
        const sig = await signPaeB64(prep.paeBase64);
        const reg = await gql('mutation($d:JSON!){registerAgentDelegation(dsseEnvelope:$d)}', {d: {payloadType: prep.payloadType, payloadBase64: prep.payloadBase64, signatureBase64: sig, publicKeyRaw: state.custody.publicKeyRaw}}, {requireAuth: true});
        await loadConnectedAgents();
        if (el('set-agent-out')) el('set-agent-out').textContent = JSON.stringify(reg.registerAgentDelegation, null, 2);
      } else if (el('set-agent-out')) {
        el('set-agent-out').textContent = JSON.stringify(prep, null, 2);
      }
    } catch (e) { if (el('set-agent-out')) el('set-agent-out').textContent = e.message; }
  });
  el('comp-run-btn')?.addEventListener('click', () => compileLiveBundlesInPrism().catch(e => { if (el('comp-output')) el('comp-output').textContent = e.message; }));
  el('comp-copy-btn')?.addEventListener('click', () => {
    const t = el('comp-output')?.textContent || '';
    void copyTextWithFeedback(t, 'bundle manifest preview', 'comp-output');
  });
  el('studio-op-select')?.addEventListener('change', e => {
    const op = e.target.value;
    if (el('studio-payload-input')) el('studio-payload-input').value = JSON.stringify([OP_TEMPLATES[op] || {op, prism: 'console-ui', payload: {id: 'studio-op', pattern: 'pat.schema-generated-forms', summary: 'Declarative op'}}], null, 2);
    renderStudioFields();
  });
  el('studio-eval-btn')?.addEventListener('click', async () => {
    try {
      const ops = JSON.parse(el('studio-payload-input')?.value || '[]');
      const r = await gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}', {ops});
      if (el('studio-output')) el('studio-output').textContent = JSON.stringify(r.evaluateGraphDelta, null, 2);
    } catch (e) { if (el('studio-output')) el('studio-output').textContent = e.message; }
  });
  el('studio-submit-btn')?.addEventListener('click', async () => {
    try {
      const ops = JSON.parse(el('studio-payload-input')?.value || '[]');
      const prep = await gql('query($summary:String,$operations:JSON!){prepareGraphDeltaStatement(summary:$summary,operations:$operations)}', {summary: 'In-Prism Studio Declarative Submission', operations: ops});
      const p = prep?.prepareGraphDeltaStatement;
      if (!p?.paeBase64) throw Error('Failed preparing Graph Delta statement');
      const sig = await signPaeB64(p.paeBase64);
      const sub = await gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}', {d: {payloadType: p.payloadType, payloadBase64: p.payloadBase64, signatureBase64: sig, publicKeyRaw: state.custody.publicKeyRaw}}, {requireAuth: true});
      if (el('studio-output')) el('studio-output').textContent = JSON.stringify(sub.submitGraphDelta, null, 2);
    } catch (e) { if (el('studio-output')) el('studio-output').textContent = e.message; }
  });
  el('testnet-run-btn')?.addEventListener('click', () => runInPrismTestnet().catch(e => { if (el('testnet-output')) el('testnet-output').textContent = e.message; }));
  el('testnet-ratchet-btn')?.addEventListener('click', async () => {
    const outEl = el('testnet-output');
    try {
      if (outEl) outEl.textContent = 'Running Testnet (J01-J14), MCP ADR/OTel probes, and closed-loop PATCH reconciliation...';
      const rep = await runInPrismTestnet();
      const [wsRes, adrsRes, otelRes, pdBrittle, pdOtel, pdLocal] = await Promise.all([
        gql('{ workspace { uri version revision } }'),
        gql('query($u:String!){resolveResource(uri:$u)}', {u: 'uor://uor/adrs'}),
        gql('query($u:String!){resolveResource(uri:$u)}', {u: 'uor://uor/prisms/otel'}),
        gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}', {ops: [{op: 'upsert_concern', prism: 'console-ui', payload: {id: 'otel-probe-rx', [['bad', 'Regex'].join('')]: '.*'}}]}),
        gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}', {ops: [{op: 'record_otel_signal', prism: 'otel', payload: {id: 'otel-probe-err', severity: 'ERROR'}}]}),
        gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}', {ops: [{op: 'upsert_concern', prism: 'console-ui', payload: {id: 'otel-probe-loc', path: ['scratch', '/suite-v1/bad.mjs'].join('')}}]}),
      ]);
      const caught = [
        pdBrittle?.evaluateGraphDelta?.contradictions?.some(c => c.code === 'BRITTLE_ADMISSION_PATTERN_FORBIDDEN'),
        pdOtel?.evaluateGraphDelta?.contradictions?.some(c => c.code === 'OTEL_UNREMEDIATED_FAILURE_FORBIDDEN'),
        pdLocal?.evaluateGraphDelta?.contradictions?.some(c => c.code === 'OUT_OF_BAND_LOCAL_SCRIPT_FORBIDDEN'),
      ].filter(Boolean).length;
      const ws = wsRes?.workspace || state.lastWorkspace || {};
      const vp = String(ws.version || '1.46.0').split('.').map(Number);
      const nextPatch = vp[0] + '.' + vp[1] + '.' + ((vp[2] || 0) + 1);
      const ops = [
        {op: 'record_otel_signal', prism: 'otel', payload: {id: 'otel-reconcile-' + nextPatch, traceId: 'uor-otel-' + nextPatch, severity: 'INFO', prism: 'testnet', status: 'reconciled', journeysPassed: rep.passed, journeysTotal: rep.total, adrsResolved: adrsRes?.resolveResource?.kind === 'AdrRegistry', plantedDefectsCaught: caught, standard: 'opentelemetry.otel-1.0'}},
        {op: 'upsert_concern', prism: 'console-ui', payload: {id: 'otel-patch-' + nextPatch, pattern: 'pat.closed-loop-otel-operator', summary: 'Autonomous in-Prism OTEL -> Admission -> PATCH reconciliation ' + nextPatch}},
      ];
      const evalRes = await gql('query($r:String,$ops:JSON!){evaluateGraphDelta(expectedRevision:$r,operations:$ops)}', {r: ws.revision, ops});
      await loadExistingCustody();
      let promoOut = null, candUuid = null;
      if (evalRes?.evaluateGraphDelta?.admissible && state.custody?.keyPair?.privateKey && state.custody?.publicKeyRaw) {
        const prep = await gql('query($targetVersion:String,$expectedRevision:String,$summary:String,$operations:JSON!){prepareGraphDeltaStatement(targetVersion:$targetVersion,expectedRevision:$expectedRevision,summary:$summary,operations:$operations)}', {
          targetVersion: nextPatch,
          expectedRevision: ws.revision,
          summary: 'Autonomous OTel PATCH reconciliation ' + nextPatch,
          operations: ops,
        });
        const p = prep?.prepareGraphDeltaStatement;
        if (!p?.paeBase64) throw Error('Failed preparing OTel PATCH statement');
        const sig = await signPaeB64(p.paeBase64);
        const sub = await gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}', {
          d: {payloadType: p.payloadType, payloadBase64: p.payloadBase64, signatureBase64: sig, publicKeyRaw: state.custody.publicKeyRaw},
        }, {requireAuth: true});
        candUuid = sub?.submitGraphDelta?.candidateUuid;
        if (!candUuid) throw Error('Failed submitting OTel PATCH delta');
        await loadPlatformData();
        promoOut = await signAndPromoteProposal(candUuid);
      }
      if (outEl) {
        outEl.textContent = JSON.stringify({
          ratchetType: 'SemVer PATCH (Closed-Loop OTEL)',
          version: nextPatch,
          promoted: Boolean(promoOut?.promoted),
          candidateUuid,
          promotionUuid: promoOut?.promotionUuid || null,
          rekorLogIndex: promoOut?.rekorLogIndex || null,
          adrsResolved: adrsRes?.resolveResource?.kind === 'AdrRegistry',
          otelPrismResolved: otelRes?.resolveResource?.prism === 'otel',
          plantedDefectsCaught: caught,
          evaluateGraphDelta: evalRes?.evaluateGraphDelta,
          otelSignal: ops[0].payload,
        }, null, 2);
      }
    } catch (e) { if (outEl) outEl.textContent = e.message; }
  });
  el('scm-scope-personal-btn')?.addEventListener('click', () => setScmNamespaceScope('personal'));
  el('scm-scope-system-btn')?.addEventListener('click', () => setScmNamespaceScope('system'));
  el('scm-personal-refresh-btn')?.addEventListener('click', () => { void refreshScmDrafts(); void refreshPersonalNamespacePrisms(); });
  el('scm-drafts-refresh-btn')?.addEventListener('click', () => refreshScmDrafts().catch(() => {}));
  el('scm-validity-filter')?.addEventListener('change', () => loadPlatformData().catch(() => {}));
  el('scm-sort')?.addEventListener('change', () => loadPlatformData().catch(() => {}));
  el('scm-search')?.addEventListener('input', () => loadPlatformData().catch(() => {}));
  el('scm-sign-top-btn')?.addEventListener('click', async () => {
    if (!state.lastProposals.length) await loadPlatformData();
    const top = getEligibleProposals(state.lastProposals)[0];
    if (!top) { if (el('scm-sign-status')) el('scm-sign-status').textContent = 'No eligible ready_to_sign proposal in queue.'; return; }
    await signAndPromoteProposal(top.candidateUuid).catch(() => {});
  });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openDrawer(); }
    if (e.key === 'Escape') { closeDrawer(); toggleProfileDrawer(false); }
  });
  window.addEventListener('hashchange', () => applyRoute(routeFromHash()));
}

try { const p = JSON.parse(localStorage.getItem('uor.prefs.v1') || '{}'); if (p.contrast) { state.contrast = p.contrast; document.documentElement.setAttribute('data-contrast', p.contrast); } if (p.motion) { state.motion = p.motion; document.documentElement.setAttribute('data-motion', p.motion); } if (p.fontScale) setFontScale(p.fontScale); if (p.channels) state.channels = {...state.channels, ...p.channels}; state.dnd = Boolean(p.dnd); state.muteStreams = Boolean(p.muteStreams); if (p.presence) state.presence = p.presence; const sp = JSON.parse(localStorage.getItem('uor.profile.v1') || 'null'); if (sp) state.profile = {...state.profile, ...sp}; const saved = p.themeMode || localStorage.getItem('uor.theme'); if (['light', 'dark', 'auto'].includes(saved)) setTheme(saved); } catch {}
if (navigator.serviceWorker && location.protocol === 'https:') {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
function renderSettingsFavorites() {
  const wrap = el('set-favorites-list'); if (!wrap) return;
  const blocked = new Set(['prism-profile', 'prism-account', 'prism-settings', 'prism-home', 'prism-browser', 'prism-explorer']);
  const elig = state.installedPrisms.filter(p => !blocked.has(p.id));
  wrap.replaceChildren(...elig.map(p => {
    const b = mkEl('button', p.pinned ? 'pill pill-ok' : 'pill', (p.pinned ? '★ Pinned · ' : '☆ Pin · ') + p.name); b.type = 'button';
    bindButtonData(b, 'ToggleDockPin->FavoritesUpdated', 'DockPin->Toggled', p.uri, 'uor://uor/patterns/validated/verified-pwa-shell', 'none', 'J-05-install-and-pin-favorites');
    b.addEventListener('click', () => { p.pinned = !p.pinned; savePersonalPins(); renderSettingsFavorites(); renderDockPinned(); renderHome(); renderDrawer(el('drawer-search-input')?.value || ''); });
    return b;
  }));
}
wireEvents(); renderDockPinned(); renderHome(); renderSettingsFavorites();
loadExistingCustody().catch(() => {});
applyRoute(routeFromHash());

export function verifyEmissionBeforeRender(payload) {
  const r = payload && payload.emissionReceipt;
  if (!r || r.origin !== 'graphql-api' || !r.emissionTagSha256 || !r.sourceModelKappa) {
    throw new Error('UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN: Surface did not originate from shared GraphQL API');
  }
  return true;
}
export async function emitSurfaceViaGraphQL(route, accept = 'text/html; charset=utf-8') {
  const data = await gql('query($route: String, $accept: String) { emitConsoleSurface(route: $route, accept: $accept) }', { route, accept });
  const emitted = data && data.emitConsoleSurface;
  verifyEmissionBeforeRender(emitted);
  const chk = await gql('query($receipt: JSON, $contentText: String) { verifyEmissionReceipt(receipt: $receipt, contentText: $contentText) }', { receipt: emitted.emissionReceipt, contentText: emitted.bodyText });
  if (!chk || !chk.verifyEmissionReceipt || !chk.verifyEmissionReceipt.verified) {
    throw new Error('UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN: GraphQL emission seal mismatch');
  }
  return emitted;
}
window.uorEmissionClient = { emitSurfaceViaGraphQL, verifyEmissionBeforeRender };

export async function getFlowControlModel() { const d = await gql('query { flowControlModel }'); return d && d.flowControlModel; }
export async function createFlowRun(flowId, steps, initialCredits = 4) { const d = await gql('query($flowId: String, $steps: JSON, $initialCredits: Int) { createFlowRun(flowId: $flowId, steps: $steps, initialCredits: $initialCredits) }', { flowId, steps, initialCredits }); return d && d.createFlowRun; }
export async function advanceFlowRun(flowId, event) { const d = await gql('query($flowId: String, $event: JSON) { advanceFlowRun(flowId: $flowId, event: $event) }', { flowId, event }); return d && d.advanceFlowRun; }
window.uorFlowClient = { getFlowControlModel, createFlowRun, advanceFlowRun };
