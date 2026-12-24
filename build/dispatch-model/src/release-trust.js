async function rekorFetchSortedEntries(tagSha256,complete=false){
const {index,entries:path,batch}=releaseModel.ledger,uuids=await rekorPostJson(index,{hash:"sha256:"+tagSha256},null),partial=()=>{if(complete)throw Error("Incomplete ledger read");return[]};
if(!Array.isArray(uuids))return partial();
const batches=[];
for(let i=0;i<uuids.length;i+=batch)batches.push(uuids.slice(i,i+batch));
const rowSets=await Promise.all(batches.map(entryUUIDs=>rekorPostJson(path,{entryUUIDs}))),entries=[];
for(const rows of rowSets){
if(!Array.isArray(rows))continue;
for(const row of rows)for(const [uuid,val] of Object.entries(row||{}))entries.push({uuid,val});
}
const found=new Set(entries.filter(({val})=>val?.body&&Number.isInteger(val.logIndex)).map(({uuid})=>uuid.slice(-64)));
if(!uuids.every(uuid=>found.has(String(uuid).slice(-64))))partial();
entries.sort((a,b)=>Number(b?.val?.logIndex??0)-Number(a?.val?.logIndex??0));
return entries;
}
function recordSigner(val){
const key=JSON.parse(TD.decode(b64ToBytes(val.body)))?.spec?.content?.envelope?.signatures?.[0]?.publicKey;
try{return bytesToB64(b64ToBytes(TD.decode(b64ToBytes(key)).replace(/-----[^-]+-----/g,"").replace(/\s+/g,"")).subarray(-32),true)}catch{return null}
}
function statementFits({is,contains,role},{predicateType:type,predicate}){
return(is?type===is:String(type).includes(contains))&&(!role||predicate?.role===role);
}
async function resolveDelegatedOperatorKeys(tagged,maintainerKeys){
const ops=new Set(),{complete,grant,revoke}=releaseModel.delegation;
if(!maintainerKeys.size)return ops;
try{
const rows=(await tagged("delegation","",complete)).reverse();
if(complete&&rows.some(({val})=>maintainerKeys.has(recordSigner(val))&&!val.attestation?.data))return ops;
await firstVerified(rows,async val=>{
const stmt=await verifyRekorEnvelope(val,maintainerKeys,true),key=stmt?.predicate?.agentPublicKeyRaw;
if(!key)return;
if(statementFits(grant,stmt))ops.add(key);
else if(statementFits(revoke,stmt))ops.delete(key);
});
}catch{}
return ops;
}
async function resolveEdgeKernel(ipnsName,getCidPath,dnsAuth=null){
const cached=KERNEL_CACHE.get(ipnsName),{refreshSeconds,tags,records,certificates,signers,sources,paths,site,staleSeconds}=releaseModel;
if(cached?.val&&Date.now()-cached.at<refreshSeconds*1000)return cached.val;
const maintainer=new Set(Array.isArray(dnsAuth?.authKeys)?dnsAuth.authKeys:[]),dnsOnly=!certificates.withDnsKeys&&maintainer.size>0;
let certificatesRead=false;
const readCertificates=async()=>{
if(certificatesRead)return;
certificatesRead=true;
const cidPath=await getCidPath(),genDoc=await fetchJsonCid(cidPath,paths.header);
let snapDoc=null;
if(!genDoc?.certIpns){
const relDoc=await fetchJsonCid(cidPath,paths.release),snapName=genDoc?.snapPath||relDoc?.artifacts?.find(a=>String(a?.name||"").endsWith(paths.snapshot))?.name;
if(snapName)snapDoc=await fetchJsonCid(cidPath,"/"+snapName);
}
const certIpns=genDoc?.certIpns||snapDoc?.certIpns||snapDoc?.proposalIpns,certPath=genDoc?.certPath||snapDoc?.certPath||paths.certificates,
certDir=certIpns?await fetchJsonCid(await resolveIpnsCid(certIpns),certPath):null;
for(const {certificate:c} of (certDir?.issuedCertificates||[]).filter(Boolean)){
const pk=c?.publicKey?.raw;
if(pk&&(c.attestedClaims||[]).some(claim=>certificates.any.some(test=>Object.keys(test).every(name=>claim?.[name]===test[name]))))maintainer.add(pk);
}
},
tagged=async(name,suffix="",complete=false)=>rekorFetchSortedEntries(await sha256Hex(ipnsName+tags[name]+suffix),complete),
release=(entries,keys,sha=null)=>firstVerified(entries,val=>verifyAndDecodeKernelEntry(val,keys,dnsOnly,readCertificates,sha)),
readers={
async head(){
const entries=await tagged("head"),latest=await firstVerified(entries,async val=>{
const stmt=await verifyRekorEnvelope(val,maintainer,dnsOnly,readCertificates);
return stmt?.predicateType===records.head&&stmt.predicate?.version;
}),
operator=await resolveDelegatedOperatorKeys(tagged,maintainer),keys={maintainer,operator},either=new Set([...maintainer,...operator]);
return firstVerified(entries,async val=>{
for(const {keys:group,version} of signers){
if(version&&!(latest&&keys[group].size))continue;
const stmt=await verifyRekorEnvelope(val,keys[group],dnsOnly||version,readCertificates),head=stmt?.predicate;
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
const cidPath=await getCidPath(),manifest=await fetchJsonCid(cidPath,paths.site),wh=manifest?.kernelArtifact&&await fetchImmutable(cidPath,"/"+manifest.kernelArtifact,"GET");
if(!wh?.body)return null;
if(manifest.sha256?(await sha256Hex(wh.body))!==manifest.sha256:site.digestRequired)throw Error("Edge kernel SHA-256 mismatch");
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
const at=Date.now(),kept=!val&&cached&&(staleSeconds===null||at-cached.since<=staleSeconds*1000);
val??=kept?cached.val:null;
if(val)KERNEL_CACHE.set(ipnsName,{at,since:kept?cached.since:at,val});
return val;
}
