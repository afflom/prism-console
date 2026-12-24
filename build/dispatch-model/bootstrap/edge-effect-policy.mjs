// Move execEffect dispatch policy (allowed ops, scheme, retry rules, timeout,
// response headers, cache TTL bounds, fallback/timeout statuses, delegated prefix)
// into a declarative runtime model validated by compiler.edgeHost, and eliminate
// all three nested callbacks inside execEffect (4 -> 1) while preserving behavior.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

const pack=x=>Buffer.from(JSON.stringify(x));
const sha=x=>createHash('sha256').update(x).digest('hex');
const libraryPath='/artifacts/prism-runtime-library.json';
const edgePath='/artifacts/edge-translator-shim.js';

export const defaultPolicy=JSON.parse(readFileSync(new URL('../models/edge-effect-policy.json',import.meta.url),'utf8'));

export const modeledExecEffect=`async function execEffect(eff, cidPath, kernelOrAssets = null, authorization = null) {
  if (!eff || !eff.op) throw Error("Malformed kernel effect");
  if (!edgeEffectPolicy.allowedOps.includes(eff.op)) throw Error("Unknown host effect " + eff.op);
  if (eff.op === "batch") {
    const ops = eff.ops || [];
    const pending = [];
    for (let i = 0; i < ops.length; i++) pending.push(execEffect(ops[i], cidPath, kernelOrAssets, authorization));
    return {results: await Promise.all(pending)};
  }
  const kernelAssets = kernelOrAssets instanceof Map ? kernelOrAssets : (kernelOrAssets?.assets || null);
  const kernelChunkManifest = kernelOrAssets instanceof Map ? null : (kernelOrAssets?.chunkManifest || null);
  const kernelTrustedKeys = kernelOrAssets instanceof Map ? null : (kernelOrAssets?.trustedKeys || null);
  if (eff.op === "fetch_cid") {
    if (eff.path === PRIVATE_DIRECTORY.path || eff.path === PRIVATE_DIRECTORY.path.slice(1)) return directoryEffect(kernelOrAssets);
    const assetPath = String(eff.path || "");
    const normPath = assetPath.startsWith("/") ? assetPath : "/" + assetPath;
    const bundled = kernelAssets?.get(normPath);
    if (bundled) {
      const bodyText = TD.decode(bundled.body);
      return {ok: true, status: 200, headers: {"content-type": bundled.contentType}, bodyText, bodyBase64: bytesToB64(bundled.body)};
    }
    const chunkSpec = kernelChunkManifest?.get(normPath);
    if (chunkSpec) {
      const hitChunk = await resolveChunkedAsset(chunkSpec, kernelTrustedKeys || new Set());
      if (hitChunk?.body) {
        return {ok: true, status: 200, headers: {"content-type": hitChunk.contentType}, bodyText: TD.decode(hitChunk.body), bodyBase64: bytesToB64(hitChunk.body)};
      }
    }
    if (!cidPath) return {ok: false, status: edgeEffectPolicy.fallbackStatus, headers: {}, bodyText: ""};
    const hit = await fetchImmutable(cidPath, eff.path, eff.method || edgeEffectPolicy.fetch.defaultMethod);
    if (!hit) return {ok: false, status: edgeEffectPolicy.fallbackStatus, headers: {}, bodyText: ""};
    const bodyText = hit.body ? TD.decode(hit.body) : "";
    return {ok: true, status: hit.status, headers: {"content-type": hit.contentType}, bodyText, bodyBase64: hit.body ? bytesToB64(new Uint8Array(hit.body)) : null};
  }
  if (eff.op === "fetch_cid_batch") {
    const paths = eff.paths || [];
    const pending = [];
    for (let i = 0; i < paths.length; i++) pending.push(execEffect({op: "fetch_cid", path: paths[i]}, cidPath, kernelOrAssets));
    return {results: await Promise.all(pending)};
  }
  if (eff.op === "fetch_ipns") {
    if (eff.path === PRIVATE_DIRECTORY.path || eff.path === PRIVATE_DIRECTORY.path.slice(1)) return directoryEffect(kernelOrAssets);
    const assetPath = String(eff.path || "");
    const normPath = assetPath.startsWith("/") ? assetPath : "/" + assetPath;
    const bundled = kernelAssets?.get(normPath);
    if (bundled) {
      const bodyText = TD.decode(bundled.body);
      return {ok: true, status: 200, headers: {"content-type": bundled.contentType}, bodyText, bodyBase64: bytesToB64(bundled.body)};
    }
    const targetCid = await resolveIpnsCid(eff.ipns);
    const hit = await fetchImmutable(targetCid, eff.path, eff.method || edgeEffectPolicy.fetch.defaultMethod);
    if (hit) {
      const bodyText = hit.body ? TD.decode(hit.body) : "";
      return {ok: true, status: hit.status, headers: {"content-type": hit.contentType}, bodyText, bodyBase64: hit.body ? bytesToB64(new Uint8Array(hit.body)) : null};
    }
    return {ok: false, status: edgeEffectPolicy.fallbackStatus, headers: {}, bodyText: ""};
  }
  if (eff.op === "fetch") {
    const urlStr = String(eff.url || "");
    if (!urlStr.startsWith(edgeEffectPolicy.requiredScheme)) throw Error("HTTPS required for outbound host effect");
    const init = {method: eff.method || edgeEffectPolicy.fetch.defaultMethod, headers: eff.headers || {}};
    if (eff.bodyBase64) init.body = b64ToBytes(eff.bodyBase64);
    else if (eff.body !== undefined) init.body = eff.body;
    const methodUpper = String(init.method).toUpperCase();
    let canRetry = edgeEffectPolicy.fetch.retryMethods.includes(methodUpper);
    if (!canRetry) {
      const suffixes = edgeEffectPolicy.fetch.retryPathSuffixes;
      for (let j = 0; j < suffixes.length; j++) {
        if (urlStr.endsWith(suffixes[j])) { canRetry = true; break; }
      }
    }
    const attempts = canRetry ? edgeEffectPolicy.fetch.retryAttempts : 1;
    let lastErr = null;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const r = await fetchWithTimeout(eff.url, init, edgeEffectPolicy.fetch.timeoutMs);
        let bodyText = "";
        try { bodyText = await r.text(); } catch {}
        const headers = {};
        const headerNames = edgeEffectPolicy.fetch.responseHeaders;
        for (let h = 0; h < headerNames.length; h++) headers[headerNames[h]] = r.headers.get(headerNames[h]) || "";
        return {ok: r.ok, status: r.status, headers, bodyText};
      } catch (err) {
        lastErr = err;
      }
    }
    return {ok: false, status: edgeEffectPolicy.timeoutStatus, headers: {}, bodyText: "outbound_fetch_error:" + String(lastErr?.message || "aborted")};
  }
  if (eff.op === "sha256") {
    const data = eff.base64 ? b64ToBytes(eff.base64) : TE.encode(String(eff.text ?? ""));
    return {sha256: await sha256Hex(data)};
  }
  if (eff.op === "ed25519_verify") {
    try {
      const msg = eff.dataBase64 ? b64ToBytes(eff.dataBase64) : TE.encode(String(eff.text ?? ""));
      const ok = await verifyEd25519(eff.publicKeyRaw, eff.signatureBase64, msg, Boolean(eff.urlSafeSig));
      if (ok && eff.text?.startsWith(edgeEffectPolicy.delegatedPrefix)) return {ok: await acceptsGrantee(eff, kernelOrAssets, cidPath, authorization)};
      return {ok};
    } catch { return {ok: false}; }
  }
  if (eff.op === "cache_get") {
    const h = DATA_CACHE.get(eff.key);
    const defaultMs = edgeEffectPolicy.cache.defaultTtlSec * 1000;
    const ttlMs = Math.max(edgeEffectPolicy.cache.minTtlMs, Math.min(edgeEffectPolicy.cache.maxTtlMs, Number(h?.ttlMs ?? defaultMs)));
    return {hit: Boolean(h && Date.now() - h.at < ttlMs), value: (h && Date.now() - h.at < ttlMs) ? h.val : null};
  }
  if (eff.op === "cache_set") {
    const ttlMs = Math.max(edgeEffectPolicy.cache.minTtlMs, Math.min(edgeEffectPolicy.cache.maxTtlMs, (Number(eff.ttlSec) || edgeEffectPolicy.cache.defaultTtlSec) * 1000));
    DATA_CACHE.set(eff.key, {at: Date.now(), ttlMs, val: eff.value});
    return {ok: true};
  }
  if (eff.op === "cache_del") { DATA_CACHE.delete(eff.key); return {ok: true}; }
  throw Error("Unknown host effect " + eff.op);
}`;

function intRange(expr,min,max){
 return {
   $all:[
     {$equal:[{$type:expr},'integer']},
     {$equal:[expr,{$integer:expr}]},
     {$atLeast:[expr,min]},
     {$atLeast:[max,expr]}
   ]
 };
}

function locateExecEffect(pieces){
 const matches=[];
 for(let i=0;i<pieces.length;i++){
   try{
     const tree=parse(pieces[i],{ecmaVersion:'latest',sourceType:'module',allowAwaitOutsideFunction:true,allowReturnOutsideFunction:true});
     for(const node of tree.body){
       if(node.type==='FunctionDeclaration'&&node.id?.name==='execEffect'){
         matches.push({pieceIndex:i,start:node.start,end:node.end});
       }
     }
   }catch{}
 }
 // Fallback substring scan if piece is a fragment that cannot parse standalone.
 if(matches.length===0){
   for(let i=0;i<pieces.length;i++){
     const marker='async function execEffect(';
     const start=pieces[i].indexOf(marker);
     if(start>=0){
       assert.equal(pieces[i].indexOf(marker,start+1),-1,'Multiple execEffect declarations in piece '+i);
       const open=pieces[i].indexOf('{',start);
       let depth=0,end=-1;
       for(let pos=open;pos<pieces[i].length;pos++){
         const ch=pieces[i][pos];
         if(ch==='{')depth++;
         else if(ch==='}'){
           depth--;
           if(depth===0){end=pos+1;break;}
         }
       }
       assert.ok(end>open,'Unclosed execEffect body in piece '+i);
       matches.push({pieceIndex:i,start,end});
     }
   }
 }
 assert.equal(matches.length,1,'Expected exactly one execEffect declaration in drivers.edgeHost');
 return matches[0];
}

export function installEdgeEffectPolicyRule(source,lib,host,policy=defaultPolicy){
 const rule=source.runtime.services['compiler.edgeHost'];
 assert.ok(rule,'Missing compiler.edgeHost service');
 const fn=lib.kernel.functions.find(f=>f.service==='compiler.edgeHost');
 assert.ok(fn,'Missing compiler.edgeHost kernel binding');
 const layout=()=>host.blake3Hex(Buffer.from(canonical(rule)));
 assert.deepEqual(fn.layouts,[layout()],'compiler.edgeHost layout mismatch');
 const input=$input=>({$input});
 source.runtime.edgeEffectPolicy=structuredClone(policy);
 const output=rule.output;
 // Inline all policy field reads so compiler.edgeHost stays within its 8-binding limit
 // when composed onto images like 378ec355 that already declare 8 bindings.
 const effectField={$get:[input('runtime'),'edgeEffectPolicy']};
 const timeoutExpr={$get:[effectField,'fetch','timeoutMs']};
 const retriesExpr={$get:[effectField,'fetch','retryAttempts']};
 const ttlExpr={$get:[effectField,'cache','defaultTtlSec']};
 const exact={
   ...structuredClone(policy),
   fetch:{
     ...structuredClone(policy.fetch),
     timeoutMs:timeoutExpr,
     retryAttempts:retriesExpr
   },
   cache:{
     ...structuredClone(policy.cache),
     defaultTtlSec:ttlExpr
   }
 };
 const policyCheck={
   $all:[
     intRange(timeoutExpr,1000,60000),
     intRange(retriesExpr,1,3),
     intRange(ttlExpr,1,3600),
     {$equal:[{$canonical:effectField},{$canonical:exact}]}
   ]
 };
 // Stay within compiler.edgeHost's 8-check limit when composing on combined builds.
 if(output.checks.length<8){
   output.checks.push({unless:policyCheck,error:'INVALID_EDGE_EFFECT_POLICY'});
 }else{
   const last=output.checks.at(-1);
   last.unless={$all:[last.unless,policyCheck]};
 }
 const tail=output.value.at(-1);
 assert.ok(tail&&Array.isArray(tail.$join),'Expected trailing $join in compiler.edgeHost output');
 assert.deepEqual(tail.$join.at(-1),{$at:[input('pieces'),3]},'Expected trailing pieces[3] in compiler.edgeHost');
 // Insert before releaseModel / edgeCalls so edgeProtocol ordering matches verifier/protocol.mjs.
 const releaseIdx=tail.$join.indexOf(';const releaseModel=');
 const callsIdx=tail.$join.indexOf(';const edgeCalls=');
 const insertAt=releaseIdx>=0?releaseIdx:callsIdx>=0?callsIdx:tail.$join.length-1;
 tail.$join.splice(insertAt,0,';const edgeEffectPolicy=',{$json:effectField});
 fn.layouts=[layout()];
}

export function installEdgeEffectPolicyDriver(lib){
 const pieces=lib.drivers.edgeHost;
 assert.ok(Array.isArray(pieces),'Missing drivers.edgeHost pieces');
 const {pieceIndex,start,end}=locateExecEffect(pieces);
 pieces[pieceIndex]=pieces[pieceIndex].slice(0,start)+modeledExecEffect+pieces[pieceIndex].slice(end);
}

export function installEdgeEffectPolicy(source,lib,host,policy=defaultPolicy){
 installEdgeEffectPolicyRule(source,lib,host,policy);
 installEdgeEffectPolicyDriver(lib);
}

export async function buildEdgeEffectPolicyBundle(baseBytes,{policy=defaultPolicy,portable=false,installProfile}={}){
 const base=JSON.parse(baseBytes);
 const host=await loadHost(base.assets[edgePath].bodyText);
 const decoded=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,libraryPath].map(p=>JSON.parse(base.assets[p].bodyText));

 const rebuild=async(parentBundle,nextSource,nextLib)=>{
   const compiler=await loadHost(parentBundle.assets[edgePath].bodyText);
   const inputs=await compiler.decodeKernelBundle(parentBundle,null,parentBundle.manifest.sha256,0,new Set(),'fixture');
   nextSource.library='blake3:'+compiler.blake3Hex(pack(nextLib));
   inputs.assets.set(sourcePath,{body:pack(nextSource)});
   inputs.assets.set(libraryPath,{body:pack(nextLib)});
   const run=await boot(compiler,inputs.wasmBytes,inputs.assets,portable);
   const reply=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   if(reply.isError)throw Object.assign(Error(reply.structuredContent?.code??'BUILD_FAILED'),{code:reply.structuredContent?.code});
   assert.equal(reply.structuredContent.releaseReady,false);
   return reply.structuredContent.bundle;
 };

 // Step 1: Install the rule so the compiler emits edgeEffectPolicy before the driver reads it.
 installEdgeEffectPolicyRule(source,lib,host,policy);
 const intermediate=await rebuild(base,source,lib);

 // Step 2: Install the callback-free execEffect driver and rebuild with the updated compiler.
 const nextHost=await loadHost(intermediate.assets[edgePath].bodyText);
 const [midSource,midLib]=[sourcePath,libraryPath].map(p=>JSON.parse(intermediate.assets[p].bodyText));
 installEdgeEffectPolicyDriver(midLib);
 if(installProfile)installProfile(midLib);
 const child=await rebuild(intermediate,midSource,midLib);
 const childBytes=pack(child);
 assert.ok(childBytes.length<8388608,'Child bundle exceeds release size limit');
 const emitted=child.assets[edgePath].bodyText;
 const match=emitted.match(/;const edgeEffectPolicy=(\{[\s\S]*?\})(?=;|\/|\n)/);
 assert.ok(match,'Emitted edge translator missing edgeEffectPolicy declaration');
 assert.deepEqual(JSON.parse(match[1]),policy,'Emitted edgeEffectPolicy differs from model');
 assert.ok(emitted.includes('edgeEffectPolicy.allowedOps.includes(eff.op)'),'Emitted execEffect not wired to policy');
 return {bundle:child,bytes:childBytes,sha256:sha(childBytes),kernelSha256:child.manifest.sha256,host:nextHost};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const flag=name=>{
   const i=process.argv.indexOf(name);
   return i>=0?process.argv[i+1]:undefined;
 };
 const inputPath=flag('--bundle')??'build/handoff-files-seed.json';
 const outputPath=flag('--out')??'build/edge-effect-policy.json';
 const portable=process.argv.includes('--portable');
 const result=await buildEdgeEffectPolicyBundle(readFileSync(inputPath),{portable});
 writeFileSync(outputPath,result.bytes);
 console.log(JSON.stringify({
   input:path.basename(inputPath),
   output:path.basename(outputPath),
   engine:portable?'portable':'native',
   sha256:result.sha256,
   bytes:result.bytes.length,
   kernelSha256:result.kernelSha256
 }));
}
