// Controlled 7.8.0 receiver comparison on an archive-sized subject (#38#issuecomment-7974380497).
// Disposable in-memory Rekor ledger and synthetic standards/capability witness only.
// No live submission, publisher pin change, policy change, or rollout authorization.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {fixtureDirectory,loadHost} from './runtime.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const b3=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const b64=x=>Buffer.from(x).toString('base64');
const decode=x=>Buffer.from(x,'base64').toString('utf8');
const scope='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#';
const kernelPath='/kernel/uor-kernel-bundle.json';
const width=38000;

if(process.argv.includes('--publisher-identity')){
 assert.ok(process.argv[2]==='--measured-runtime'&&
   ['--review','--delegated','--signing','--signing-browser','--publisher-switch'].every(flag=>process.argv.includes(flag)),
   'Publisher identity requires the delegated Chromium publisher switch');
}
const requireSafe=process.argv.includes('--require-safe');
if(requireSafe)assert.ok(process.argv.includes('--detached')&&process.argv.includes('--chain'),
  'Use --require-safe with the detached chain to observe activation');
const archive=readFileSync('work/bundle_v151.json');
assert.equal(sha(archive),'bac2b436fd54326036699b7882cf05045974307da0404356670b6fb0ad5b549e');
const blob=JSON.parse(archive);
const wasm=Buffer.from(blob.wasmBase64,'base64');
assert.equal(sha(wasm),blob.manifest.sha256);
assert.equal(blob.manifest.admissionKernelVersion,'7.8.0');
const promoted=JSON.parse(readFileSync('../../docs/evidence/promoted-151.json','utf8'));
const promotedAssetRows=promoted.stagedArtifacts.slice(0,32);
assert.equal(promotedAssetRows.length,32);
const draft=JSON.parse(readFileSync('build/prism-1.52.0-scm-review.json','utf8')).draft;
const proposalIpns=JSON.parse(readFileSync('work/live_mcp-snapshot.json','utf8')).proposalIpns;
const shimText=readFileSync('work/live_artifacts__edge-translator-shim.js','utf8');
const host=await loadHost(shimText);
const decoded=await host.decodeKernelBundle(blob,null,sha(wasm),0,new Set(),'archive-780');
const compiled=await host.compileKernel(decoded.wasmBytes);

function makeLedgerHarness(target=archive,{split=false,delegated=false}={}){
  const targetWasm=Buffer.from(JSON.parse(target).wasmBase64,"base64");
  const rekorDb=new Map();
  const rekorIndex=new Map();
  const posts=[];
  const trace=[];
  let recordTrace=false;
  let logSeq=100;
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const publicKeyRaw=publicKey.export({format:'jwk'}).x;
  assert.ok(!delegated||split);
  const subject=delegated?'uor://fixture-780-approver/agents/release':'uor://fixture-780-control';
  const certificate={subject,publicKey:{raw:publicKeyRaw},issuer:'uor://uor.foundation',role:'maintainer',
    revoked:false,attestedClaims:[{role:'maintainer',issuer:'uor://uor'}]};
  const approver=generateKeyPairSync('ed25519');
  const approverRaw=approver.publicKey.export({format:'jwk'}).x;
  const second={...certificate,subject:'uor://fixture-780-approver',publicKey:{raw:approverRaw}};
  if(split){
    certificate.role='operator';
    certificate.attestedClaims=[{role:'operator',issuer:'uor://uor'}];
  }
  const servingKey=split?approverRaw:publicKeyRaw;
  const directory=delegated?fixtureDirectory(second):fixtureDirectory(certificate,...((split||process.argv.includes('--guard')||requireSafe)?[second]:[]));
  const issuedCertificates=directory.issuedCertificates;
  const assets=new Map(decoded.assets);
  for(const [assetPath,meta] of Object.entries(blob.chunkManifest??{})){
    if(assets.has(assetPath))continue;
    const liveFile='work/live_'+assetPath.replace(/^\//,'').replace(/\//g,'__');
    try{
      const bytes=readFileSync(liveFile);
      assets.set(assetPath,{contentType:meta.contentType??'application/json',body:new Uint8Array(bytes)});
    }catch{}
  }
  assets.set('/proposals.json',{contentType:'application/json',body:new TextEncoder().encode(JSON.stringify({issuedCertificates}))});
  const kernel={publisherDirectory:directory,compiled,assets,chunkManifest:new Map(),trustedKeys:new Set()};

  const prevFetch=globalThis.fetch;
  globalThis.fetch=async(url,init={})=>{
    const u=new URL(String(url));
    const method=(init.method??'GET').toUpperCase();
    if(u.href==='https://delegated-ipfs.dev/routing/v1/ipns/'+proposalIpns){
      return new Response(null,{status:404});
    }
    if(u.href==='https://ipfs.filebase.io/ipns/'+proposalIpns+'/proposals.json'){
      return new Response(JSON.stringify({issuedCertificates}),{status:200,headers:{'content-type':'application/json'}});
    }
    if(u.origin!=='https://rekor.sigstore.dev'){
      throw Error('Unexpected outbound fetch: '+u.origin+u.pathname);
    }
    if(u.pathname==='/api/v1/log/entries'&&method==='POST'){
      const bodyObj=JSON.parse(init.body||'{}');
      posts.push(bodyObj);
      const plText=decode(bodyObj.spec.content.envelope.payload);
      const stmtStr=decode(plText);
      const stmt=JSON.parse(stmtStr);
      const uuid='3f28651b144fe93c'+sha(stmtStr);
      const logIndex=++logSeq;
      const entry={[uuid]:{
        body:b64(JSON.stringify(bodyObj)),
        logIndex,
        integratedTime:Math.floor(Date.now()/1000),
        logID:sha('disposable-780-rekor'),
        attestation:{data:b64(stmtStr)},
      }};
      rekorDb.set(uuid,entry[uuid]);
      for(const s of stmt.subject??[]){
        const dg=s?.digest?.sha256;
        if(!dg)continue;
        const h='sha256:'+dg;
        if(!rekorIndex.has(h))rekorIndex.set(h,[]);
        if(!rekorIndex.get(h).includes(uuid))rekorIndex.get(h).push(uuid);
      }
      if(recordTrace)trace.push({method,path:u.pathname,status:201,uuid});
      return new Response(JSON.stringify(entry),{status:201,headers:{'content-type':'application/json'}});
    }
    if(u.pathname==='/api/v1/log/entries/retrieve'&&method==='POST'){
      const ids=JSON.parse(init.body||'{}').entryUUIDs??[];
      const rows=ids.filter(id=>rekorDb.has(id)).map(id=>({[id]:rekorDb.get(id)}));
      if(recordTrace)trace.push({method,path:u.pathname,status:200,ids,returned:rows.length});
      return new Response(JSON.stringify(rows),{status:200,headers:{'content-type':'application/json'}});
    }
    if(u.pathname.startsWith('/api/v1/log/entries/')&&method==='GET'){
      const id=u.pathname.slice('/api/v1/log/entries/'.length);
      const found=rekorDb.get(id);
      const status=found?200:404;
      if(recordTrace)trace.push({method,path:'/api/v1/log/entries/<uuid>',status,ids:[id],returned:found?1:0});
      return new Response(JSON.stringify(found?{[id]:found}:{error:'not found'}),{status,headers:{'content-type':'application/json'}});
    }
    if(u.pathname==='/api/v1/index/retrieve'&&method==='POST'){
      const hash=JSON.parse(init.body||'{}').hash;
      const list=rekorIndex.get(hash)??[];
      if(recordTrace)trace.push({method,path:u.pathname,status:200,hash,returned:list.length});
      return new Response(JSON.stringify(list),{status:200,headers:{'content-type':'application/json'}});
    }
    throw Error('Unhandled Rekor path: '+method+' '+u.pathname);
  };

  let rpcId=0;
  const call=async(name,args={},asReviewer=false)=>{
    const reviewing=asReviewer||args?.variables?.d?.publicKeyRaw===approverRaw;
    const claim='uor1.'+Buffer.from(JSON.stringify({sub:reviewing?second.subject:subject,publicKeyRaw:reviewing?approverRaw:publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
    const authorization='Bearer '+claim+'.'+sign(null,Buffer.from(claim),reviewing?approver.privateKey:privateKey).toString('base64url');
    const req=new Request('https://prism.uor.foundation/mcp',{
      method:'POST',
      headers:{'content-type':'application/json',authorization},
      body:JSON.stringify({jsonrpc:'2.0',id:++rpcId,method:'tools/call',params:{name,arguments:args}}),
    });
    const res=await host.runKernelRequest(kernel,null,req,new URL(req.url));
    const json=await res.json();
    return {httpStatus:res.status,rpcError:json.error??null,sc:json.result?.structuredContent??null,isError:Boolean(json.result?.isError)};
  };
  const gql=async(query,variables={},asReviewer=false)=>{
    const r=await call('execute_graphql',{query,variables},asReviewer);
    return {httpStatus:r.httpStatus,rpcError:r.rpcError,data:r.sc?.data??null,errors:r.sc?.errors??null,isError:r.isError};
  };
  const signed=(payloadBase64,reviewing=false)=>{
    const payload=Buffer.from(payloadBase64,'base64');
    const payloadType='application/vnd.in-toto+json';
    const pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+payload.length+' '),payload]);
    return {payloadType,payloadBase64,publicKeyRaw:reviewing?approverRaw:publicKeyRaw,signatureBase64:sign(null,pae,reviewing?approver.privateKey:privateKey).toString('base64')};
  };
  const queue=async()=>{
    const q=await gql('query { workspace { version revision } releaseProposals { candidateUuid targetVersion status logIndex } }');
    assert.ok(q.data,JSON.stringify(q).slice(0,200));
    return q.data;
  };
  const stageChunk=async({path,contentType,bytes,chunkIndex,chunkCount})=>{
    const enc=await call('prism_encode_uorc_stage',{
      path,contentType,chunkIndex,chunkCount,contentBase64:bytes.toString('base64'),maxChunkBytes:width,
    });
    assert.ok(!enc.isError&&enc.sc?.chunks?.length===1,'Encode failed for '+path+'#'+chunkIndex+': '+JSON.stringify(enc).slice(0,200));
    const part=enc.sc.chunks[0];
    const staged=await gql('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',{d:signed(part.payloadBase64)});
    const uuid=staged.data?.stageReleaseArtifact?.artifactUuid;
    assert.ok(uuid,'Stage failed for '+path+'#'+chunkIndex+': '+JSON.stringify(staged).slice(0,200));
    return {
      kind:'chunk',
      artifactUuid:uuid,
      label:path+'#'+chunkIndex,
      path,
      chunkIndex,
      chunkCount,
      blake3:part.blake3,
      tagSha256:part.tagSha256,
      emissionReceipt:part.emissionReceipt,
      admissionSealSha256:part.admissionSealSha256,
    };
  };

  async function stageArchiveSubject(){
    const assetRows=[];
    for(const ref of promotedAssetRows){
      const file='work/live_'+ref.path.replace(/^\//,'').replace(/\//g,'__');
      const full=readFileSync(file);
      const slice=full.subarray(ref.chunkIndex*width,(ref.chunkIndex+1)*width);
      assert.equal(b3(slice),ref.blake3,'Asset digest mismatch for '+ref.path+'#'+ref.chunkIndex);
      const row=await stageChunk({
        path:ref.path,
        contentType:ref.emissionReceipt.mediaType,
        bytes:slice,
        chunkIndex:ref.chunkIndex,
        chunkCount:ref.chunkCount,
      });
      assert.equal(row.blake3,ref.blake3);
      assert.equal(row.tagSha256,ref.tagSha256);
      assetRows.push(row);
    }
    return stageKernel(assetRows);
  }

  async function stageKernel(assetRows,batches=0,assembled=batches>0||process.argv.includes('--chain')){
    const kernelCount=Math.ceil(target.length/width);
    if(target===archive)assert.equal(kernelCount,20);
    const kernelRows=[];
    for(let i=0;i<kernelCount;i++){
      const slice=target.subarray(i*width,(i+1)*width);
      kernelRows.push(await stageChunk({
        path:kernelPath,
        contentType:'application/json',
        bytes:slice,
        chunkIndex:i,
        chunkCount:kernelCount,
      }));
    }
    const kc=kernelRows.map(r=>({blake3:r.blake3,tagSha256:r.tagSha256}));
    const rt=kc.map(x=>x.tagSha256);
    const bt=sha(scope+'uor-edge-kernel-blob-v1:'+sha(targetWasm));
    const headPrep=await gql(
      'mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt)}',
      {ks:sha(targetWasm),kb:b3(targetWasm),kbb:b3(target),b:targetWasm.length,kc,rt,bt},
    );
    assert.ok(headPrep.data?.prepareKernelHead,'prepareKernelHead failed: '+JSON.stringify(headPrep).slice(0,220));
    let hp=headPrep.data.prepareKernelHead;
    if(assembled){
      const {manifest}=JSON.parse(target);
      const request={action:'assemble_kernel_bundle',version:'1.52.0',targetVersion:'1.52.0',
        kernelSha256:sha(targetWasm),kernelBlake3:b3(targetWasm),kernelBundleBlake3:b3(target),
        bytes:targetWasm.length,kernelBytes:targetWasm.length,kernelChunks:kc,
        requiredChunkTags:rt,blobTagSha256:bt,modelKappa:manifest.modelKappa||b3(targetWasm),
        compressionModelKappa:manifest.compressionModelKappa||b3(targetWasm)};
      const assembly=await call('prism_compile',request);
      assert.equal(assembly.sc?.assembled,true);
      hp=assembly.sc.kernelHead;
      assert.equal(JSON.parse(decode(hp.payloadBase64)).predicate.version,request.version);
    }
    const headStaged=await gql('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',{d:signed(hp.payloadBase64)});
    const headUuid=headStaged.data?.stageReleaseArtifact?.artifactUuid;
    assert.ok(headUuid,'Stage head failed: '+JSON.stringify(headStaged).slice(0,220));
    const headRow={
      kind:'kernel-head',
      artifactUuid:headUuid,
      label:'kernel-head.json',
      path:'kernel-head.json',
      sha256:sha(targetWasm),
      blake3:b3(targetWasm),
      kernelBundleBlake3:b3(target),
      tagSha256:hp.tagSha256??sha(scope+'uor-edge-kernel-head-v1'),
      emissionReceipt:hp.emissionReceipt,
      admissionSealSha256:hp.admissionSealSha256,
    };
    assert.equal(posts.length,assetRows.length+kernelCount+1+batches+Number(delegated));
    const before=await queue();
    assert.equal(before.releaseProposals.length,batches);
    return {assetRows,kernelRows,headRow,before};
  }

  async function buildOperations(){
    const witnessRes=await call('prism_verify_testnet',{operations:draft.operations});
    assert.ok(!witnessRes.isError&&witnessRes.sc?.allPassed===true,'Testnet witness failed: '+JSON.stringify(witnessRes).slice(0,220));
    const witness=witnessRes.sc;
    const fields=['allPassed','userAdmissible','userContradictions','plantedDefectsCaught','plantedDefectsTotal',
      'ruleTableRankCount','closureGates','specVersion','admissionKernelVersion','observerPatternActive'];
    const signal={
      op:'record_otel_signal',
      prism:'otel',
      payload:{
        prism:'testnet',
        severity:'INFO',
        ...Object.fromEntries(fields.map(k=>[k,witness[k]])),
        kernelSha256:sha(targetWasm),
        kernelBundleBlake3:b3(target),
        // Synthetic standards/capability values (matching tests/parent-proposal.mjs)
        // so those gates do not mask artifact-closure receiver behavior.
        standardsVerified:true,
        standardsVerifiedCount:36,
        standardsFailed:0,
        capabilityBijectionVerified:true,
        antiMockVerified:true,
      },
    };
    return {operations:[...draft.operations,signal],witnessSummary:{allPassed:witness.allPassed,plantedDefectsCaught:witness.plantedDefectsCaught,admissionKernelVersion:witness.admissionKernelVersion}};
  }

  async function prepareProposal(variables){
    const prepared=await gql(
      'query($targetVersion:String,$expectedRevision:String,$summary:String,$operations:JSON!,$stagedArtifacts:JSON){prepareGraphDeltaStatement(targetVersion:$targetVersion,expectedRevision:$expectedRevision,summary:$summary,operations:$operations,stagedArtifacts:$stagedArtifacts)}',
      variables,
    );
    const prep=prepared.data?.prepareGraphDeltaStatement;
    assert.ok(prep,'prepareGraphDeltaStatement failed: '+JSON.stringify(prepared).slice(0,240));
    return prep;
  }

  async function submitPermutation(label,operations,before,artifacts,targetVersion='1.52.0',summary=draft.summary){
    const prep=await prepareProposal({targetVersion,expectedRevision:before.workspace.revision,summary,operations,stagedArtifacts:artifacts});
    const envelope=signed(prep.payloadBase64);
    const payloadText=decode(envelope.payloadBase64);
    const payloadBytes=Buffer.byteLength(payloadText,'utf8');
    const envelopeBytes=Buffer.byteLength(JSON.stringify(envelope),'utf8');
    const postsBefore=posts.length;
    trace.length=0;
    recordTrace=true;
    let reply;
    try{
      reply=await gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:envelope});
    }finally{
      recordTrace=false;
    }
    const after=await queue();
    const admitted=reply.data?.submitGraphDelta??null;
    const errorMessage=reply.rpcError?.message??reply.errors?.[0]?.message??null;
    const errorCode=reply.rpcError?.code??/^ADMISSION_REJECTED \[([A-Z0-9_]+)\]/.exec(errorMessage??'')?.[1]??null;
    const phases=[];
    for(const t of trace){
      const key=t.method+' '+t.path;
      const last=phases.at(-1);
      if(last&&last.op===key&&last.status===t.status){
        last.calls++;
        last.ids+=t.ids?.length??1;
      }else{
        phases.push({op:key,calls:1,ids:t.ids?.length??1,status:t.status});
      }
    }
    const readSummary={
      totalCalls:trace.length,
      postRetrieveBatches:trace.filter(t=>t.path==='/api/v1/log/entries/retrieve').length,
      postRetrieveIds:trace.filter(t=>t.path==='/api/v1/log/entries/retrieve').reduce((n,t)=>n+(t.ids?.length??0),0),
      getEntryCalls:trace.filter(t=>t.path==='/api/v1/log/entries/<uuid>').length,
      indexRetrieveCalls:trace.filter(t=>t.path==='/api/v1/index/retrieve').length,
      phases,
    };
    const result={
      label,
      rows:artifacts.length,
      headPosition:artifacts.findIndex(r=>r.kind==='kernel-head'),
      payloadBytes,
      envelopeBytes,
      httpStatus:reply.httpStatus,
      accepted:Boolean(admitted),
      admittedStatus:admitted?.status??null,
      hasCandidateUuid:Boolean(admitted?.candidateUuid),
      errorCode,
      errorMessage,
      postsDelta:posts.length-postsBefore,
      workspaceRevisionUnchanged:after.workspace.revision===before.workspace.revision,
      releaseProposalsCount:after.releaseProposals.length,
      releaseProposalStatuses:after.releaseProposals.map(p=>p.status),
      readSummary,
    };
    if(admitted?.candidateUuid){
      const idOnly=await call('prism_verify_countersign_closure',{candidateUuid:admitted.candidateUuid});
      const explicit=await call('prism_verify_countersign_closure',{
        candidateUuid:admitted.candidateUuid,
        stagedArtifacts:artifacts.map(({artifactUuid,blake3,kind,path,tagSha256})=>({artifactUuid,blake3,kind,path,tagSha256})),
      });
      result.closure={
        idOnly:idOnly.sc?{verified:idOnly.sc.verified,totalArtifacts:idOnly.sc.totalArtifacts,allClosed:idOnly.sc.allClosed}:null,
        explicit:explicit.sc?{verified:explicit.sc.verified,totalArtifacts:explicit.sc.totalArtifacts,allClosed:explicit.sc.allClosed}:null,
      };
    }
    return result;
  }

  return {
    prepareProposal,stageArchiveSubject,stageKernel,stageChunk,rekorDb,publicKeyRaw,call,gql,queue,signed,directory,summary:draft.summary,
    maintainerJwk:()=>approver.privateKey.export({format:'jwk'}),
    fetch:req=>host.runKernelRequest(kernel,null,req,new URL(req.url)),
    servingKey,reviewGql:(query,variables)=>gql(query,variables,split),
    async serving(step,authKey=servingKey){
      const fresh=await loadHost(shimText+'\nexport {resolveEdgeKernel,resolveChunkedAsset};\n// cold '+step);
      const live=await fresh.resolveEdgeKernel(scope.slice(0,-1),()=>{throw Error('No remote IPFS')},{authKeys:[authKey]});
      const resolved=live?new Map(live.assets):new Map(assets);
      if(live)for(const [path,spec] of live.chunkManifest){
        const result=await fresh.resolveChunkedAsset(spec,live.trustedKeys);
        assert.ok(result,path);
        resolved.set(path,result);
      }
      return {kernelSha256:live?.manifest.sha256??sha(wasm),source:live?'resolved':'archive',
        assets:Object.fromEntries([...resolved].map(([path,a])=>[path,sha(a.body)]))};
    },
    // Resolver positive control only. A staged head is intentionally invisible.
    fixtureActiveRecord(row){
      const entry=rekorDb.get(row.artifactUuid);
      const stmt=JSON.parse(decode(entry.attestation.data));
      const kind=row.kind==='kernel-head'?'edge-kernel-head':'uorc-chunk';
      assert.equal(stmt.predicateType,'https://uor.foundation/predicates/staged-'+kind+'/v1');
      stmt.predicateType='https://uor.foundation/predicates/'+kind+'/v1';
      const payload=JSON.stringify(stmt);
      const id='3f28651b144fe93c'+sha(payload);
      const body=JSON.parse(decode(entry.body));
      const envelope=body.spec.content.envelope;
      envelope.payload=b64(b64(payload));
      envelope.signatures[0].sig=b64(signed(b64(payload)).signatureBase64);
      rekorDb.set(id,{...entry,body:b64(JSON.stringify(body)),attestation:{data:b64(payload)},logIndex:++logSeq});
      rekorIndex.get('sha256:'+row.tagSha256).push(id);
    },
    buildOperations,
    submitPermutation,
    stageCompactIndex:async(rows)=>{
      const payload=Buffer.from(canonical({type:'prism.staged.inventory.v1',rows:rows.map(r=>({artifactUuid:r.artifactUuid,path:r.path,kind:r.kind,blake3:r.blake3,tagSha256:r.tagSha256,chunkIndex:r.chunkIndex??0,chunkCount:r.chunkCount??1}))}),'utf8');
      assert.ok(payload.length<=width,'Compact index exceeds chunk width: '+payload.length);
      return stageChunk({path:'/artifacts/staged-inventory.json',contentType:'application/json',bytes:payload,chunkIndex:0,chunkCount:1});
    },
    close(){globalThis.fetch=prevFetch;},
  };
}

if(process.argv[2]==='--payload-limit'){
  const {checkPreparation}=await import('../verifier/detached-preparation.mjs');
  const h=makeLedgerHarness();
  try{
    const {before,headRow,assetRows,kernelRows}=await h.stageArchiveSubject();
    const {operations}=await h.buildOperations();
    const stagedArtifacts=[headRow,...assetRows,...kernelRows];
    const request={expectedRevision:before.workspace.revision,targetVersion:'1.52.0',summary:h.summary,operations,stagedArtifacts};
    const base=checkPreparation(request,await h.prepareProposal(request));
    // Refusals first so the successful submission sees the same untouched queue.
    for(const size of [87041,87040,87039]){
      const summary=h.summary+'x'.repeat(size-base.payloadBytes);
      const variables={...request,summary};
      const reply=await h.prepareProposal(variables);
      if(size===87039)assert.equal(checkPreparation(variables,reply).payloadBytes,size);
      else assert.throws(()=>checkPreparation(variables,reply),/1.51.0 payload limit/);
      const result=await h.submitPermutation('payload limit',operations,before,stagedArtifacts,request.targetVersion,summary);
      assert.equal(result.payloadBytes,size);
      assert.equal(result.accepted,size===87039);
      assert.equal(result.postsDelta,size===87039?1:0);
      if(!result.accepted)assert.match(result.errorMessage,/Payload >= 85 KB/);
      console.log(size,result.accepted?'accepted':'refused');
    }
  }finally{h.close();}
}else if(process.argv[2]==='--measured-runtime'){
  const {measuredHandoff}=await import(process.argv.includes('--review')?'./detached-review.mjs':'./measured-handoff.mjs');
  await measuredHandoff(makeLedgerHarness,await loadHost(shimText+'\nexport {uorcEdgeDecode,verifyRekorEnvelope};'));
}else if(process.argv.includes('--detached')){
  const {compareDetached}=await import('./detached-control.mjs');
  await compareDetached(makeLedgerHarness,await loadHost(shimText+'\nexport {resolveChunkedAsset,uorcEdgeDecode,resolveEdgeKernel,verifyRekorEnvelope};'));
}else{
// Run Permutation 1 FIRST (historical order: head LAST) on a fresh disposable ledger.
const permutations=[];
let witnessSummary=null;
const h1=makeLedgerHarness();
try{
  const s1=await h1.stageArchiveSubject();
  const op1=await h1.buildOperations();
  witnessSummary=op1.witnessSummary;
  const headLast=[...s1.assetRows,...s1.kernelRows,s1.headRow];
  const r1=await h1.submitPermutation('full-historical-head-last',op1.operations,s1.before,headLast);
  permutations.push(r1);
}finally{h1.close();}

// Strict branching rule: only run permutations 2 & 3 if permutation 1 succeeded.
if(permutations[0].accepted){
  const h2=makeLedgerHarness();
  try{
    const s2=await h2.stageArchiveSubject();
    const op2=await h2.buildOperations();
    const headFirst=[s2.headRow,...s2.assetRows,...s2.kernelRows];
    permutations.push(await h2.submitPermutation('full-head-first',op2.operations,s2.before,headFirst));
  }finally{h2.close();}

  const h3=makeLedgerHarness();
  try{
    const s3=await h3.stageArchiveSubject();
    const op3=await h3.buildOperations();
    const firstAssets=[...new Set(s3.assetRows.map(r=>r.path))].map(p=>s3.assetRows.find(r=>r.path===p));
    const idxRow=await h3.stageCompactIndex([...s3.assetRows,...s3.kernelRows,s3.headRow]);
    const compact=[s3.headRow,idxRow,...firstAssets,s3.kernelRows[0]];
    permutations.push(await h3.submitPermutation('compact-references-head-first',op3.operations,s3.before,compact));
  }finally{h3.close();}
}

const report={
  scope:'Controlled 7.8.0 receiver comparison on archive-sized test subject (disposable ledger, synthetic standards/capability witness). No live submission or rollout authorization.',
  archiveSha256:sha(archive),
  archiveBytes:archive.length,
  issuerKernelVersion:'7.8.0',
  receiverKernelVersion:'7.8.0',
  stagedCount:53,
  witnessSummary,
  stoppedAfterFirstFailure:!permutations[0].accepted,
  permutations,
};
assert.equal(report.stoppedAfterFirstFailure,false);
assert.equal(permutations.length,3);
for(const [idx,expectedHeadPos] of [[0,52],[1,0]]){
  const p=permutations[idx];
  assert.equal(p.rows,53);
  assert.equal(p.headPosition,expectedHeadPos);
  assert.equal(p.httpStatus,200);
  assert.equal(p.accepted,true);
  assert.equal(p.admittedStatus,'ready_to_sign');
  assert.equal(p.hasCandidateUuid,true);
  assert.equal(p.postsDelta,1);
  assert.equal(p.workspaceRevisionUnchanged,true);
  assert.equal(p.releaseProposalsCount,1);
  assert.deepEqual(p.releaseProposalStatuses,['ready_to_sign']);
  assert.equal(p.readSummary.postRetrieveBatches,13);
  assert.equal(p.readSummary.postRetrieveIds,73);
  assert.equal(p.readSummary.getEntryCalls,1);
  assert.equal(p.readSummary.indexRetrieveCalls,21);
  assert.deepEqual(p.closure?.idOnly,{verified:true,totalArtifacts:0,allClosed:false});
  assert.deepEqual(p.closure?.explicit,{verified:true,totalArtifacts:53,allClosed:true});
}
const compactResult=permutations[2];
assert.equal(compactResult.label,'compact-references-head-first');
assert.equal(compactResult.rows,26);
assert.equal(compactResult.headPosition,0);
assert.equal(compactResult.httpStatus,400);
assert.equal(compactResult.accepted,false);
assert.equal(compactResult.errorCode,-32002);
assert.equal(compactResult.errorMessage,'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE');
assert.equal(compactResult.postsDelta,0);
assert.equal(compactResult.workspaceRevisionUnchanged,true);
assert.equal(compactResult.releaseProposalsCount,0);
assert.equal(compactResult.readSummary.postRetrieveBatches,8);
assert.equal(compactResult.readSummary.postRetrieveIds,46);
assert.equal(compactResult.readSummary.getEntryCalls,1);
assert.equal(compactResult.readSummary.indexRetrieveCalls,21);

const reportText=JSON.stringify(report,null,2)+'\n';
assert.ok(!/Bearer |privateKey|"d":|signatureBase64|payloadBase64/.test(reportText),'Secret marker in report');
console.log(reportText.trim());
if(process.argv.includes('--write')){
  writeFileSync('../../docs/evidence/parent-receiver-control.json',reportText);
}

// Keep the complete archive staged in a fresh ledger for every variation.
// Only the inline references change. These are diagnostics, never a
// substitute for independent review of the entire release inventory.
if(process.argv.includes('--isolate')){
 const results=[];
 for(const [test,count,accepted] of [
   ['extra-index',54,true],['omit-asset',52,true],['omit-kernel',52,false],
   ['swap-kernel',53,true],['first-asset-parts',44,true],['first-kernel-part',34,false]
 ]){
   const harness=makeLedgerHarness();
   try{
     const subject=await harness.stageArchiveSubject();
     const {operations}=await harness.buildOperations();
     const {headRow,assetRows,kernelRows,before}=subject;
     const inline=[headRow,...assetRows,...kernelRows];
     switch(test){
       case 'extra-index':inline.splice(1,0,await harness.stageCompactIndex([...assetRows,...kernelRows,headRow]));break;
       case 'omit-asset':inline.splice(2,1);break;
       case 'omit-kernel':inline.splice(2+assetRows.length,1);break;
       case 'swap-kernel':inline.splice(1+assetRows.length,2,kernelRows[1],kernelRows[0]);break;
       case 'first-asset-parts':inline.splice(1,assetRows.length,...assetRows.filter(r=>r.chunkIndex===0));break;
       case 'first-kernel-part':inline.splice(2+assetRows.length);break;
     }
     const outcome=await harness.submitPermutation(test,operations,before,inline);
     const {readSummary,...decision}=outcome;
     const result={...decision,reads:readSummary.postRetrieveIds,indexReads:readSummary.indexRetrieveCalls,headGets:readSummary.getEntryCalls};
     results.push(result);
     console.log(test,JSON.stringify(result));
     assert.equal(result.workspaceRevisionUnchanged,true);
     assert.equal(result.rows,count);
     assert.equal(result.headPosition,0);
     assert.ok(result.payloadBytes<87040);
     assert.equal(result.headGets,1);
     assert.equal(result.indexReads,21);
     assert.equal(result.reads,count+20);
     assert.equal(result.accepted,accepted);
     assert.equal(result.postsDelta,Number(accepted));
     assert.equal(result.releaseProposalsCount,Number(accepted));
     if(accepted){
       assert.equal(result.httpStatus,200);
       assert.equal(result.admittedStatus,'ready_to_sign');
       assert.deepEqual(result.closure.idOnly,{verified:true,totalArtifacts:0,allClosed:false});
       assert.deepEqual(result.closure.explicit,{verified:true,totalArtifacts:count,allClosed:true});
     }else{
       assert.equal(result.httpStatus,400);
       assert.equal(result.errorMessage,'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE');
       assert.equal(result.hasCandidateUuid,false);
     }
   }finally{harness.close()}
 }
 const control={scope:report.scope,archiveSha256:report.archiveSha256,stagedBase:53,results};
 const text=JSON.stringify(control,null,2)+'\n';
 assert.ok(!/Bearer |privateKey|"d":|signatureBase64|payloadBase64/.test(text));
 if(process.argv.includes('--write'))writeFileSync('../../docs/evidence/parent-inline-controls.json',text);
}
}
