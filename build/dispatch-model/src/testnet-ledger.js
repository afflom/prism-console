// Installed only in the isolated Testnet translator. No global or public
// transport fallback. The resolver's signed release reads are independent.
async function workspaceLedger(kernel,url,init){
 const service=kernel?.workspaceLedger,id=kernel?.ledgerId;
 if(!service||typeof service.fetch!=='function'||typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw Error('Ledger unavailable');
 // The kernel looks up individual staged parts when preparing a
 // countersignature. Keep that lookup on the same bound batch service.
 if(init.method==='GET'){
  const prefix='https://rekor.sigstore.dev/api/v1/log/entries/';
  const uuid=String(url).slice(prefix.length);
  if(!/^[a-f0-9]{80}$/.test(uuid)||url!==prefix+uuid)throw Error('Unsupported workspace request');
  const reply=await workspaceLedger(kernel,prefix+'retrieve',{method:'POST',body:JSON.stringify({entryUUIDs:[uuid]})});
  if(!reply.ok)throw Error('Ledger read failed');
  const rows=await reply.json();
  if(!Array.isArray(rows)||rows.length>1)throw Error('Ledger mismatch');
  if(!rows.length)return new Response(null,{status:404});
  const [row]=rows;
  if(!row||Object.keys(row).length!==1||!Object.hasOwn(row,uuid)||!row[uuid]||
    typeof row[uuid]!=='object'||Array.isArray(row[uuid]))throw Error('Ledger mismatch');
  return Response.json(row);
 }
 const path=new URL(url).pathname;
 const identity=path==='/identity';
 if(!identity&&(!['/api/v1/index/retrieve','/api/v1/log/entries/retrieve','/api/v1/log/entries'].includes(path)||init.method!=='POST'))throw Error('Unsupported workspace request');
 const req=new Request('https://ledger.invalid'+path,{method:identity?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(15000),
  headers:{'x-prism-ledger':id,'content-type':'application/json'},body:identity?undefined:init.body});
 const reply=await service.fetch(req);
 if(reply.redirected||reply.status>=300&&reply.status<400||reply.headers.get('x-prism-ledger')!==id)throw Error('Ledger mismatch');
 return reply;
}
function workspaceCache(kernel){
 const id=kernel?.ledgerId;
 if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw Error('Ledger unavailable');
 if(!DATA_CACHE.has(id))DATA_CACHE.set(id,new Map());
 return DATA_CACHE.get(id);
}
