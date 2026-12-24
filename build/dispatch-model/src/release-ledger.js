async function rekorPostJson(path,body,fallback=[]){
const {origin,attempts,timeoutMs,retry}=releaseModel.ledger,payload=JSON.stringify(body);
for(let i=0;i<attempts;i++){
let r=null;
try{
r=await fetchWithTimeout(origin+path,{method:"POST",headers:{"content-type":"application/json"},body:payload},timeoutMs);
if(r.ok)return await r.json();
const st=r.status;
await cancelBody(r);
if(st<retry.from&&st!==retry.status)return fallback;
}catch{await cancelBody(r)}
}
return fallback;
}
async function rekorFetchSortedEntries(tagSha256){
const {index,entries:path,batch}=releaseModel.ledger,uuids=await rekorPostJson(index,{hash:"sha256:"+tagSha256});
if(!Array.isArray(uuids)||!uuids.length)return[];
const batches=[];
for(let i=0;i<uuids.length;i+=batch)batches.push(uuids.slice(i,i+batch));
const rowSets=await Promise.all(batches.map(entryUUIDs=>rekorPostJson(path,{entryUUIDs}))),entries=[];
for(const rows of rowSets){
if(!Array.isArray(rows))continue;
for(const row of rows)for(const [uuid,val] of Object.entries(row||{}))entries.push({uuid,val});
}
entries.sort((a,b)=>Number(b?.val?.logIndex??0)-Number(a?.val?.logIndex??0));
return entries;
}
@verifyRekorEnvelope@
@decodeKernelBundle@
@verifyAndDecodeKernelEntry@
