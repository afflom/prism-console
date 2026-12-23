// The account selection and profile/display rules live in the UI model under
// configuration.accountProfile. The emitted adapter functions only read that
// model at runtime; the fixed interpreter below is shared by all six callbacks.
import assert from 'node:assert/strict';

export const marker = '@prism:accountProfile@';
export const STORAGE = Object.freeze({
  preferences: 'uor.prefs.v1', profileLocal: 'uor.profile.v1', profileCustody: 'uor-profile-v1',
  issuance: 'uor-issuance', anchor: 'uor-rekor-anchor', activeKey: 'active-key-id',
  vaultIssuance: 'vault-issuance:', unissued: 'uor.unissued.',
});
export const PREFERENCES = Object.freeze(['themeMode', 'contrast', 'motion', 'fontScale', 'dnd', 'muteStreams', 'presence', 'channels']);
export const SELECTION_ORDERS = Object.freeze({
  'issued-first': Object.freeze(['active', 'issued', 'certificate', 'first']),
  'certificate-first': Object.freeze(['active', 'certificate', 'issued', 'first']),
});
export const DISPLAY = Object.freeze({
  guestHandle: 'Guest', localKey: 'Local key', notSignedIn: 'Not signed in',
  sessionLocked: 'Session locked', lockedPill: 'Locked', signedInPrefix: 'Signed in as ',
  deviceKeyReady: 'Device key ready', lockedHelp: 'Session locked. Click Sign In / Unlock to resume.',
  noSession: 'No active sign-in yet.', localKeyLabel: 'Local key (', localKeySuffix: '…)',
  signedInPill: 'Signed in · ', localPill: 'Local key · ', verifiedPrefix: 'Verified · ',
  unissuedPrefix: 'Unissued · ', summaryPrefix: 'Signed in as ', summarySeparator: ' (',
  summarySuffix: ').', identitySeparator: ' · ', savedDevice: ' saved device ',
  keySingular: 'key', keyPlural: 'keys', initialFallback: 'G',
});

export const EDITABLE_KEYS = Object.freeze(['assistants', 'dnd', 'guest', 'selectionPolicy', 'streams', 'updates']);
export function validateDisplayText(value, message = 'Invalid account display text') {
  assert.ok(typeof value === 'string' && value.length > 0 && Buffer.byteLength(value, 'utf8') <= 96 &&
    !/[\u0000-\u001f\u007f<]/.test(value), message);
  return value;
}
export function validateGuestLabel(value) {
  return validateDisplayText(value, 'Invalid guest display label');
}

export function validateAccountProfile(profile) {
  assert.ok(profile && typeof profile === 'object' && !Array.isArray(profile), 'Missing account profile model');
  assert.deepEqual(Object.keys(profile).sort(), ['display', 'editable', 'preferences', 'selection', 'storage']);
  assert.deepEqual(profile.storage, STORAGE);
  assert.deepEqual(profile.preferences, PREFERENCES);
  assert.deepEqual(Object.keys(profile.selection ?? {}), ['orders']);
  assert.deepEqual(profile.selection.orders, SELECTION_ORDERS);
  const editable = profile.editable;
  assert.deepEqual(Object.keys(editable ?? {}).sort(), EDITABLE_KEYS);
  assert.ok(Object.hasOwn(SELECTION_ORDERS, editable.selectionPolicy), 'Unknown account selection policy');
  validateGuestLabel(editable.guest);
  for (const key of ['dnd', 'streams', 'updates', 'assistants'])
    validateDisplayText(editable[key], 'Invalid account label text ' + key);
  const display = profile.display;
  assert.deepEqual(Object.keys(display).sort(), Object.keys(DISPLAY).sort());
  for (const [key, value] of Object.entries(DISPLAY))
    assert.equal(display[key], value, 'Unexpected account display default ' + key);
  return profile;
}

const program = String.raw`const savePrefs=()=>{
 const profile=config.accountProfile;
 try{localStorage.setItem(profile.storage.preferences,JSON.stringify(Object.fromEntries(profile.preferences.map(key=>[key,state[key]]))));}catch{}
};
const saveProfileLocal=()=>{
 const store=config.accountProfile.storage;
 try{localStorage.setItem(store.profileLocal,JSON.stringify(state.profile));}catch{}
 custodyPutMeta(store.profileCustody,state.profile).catch(()=>{});
};
function renderAvatarWidgets(){
 const display=config.accountProfile.display,guestLabel=config.accountProfile.editable.guest;
 const locked=state.sessionLocked||!state.custody?.publicKeyRaw;
 const ok=!locked&&Boolean(state.issuance?.certificate?.subject)&&!state.custodyUnissued;
 const subj=ok?state.issuance.certificate.subject:(locked?display.notSignedIn:display.localKey);
 const disp=state.profile.displayName||(state.profile.handle!==display.guestHandle&&state.profile.handle)||(ok?subj:guestLabel);
 const ini=String(disp||display.initialFallback).replace(/^uor:\/\//,'').trim().charAt(0).toUpperCase()||display.initialFallback;
 const src=state.profile.avatarDataUrl||'';
 for(const [imageId,initialsId] of config.display.account.avatars){
  const image=el(imageId),initials=el(initialsId);
  if(image&&initials){
   image.hidden=!src;initials.hidden=Boolean(src);
   if(src)image.src=src;else{image.removeAttribute('src');initials.textContent=ini;}
  }
 }
 el('noti-profile-status-dot')?.setAttribute('data-presence',locked||!ok?'guest':(state.dnd?'dnd':state.presence));
 txt('pdrawer-display-name',disp);
 txt('pdrawer-handle',ok?subj:(locked?display.sessionLocked:display.notSignedIn));
 txt('pdrawer-status-badge',roleLabel(state.issuance?.role,ok));
 if(el('pdrawer-lock-btn'))el('pdrawer-lock-btn').hidden=locked;
}
function syncQuickControls(){
 const display=config.display.account,labels=config.accountProfile.editable;
 const values={dnd:state.dnd,streams:!state.muteStreams&&state.channels.streams,updates:state.channels.updates,assistants:state.channels.assistants};
 for(const [key,id,button] of display.switches){
  const value=values[key],control=el(id),text=value?display.on:display.off;
  if(control){control.setAttribute('aria-checked',String(value));control.textContent=text;}
  txt(button,labels[key]+': '+text);
 }
 for(const [key,prefixes,options] of display.choices){
  for(const prefix of prefixes)for(const option of options)el(prefix+option)?.setAttribute('aria-pressed',String(state[key]===option));
 }
 for(const [key,id,expected] of display.toggles)el(id)?.setAttribute('aria-pressed',String(state[key]===expected));
 const scale=el(display.fontScale);
 if(scale)scale.value=state.fontScale;
}
function renderCustodySummary(){
 const display=config.accountProfile.display,guestLabel=config.accountProfile.editable.guest;
 renderAccountProgress();
 renderAvatarWidgets();
 const pub=state.custody?.publicKeyRaw;
 if(!pub||state.sessionLocked){
  txt('noti-custody-text',state.sessionLocked?display.sessionLocked:guestLabel);
  txt('home-identity-pill',state.sessionLocked?display.lockedPill:guestLabel);
  txt('acct-role-pill',guestLabel);
  txt('acct-identity-summary',state.sessionLocked?display.lockedHelp:display.noSession);
  return;
 }
 const ok=Boolean(state.issuance?.certificate?.subject)&&!state.custodyUnissued;
 const subj=ok?state.issuance.certificate.subject:(display.localKeyLabel+pub.slice(0,10)+display.localKeySuffix);
 const rl=roleLabel(state.issuance?.role,ok);
 txt('noti-custody-text',ok?display.signedInPrefix+subj:display.deviceKeyReady);
 txt('home-identity-pill',(ok?display.signedInPill:display.localPill)+subj);
 txt('prof-status-pill',(ok?display.verifiedPrefix:display.unissuedPrefix)+subj);
 txt('home-onboarding-summary',display.summaryPrefix+subj+display.summarySeparator+rl+display.summarySuffix);
 txt('acct-role-pill',rl);
 txt('acct-identity-summary',subj+display.identitySeparator+state.vaultKeys.length+display.savedDevice+(state.vaultKeys.length===1?display.keySingular:display.keyPlural));
 txt('prof-details',JSON.stringify({subject:ok?subj:null,role:state.issuance?.role||null,publicKeyRaw:pub,vaultCount:state.vaultKeys.length,storagePersisted:state.storagePersisted,rekorAnchor:state.anchor?.logIndex||null}));
 renderAccountView();
 if(state.route==='home')renderHome();
}
async function loadExistingCustody(){
 const profile=config.accountProfile,store=profile.storage;
 if(navigator.storage?.persist)navigator.storage.persist().then(p=>{state.storagePersisted=Boolean(p);renderCustodySummary();}).catch(()=>{});
 const [keys,iss,anc,activeId,savedProf]=await Promise.all([custodyGetAllVaultKeys(),custodyGet(store.issuance),custodyGet(store.anchor),custodyGet(store.activeKey),custodyGet(store.profileCustody)]);
 if(savedProf&&typeof savedProf==='object')state.profile={...state.profile,...savedProf};
 state.vaultKeys=keys;
 if(!keys.length){renderCustodySummary();return null;}
 const issList=await Promise.all(keys.map(k=>custodyGet(store.vaultIssuance+k.publicKeyRaw)));
 const strategies={
  active:()=>{const key=activeId?keys.find(k=>k.publicKeyRaw===activeId):null;return key?[key,issList[keys.indexOf(key)]]:null;},
  issued:()=>{const index=issList.findIndex(x=>Boolean(x?.certificate?.subject));return index>=0?[keys[index],issList[index]]:null;},
  certificate:()=>{const key=iss?.certificate?.subject?keys.find(k=>k.publicKeyRaw===iss.certificate?.publicKey?.raw):null;return key?[key,iss]:null;},
  first:()=>keys.length?[keys[0],null]:null
 };
 const order=profile.selection.orders[profile.editable.selectionPolicy];
 if(!Array.isArray(order))throw Error('Unknown account selection policy');
 let selected=null;
 for(const name of order){const candidate=strategies[name]?.();if(candidate){selected=candidate;break;}}
 const chosen=selected?.[0]??null,chosenIss=selected?.[1]??null;
 state.custody=chosen;
 state.issuance=chosenIss||(iss?.certificate?.publicKey?.raw===chosen.publicKeyRaw?iss:null);
 state.anchor=anc?.publicKeyRaw===chosen.publicKeyRaw?anc:null;
 state.custodyUnissued=!Boolean(state.issuance?.certificate?.subject);
 renderCustodySummary();
 syncPersonalPrismsIntoDrawer().catch(()=>{});
 const unissFlag=store.unissued+config.controlPlaneSpecVersion+'.'+chosen.publicKeyRaw;
 if(!state._whoRefreshed&&(!state.custodyUnissued||sessionStorage.getItem(unissFlag)!=='1')){
  state._whoRefreshed=chosen.publicKeyRaw;
  void(async()=>{
   try{
    const w=await gql('{ whoAmI }',{},{requireAuth:true}),who=w?.whoAmI;
    if(who?.authenticated&&who?.uri){
     const certObj={certificate:{subject:who.uri,publicKey:{alg:'Ed25519',raw:chosen.publicKeyRaw}},role:who.role||'contributor',claims:w?._meta?.['uor/authenticatedActor']?.claims||[]};
     state.issuance=certObj;state.custodyUnissued=false;
     await Promise.all([custodyPutMeta(store.vaultIssuance+chosen.publicKeyRaw,certObj),custodyPutMeta(store.issuance,certObj),custodyPutMeta(store.activeKey,chosen.publicKeyRaw)]);
     renderCustodySummary();
     syncPersonalPrismsIntoDrawer().catch(()=>{});
     hydrateUserAccountFromRekor().catch(()=>{});
     if(state.route==='account'||state.route==='onboarding')loadConnectedAgents().catch(()=>{});
    }else if(state.custodyUnissued)sessionStorage.setItem(unissFlag,'1');
   }catch{if(state.custodyUnissued)sessionStorage.setItem(unissFlag,'1');}
  })();
 }
 return state.custody;
}
`;

export function accountProfileProgram(source) {
  const ui = source.models?.['/artifacts/console-ui-model.json'];
  const profile = ui?.configuration?.accountProfile;
  validateAccountProfile(profile);
  return program;
}

// A generated profile adapter is insufficient if the editor cannot reach it.
// Check the six independent paths through the menu, schema and edit decision.
function reviewProfileEdits(source) {
  const ui = source.models['/artifacts/console-ui-model.json'];
  const fields = {setDndLabel:'dnd', setStreamsLabel:'streams', setUpdatesLabel:'updates',
    setAssistantsLabel:'assistants', setAccountSelectionPolicy:'selectionPolicy', setAccountGuestLabel:'guest'};
  const only = (items, label) => {
    assert.equal(items.length, 1, 'Missing or repeated ' + label);
    return items[0];
  };
  const menus = [];
  function visit(nodes) {
    for (const node of nodes) {
      if (node?.attributes?.id === 'workspace-target') menus.push(node);
      if (Array.isArray(node?.children)) visit(node.children);
    }
  }
  visit(ui.document);
  const menu = only(menus, 'workspace target');
  assert.equal(menu.element, 'select');
  const schema = source.graph.contextSchema.properties.edits.items;
  const contracts = only(schema.allOf.filter(x => x.if?.properties?.op?.const === 'defineContract'),
    'contract definition').then.properties.value.items.enum;
  const plan = source.runtime.services['compiler.editDecision'].output;
  const allowed = only(plan.bindings.filter(([key]) => key === 'allowed'), 'allowed edit map')[1].$get[0].$data;
  const [condition, branch] = plan.value.$branch;
  const [dispatch, opInput] = only((condition.$any ?? [condition]).filter(x =>
    x.$present?.$get?.[0]?.$data?.setDndLabel === 'dnd'), 'account dispatch').$present.$get;
  assert.deepEqual(opInput, {$input:'input.op'});
  for (const [op, key] of Object.entries(fields)) {
    const field = source.graph.authoring.fields[op];
    assert.ok(field?.label?.trim(), 'Missing field ' + op);
    assert.deepEqual(field, {label:field.label, type:'text', edit:{op}});
    const option = only(menu.children.filter(n => n.attributes?.value === op), op);
    assert.deepEqual(option, {element:'option', attributes:{value:op}, children:[field.label]});
    for (const list of [schema.properties.op.enum, contracts]) only(list.filter(x => x === op), op);
    assert.deepEqual(allowed[op], []);
    assert.equal(dispatch.$data[op], key);
  }
  const policy = only(plan.checks.filter(c => c.error === 'UNSUPPORTED_EDIT'), 'edit guard');
  const guard = only(policy.unless.$all.filter(c =>
    c.$any?.[0]?.$not?.$equal?.[1] === 'setAccountSelectionPolicy'), 'selection policy guard');
  assert.deepEqual(guard, {$any:[
    {$not:{$equal:[{$input:'input.op'}, 'setAccountSelectionPolicy']}},
    ...Object.keys(SELECTION_ORDERS).map(value => ({$equal:[{$input:'input.value'}, value]}))
  ]});
  const writes = [];
  function inspect(node) {
    if (!node || typeof node !== 'object') return;
    if (node.target?.$get?.[2] === 'accountProfile' || node.key?.$get?.[0]?.$data?.setAccountGuestLabel)
      writes.push(node);
    for (const child of Object.values(node)) inspect(child);
  }
  inspect(branch);
  assert.deepEqual(only(writes, 'profile edit destination'), {
    target:{$get:[{$input:'ui'}, 'configuration', 'accountProfile', 'editable']},
    key:{$get:[{$data:fields}, {$input:'input.op'}]}, value:{$input:'input.value'}
  });
}

export function accountProfilePart(source, drivers) {
  const model = source.models?.['/artifacts/console-ui-model.json']?.configuration?.accountProfile;
  const hits = drivers.controller.flatMap((piece, index) => piece === marker ? [index] : []);
  if (!model && !hits.length) return [];
  assert.equal(hits.length, 1, 'Missing or repeated account profile projection');
  const [index] = hits;
  assert.ok(drivers.controller[index - 1]?.endsWith('const ROLES=config.display.account.roles;'),
    'Account profile marker must follow the role label binding');
  assert.ok(drivers.controller[index + 1]?.startsWith('async function buildBearer('),
    'Account profile marker must precede the bearer signer');
  const code = accountProfileProgram(source);
  reviewProfileEdits(source);
  const controller = source.runtime.services['compiler.controller'].output;
  const binding = controller.bindings.find(([name]) => name === 'accountProfilePorts');
  assert.deepEqual(binding?.[1], {$join: [code, '']}, 'Account profile program does not come from the model binding');
  let branch = controller.value.$map.select.$branch;
  while (branch[0]?.$equal?.[1] !== '@prism:surfaceBindings@') branch = (branch[0]?.$equal?.[0]?.$type ? branch[1] : branch[2]).$branch;
  assert.deepEqual(branch[0], {$equal: [{$input: 'piece'}, '@prism:surfaceBindings@']});
  assert.deepEqual(branch[1], {$input: 'surfacePorts'});
  let tail = branch[2], found = 0;
  while (tail?.$branch) {
    assert.equal(tail.$branch.length, 3);
    const [condition, value, rest] = tail.$branch;
    assert.deepEqual(condition?.$equal?.[0], {$input: 'piece'});
    if (condition?.$equal?.[1] === marker) {
      assert.deepEqual(value, {$input: 'accountProfilePorts'});
      found++;
    }
    tail = rest;
  }
  assert.equal(found, 1, 'Account profile projection missing from controller');
  assert.deepEqual(tail, {$input: 'piece'});
  return [code];
}
