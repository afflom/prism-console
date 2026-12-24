function versionAllows(rule,prior,next){
const [a,b]=[prior,next].map(v=>{
const parts=String(v||"").trim().replace(/^v/,"").split(".").map(Number);
return parts.length===rule.length&&parts.every(n=>Number.isInteger(n)&&n>=0)?parts:null;
});
return Boolean(a&&b&&rule.every((test,i)=>test==="same"?a[i]===b[i]:test==="greater"&&b[i]>a[i]));
}
async function firstVerified(entries,read){
for(const {val} of entries){
try{
const found=await read(val);
if(found)return found;
}catch{}
}
return null;
}
async function resolveDelegatedOperatorKeys(tagged,maintainerKeys){
const ops=new Set(),{grant,revoke,role}=releaseModel.delegation;
if(!maintainerKeys.size)return ops;
try{
await firstVerified((await tagged("delegation")).reverse(),async val=>{
const stmt=await verifyRekorEnvelope(val,maintainerKeys,true),pt=String(stmt?.predicateType||""),{role:held,agentPublicKeyRaw:key}=stmt?.predicate||{};
if(pt.includes(grant)&&held===role&&key)ops.add(key);
else if(pt.includes(revoke)&&key)ops.delete(key);
});
}catch{}
return ops;
}
async function resolveEdgeKernel(ipnsName,getCidPath,dnsAuth=null){
const cached=KERNEL_CACHE.get(ipnsName),{refreshSeconds,tags,records,certificates,signers,sources}=releaseModel;
if(cached?.val&&Date.now()-cached.at<refreshSeconds*1000)return cached.val;
const maintainer=new Set(Array.isArray(dnsAuth?.authKeys)?dnsAuth.authKeys:[]),hasDnsAuth=maintainer.size>0;
let certificatesRead=false;
const readCertificates=async()=>{
if(certificatesRead)return;
certificatesRead=true;
const cidPath=await getCidPath(),genDoc=await fetchJsonCid(cidPath,"/genesis-header.json");
let snapDoc=null;
if(!genDoc?.certIpns){
const relDoc=await fetchJsonCid(cidPath,"/release.json"),snapName=genDoc?.snapPath||relDoc?.artifacts?.find(a=>String(a?.name||"").endsWith("-snapshot.json"))?.name;
if(snapName)snapDoc=await fetchJsonCid(cidPath,"/"+snapName);
}
const certIpns=genDoc?.certIpns||snapDoc?.certIpns||snapDoc?.proposalIpns,certPath=genDoc?.certPath||snapDoc?.certPath||("/"+["proposals","json"].join(".")),
certDir=certIpns?await fetchJsonCid(await resolveIpnsCid(certIpns),certPath):null;
for(const {certificate:c} of (certDir?.issuedCertificates||[]).filter(Boolean)){
const pk=c?.publicKey?.raw;
if(pk&&(c.attestedClaims||[]).some(a=>a?.role===certificates.role||certificates.issuers.includes(a?.issuer)))maintainer.add(pk);
}
},
tagged=async(name,suffix="")=>rekorFetchSortedEntries(await sha256Hex(ipnsName+tags[name]+suffix)),
release=(entries,keys,sha=null)=>firstVerified(entries,val=>verifyAndDecodeKernelEntry(val,keys,hasDnsAuth,readCertificates,sha)),
readers={
async head(){
const entries=await tagged("head"),latest=await firstVerified(entries,async val=>{
const stmt=await verifyRekorEnvelope(val,maintainer,hasDnsAuth,readCertificates);
return stmt?.predicateType===records.head&&stmt.predicate?.version;
}),
operator=await resolveDelegatedOperatorKeys(tagged,maintainer),keys={maintainer,operator},either=new Set([...maintainer,...operator]);
return firstVerified(entries,async val=>{
for(const {keys:group,version} of signers){
if(version&&!(latest&&keys[group].size))continue;
const stmt=await verifyRekorEnvelope(val,keys[group],hasDnsAuth||version,readCertificates),head=stmt?.predicate;
if(stmt?.predicateType!==records.head||version&&!versionAllows(version,latest,head?.version))continue;
const trusted=version?either:maintainer,want=head?.kernelSha256||null,chunks=head?.kernelChunks,b3=head?.kernelBundleBlake3;
if(Array.isArray(chunks)&&chunks.length&&typeof b3==="string"&&b3.startsWith("blake3:")){
const whole=await resolveChunkedAsset({contentType:"application/octet-stream",blake3:b3,chunks},trusted);
if(whole?.body){
const bundle=JSON.parse(TD.decode(whole.body)),found=await decodeKernelBundle(bundle,bundle?.manifest,want,Number(val?.logIndex??0),trusted,"uorc.edge.v1+chunks");
if(found)return found;
}
}
return release(head?.blobTagSha256?await rekorFetchSortedEntries(head.blobTagSha256):want?await tagged("package",want):[],trusted,want);
}
});
},
release:async()=>release(await tagged("release"),maintainer),
async site(){
const cidPath=await getCidPath(),manifest=await fetchJsonCid(cidPath,"/edge-kernel-manifest.json"),wh=manifest?.kernelArtifact&&await fetchImmutable(cidPath,"/"+manifest.kernelArtifact,"GET");
if(!wh?.body)return null;
if(manifest.sha256&&(await sha256Hex(wh.body))!==manifest.sha256)throw Error("Edge kernel SHA-256 mismatch");
return{manifest,compiled:await compileKernel(wh.body),assets:new Map(),chunkManifest:new Map(),trustedKeys:new Set(),codec:"raw"};
}
};
let val=null;
for(const name of sources){
try{val=await readers[name]()}catch{}
if(val)break;
}
if(val&&!val.compiled){
const {manifest,wasmBytes,assets,chunkManifest,trustedKeys,codec}=val;
val={manifest,compiled:await compileKernel(wasmBytes),assets,chunkManifest,trustedKeys,codec};
}
val??=cached?.val??null;
if(val)KERNEL_CACHE.set(ipnsName,{at:Date.now(),val});
return val;
}
async function resolveChunkedAsset(spec,trustedKeys){
const ck=spec.blake3,{index,entries,candidates}=releaseModel.ledger;
if(CHUNK_ASSET_CACHE.has(ck))return CHUNK_ASSET_CACHE.get(ck);
const parts=[];
let total=0;
const resolvedParts=await Promise.all(spec.chunks.map(async ch=>{
if(!ch?.tagSha256||!ch?.blake3)return null;
const uuids=await rekorPostJson(index,{hash:"sha256:"+ch.tagSha256});
if(!Array.isArray(uuids)||!uuids.length)return null;
const rows=await rekorPostJson(entries,{entryUUIDs:uuids.slice(0,candidates)});
for(const row of rows)for(const val of Object.values(row||{})){
try{
const stmt=await verifyRekorEnvelope(val,trustedKeys,true);
if(stmt?.predicateType!==releaseModel.records.chunk||!stmt?.predicate?.uorcChunkBase64)continue;
const dec=uorcEdgeDecode(b64ToBytes(stmt.predicate.uorcChunkBase64));
if("blake3:"+blake3Hex(dec)===ch.blake3)return dec;
}catch{}
}
return null;
}));
for(const part of resolvedParts){
if(!part)return null;
parts.push(part);
total+=part.length;
}
const full=new Uint8Array(total);
let off=0;
for(const p of parts){full.set(p,off);off+=p.length}
if("blake3:"+blake3Hex(full)!==spec.blake3)return null;
const out={contentType:spec.contentType||"application/octet-stream",body:full};
if(CHUNK_ASSET_CACHE.size>=32)CHUNK_ASSET_CACHE.delete(CHUNK_ASSET_CACHE.keys().next().value);
CHUNK_ASSET_CACHE.set(ck,out);
return out;
}
