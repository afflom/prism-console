import { nominateDevice, readNomination } from './nomination.mjs';

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

let current = null;
let busy = false;

const card = el('main', 'card');
card.setAttribute('aria-labelledby', 'nomination-title');
const title = el('h1', null, 'Propose this browser');
title.id = 'nomination-title';
card.append(el('header', 'brand', 'PRISM / UOR FOUNDATION'), title);
card.append(el('p', null, 'Prepare a private request to run Prism’s OAuth issuer here. Creating the request sends nothing and grants no permissions.'));
card.append(el('p', 'muted', 'Prism will ask to keep data on this device and save the request with a separate key. Your account key stays untouched. Activation requires publisher approval and your consent again.'));

const status = el('p', 'status', 'Checking this browser…');
status.setAttribute('role', 'status');
const error = el('p', 'error');
error.setAttribute('role', 'alert');
error.hidden = true;

const form = el('div', 'actions');
form.hidden = true;
const consentLabel = el('label', 'muted');
const checkbox = document.createElement('input');
checkbox.type = 'checkbox';
consentLabel.append(checkbox, document.createTextNode(' I consent to creating a dedicated issuer key in this browser'));
const createButton = el('button', 'primary', 'Create private request');
createButton.type = 'button';
createButton.disabled = true;
form.append(consentLabel, createButton);

const details = el('section', 'meta');
details.hidden = true;
details.setAttribute('aria-labelledby', 'device-id-title');
const detailsTitle = el('h2', null, 'Public device ID');
detailsTitle.id = 'device-id-title';
const deviceId = el('p', 'meta');
const saveButton = el('button', 'primary', 'Save private request');
saveButton.type = 'button';
const saveActions = el('div', 'actions');
saveActions.append(saveButton);
details.append(detailsTitle, deviceId, saveActions);
details.append(el('p', 'muted', 'The full request stays private and is not shown on this page. Save it as a JSON file to review it privately.'));

card.append(status, error, form, details);
document.body.append(card);

const fail = (message) => {
  form.hidden = true;
  status.textContent = '';
  error.textContent = message;
  error.hidden = false;
};

const showDetails = (request) => {
  current = request;
  form.hidden = true;
  deviceId.textContent = request.issuer;
  details.hidden = false;
  status.textContent = 'Private proposal stored in this browser. Nothing is enrolled or activated.';
};

checkbox.addEventListener('change', () => {
  createButton.disabled = busy || !checkbox.checked;
});

createButton.addEventListener('click', async (event) => {
  if (!event.isTrusted || busy || !checkbox.checked) return;
  busy = true;
  createButton.disabled = true;
  checkbox.disabled = true;
  status.textContent = 'Creating private request…';
  try {
    showDetails(await nominateDevice({ consent: () => checkbox.checked }));
  } catch (e) {
    if (e.message === 'Persistent storage denied') return fail('This browser did not grant persistent storage. No request or key was created.');
    fail('Creation failed and may be partially complete. Retry is disabled on this page to avoid duplicate issuer state.');
  }
});

saveButton.addEventListener('click', (event) => {
  if (!event.isTrusted || current === null) return;
  const blob = new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'prism-issuer-request.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
});

async function initialize() {
  try {
    const existing = await readNomination();
    if (existing === null) {
      form.hidden = false;
      status.textContent = 'No private proposal exists in this browser yet.';
    } else {
      showDetails(existing);
    }
  } catch {
    fail('This browser state could not be read safely. No request was created.');
  }

}
initialize();
