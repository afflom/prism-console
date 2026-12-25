export async function readIssuerHead(host, revision) {
  try {
    const hex64 = /^[0-9a-f]{64}$/;
    const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
    const hasExactKeys = (o, ks) => {
      const keys = Object.keys(o);
      return keys.length === ks.length && ks.every((k) => Object.prototype.hasOwnProperty.call(o, k));
    };
    if (!isObj(host) || typeof revision !== 'string' || !hex64.test(revision)) return null;
    const {
      pin,
      resolveDnsAuthority,
      publicHost,
      sha256Hex,
      rekorFetchSortedEntries,
      verifyRekorEnvelope,
      releaseGate,
    } = host;
    if (!isObj(pin) || typeof pin.ipns !== 'string' || !pin.ipns || typeof pin.bundle !== 'string' || !pin.bundle) {
      return null;
    }
    const res = await releaseGate(new URL('https://prism.uor.foundation/?bootstrap=1&release=1.52.1&verify=1'));
    if (!res || res.status !== 200) return null;
    const gate = await res.json();
    if (!isObj(gate) || gate.signed !== true || gate.active !== true) return null;
    const dns = await resolveDnsAuthority(publicHost('prism.uor.foundation'), true);
    if (
      !isObj(dns) ||
      dns.ipns !== pin.ipns ||
      !Array.isArray(dns.authKeys) ||
      dns.authKeys.length === 0 ||
      !dns.authKeys.every((k) => typeof k === 'string' && k.length > 0)
    ) {
      return null;
    }
    const authKeys = new Set(dns.authKeys);
    const predicateType = 'uor://uor/approvals/prism-issuer-head/v1';
    const tag = await sha256Hex(pin.ipns + '#prism-issuer-head-v1:' + revision);
    if (typeof tag !== 'string' || !hex64.test(tag)) return null;
    const rows = await rekorFetchSortedEntries(tag, true);
    if (!Array.isArray(rows)) return null;
    let head = null;
    for (const row of rows) {
      if (!isObj(row) || !Object.prototype.hasOwnProperty.call(row, 'val')) return null;
      let stmt;
      try {
        stmt = await verifyRekorEnvelope(row.val, authKeys, true);
      } catch {
        continue;
      }
      if (!stmt) continue;
      if (
        !isObj(stmt) ||
        !hasExactKeys(stmt, ['_type', 'subject', 'predicateType', 'predicate']) ||
        stmt._type !== 'https://in-toto.io/Statement/v1' ||
        stmt.predicateType !== predicateType ||
        !Array.isArray(stmt.subject) ||
        stmt.subject.length !== 1
      ) {
        return null;
      }
      const sub = stmt.subject[0];
      if (
        !isObj(sub) ||
        !hasExactKeys(sub, ['name', 'digest']) ||
        sub.name !== 'uor://uor/containers' ||
        !isObj(sub.digest) ||
        !hasExactKeys(sub.digest, ['sha256']) ||
        sub.digest.sha256 !== tag
      ) {
        return null;
      }
      const p = stmt.predicate;
      if (
        !isObj(p) ||
        !hasExactKeys(p, ['type', 'publisher', 'release', 'revision', 'status', 'commitment']) ||
        p.type !== 'uor.prism.issuer-head.v1' ||
        p.publisher !== 'uor://uor.foundation' ||
        p.release !== pin.bundle ||
        p.revision !== revision ||
        typeof p.commitment !== 'string' ||
        !hex64.test(p.commitment)
      ) {
        return null;
      }
      if (p.status === 'revoked') return null;
      if (p.status !== 'approved') return null;
      if (head) {
        if (head.commitment !== p.commitment) return null;
      } else {
        head = Object.freeze({
          type: p.type,
          publisher: p.publisher,
          release: p.release,
          revision: p.revision,
          status: p.status,
          commitment: p.commitment,
        });
      }
    }
    return head;
  } catch {
    return null;
  }
}
