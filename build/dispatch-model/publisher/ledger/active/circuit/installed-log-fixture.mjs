// Network-isolated log extension for the two signed test-only appointment statements.
// The release and all other log reads still go through loggedRelease.
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { networkInterfaces } from 'node:os';

export function fixtureLog({keyid, publicKey, approval, withdrawal, tag}, current) {
  assert.ok(Object.values(networkInterfaces()).flat().every(addr => addr.internal));
  const hex = bytes => createHash('sha256').update(bytes).digest('hex');
  const rows = [approval,withdrawal].map(({payload,signatures}, n) => {
    const [{sig}] = signatures;
    const statement = JSON.parse(Buffer.from(payload,'base64'));
    assert.equal(statement.subject[0].digest.sha256, tag);
    assert.equal(statement.predicate.status, n ? 'revoked' : 'approved');
    const id = '3f28651b144fe93c'+hex(Buffer.from(payload,'base64'));
    const envelope = {signatures:[{publicKey,sig}]};
    const body = Buffer.from(JSON.stringify({spec:{content:{envelope}}})).toString('base64');
    return {id,row:{logIndex:1001+n,attestation:{data:payload},body}};
  });
  const release = globalThis.fetch;
  let withdrawn = false;
  globalThis.fetch = async (input, init) => {
    const req = new Request(input instanceof Request ? input.clone() : input, init);
    const u = new URL(req.url);
    if (['https://dns.google','https://cloudflare-dns.com'].includes(u.origin) &&
        u.searchParams.get('name') === '_uor.prism.uor.foundation') {
      const dns = await (await release(req)).json();
      dns.Answer[0].data += ',ed25519:'+keyid;
      return Response.json(dns);
    }
    if (u.origin === 'https://rekor.sigstore.dev' && req.method === 'POST') {
      const query = await req.clone().json();
      if (u.pathname === '/api/v1/index/retrieve' && query.hash === 'sha256:'+tag) {
        withdrawn ||= !current();
        return Response.json(rows.slice(0,withdrawn ? 2 : 1).map(x=>x.id));
      }
      if (u.pathname === '/api/v1/log/entries/retrieve' && query.entryUUIDs?.length &&
          query.entryUUIDs.every(id=>rows.some(r=>r.id===id))) {
        return Response.json(query.entryUUIDs.map(id=>({[id]:rows.find(r=>r.id===id).row})));
      }
    }
    return release(req);
  };
  return () => { globalThis.fetch = release; };
}
