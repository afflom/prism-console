import crypto from 'node:crypto';
const sha256Hex=buf=>crypto.createHash('sha256').update(buf).digest('hex');
// Mock Rekor & Google tokeninfo ONLY inside local WASM harness
const rekorDb = new Map();
const rekorIdx = new Map();
export const capturedPosts = [];
export const mockTokeninfo = new Map();
let withheld=null;
export function delayIndex(uuid,reads=1){
  if(!rekorDb.has(uuid)||!Number.isSafeInteger(reads)||reads<1)throw Error('Invalid delayed ledger entry');
  const observation={uuid,reads,hidden:0};
  withheld=observation;
  return observation;
}
let nextLogIndex = 4456000000;
// Start a run on an empty ledger, so one observation cannot depend on another's writes.
export function resetLedger(){rekorDb.clear();rekorIdx.clear();withheld=null;}

globalThis.fetch = async (url, init = {}) => {
  const uStr = String(url);
  if (uStr.startsWith("https://oauth2.googleapis.com/tokeninfo?id_token=")) {
    const tok = uStr.split("id_token=")[1];
    const rec = mockTokeninfo.get(tok);
    if (!rec) return new Response(JSON.stringify({ error_description: "Invalid Value" }), { status: 400, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify(rec), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (uStr.startsWith("https://openidconnect.googleapis.com/v1/userinfo")) {
    const auth = String(init.headers?.authorization || init.headers?.Authorization || "");
    const tok = auth.replace(/^Bearer\s+/i, "");
    const rec = mockTokeninfo.get(tok);
    if (!rec) return new Response(JSON.stringify({ error: "invalid_token" }), { status: 401, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify(rec), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (uStr.startsWith("https://rekor.sigstore.dev/api/v1/index/retrieve")) {
    const reqB = JSON.parse(init.body || "{}");
    let list = rekorIdx.get(reqB.hash) || [];
    if(withheld&&list.includes(withheld.uuid)){
      list=list.filter(id=>id!==withheld.uuid);
      if(++withheld.hidden===withheld.reads)withheld=null;
    }
    return new Response(JSON.stringify(list), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (uStr.startsWith("https://rekor.sigstore.dev/api/v1/log/entries/retrieve")) {
    const reqB = JSON.parse(init.body || "{}");
    const rows = (reqB.entryUUIDs || []).filter((u) => rekorDb.has(u)).map((u) => ({ [u]: rekorDb.get(u) }));
    return new Response(JSON.stringify(rows), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (uStr === "https://rekor.sigstore.dev/api/v1/log/entries" && init.method === "POST") {
    const bodyObj = JSON.parse(init.body || "{}");
    capturedPosts.push(bodyObj);
    const pl1 = Buffer.from(bodyObj.spec.content.envelope.payload, "base64").toString("utf8");
    const stmtStr = Buffer.from(pl1, "base64").toString("utf8");
    const stmt = JSON.parse(stmtStr);
    const uuid = "3f28651b144fe93c" + sha256Hex(stmtStr);
    const li = nextLogIndex++;
    const entry = {
      logIndex: li,
      integratedTime: Math.floor(Date.now() / 1000),
      body: Buffer.from(JSON.stringify(bodyObj)).toString("base64"),
      attestation: { data: Buffer.from(stmtStr).toString("base64") },
    };
    rekorDb.set(uuid, entry);
    for (const s of stmt.subject || []) {
      const dg = s?.digest?.sha256;
      if (!dg) continue;
      const tagHash = "sha256:" + dg;
      if (!rekorIdx.has(tagHash)) rekorIdx.set(tagHash, []);
      if (!rekorIdx.get(tagHash).includes(uuid)) rekorIdx.get(tagHash).push(uuid);
    }
    return new Response(JSON.stringify({ [uuid]: entry }), { status: 201, headers: { "content-type": "application/json" } });
  }
  throw Error("Unexpected network in fixture");
};

// Keep a direct reference when another test replaces global fetch.
export const fixtureFetch=globalThis.fetch;
export function probeLedger(){
 const ledgerId=crypto.randomBytes(32).toString('hex');
 return {ledgerId,workspaceLedger:{async fetch(request){
   const {pathname}=new URL(request.url);
   if(request.url!=='https://ledger.invalid'+pathname||request.headers.get('x-prism-ledger')!==ledgerId)throw Error('Wrong local ledger');
   const headers={'x-prism-ledger':ledgerId};
   if(pathname==='/identity'&&request.method==='GET')return Response.json({ledgerSha256:ledgerId},{headers});
   if(request.method!=='POST'||!['/api/v1/index/retrieve','/api/v1/log/entries/retrieve','/api/v1/log/entries'].includes(pathname))throw Error('Unsupported ledger request');
   const reply=await fixtureFetch('https://rekor.sigstore.dev'+pathname,{method:'POST',body:await request.text()});
   const response=new Response(reply.body,reply);
   response.headers.set('x-prism-ledger',ledgerId);
   return response;
 }}};
}
