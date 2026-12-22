// Deployment-environment binding validation and credential-exposure scanner
// for PRISM_DIRECTORY and PRISM_OPENID against the active publisher Testnet.
import assert from 'node:assert/strict';

const SUBJECT_RE = /^uor:\/\/[a-z0-9][a-z0-9.-]*(?:\/agents\/[a-z0-9_-]+)?$/;
const RAW_KEY_RE = /^[A-Za-z0-9_-]{43}$/;

const SECRET_PATTERNS = [
  ['pem_private_key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['bearer_uor_token', /Bearer\s+uor1\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/],
  ['refresh_token', /uor_rt1\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/],
  ['oidc_code', /prism_oidc1\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/],
  ['client_secret_value', /"client_secret"\s*:\s*"(?!forbidden")[^"]{1,}"/]
];

function validateRedirectUri(value) {
  let u;
  try {
    u = new URL(value);
  } catch {
    return false;
  }
  if (
    u.protocol !== 'https:' ||
    u.href !== value ||
    u.username ||
    u.password ||
    u.href.includes('#')
  ) {
    return false;
  }
  return !['code', 'state', 'error', 'iss'].some(k => u.searchParams.has(k));
}

/**
 * Validate PRISM_DIRECTORY binding against source.runtime.directory.
 * Fails closed with a descriptive reason on absent, malformed, or spoofed data.
 */
export function validateDirectoryBinding(binding, directoryPolicy) {
  if (!binding) return { ok: false, reason: 'DIRECTORY_BINDING_ABSENT' };
  let doc = binding;
  if (typeof binding === 'string') {
    try {
      doc = JSON.parse(binding);
    } catch {
      return { ok: false, reason: 'DIRECTORY_BINDING_MALFORMED_JSON' };
    }
  }
  if (
    !doc ||
    typeof doc !== 'object' ||
    doc.type !== directoryPolicy.type ||
    doc.publisher !== directoryPolicy.publisher ||
    !Array.isArray(doc.issuedCertificates)
  ) {
    return { ok: false, reason: 'DIRECTORY_BINDING_INVALID_HEADER' };
  }
  const seenKeys = new Set();
  let active = 0;
  let revoked = 0;
  for (const entry of doc.issuedCertificates) {
    const cert = entry?.certificate;
    if (
      !cert ||
      !directoryPolicy.issuers.includes(cert.issuer) ||
      !directoryPolicy.roles.includes(cert.role) ||
      typeof cert.subject !== 'string' ||
      !SUBJECT_RE.test(cert.subject) ||
      !RAW_KEY_RE.test(cert.publicKey?.raw) ||
      seenKeys.has(cert.publicKey.raw) ||
      typeof cert.revoked !== 'boolean'
    ) {
      return { ok: false, reason: 'DIRECTORY_BINDING_INVALID_CERTIFICATE' };
    }
    seenKeys.add(cert.publicKey.raw);
    if (cert.revoked) revoked++;
    else active++;
  }
  return {
    ok: true,
    publisher: doc.publisher,
    type: doc.type,
    activeCertificates: active,
    revokedCertificates: revoked
  };
}

/**
 * Validate PRISM_OPENID binding against source.runtime.issuer.
 * Requires non-extractable signing keys, canonical HTTPS client entries, and
 * a transactional durable storage binding.
 */
export function validateOpenIdBinding(binding, issuerPolicy) {
  if (!binding || typeof binding !== 'object') {
    return { ok: false, reason: 'OPENID_BINDING_ABSENT' };
  }
  if (binding.publisher !== issuerPolicy.publisher) {
    return { ok: false, reason: 'OPENID_PUBLISHER_MISMATCH' };
  }
  if (typeof binding.storage?.transaction !== 'function') {
    return { ok: false, reason: 'OPENID_STORAGE_UNAVAILABLE' };
  }
  const algs = issuerPolicy.discovery?.id_token_signing_alg_values_supported ?? [];
  if (!Array.isArray(binding.clients) || binding.clients.length === 0) {
    return { ok: false, reason: 'OPENID_CLIENTS_EMPTY' };
  }
  const seenClients = new Set();
  for (const client of binding.clients) {
    if (
      !client ||
      typeof client.client_id !== 'string' ||
      !client.client_id ||
      seenClients.has(client.client_id) ||
      !algs.includes(client.algorithm) ||
      !validateRedirectUri(client.redirect_uri)
    ) {
      return { ok: false, reason: 'OPENID_CLIENT_INVALID' };
    }
    seenClients.add(client.client_id);
  }
  for (const alg of algs) {
    const pair = binding.keys?.[alg];
    const sign = pair?.privateKey;
    const verify = pair?.publicKey;
    const expectedName = alg === 'RS256' ? 'RSASSA-PKCS1-v1_5' : 'Ed25519';
    if (
      sign?.type !== 'private' ||
      sign.extractable !== false ||
      verify?.type !== 'public' ||
      sign.algorithm?.name !== expectedName ||
      verify.algorithm?.name !== expectedName ||
      !sign.usages?.includes('sign') ||
      !verify.usages?.includes('verify')
    ) {
      return { ok: false, reason: 'OPENID_SIGNING_KEY_INVALID' };
    }
    if (
      alg === 'RS256' &&
      (sign.algorithm.modulusLength < 2048 || sign.algorithm.hash?.name !== 'SHA-256')
    ) {
      return { ok: false, reason: 'OPENID_RSA_PARAMS_WEAK' };
    }
  }
  return {
    ok: true,
    publisher: binding.publisher,
    issuer: issuerPolicy.discovery.issuer,
    algorithms: [...algs],
    clientCount: binding.clients.length,
    transactionalStorage: true
  };
}

export function validatePublisherBindings(env, source) {
  const directory = validateDirectoryBinding(env?.PRISM_DIRECTORY, source.runtime.directory);
  const openid = validateOpenIdBinding(env?.PRISM_OPENID, source.runtime.issuer);
  return {
    ok: directory.ok && openid.ok,
    directory,
    openid
  };
}

/**
 * Scan public bundle assets (and optional captured responses/logs) for
 * accidental exposure of private keys, active tokens, private directory
 * contents, or caller-provided secrets.
 */
export function scanForCredentialExposure(bundle, knownSecrets = [], extraTexts = []) {
  assert.ok(bundle?.assets && typeof bundle.assets === 'object', 'Expected bundle with assets');
  const findings = [];
  const checkText = (location, text) => {
    if (typeof text !== 'string' || !text) return;
    for (const [kind, re] of SECRET_PATTERNS) {
      if (re.test(text)) findings.push({ location, kind });
    }
    for (const secret of knownSecrets) {
      if (typeof secret === 'string' && secret.length >= 12 && text.includes(secret)) {
        findings.push({ location, kind: 'known_secret_exposed' });
      }
    }
    if (location.startsWith('asset:') && location.endsWith('.json') && /"issuedCertificates"\s*:/.test(text)) {
      findings.push({ location, kind: 'private_directory_in_public_model' });
    }
  };

  for (const [path, asset] of Object.entries(bundle.assets)) {
    if (typeof asset?.bodyText === 'string') checkText('asset:' + path, asset.bodyText);
  }
  for (const { location, text } of extraTexts) {
    checkText(location, text);
  }
  return {
    clean: findings.length === 0,
    assetsScanned: Object.keys(bundle.assets).length,
    extraTextsScanned: extraTexts.length,
    findings
  };
}
