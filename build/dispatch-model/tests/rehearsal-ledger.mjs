// Local SQLite fixture shared by the cold worker and service binding test.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
const sha256 = buf => createHash('sha256').update(buf).digest('hex');
export function openLedger(ledgerDbPath){
const ledger = new DatabaseSync(ledgerDbPath);
ledger.exec(`
  CREATE TABLE IF NOT EXISTS entries(uuid TEXT PRIMARY KEY, log_index INTEGER NOT NULL, entry_json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS idx(tag TEXT NOT NULL, uuid TEXT NOT NULL, PRIMARY KEY(tag, uuid));
  CREATE TABLE IF NOT EXISTS seq(k TEXT PRIMARY KEY, v INTEGER NOT NULL);
  INSERT OR IGNORE INTO seq(k, v) VALUES('log_index', 4500000000);
`);

const fetch = async (url, init = {}) => {
  const uStr = String(url);
  if (uStr.startsWith('https://rekor.sigstore.dev/api/v1/index/retrieve')) {
    const reqB = JSON.parse(init.body || '{}');
    const rows = ledger.prepare('SELECT uuid FROM idx WHERE tag=? ORDER BY uuid').all(reqB.hash);
    return new Response(JSON.stringify(rows.map(r => r.uuid)), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (uStr.startsWith('https://rekor.sigstore.dev/api/v1/log/entries/retrieve')) {
    const reqB = JSON.parse(init.body || '{}');
    const rows = (reqB.entryUUIDs || []).flatMap(u => {
      const hit = ledger.prepare('SELECT entry_json FROM entries WHERE uuid=?').get(u);
      return hit ? [{ [u]: JSON.parse(hit.entry_json) }] : [];
    });
    return new Response(JSON.stringify(rows), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (uStr === 'https://rekor.sigstore.dev/api/v1/log/entries' && init.method === 'POST') {
    const bodyObj = JSON.parse(init.body || '{}');
    const pl1 = Buffer.from(bodyObj.spec.content.envelope.payload, 'base64').toString('utf8');
    const stmtStr = Buffer.from(pl1, 'base64').toString('utf8');
    const stmt = JSON.parse(stmtStr);
    const uuid = '3f28651b144fe93c' + sha256(stmtStr);
    ledger.exec('BEGIN IMMEDIATE');
    let entry;
    try {
      const existing = ledger.prepare('SELECT entry_json FROM entries WHERE uuid=?').get(uuid);
      if (existing) {
        entry = JSON.parse(existing.entry_json);
      } else {
        const li = ledger.prepare("SELECT v FROM seq WHERE k='log_index'").get().v;
        ledger.prepare("UPDATE seq SET v=? WHERE k='log_index'").run(li + 1);
        entry = {
          logIndex: li,
          integratedTime: Math.floor(Date.now() / 1000),
          body: Buffer.from(JSON.stringify(bodyObj)).toString('base64'),
          attestation: { data: Buffer.from(stmtStr).toString('base64') }
        };
        ledger.prepare('INSERT INTO entries(uuid, log_index, entry_json) VALUES(?, ?, ?)').run(uuid, li, JSON.stringify(entry));
        for (const s of stmt.subject || []) {
          const dg = s?.digest?.sha256;
          if (dg) ledger.prepare('INSERT OR IGNORE INTO idx(tag, uuid) VALUES(?, ?)').run('sha256:' + dg, uuid);
        }
      }
      ledger.exec('COMMIT');
    } catch (err) {
      ledger.exec('ROLLBACK');
      throw err;
    }
    return new Response(JSON.stringify({ [uuid]: entry }), { status: 201, headers: { 'content-type': 'application/json' } });
  }
  throw new Error('Unexpected outbound fetch blocked in cold worker: ' + uStr);
};

return {ledger,fetch};
}
import assert from 'node:assert/strict';
import {join} from 'node:path';
export function fixtureBinding(dir,label,directory,counts){
 const db=openLedger(join(dir,label+'.sqlite'));
 const ledgerId=sha256(label);
 const service={async fetch(request){
   if(request.headers.get('x-prism-ledger')!==ledgerId)return new Response(null,{status:403});
   assert.equal(request.headers.has('authorization'),false);
   const path=new URL(request.url).pathname;
   let response;
   if(path==='/identity'){
     counts.probes++;
     response=Response.json({ledgerSha256:ledgerId});
   }else{
     if(path.endsWith('/entries'))counts.writes++;else counts.reads++;
     response=await db.fetch('https://rekor.sigstore.dev'+path,{method:request.method,body:await request.text()});
   }
   response.headers.set('x-prism-ledger',ledgerId);
   return response;
 }};
 return {env:{PRISM_DIRECTORY:directory,PRISM_WORKSPACE_LEDGER:service,PRISM_LEDGER_ID:ledgerId},close:()=>db.ledger.close()};
}
