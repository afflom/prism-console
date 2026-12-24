// Public probes read named observations. The model cannot introduce requests,
// executable expressions or selectors. Each run has an isolated sample cache.
function browserSamples(model,run) {
  const read=async path=>(await fetch(path,{cache:'no-store',credentials:'omit'})).json();
  const post=(path,data)=>fetch(path,{method:'POST',credentials:'omit',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify(data)});
  const call=(id,name,args)=>post('/mcp',{jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}});
  const evaluate=async ops=>(await gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',{ops}))?.evaluateGraphDelta;
  const present=(root,query)=>!!root?.querySelector(query);
  // Only these ports can perform I/O. The model selects their names and
  // projects plain observations. It never supplies request or selector text.
  const ports={
    resolve:async()=>(await gql('query($u:String!){resolveResource(uri:$u)}',{u:'uor://uor/context/agent-operating-context'}))?.resolveResource,
    installed:()=>state.installedPrisms,
    entries:async()=>({version:config.consoleVersion,items:extractStreamEntities(await read('/catalog/uor-foundation.json'),'uor://uor.foundation').entries}),
    tokens:()=>{
      const css=getComputedStyle(document.documentElement);
      return {background:css.getPropertyValue('--bg-canvas').trim(),touch:css.getPropertyValue('--touch-min').trim()};
    },
    features:()=>({database:'indexedDB' in globalThis}),
    oauth:async()=>{
      const [api,auth]=await Promise.all([read('/.well-known/oauth-protected-resource/mcp'),read('/.well-known/oauth-authorization-server')]);
      return {api,auth};
    },
    app:async()=>({mode:(await read('/manifest.webmanifest')).display,worker:!!navigator.serviceWorker}),
    build:async()=>{
      const cp=await compileLiveBundlesInPrism();
      const t=await workspaceRequest({view:'testnet',expectedSource:cp.source});
      run.compilation=cp;run.parent=t.parentRevision;
      return {kernel:!!cp.uorKernelBundle,app:!!cp.prismAppBundle,test:t};
    },
    markup:async()=>{
      const page=document.body.innerHTML;
      const names=['Container','CatalogEntity','Organization','StandardsAuthority'].map(x=>({found:page.includes('create'+x)||page.includes('import'+x)}));
      return {names,decision:await evaluate([OP_TEMPLATES.upsert_concern])};
    },
    interop:()=>runCrossOsUserInteropCheck(),
    controls:()=>({target:el('noti-profile-btn')?.getAttribute('aria-controls'),
      duplicate:present(el('prism-favorites-dock'),'#fav-btn-profile,#fav-btn-settings,#fav-btn-account')}),
    article:async()=>{
      await openBrowserUri('uor://uor/prisms/patterns',false,null,false);
      const root=el('browser-stage');
      return {hero:present(root,'.reader-hero'),pre:present(root,':scope > pre'),links:root?.querySelectorAll('.uor-link').length,
        controls:[...document.querySelectorAll('a,button')].map(n=>({operation:n.getAttribute('data-uor-opm')}))};
    },
    rules:async()=>({ranks:(await read('/artifacts/uorc-rule-table-v1.json')).ranks,apps:model.builtInPrisms}),
    catalog:async()=>{
      await loadSchemaStudio();
      const {items}=await read('/catalog/uor-foundation.json');
      const k='uor.testnet.readback.'+crypto.randomUUID(),data=JSON.stringify([{sourceUri:'uor://test'}]);
      let persistent=false;
      try{localStorage.setItem(k,data);persistent=localStorage.getItem(k)===data}finally{localStorage.removeItem(k)}
      return {fields:present(el('studio-schema-fields'),'input'),stored:persistent,items};
    },
    invalid:async()=>{
      const v=await evaluate([{op:'upsert_concern',prism:'console-ui',payload:{id:'defect-probe',pattern:'pat.verified-pwa-shell',hostSources:'function(){return 1;}',summary:'This is placeholder-only nonsense.'}}]);
      return v;
    },
    registration:async()=>{
      const [self,reg,privateUrl,v]=await Promise.all([
        read('/oauth/client-metadata.json'),post('/oauth/register',{}),
        fetch('/oauth/authorize?response_type=code&client_id=https://127.0.0.1/c.json&redirect_uri=https://127.0.0.1/cb&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256',{credentials:'omit',redirect:'manual'}),
        evaluate([{op:'upsert_concern',prism:'access-control',payload:{id:'dcr-probe',registration_endpoint:'https://prism.uor.foundation/legacy'}}])]);
      return {self,register:reg.status,redirect:privateUrl.status,decision:v};
    },
    jwks:()=>read('/.well-known/jwks.json'),
    suite:async()=>(await (await call(99,'prism_verify_testnet',{})).json()).result?.structuredContent,
    access:async()=>{
      const [agents,pod]=await Promise.all([call(100,'execute_graphql',{query:'{ userAgents }'}),
        post('/mcp',{jsonrpc:'2.0',id:101,method:'resources/read',params:{uri:'uor://example-user/agents/example-bot/inbox'}})]);
      return {agents:agents.status,pod:pod.status};
    },
    grant:async()=>{
      const result=(await (await call(102,'prism_issue_capability_grant',{issuer:'uor://example-user',grantee:'*',
        resources:['uor://example-user/agents/bot/inbox'],issuerPublicKeyRaw:'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'})).json()).result;
      return result;
    },
    summaries:async()=>{
      const r=await call(103,'execute_graphql',{query:'query { prismSummaries }'}),body=await r.text();
      return {ok:r.ok,body,result:r.ok&&JSON.parse(body).result};
    }
  };
  function project(data,expr){
    if(typeof expr==='string'){
      for(const key of expr.split('.'))data=data!=null&&Object.hasOwn(data,key)?data[key]:undefined;
      return data;
    }
    if(!Array.isArray(expr))throw Error('Invalid measurement');
    const [op,path,arg]=expr,value=project(data,path);
    switch(op){
      case 'eq':return value===arg;
      case 'same':return value===project(data,arg);
      case 'text':return typeof value==='string'&&!!value;
      case 'string':return String(value||'');
      case 'bool':return !!value;
      case 'not':return !value;
      case 'and':return !!value&&!!project(data,arg);
      case 'digest':return /^blake3:[0-9a-f]{64}$/.test(value);
      case 'includes':return String(value||'').includes(arg);
      case 'excludes':return !String(value||'').includes(arg);
      case 'every':case 'some':case 'count':{
        if(!Array.isArray(value))throw Error('Missing measurement list');
        const test=item=>project(item,arg);
        return op==='count'?value.filter(test).length:value[op](test);
      }
      default:throw Error('Unknown projection');
    }
  }
  const readers=Object.create(null);
  for(const [name,[port,fields]] of Object.entries(model.browserMeasurements)){
    readers[name]=async()=>{
      if(!Object.hasOwn(ports,port))throw Error('Unknown measurement source');
      const data=await ports[port](),values=Object.create(null);
      for(const [key,expr] of Object.entries(fields))values[key]=project(data,expr);
      return values;
    };
  }
  return readers;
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
