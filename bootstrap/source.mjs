// Import source material exactly once. Rebuilds after bootstrap only need the resident source.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const read = f => fs.readFileSync(f,'utf8');
const json = f => JSON.parse(read(f));
const bundle=json('work/bundle_v151.json');
const graph=json('src/graph.json');
const kernel=json('build/module.json');
const ui=json('work/new_console-ui-model.json');
delete ui.modelKappa;
ui.elementBindings['comp-run-btn'].mcp='prism_compile';
// The enrollment fallback was the account handle. Keep a missing display name empty.
// This symbolic edit only applies to the pinned 7.9.0 seed and is checked before import.
const fallback=['i32.const 1093625','i32.const 11','call 15','local.get 8','local.get 3','local.get 8','call 1','i32.const 0','i32.gt_s','select','call 10'].join('\n');
const enrollment=kernel.functions.filter(f=>f.body.includes(fallback));
assert.equal(enrollment.length,1);
assert.equal(kernel.imports[15][0],'mem_to_str');
assert.equal(kernel.imports[10][0],'json_set');
assert.equal(kernel.data[1][1].slice(1093625-kernel.data[1][0],1093636-kernel.data[1][0]),'displayName');
enrollment[0].body=enrollment[0].body.replace(fallback,fallback.replace('local.get 3','i32.const 1\ni32.const 0\ncall 15'));
// MODE 61 has two layouts. Ed25519 requests contain [signature, index].
// Provider and handle lookups (contexts 6,7) contain [index] after OIDC verification.
// Keep the existing verification path for all other contexts, including context 5.
const step=kernel.functions[446-kernel.imports.length];
// The ledger's JSON number is already represented by a handle. Converting it
// to a signed i32 and back corrupted indices above 2^31 on write receipts.
// Keep the original handle across the draft, account and namespace branches.
{
 const [base,table]=kernel.data[1];
 assert.equal(table.slice(1052986-base,1052986-base+8),'logIndex');
 assert.equal(table.slice(1048665-base,1048665-base+13),'rekorLogIndex');
 const load='i32.const 1052986\ni32.const 8\ncall 273\ncall 12\nlocal.set 7\nend\nlocal.get 3\ni32.eqz';
 const output='i32.const 1048665\ni32.const 13\ncall 15\nlocal.get 7\ncall 28\ncall 10';
 assert.equal(step.body.split(load).length,4);
 assert.equal(step.body.split(output).length,5);
 step.body=step.body.replaceAll(load,load.replace('call 12\n','')).replaceAll(output,output.replace('call 28\n',''));
}
const layout=['i32.load offset=1462228','local.tee 3','i32.const 5','i32.ne','br_if 0',
 'i32.const 0','i32.load offset=1462248','i32.const -3','i32.add','i32.const 1','i32.gt_u','br_if 1'].join('\n');
assert.equal(step.body.split(layout).length,2);
step.body=step.body.replace(layout,layout.slice(0,-7)+[
 'i32.const 0','i32.load offset=1462248','i32.const -6','i32.add','i32.const 1','i32.gt_u','i32.and','br_if 1'
].join('\n'));
// Replace the seed export with an instruction generated from the transport model.
const ix=kernel.exports.find(e=>e[0]==='workspace_part_bytes')[2]-kernel.imports.length;
assert.equal(kernel.functions[ix].type,3);
assert.equal(kernel.functions[ix].body,'i32.const 24000');
kernel.functions[ix]={type:3,locals:[],derive:'transport.partBytes'};
// The value-length ABI covers arrays and strings. Count object keys explicitly.
assert.equal(kernel.imports[23][0],'json_keys');
const gate=kernel.functions[191];
const payload='local.get 11\ncall 1\nbr_if 1\nend\nlocal.get 4\ni32.const 1048784\ni32.const 39\ni32.const 1109168';
assert.equal(gate.body.split(payload).length,2);
gate.body=gate.body.replace(payload,payload.replace('call 1','call 23\ncall 1'));
const substantive=kernel.functions[293];
assert.ok(substantive.body.includes('br_table 3 2 2 1 0 0 2'));
substantive.body=substantive.body.replace('br_table 3 2 2 1 0 0 2','br_table 3 2 2 1 1 0 2').replace('call 1\n','call 23\ncall 1\n');
const source={type:'prism.workspace.source.v1',title:'Prism Console',version:'1.52.0',
 parentRevision:'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f',
 graph, kernel, models:{}, targets:[]};
const oldUI=json('work/new_console-ui-model.json').modelKappa;
const oldSha=json('work/new_edge-kernel-manifest.json').sha256;
const controls=new Set();
function markup(tag){
  const id=tag.match(/\bid="([^"]+)"/)[1];
  assert.ok(!controls.has(id));controls.add(id);
  const attrs=Array.from(tag.matchAll(/ data-uor-(\w+)="([^"]*)"/g));
  assert.equal(attrs.length,7);
  const inherited=Object.fromEntries(attrs.map(([,k,v])=>[k,v.replaceAll('&gt;','>').replaceAll('&amp;','&')]));
  ui.elementBindings[id]={...inherited,...ui.elementBindings[id]};
  return tag.replace(/(?: data-uor-\w+="[^"]*"){7}/,'@@control:'+id+'@@');
}
function manager(src) {
 // Mutation descriptors and release preparation method names share this list.
 const select="const vocab = state.lastSchema?.operationVocabulary || Object.keys(OP_TEMPLATES).map(op => ({op, required: ['payload']}));";
 assert.equal(src.split(select).length,2);
 src=src.replace(select,`const vocab=(state.lastSchema?.operationVocabulary||[]).filter(row=>typeof row?.op==='string'&&row.op.length>0);
  if(!vocab.length)throw Error('No graph operations available.');`);
 const replaceSection=(a,b,content)=>{
  const start=src.indexOf(a),end=src.indexOf(b,start);
  assert.ok(start>=0 && end>start);
  src=src.slice(0,start)+content+'\n'+src.slice(end);
 };
 replaceSection('function getEligibleProposals(list) {','async function deriveDraftKey()',read('src/queue.js'));
 replaceSection("    const fVal = el('scm-validity-filter')", "      const card = document.createElement('article');",`
    const rows=visibleProposals();
    renderedProposals=rows;
    listEl.replaceChildren(...rows.map(p => {`);
 src=src.replace("sBtn.addEventListener('click', () => signAndPromoteProposal(p.candidateUuid).catch(() => {}));",
   "sBtn.disabled=!actionableProposal(p); sBtn.addEventListener('click',event=>signReviewedRow(event,p));");
 assert.ok(src.includes('signReviewedRow(event,p));'));
 replaceSection('async function compileLiveBundlesInPrism()', 'async function runCrossOsUserInteropCheck()',read('src/console-compiler.js')+'\n'+read('src/transition-runtime.js')+'\n'+read('src/graph-editor.js')+'\n'+read('src/release.js')+'\n'+read('src/chunks.js'));
 replaceSection("    setDSt('Resolving live workspace", "    let ops = Array.isArray(draft.operations)", `
    setDSt('Checking the current revision…');
    const wsRes=await gql('{ workspace { version revision } }');
    const {version:liveVer,revision:liveRev}=wsRes?.workspace||{};
    requireMatch(liveVer&&liveRev,'The current revision is unavailable.');`);
 replaceSection('    const dkHdrs = dk ?', '    const stageOneAsset = async', `
    const stagedArtifacts=[];
    const needsBundleRebuild=Boolean(draft.bundleRebuild||draft.kind==='prism.workspace.handoff.v1'||
      draft.artifactManifest?.length||draft.stagedDraftArtifacts?.length||draft.synthesizedArtifacts?.length);
    const nextVer=needsBundleRebuild?draft.targetVersion:liveVer;
    if(!needsBundleRebuild&&draft.targetVersion&&draft.targetVersion!==liveVer)
      throw Error('Version changes require a verified release build.');`);
 const head=src.slice(src.indexOf('      const blobTag =',src.indexOf('async function signAndSubmitDraft')),src.indexOf('      const baseOps = ops.filter'));
 assert.ok(head.includes('prepareKernelHead'));
 replaceSection('    if (needsBundleRebuild) {','    const vars = {expectedRevision: liveRev',`
    const signingOwner=privateIdentity();
    requireMatch(signingOwner&&state.custody.publicKeyRaw===pubRaw,'Unlock the original account to submit this draft.');
    const release=needsBundleRebuild?await reviewHandoff(draft,setDSt):null;
    if(release)assemblyReadback(draft,release);
    setDSt('Checking this graph on Testnet…');
    ops=await checkedGraphOperations(ops,release);
    if (release) {
      const {bundle,receipt}=release;
      requireMatch(receipt.parentRevision===liveRev&&cmpSemver(nextVer,liveVer)>0,'Release parent or version mismatch.');
      const wasmBytes=b64d(bundle.wasmBase64),wasmSha=receipt.kernel.sha256,wasmB3=receipt.kernel.blake3;
      for(const [path,asset] of Object.entries(bundle.assets)){
        setDSt('Staging verified asset '+path);
        const bytes=asset.bodyBase64?b64d(asset.bodyBase64):UOR_TE.encode(asset.bodyText);
        const staged=await stageOneAsset(path,asset.contentType,bytes);
        requireMatch(staged.blake3===receipt.outputs[path],'Staging digest mismatch '+path);
      }
      const nextBundleBytes=UOR_TE.encode(JSON.stringify(bundle)),nextBundleB3=receipt.bundleBlake3;
      const kbMeta=await stageOneAsset('/kernel/uor-kernel-bundle.json','application/json',nextBundleBytes);
      requireMatch(kbMeta.blake3===nextBundleB3,'Bundle staging mismatch.');
      `+head+`
    }`);
 // The seed accidentally scoped this helper to signAndPromoteProposal.
 const waitStart=src.indexOf('async function waitForCausalWrite(');
 const waitEnd=src.indexOf('    if (Array.isArray(pd.stagedArtifacts)',waitStart);
 assert.ok(waitStart>0&&waitEnd>waitStart);
 const wait=src.slice(waitStart,waitEnd);
 src=src.slice(0,waitStart)+src.slice(waitEnd);
 src=src.replace('async function signAndPromoteProposal(',wait+'async function signAndPromoteProposal(');
 src=src.replace('        const chSig = await signPaeB64(ch.dssePaeBase64);',`
        const statement=preparedStatement({...ch,payloadType:'application/vnd.in-toto+json'});
        const part=statement.predicate;
        requireMatch(part.path===artPath&&part.chunkIndex===i&&part.chunkCount===cnt&&
          part.rawBytes===sl.length&&part.blake3===releaseDigest(sl)&&part.blake3===ch.blake3&&
          statement.subject?.[0]?.digest?.sha256===ch.tagSha256,'Prepared part mismatch.');
        const chSig = await signPaeB64(ch.dssePaeBase64);`);
 src=src.replace('      const khSig = await signPaeB64(khPrep.paeBase64);',`
      const head=preparedStatement(khPrep).predicate;
      requireMatch(head.kernelSha256===wasmSha&&head.kernelBlake3===wasmB3&&head.kernelBundleBlake3===nextBundleB3&&
        head.bytes===wasmBytes.length&&head.version===nextVer&&head.blobTagSha256===blobTag&&
        sameRecord(head.kernelChunks,kbMeta.chunks)&&sameRecord(head.requiredChunkTags,kbMeta.chunks.map(c=>c.tagSha256)),
        'Prepared kernel mismatch.');
      const khSig = await signPaeB64(khPrep.paeBase64);`);
 src=src.replace("    const sig = await signPaeB64(pg.paeBase64);",`
    const statement=graphPredicate(pg,vars);
    requireMatch(privateIdentity()===signingOwner&&(!needsBundleRebuild||statement.targetVersion===nextVer),
      'Account or target changed. Review the draft again.');
    const sig = await signPaeB64(pg.paeBase64);
    requireMatch(privateIdentity()===signingOwner,'Account changed during signing.');`);
 const submitting=src.indexOf('    const statement=graphPredicate(pg,vars);');
 const cleanup=src.indexOf('    const disDk = draft.sealed ? dk : null;',submitting);
 const done=src.indexOf('    const cid = sub?.submitGraphDelta',cleanup);
 assert.ok(submitting>0&&cleanup>submitting&&done>cleanup);
 src=src.slice(0,cleanup)+`
    await finishGraphHandoff(draft,statement,sub?.submitGraphDelta,signingOwner,release);
`+src.slice(done);
 src=src.replace("      subBtn.addEventListener('click', () => signAndSubmitDraft(dr).catch(() => {}));",`
      subBtn.addEventListener('click',async event=>{
        if(!event.isTrusted||subBtn.disabled)return;
        subBtn.disabled=true;
        try{await signAndSubmitDraft(dr)}catch{}finally{subBtn.disabled=false}
      });`);
 src=src.replace('      row.append(subBtn, disBtn);',`
      const detail=document.createElement('details'),summary=document.createElement('summary'),ops=document.createElement('pre');
      detail.className='draft-change';
      summary.textContent='Proposed changes';
      ops.textContent=JSON.stringify({parent:dr.expectedRevision,version:dr.targetVersion,operations:dr.operations,model:dr.prismModel},null,2);
      detail.append(summary,ops);card.append(h,meta,desc,detail);
      if(dr.bundleRebuild){
        const review=document.createElement('button'),output=document.createElement('pre');
        review.type='button';review.textContent='Review build';output.setAttribute('aria-live','polite');
        bindButtonData(review,'RebuildRevision->BuildReview','DraftQueued->DraftReviewed','uor://uor.foundation/prisms/scm','uor://uor/patterns/validated/durable-web-client-draft-handoff','prism_compile','J-29-zero-host-web-agent-release-handoff','maintainer');
        review.addEventListener('click',()=>displayHandoff(dr,review,output));
        row.append(review);card.append(output);
      }
      row.append(subBtn, disBtn);`).replace(/^      card.append\(h, meta, desc, row\);$/m,'      card.append(row);');
 replaceSection('  const keyMatch = Boolean(!acct?.publicKeyRaw','  const proof = {',`
  const keyMatch=Boolean(activePub&&acct?.publicKeyRaw===activePub&&profileProj?.publicKeyRaw===activePub);
  const acctMatch=Boolean(acct&&acct.subject===subj&&!acct.revoked&&keyMatch);
  const profMatch=Boolean(profileProj&&profileProj.subject===subj&&profileProj.uri===subj+'/profile'&&keyMatch);
  const peer=peerRes?.resolveResource,identity=nid?.resolveResource;
  const {kappa,...contract}=peer||{};
  const peerReady=Boolean(identity?.uri==='uor://uor/prisms/namespace-identity'&&identity.inSpec===true&&
    peer?.type==='prism.contract.v1'&&peer.uri==='uor://prism/prisms/user'&&peer.identity?.contract===peer.uri&&
    peer.identity.projection===identity.uri&&peer.intentContract?.views?.includes('profile')&&
    releaseDigest(UOR_TE.encode(canonJsonStr(contract)))===kappa);
  let signedPeer=null;
  if(who.authenticated&&subj&&acctMatch&&profMatch&&peerReady){
    try{
      const nonce=b64u(crypto.getRandomValues(new Uint8Array(32)));
      const result=await fetch('/oauth/identity/projections',{method:'POST',credentials:'omit',redirect:'error',
        cache:'no-store',headers:{'content-type':'application/json',authorization:await buildBearer()},body:JSON.stringify({nonce})});
      if(result.ok){
        const receipt=await result.json();
        const message=UOR_TE.encode(JSON.stringify([nonce,receipt.challenge,subj,activePub]));
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',message)),n=>n.toString(16).padStart(2,'0')).join('');
        if(receipt.nonce===nonce&&receipt.principal===hash&&receipt.statements?.length===4&&
           receipt.statements.every((item,i)=>item.payload?.[4]===i&&item.payload[7]===hash&&item.payload[9]==='active')&&
           receipt.peer===receipt.statements[2].payload[3]&&receipt.peer!==peer.uri)signedPeer=receipt.peer;
      }
    }catch{}
  }
  const samePrincipal=Boolean(signedPeer);`);
 src=src.replace('peerUserContractResolved: Boolean(peerRes?.resolveResource),','localUserContractResolved:peerReady, peerUserContractResolved:Boolean(signedPeer), signedPeer, contractKappa:kappa,');
 replaceSection("    const candPreview = await fetch('/?candidate=", '    const [jwksJ, mcpTv','');
 src=src.replace("    if (cand?.status !== 'approved_ready_to_promote') {",`
    requireMatch(cand&&actionableProposal(cand)&&sameRecord(cand,reviewedProposal(proposalUuid)),'Proposal changed.');
    let decision;
    confirmedReview=null;
    if (cand.status !== 'approved_ready_to_promote') {`);
 src=src.replace('        const apSig = await signPaeB64(apPrep.paeBase64);',`
        checkedReviewStatement(apPrep,cand,'approval');
        requireMatch(!state.sessionLocked&&state.custody?.publicKeyRaw===pubRaw,'Review key changed.');
        const apSig = await signPaeB64(apPrep.paeBase64);`);
 src=src.replace("        await gql('mutation($p:String!,$d:JSON!){submitReleaseSignature", "        decision=await gql('mutation($p:String!,$d:JSON!){submitReleaseSignature");
 src=src.replace('    const prSig = await signPaeB64(prPrep.paeBase64);',`
    const promotion=checkedReviewStatement(prPrep,cand,'promotion');
    const approval=decision?.submitReleaseSignature;
    if(cand.status!=='approved_ready_to_promote'){
      requireMatch(approval?.approved===true&&approval.candidateUuid===proposalUuid&&approval.releaseKappa===cand.releaseKappa&&
        /^[a-f0-9]{80}$/.test(approval.approvalUuid)&&Number.isSafeInteger(approval.rekorLogIndex),'Approval receipt changed.');
      confirmedReview=Object.freeze({candidateUuid:proposalUuid,releaseKappa:promotion.releaseKappa,
        approvalUuid:approval.approvalUuid,logIndex:approval.rekorLogIndex,
        parent:promotion.predecessorRevision,target:promotion.targetRevision,targetVersion:promotion.targetVersion,
        operations:releaseDigest(UOR_TE.encode(canonJsonStr(cand.operations)))});
    }
    requireMatch(!state.sessionLocked&&state.custody?.publicKeyRaw===pubRaw&&
      sameRecord(cand,reviewedProposal(proposalUuid)),'Review changed.');
    const prSig = await signPaeB64(prPrep.paeBase64);`);
 src=src.replace(/^  el\('fav-btn-(profile|settings)'\).*$/gm,'');
 replaceSection('      const cnt = Math.max(1, Math.ceil(rawBytes.length / CHUNK_SZ))','        const enc = await mcpCall',`
      const parts=stageParts(artPath,rawBytes,CHUNK_SZ);
      const cnt=parts.length;
      const metas=[];
      for(let i=0;i<cnt;i++){
        const sl=parts[i];`);
 replaceSection("    const ub = [...document.querySelectorAll('a,button')]",'    const io = await runCrossOsUserInteropCheck()', '');
 src=src.replace('  state.userAccount = reg.account;',`
  state.userAccount = reg.account;
  recordAccountAction('enrollment',reg);`);
 src=src.replace('  state.userAccount = upd.account;',`
  state.userAccount = upd.account;
  if(patch.profile)recordAccountAction('profile',upd);`);
 src=src.replace("    const sig = await signPaeB64(pg.dssePaeBase64);",`    const personalOwner=await checkPersonalStatement(pg,vars);
    const sig = await signPaeB64(pg.dssePaeBase64);
    requireMatch(personalOwner===privateIdentity(),'Account changed during signing.');`);
 src=src.replace("    if (draft.draftId) {\n      const disDk",`    recordPersonalCommit(personalOwner,pg,pr);
    if (draft.draftId) {
      const disDk`);
 src=src.replace('    b.appStage = {',`    b.appStage = {
      checkedMedia:Boolean(dk&&rv.verified===true&&media.emissionReceipt.target===uri&&
        rv.sourceModelKappa===exec.modelKappa&&rv.computedContentBlake3===releaseDigest(UOR_TE.encode(media.bodyText))&&
        rv.computedContentBlake3===media.emissionReceipt.outputBlake3&&stageResult(exec,uri,exec.modelKappa)),`);
 src=src.replace('  const prevName = st.stateName;','  const prior=st.exec;\n  const prevName = st.stateName;');
 src=src.replace('  st.log = st.log.slice(0, 20);\n  renderBrowserSurface();','  st.log = st.log.slice(0, 20);\n  renderBrowserSurface();\n  stageAction(st,prior,args,dk);');
 src=src.replace('async function commitAccountUpdate(patch) {',`async function commitAccountUpdate(patch) {
  const updating=privateIdentity();
  const unchanged=()=>requireMatch(updating&&updating===privateIdentity(),'Account changed. Check the active session.');
  unchanged();`);
 const updateStart=src.indexOf('async function commitAccountUpdate(');
 const updateEnd=src.indexOf('async function linkOidcIdentity(',updateStart);
 assert.ok(updateStart>=0&&updateEnd>updateStart);
 const update=src.slice(updateStart,updateEnd)
   .replace('  const prepRes =','  unchanged();\n  const prepRes =')
   .replace('  const sig = await signPaeB64(pg.paeBase64);','  unchanged();\n  const sig = await signPaeB64(pg.paeBase64);\n  unchanged();')
   .replace('  state.userAccount = upd.account;',`  unchanged();
  requireMatch(upd.account?.subject===state.issuance.certificate.subject&&upd.account.publicKeyRaw===state.custody.publicKeyRaw,'Account update receipt mismatch.');
  state.userAccount = upd.account;`);
 src=src.slice(0,updateStart)+update+src.slice(updateEnd);
 replaceSection('async function unlinkOidcIdentity(', 'async function registerAssistantToAccount(',read('src/delegation-journey.js'));
 src=src.replace('unlinkOidcIdentity(li.providerName, li.email)',"unlinkOidcIdentity(li,'onb-oidc-idtoken-input')")
   .replace('unlinkOidcIdentity(li.providerName, li.email)',"unlinkOidcIdentity(li,'acct-oidc-idtoken-input')")
   .replace('if (cl.nonce && cl.nonce !== expNonce)',`if (providerName(cl.iss)!==providerName(providerIssuer)) throw Error('Token issuer does not match the selected provider.');
    if (cl.nonce !== expNonce)`)
   .replace("    pushNotification('account', 'Verified ' + pName", "    markLinked(upd,entry,tok);\n    pushNotification('account', 'Verified ' + pName")
   .replace("  pushNotification('account', 'Saved unverified ' + pName","  markContact(upd,providerIssuer,email);\n  pushNotification('account', 'Saved unverified ' + pName");
 src=src.replace('async function runInPrismTestnet() {',()=>read('src/diagnostics.js')+'\n'+read('src/passkey.js')+'\n'+read('src/account-journey.js')+'\n'+read('src/personal-journey.js')+'\n'+read('src/scm-journey.js')+'\n'+read('src/journey-runtime.js')+'\nasync function runInPrismTestnet() {');
 replaceSection('    // Run and verify remaining model journeys', '    txt(\'testnet-output\', JSON.stringify(report, null, 2));', `
    // An interaction inventory cannot demonstrate an account, deployment or ledger operation.
    const cmFull = await fetch('/artifacts/console-ui-model.json').then(r => r.json());
    if (!cmFull.modelKappa || cmFull.modelKappa !== config.modelKappa)
      throw Error('Self-test model does not match the executing console.');
    const target={version:cmFull.controlPlaneSpecVersion,revision:transitions.parentRevision};
    for(const journey of cmFull.userJourneys.filter(j=>j.execution)){
      const row=await observeJourney(journey,target);
      if(row!==null)results.push(row);
    }
    for(const journey of cmFull.userJourneys.filter(j=>j.diagnostic))
      results.push(evaluateDiagnostic(cmFull,journey,results));
    const report=summarizeJourneys(cmFull,results,cp);
    const {passed,total,allPassed:verdictOk}=report;
    txt('testnet-summary', passed + '/' + total + (verdictOk ? ' PASS' : ' FAIL'));
    `);
 src=src.replace("const cp = await compileLiveBundlesInPrism(); rec('J-11-in-prism-compiler', cp.uorKernelBundle && cp.prismAppBundle, 'OK');",`
    const cp=await compileLiveBundlesInPrism();
    const transitions=await workspaceRequest({view:'testnet',expectedSource:cp.source});
    const checks=transitions.cases||[];
    rec('J-11-in-prism-compiler',cp.uorKernelBundle && cp.prismAppBundle && transitions.transitionsPassed===true &&
      transitions.failed===0 && checks.length===transitions.total && checks.length>0 && checks.every(x=>x.pass===true && x.expected===x.observed),checks.length+' state and event checks');`);
 src=src.replace("String(rawDisplayName || '').trim() || chk.handle","String(rawDisplayName || '').trim()");
 assert.ok(!src.includes('Downloading live kernel bundle'));
 return src;
}
for(const [path,meta] of Object.entries({...bundle.assets,...bundle.chunkManifest})){
 if(['/proposals.json','/artifacts/uor_admission_v2.rs','/artifacts/standards-conformance-witness.json','/artifacts/capability-conformance-transcript.json'].includes(path))continue;
 const next='work/new_'+path.split('/').pop();
 const filename=fs.existsSync(next)?next:'work/live_'+path.slice(1).replaceAll('/','__');
 let text=read(filename);
 if(path==='/artifacts/console-ui-model.json'){source.models[path]=ui;continue}
 if(path==='/index.html'){
  text=text.replace(/<[^>]* data-uor-opm="[^"]*"[^>]*>/g,markup)
   .replace('<title>Prism Console</title>','<title>@@title@@</title>')
   .replace('Admission spec: 1.46.0','Admission spec: 1.52.0')
   .replace(/<p class="muted">Projects live MCP workspace graphs.*?<\/pre>/,'<p class="muted">Rebuild the kernel and console from the source held by this workspace. The browser checks the generated bytes before showing the report.</p><div id="workspace-graph" aria-label="Workspace build graph"></div><pre id="comp-output" class="mono muted" aria-live="polite">Ready to compile.</pre>')
   .replace('Compile Live Bundles','Rebuild workspace');
  assert.equal(controls.size,155);
 }
 if(path==='/manager-app.js')text=manager(text);
 if(path==='/brand-theme.css'){
   text+='\n'+read('src/graph.css');
   const tokens=['canvas','surface','surfaceGlass','surfaceMuted','border','inkPrimary','inkSecondary','inkAccent','inkVerified','inkWarn'];
   const names=['bg-canvas','bg-surface','bg-glass','bg-muted','border-hair','ink-1','ink-2','ink-accent','ink-ok','ink-warn'];
   for(const mode of ['light','dark']) for(const [i,k] of tokens.entries()){
     const initial='--'+names[i]+': '+ui.designTokens.color[mode][k].$value;
     const literal=initial+(i===2?(mode==='light'?' / 0.86':' / 0.82'):'');
     const original=i===2?literal.replace(') /',' /')+')':literal;
     if(i===2)ui.designTokens.color[mode][k].$value=original.split(': ')[1];
     if(!text.includes(original))throw Error('Missing token '+original);
     text=text.replace(original,'--'+names[i]+': @@color:'+mode+':'+k+'@@');
   }
 }
 if(meta.contentType==='application/json' && path!=='/uor-signature.json'){
  const doc=JSON.parse(text);
  if(path.endsWith('/edge-kernel-manifest.json')||path.endsWith('/uor-kernel-bundle-manifest.json')){
    for(const k of ['sha256','blake3','bytes','kernelBundleBlake3','admissionSource'])delete doc[k];
  }
  if(path.endsWith('/standards-catalog.json')){
    delete doc.kappa;delete doc.standards.find(r=>r.validatorKind==='w3c-wasm-portable-no-sign-ext').validatorIntegrity;
  }
  if(path.endsWith('/prism-app-bundle-manifest.json')){delete doc.entries;delete doc.modelKappa}
  if(path.endsWith('/uorc-rule-table-v1.json'))delete doc.inPrismRuntimeComplete;
  if(path.endsWith('/runtime-capabilities.json')){doc.inPrismRuntimeComplete=false;doc.graphicalAuthoringOnly=false}
  source.models[path]=doc;continue;
 }
 text=text.replaceAll(oldUI,'@@ui@@').replaceAll(oldSha,'@@sha@@');
 const parts=text.split(/@@(control:[\w-]+|color:\w+:\w+|ui|sha|title)@@/g).map((p,i)=>i%2?(p.startsWith('control:')?{control:p.slice(8)}:p.startsWith('color:')?{mode:p.split(':')[1],token:p.split(':')[2]}:{field:p}):p);
 source.targets.push({path,contentType:meta.contentType,parts});
}
assert.equal(source.targets.flatMap(t=>t.parts).filter(p=>p.control).length,controls.size);
fs.writeFileSync('build/source.json',JSON.stringify(source));
