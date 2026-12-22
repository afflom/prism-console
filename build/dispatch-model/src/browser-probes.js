// Public probes read named observations. The model cannot introduce requests,
// executable expressions or selectors. Each run has an isolated sample cache.
function browserSamples(model,run) {
  const read=async path=>(await fetch(path,{cache:'no-store',credentials:'omit'})).json();
  const post=(path,data)=>fetch(path,{method:'POST',credentials:'omit',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify(data)});
  const call=(id,name,args)=>post('/mcp',{jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}});
  const evaluate=async ops=>(await gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',{ops}))?.evaluateGraphDelta;
  const present=(root,query)=>!!root?.querySelector(query);
  return {
    context:async()=>{
      const r=await gql('query($u:String!){resolveResource(uri:$u)}',{u:'uor://uor/context/agent-operating-context'});
      const specVersion=r?.resolveResource?.specVersion;
      return {resolved:typeof specVersion==='string'&&!!specVersion,specVersion};
    },
    drawer:()=>({installed:state.installedPrisms.length}),
    catalog:async()=>{
      const {entries}=extractStreamEntities(await read('/catalog/uor-foundation.json'),'uor://uor.foundation');
      return {consoleVersion:config.consoleVersion,entries:entries.length,scm:entries.some(e=>e.route==='#scm'),
        fieldNotes:entries.some(e=>e.category==='Apps'&&e.name==='Prism Field Notes')};
    },
    theme:()=>{
      const css=getComputedStyle(document.documentElement);
      return {canvas:!!css.getPropertyValue('--bg-canvas').trim(),touchSize:css.getPropertyValue('--touch-min').trim()};
    },
    storage:()=>({indexedDatabase:'indexedDB' in globalThis}),
    discovery:async()=>{
      const [api,auth]=await Promise.all([read('/.well-known/oauth-protected-resource/mcp'),read('/.well-known/oauth-authorization-server')]);
      return {resource:!!api?.resource,metadata:auth?.client_id_metadata_document_supported,registration:!!auth?.registration_endpoint};
    },
    manifest:async()=>({display:(await read('/manifest.webmanifest')).display,serviceWorker:!!navigator.serviceWorker}),
    compile:async()=>{
      const cp=await compileLiveBundlesInPrism();
      const t=await workspaceRequest({view:'testnet',expectedSource:cp.source});
      run.compilation=cp;run.parent=t.parentRevision;
      return {kernel:!!cp.uorKernelBundle,application:!!cp.prismAppBundle,transitions:t.transitionsPassed,failed:t.failed,
        cases:t.cases.length,casesMatch:t.cases.length===t.total,verified:t.cases.every(c=>c.pass===true&&c.expected===c.observed)};
    },
    schema:async()=>{
      const page=document.body.innerHTML;
      const hardcoded=['Container','CatalogEntity','Organization','StandardsAuthority'].filter(x=>page.includes('create'+x)||page.includes('import'+x)).length;
      return {hardcoded,admissible:(await evaluate([OP_TEMPLATES.upsert_concern]))?.admissible};
    },
    identity:async()=>{
      const result=await runCrossOsUserInteropCheck();
      return {samePrincipal:result.samePrincipalInvariant===true,subject:result.subject||''};
    },
    profile:()=>({controls:el('noti-profile-btn')?.getAttribute('aria-controls'),
      duplicateLauncher:present(el('prism-favorites-dock'),'#fav-btn-profile,#fav-btn-settings,#fav-btn-account')}),
    reader:async()=>{
      await openBrowserUri('uor://uor/prisms/patterns',false,null,false);
      const root=el('browser-stage');
      return {hero:present(root,'.reader-hero'),pre:present(root,':scope > pre'),links:root?.querySelectorAll('.uor-link').length,
        orphans:[...document.querySelectorAll('a,button')].filter(n=>!n.getAttribute('data-uor-opm')).length};
    },
    admission:async()=>{
      const {ranks}=await read('/artifacts/uorc-rule-table-v1.json'),apps=model.builtInPrisms;
      const has=id=>ranks.some(x=>x.violationId===id);
      return {ranks:ranks.length,rejectsStubs:has('ENGINEERING_STUB_SURFACE_FORBIDDEN'),requiresWitness:has('HOARE_TESTNET_WITNESS_REQUIRED'),
        rejectsRegistration:has('DEPRECATED_OAUTH_DCR_FORBIDDEN'),intents:apps.length,purposes:apps.filter(p=>p.intentContract?.purpose).length,
        allIntents:apps.every(p=>p.intentContract?.purpose&&p.intentContract?.nonStubGuarantee)};
    },
    studio:async()=>{
      await loadSchemaStudio();
      const {items}=await read('/catalog/uor-foundation.json');
      const k='uor.testnet.readback.'+crypto.randomUUID(),data=JSON.stringify([{sourceUri:'uor://test'}]);
      let persistent=false;
      try{localStorage.setItem(k,data);persistent=localStorage.getItem(k)===data}finally{localStorage.removeItem(k)}
      return {studioFields:present(el('studio-schema-fields'),'input'),persistent,
        realKappas:items.length>0&&items.every(it=>/^blake3:[0-9a-f]{64}$/.test(it.kappa)&&!it.kappa.includes('a1b2c3d4'))};
    },
    defect:async()=>{
      const v=await evaluate([{op:'upsert_concern',prism:'console-ui',payload:{id:'defect-probe',pattern:'pat.verified-pwa-shell',hostSources:'function(){return 1;}',summary:'This is placeholder-only nonsense.'}}]);
      return {defectAdmitted:v?.admissible,caught:v?.contradictions?.length};
    },
    client:async()=>{
      const [self,reg,privateUrl,v]=await Promise.all([
        read('/oauth/client-metadata.json'),post('/oauth/register',{}),
        fetch('/oauth/authorize?response_type=code&client_id=https://127.0.0.1/c.json&redirect_uri=https://127.0.0.1/cb&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256',{credentials:'omit',redirect:'manual'}),
        evaluate([{op:'upsert_concern',prism:'access-control',payload:{id:'dcr-probe',registration_endpoint:'https://prism.uor.foundation/legacy'}}])]);
      return {clientId:self?.client_id,register:reg.status,privateRedirect:privateUrl.status,dcrAdmitted:v?.admissible};
    },
    keys:async()=>{
      const {keys}=await read('/.well-known/jwks.json');
      return {ed25519:keys.some(k=>k.crv==='Ed25519'),opaque:keys.every(k=>!String(k.kid||'').includes('antigravity')),keyCount:keys.length};
    },
    battery:async()=>{
      const body=await (await call(99,'prism_verify_testnet',{})).json(),suite=body.result?.structuredContent;
      return {allPassed:suite?.allPassed,rankCount:suite?.ruleTableRankCount};
    },
    isolation:async()=>{
      const [agents,pod]=await Promise.all([call(100,'execute_graphql',{query:'{ userAgents }'}),
        post('/mcp',{jsonrpc:'2.0',id:101,method:'resources/read',params:{uri:'uor://example-user/agents/example-bot/inbox'}})]);
      return {agents:agents.status,pod:pod.status};
    },
    capability:async()=>{
      const result=(await (await call(102,'prism_issue_capability_grant',{issuer:'uor://example-user',grantee:'*',
        resources:['uor://example-user/agents/bot/inbox'],issuerPublicKeyRaw:'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'})).json()).result;
      return {blocked:result?.isError===true,grantRefused:String(result?.content?.[0]?.text||'').includes('UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN')};
    },
    versions:async()=>{
      const r=await call(103,'execute_graphql',{query:'query { prismSummaries }'}),body=await r.text();
      return {clean:r.ok&&!!JSON.parse(body).result&&!body.includes('1.34.0')};
    }
  };
}
function evaluateBrowserProbe({id,probe},observed,element) {
  const values=Object.create(null);
  const read=name=>{
    const value=name.startsWith('element.')?!!element(name.slice(8)):Object.hasOwn(observed,name)?observed[name]:undefined;
    if(!['number','boolean','string'].includes(typeof value))throw Error('Missing measurement '+name);
    values[name]=value;
    return value;
  };
  if(!Array.isArray(probe.checks)||!probe.checks.length)throw Error('Missing probe conditions');
  const rejected=[];
  for(const clause of probe.checks){
    if(!Array.isArray(clause)||clause.length!==3)throw Error('Invalid condition');
    const [name,operator,want]=clause,actual=read(name);
    if(operator==='equals'?actual!==want:operator==='minimum'?!(Number.isSafeInteger(actual)&&Number.isSafeInteger(want)&&actual>=want):true)
      rejected.push(name);
  }
  const detail=rejected.length?'Failed '+rejected.join(', '):probe.description.map(t=>typeof t==='string'?t:read(t.measure)).join('');
  return {id,pass:!rejected.length,detail,evidence:{values,rejected}};
}
async function runInPrismTestnet(){
  txt('testnet-summary','Running model journeys...');
  const results=[],run={},samples=new Map();
  let report;
  try{
    const model=await fetch('/artifacts/console-ui-model.json',{cache:'no-store'}).then(r=>r.json());
    const {modelKappa,...source}=model;
    if(!modelKappa||modelKappa!==config.modelKappa||releaseDigest(UOR_TE.encode(canonJsonStr(source)))!==modelKappa)
      throw Error('Self-test model does not match the executing console.');
    const readers=browserSamples(model,run);
    for(const journey of model.userJourneys.filter(j=>j.probe)){
      try{
        const observed=Object.create(null);
        for(const name of journey.probe.sample){
          if(!Object.hasOwn(readers,name))throw Error('Unknown measurement source');
          if(!samples.has(name))samples.set(name,Promise.resolve().then(readers[name]));
          Object.assign(observed,await samples.get(name));
        }
        results.push(evaluateBrowserProbe(journey,observed,el));
      }catch(error){results.push({id:journey.id,pass:false,detail:error.message})}
    }
    if(!run.compilation||!run.parent)throw Error('Compilation evidence missing');
    const target={version:model.controlPlaneSpecVersion,revision:run.parent};
    for(const journey of model.userJourneys.filter(j=>j.execution)){
      const row=await observeJourney(journey,target);
      if(row!==null)results.push(row);
    }
    for(const journey of model.userJourneys.filter(j=>j.diagnostic))results.push(evaluateDiagnostic(model,journey,results));
    report=summarizeJourneys(model,results,run.compilation);
  }catch(error){
    results.push({id:'testnet-exception',pass:false,detail:error.message});
    report={type:'uor.testnet.attestation.v1',version:config.consoleVersion,passed:results.filter(r=>r.pass).length,total:results.length,allPassed:false,results};
  }
  const summary=report.passed+'/'+report.total+(report.allPassed?' PASS':' FAIL');
  txt('testnet-summary',summary);txt('testnet-output',JSON.stringify(report,null,2));
  pushNotification('system','Self-test: '+summary);
  return report;
}
