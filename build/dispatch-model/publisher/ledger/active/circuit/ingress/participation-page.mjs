import { verifyRelease } from './participation.mjs';

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const main = document.querySelector('main.card');
document.title = 'Participate in Prism';
const status = el('p', 'status', 'Ready to check four public files.');
status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
const meta = el('section', 'meta'); meta.hidden = true;
const btn = el('button', 'primary', 'Verify this release'); btn.type = 'button';
btn.addEventListener('click', async () => {
  btn.disabled = true; meta.hidden = true; meta.replaceChildren();
  status.textContent = 'Verifying the four pinned public release files on this same origin…';
  try {
    const paths = await verifyRelease({ consent: true });
    for (const path of paths) meta.append(el('p', 'meta', path));
    meta.hidden = false;
    status.textContent = `Verified ${paths.length} public release artifacts of Prism Console 1.52.1 (Kernel 7.9.0).`;
  } catch {
    status.textContent = 'Could not verify all four files. A file may be unavailable or differ from the signed release. You can try again.';
  } finally { btn.disabled = false; }
});
const advanced = el('details');
advanced.append(el('summary', '', 'Optional service · OAuth issuer'));
advanced.append(el('p', 'muted', 'Use this only if you want this device to help process sign-ins while it is online. A proposal creates a separate key and needs persistent storage. Running the service requires publisher approval and your consent again.'));
const link = el('a', '', 'Review issuer requirements');
link.href = '/?bootstrap=1&action=issuer-request';
advanced.append(link);
main.append(
  el('p', 'brand', 'Prism Console 1.52.1 · Kernel 7.9.0'),
  el('h1', '', 'Participate in Prism'),
  el('p', '', 'Check the public models for releases, OAuth, the kernel and runtime capabilities against the copies in the signed release. This check runs on your device.'),
  el('p', 'muted', 'No sign-in or device registration is needed. This check creates no keys, saves no results and stops when you close the tab.'),
  btn, status, meta, el('hr'), advanced
);
