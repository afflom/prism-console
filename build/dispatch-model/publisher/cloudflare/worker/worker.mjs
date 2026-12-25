// Cloudflare binding adapter. The signed Prism host performs authentication,
// checks roles, verifies credentials, renders consent and handles OAuth.
import prism, {publisherHost} from './shim52.mjs';
const {readDirectory,PRIVATE_DIRECTORY,ISSUER} = publisherHost(null);
const origin = 'https://prism.uor.foundation';
const publisher = PRIVATE_DIRECTORY.publisher;
const record = 'foundation:directory:v1';
// Public GET paths from the verified 1.52.0 distribution, plus its root alias.
const publicPaths = new Set([
  "/",
  "/artifacts/admission-observer-model.json",
  "/artifacts/agent-operating-context.json",
  "/artifacts/capability-conformance-transcript.json",
  "/artifacts/catalog.json",
  "/artifacts/console-ui-model.json",
  "/artifacts/dns-uor-records.json",
  "/artifacts/edge-kernel-manifest.json",
  "/artifacts/edge-translator-shim.js",
  "/artifacts/edge-wasm-host-model.json",
  "/artifacts/emission-policy.json",
  "/artifacts/flow-control-model.json",
  "/artifacts/oauth-protocol-model.json",
  "/artifacts/prism-app-bundle-manifest.json",
  "/artifacts/prism-media-projections.json",
  "/artifacts/prism-runtime-library.json",
  "/artifacts/prism-workspace-source.json",
  "/artifacts/runtime-capabilities.json",
  "/artifacts/standards-catalog.json",
  "/artifacts/standards-conformance-witness.json",
  "/artifacts/uor-compression-model.json",
  "/artifacts/uor-kernel-bundle-manifest.json",
  "/artifacts/uor-patterns-model.json",
  "/artifacts/uor_host_abi.rs",
  "/artifacts/uorc-rule-table-v1.json",
  "/brand-theme.css",
  "/catalog/uor-foundation.json",
  "/favicon.ico",
  "/genesis-header.json",
  "/index.html",
  "/manager-app.js",
  "/manifest.webmanifest",
  "/mcp-manifest.json",
  "/namespace-publication.json",
  "/simd-lowering-manifest.json",
  "/sw.js",
  "/uor-signature.json"
]);
function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.keys(value).sort().map(k => [k,ordered(value[k])]));
  return value;
}
const unavailable = request => {
  const user = new URL(request.url).pathname === '/oauth/authorize';
  const headers = {'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
  return user
    ? new Response('The Foundation directory is unavailable. Your account has not been changed. Retry after the publisher restores service.',{status:503,headers})
    : Response.json({error:'PUBLISHER_DIRECTORY_UNAVAILABLE'},{status:503,headers});
};

function checked(input) {
  const doc = typeof input === 'string' ? JSON.parse(input) : input;
  readDirectory(doc);
  return doc;
}

export class PrismOAuthGrants {
  constructor(state, env) {
    this.storage = state.storage;
    this.env = env;
  }
  async #directory() {
    const {PRISM_DIRECTORY:live, PRISM_DIRECTORY_SEED:seed} = this.env;
    if (live !== undefined && seed !== undefined) throw Error('Conflicting sources');
    return this.storage.transaction(async tx => {
      const prior = await tx.get(record);
      // Existing publisher-managed bindings remain authoritative in live mode.
      // Never silently switch back to an older snapshot if a binding goes away.
      if (live !== undefined) {
        if (prior !== undefined && !['external','resident'].includes(prior.mode)) throw Error('Source conflict');
        const doc = checked(live);
        if (prior?.mode !== 'external') await tx.put(record,{mode:'external'});
        return doc;
      }
      if (prior !== undefined) {
        if (prior.mode !== 'resident' || prior.publisher !== publisher ||
            !Number.isSafeInteger(prior.sequence) || prior.sequence < 1) throw Error('Invalid state');
        const doc = checked(prior.directory);
        if (seed !== undefined && JSON.stringify(ordered(checked(seed))) !== JSON.stringify(ordered(doc)))
          throw Error('Cannot reinitialize');
        return doc;
      }
      if (seed === undefined) throw Error('No directory');
      const doc = checked(seed);
      if (!readDirectory(doc).issuedCertificates.some(r => r.certificate.role === 'maintainer' &&
          r.certificate.issuer === publisher && r.certificate.revoked === false))
        throw Error('No founding steward');
      await tx.put(record,{mode:'resident',publisher,sequence:1,directory:doc});
      return doc;
    });
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.origin !== origin) return new Response(null,{status:403});
    let directory;
    try { directory = await this.#directory(); } catch { return unavailable(request); }
    const needsGrant = url.pathname === ISSUER.grants.endpoint ||
      /^Bearer\s+uor1\./i.test(request.headers.get('authorization') || '');
    const bindings = {PRISM_DIRECTORY:directory, PRISM_IDENTITY_PEER:this.env.PRISM_IDENTITY_PEER,
      PRISM_OPENID:needsGrant ? {publisher,storage:this.storage} : this.env.PRISM_OPENID};
    return prism.fetch(request,bindings);
  }
}

export default {
  async fetch(request,env,ctx) {
    const u = new URL(request.url);
    if (u.origin !== origin) return new Response(null,{status:403});
    // Every other request, including unknown routes, goes through the same authority.
    if (['GET','HEAD'].includes(request.method) && !request.headers.has('authorization') &&
        publicPaths.has(u.pathname) && !u.searchParams.has('candidate'))
      return prism.fetch(request,{},ctx);
    if (!env.PRISM_OAUTH_GRANTS) return unavailable(request);
    return env.PRISM_OAUTH_GRANTS.get(env.PRISM_OAUTH_GRANTS.idFromName(publisher)).fetch(request);
  }
};
