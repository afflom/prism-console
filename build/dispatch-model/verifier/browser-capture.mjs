import {checkedOrigin,packageEvidence} from './browser-installation.mjs';
// Reusable private browser evidence capture for verifier/hosted-browser.mjs (#27).
// Produces canonical, redacted, content-addressed records from real browser actions
// and separate clean readback contexts. Never trusts or embeds raw secrets, keys,
// handles, or local paths in the evidence directory.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {draftReader} from './browser-handoff.mjs';
import {browserSteps} from './browser-steps.mjs';
import {canonical} from './canonical.mjs';
import {publisherLedger,observePublisherLedger} from './publisher-ledger.mjs';
import {checkInventory} from './browser-inventory-review.mjs';
import policy from './policy.json' with {type:'json'};

const sha=data=>createHash('sha256').update(data).digest('hex');
const hex64=value=>{
  assert.equal(typeof value,'string','Expected 64-char hex digest');
  assert.match(value,/^[0-9a-f]{64}$/,'Expected lowercase 64-char hex digest');
  return value;
};
const same=(a,b,msg)=>assert.equal(canonical(a),canonical(b),msg);
const secretPattern=/Bearer |privateKey|"d":|signatureBase64|payloadBase64|id_token|access_token/;
const enginePattern=/^Chromium \d+(\.\d+){3}$/;

export {sha};

function isOutsideCheckout(rootReal,target){
  const rel=path.relative(rootReal,target);
  return (rel==='..'||rel.startsWith('..'+path.sep))&&!path.isAbsolute(rel);
}

export function checkPrivateDir(dir,checkoutRoot){
  assert.equal(typeof dir,'string','Private evidence directory path is required');
  assert.ok(path.isAbsolute(dir),'Private evidence directory must be an absolute path');
  assert.equal(typeof checkoutRoot,'string','Checkout root path is required');
  const rootReal=fs.realpathSync(checkoutRoot);
  assert.ok(isOutsideCheckout(rootReal,path.resolve(dir)),'Private evidence directory must be outside the checkout');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const real=fs.realpathSync(dir);
  assert.ok(fs.statSync(real).isDirectory(),'Private evidence path must be a directory');
  assert.ok(isOutsideCheckout(rootReal,real),'Private evidence directory must be outside the checkout');
  fs.chmodSync(real,0o700);
  return real;
}

// J-28 and J-32 name protocol terms in their reviewed public postconditions.
// Exclude only that entire top-level value from the marker scan. Require
// canonical bytes so duplicate fields cannot disappear during parsing.
const publicPostconditions={
  'J-32-onboarding-oidc-link-and-verify':'67fea621325a28c32ac500a5609a8e50373bd4013adb06f60e097c4f6e700f2a',
  'J-28-multi-account-oidc-and-chatgpt-mcp-auth':'c3ca79f7b8375e61f19a8c1d1443d2180eb5c50ab8e73f61a6d0a96ee5bc6190',
};
function markerInput(text){
  if(!text.includes('id_token')&&!text.includes('Bearer'))return text;
  let record;
  try{record=JSON.parse(text)}catch{return text}
  if(typeof record?.id!=='string'||
    !Object.hasOwn(publicPostconditions,record.id)||
    typeof record.postcondition!=='string'||
    sha(record.postcondition)!==publicPostconditions[record.id]||
    canonical(record)!==text)return text;
  delete record.postcondition;
  return canonical(record);
}

export function assertRedacted(text,forbid=[]){
  assert.equal(typeof text,'string','Expected serialized evidence text');
  assert.ok(!secretPattern.test(markerInput(text)),'Evidence contains a credential or token marker');
  for(const item of forbid){
    if(typeof item==='string'&&item.length>0){
      assert.ok(!text.includes(item),'Evidence leaked a forbidden private value');
    }
  }
}

export function createEvidenceStore(dir,{checkoutRoot,forbid=[]}={}){
  const root=checkPrivateDir(dir,checkoutRoot);
  const forbidden=new Set(forbid.filter(v=>typeof v==='string'&&v.length>0));
  const addForbidden=(...values)=>{
    for(const v of values)if(typeof v==='string'&&v.length>0)forbidden.add(v);
  };
  const writeBytes=(filePath,value)=>{
    const text=canonical(value);
    assertRedacted(text,[...forbidden,root]);
    const bytes=Buffer.from(text,'utf8');
    const hash=sha(bytes);
    fs.writeFileSync(filePath,bytes,{mode:0o600});
    return {hash,bytes};
  };
  return {
    dir:root,
    addForbidden,
    writeCanonical(value){
      const text=canonical(value);
      assertRedacted(text,[...forbidden,root]);
      const bytes=Buffer.from(text,'utf8');
      const hash=sha(bytes);
      fs.writeFileSync(path.join(root,hash+'.json'),bytes,{mode:0o600});
      return {hash,bytes};
    },
    writeNamed(name,value){
      assert.match(name,/^[a-z0-9._-]+\.json$/i,'Invalid evidence filename');
      return writeBytes(path.join(root,name),value);
    },
  };
}

export function captureSubject(installation){
  assert.ok(installation&&typeof installation==='object'&&!Array.isArray(installation),'Missing verified installation');
  const ledger=publisherLedger(installation.ledger);
  const imageSha256=hex64(installation.imageSha256);
  const receiptSha256=hex64(installation.receiptSha256);
  assert.equal(receiptSha256,ledger.installationSha256,'Receipt digest does not match ledger installationSha256');
  assert.ok(typeof installation.slotSha256==='string'&&/^[0-9a-f]{64}$/.test(installation.slotSha256),
    'Missing slotSha256 in verified installation (#10 verifiedInstallation drops slotSha256)');
  return {imageSha256,slotSha256:installation.slotSha256,ledger,...packageEvidence(installation),...(installation.origin===undefined?{}:{origin:checkedOrigin(installation.origin)})};
}

export function journeySpec(bundleBytes,id){
  const bundle=JSON.parse(bundleBytes);
  const graph=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).userJourneys;
  checkInventory(graph,policy.browser,bundleBytes);
  const spec=graph.find(row=>row.id===id);
  assert.ok(spec,'Unknown journey id: '+id);
  return {id:spec.id,steps:[...spec.steps],postcondition:spec.postcondition};
}

function summarizeOperation(field,data,errors){
  const value=data?.[field];
  const err=Array.isArray(errors)?errors[0]:null;
  const errCode=typeof err?.extensions?.code==='string'?err.extensions.code:null;
  const ok=value!=null&&!err;
  const summary={};
  if(field==='checkHandleAvailability'&&value&&typeof value==='object'){
    if(typeof value.valid==='boolean')summary.valid=value.valid;
    if(typeof value.available==='boolean')summary.available=value.available;
    if(typeof value.code==='string')summary.code=value.code;
  }else if(field==='registerUserAccount'&&value&&typeof value==='object'){
    if(typeof value.enrolled==='boolean')summary.enrolled=value.enrolled;
    if(Number.isSafeInteger(value.rekorLogIndex))summary.rekorLogIndex=value.rekorLogIndex;
    if(typeof value.subject==='string')summary.subjectDigest=sha(value.subject);
    if(typeof value.publicKeyRaw==='string')summary.keyFingerprint=sha(Buffer.from(value.publicKeyRaw,'base64url'));
  }else if(field==='whoAmI'&&value&&typeof value==='object'){
    if(typeof value.authenticated==='boolean')summary.authenticated=value.authenticated;
    if(typeof value.uri==='string')summary.subjectDigest=sha(value.uri);
    if(typeof value.role==='string')summary.role=value.role;
  }else if(field==='userAccount'&&value&&typeof value==='object'){
    if(typeof value.found==='boolean')summary.found=value.found;
    if(typeof value.handle==='string')summary.subjectDigest=sha('uor://'+value.handle);
    const pk=value.account?.publicKeyRaw??value.publicKeyRaw;
    if(typeof pk==='string')summary.keyFingerprint=sha(Buffer.from(pk,'base64url'));
  }
  if(errCode)summary.errorCode=errCode;
  return {ok,summary};
}

function extractRequestedFields(queryText){
  if(typeof queryText!=='string')return [];
  const fields=new Set();
  for(const m of queryText.matchAll(/\b(checkHandleAvailability|prepareAccountEnrollmentStatement|registerUserAccount|whoAmI|userAccount|updateUserAccount|resolveResource|prepareAccountUpdateStatement|userAgents)\b/g)){
    fields.add(m[1]);
  }
  return [...fields];
}

export function createSessionRecorder({bundleBytes,ledger,label='session',captureBodies=true,clean=true,id=sha(randomBytes(32))}={}){
  const verified=publisherLedger(ledger);
  const sessionId=hex64(id);
  const ledgerHeaders=[];
  const pageErrors=[];
  const extra=new Map();
  const bundle=bundleBytes&&JSON.parse(bundleBytes);
  const bundleSha256=bundleBytes?sha(bundleBytes):null;
  const specs=bundle?browserSteps(bundle,JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).userJourneys):new Map();
  const controls=new Map();
  const operations=new Map();
  const rawResults=new Map();
  let draftParts,draftQueue;
  const pending=new Set();
  const navigation=new WeakMap(),selectors=new WeakMap();
  // Keep bearer fingerprints private to the recorder. Only export an
  // authenticated summary after the same bearer passed who_am_i.
  const identities=new Map(),accounts=new Map();
  const identityAuth=new Map(),verifiedProviders=new Map();
  let authorizeMeta=null;
  let responsesOffLedger=0;
  let ledgerError=null;

  const decodeUor1Token=authorization=>{
    if(typeof authorization!=='string'||!/^Bearer uor1\./.test(authorization))return null;
    const parts=authorization.slice(7).split('.');
    if(parts.length!==3&&parts.length!==5)return null;
    if(!parts.slice(1).every(p=>/^[A-Za-z0-9_-]+$/.test(p)))return null;
    try{
      const claims=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));
      return {
        claims,
        segments:parts.length,
        pkceShaped:parts.length===5&&/^[A-Za-z0-9_-]{43}$/.test(parts[4]),
      };
    }catch{return null}
  };

  const recordVerifiedProvider=(authorization,json)=>{
    const content=json?.result?.structuredContent;
    if(json?.error||json?.result?.isError||!content||content.errors?.length)return;
    const account=content.data?.userAccount?.account;
    if(!account||typeof account.subject!=='string'||!account.subject.trim()||!Array.isArray(account.linkedIdentities))return;
    const claims=decodeUor1Token(authorization)?.claims;
    if(claims?.sub&&claims.sub!==account.subject)return;
    for(const row of account.linkedIdentities){
      if(row?.verified===true&&row.issuer==='https://accounts.google.com'&&
         typeof row.subject==='string'&&row.subject.trim().length>0&&
         row.assurance==='openid.oidc-core-1.0:id_token'){
        const subjectSha256=sha(account.subject);
        const providerSubjectSha256=sha(row.issuer+'\n'+row.subject);
        verifiedProviders.set(subjectSha256,{subjectSha256,issuer:row.issuer,providerSubjectSha256});
      }
    }
  };

  const observeHeaders=headers=>{
    try{
      const observed=observePublisherLedger(verified,headers);
      ledgerHeaders.push(observed.ledgerSha256);
      return observed;
    }catch(error){
      responsesOffLedger++;
      ledgerError=error;
      throw error;
    }
  };

  const recordControl=(control,meta={})=>{
    if(typeof control!=='string'||!control)return;
    const event=typeof meta.event==='string'?meta.event:'unknown';
    const tag=typeof meta.tag==='string'?meta.tag.toLowerCase():'unknown';
    const nonEmpty=Boolean(meta.nonEmpty);
    const entry={control,event,tag,nonEmpty};
    if(!controls.has(control)){
      controls.set(control,entry);
    }else if(event==='keydown'||event==='click'||nonEmpty){
      controls.set(control,entry);
    }
  };

  const recordOperation=(operation,evidence)=>{
    if(typeof operation!=='string'||!operation)return;
    operations.set(operation,evidence);
  };

  const recordAccountExchange=(key,spec,tool,json,authorization,meta)=>{
    const content=json?.result?.structuredContent;
    if(meta.httpStatus!==200||json?.error||json?.result?.isError||!content||content.errors?.length)return;
    if(typeof authorization!=='string'||!/^Bearer \S+$/i.test(authorization))return;
    const proof={...spec,...meta,method:'POST',operation:key,ok:true,authenticated:true,via:tool};
    const bearer=sha(authorization);
    if(tool==='who_am_i'){
      identities.delete(bearer);
      identityAuth.delete(bearer);
      if(content.authenticated!==true||typeof content.uri!=='string'||!content.uri.trim()||content.uri!==content.uri.trim())return;
      proof.subjectSha256=sha(content.uri);
      const token=decodeUor1Token(authorization);
      const claims=token?.claims;
      identities.set(bearer,proof);
      identityAuth.set(bearer,{
        bearerHash:bearer,
        hasPkce:Boolean(token?.pkceShaped&&typeof claims?.pkce_s256==='string'&&/^[A-Za-z0-9_-]{43}$/.test(claims.pkce_s256)),
        clientId:typeof claims?.client_id==='string'?claims.client_id:null,
        redirectUri:typeof claims?.redirect_uri==='string'?claims.redirect_uri:null,
        aud:typeof claims?.aud==='string'?claims.aud:null,
        subjectMatchesClaim:typeof claims?.sub==='string'&&claims.sub===content.uri,
      });
    }else{
      const rows=content.data?.prismSummaries;
      const expected=JSON.parse(bundle.assets['/mcp-snapshot.json'].bodyText).prismSummaries;
      if(!Array.isArray(rows)||!rows.length||canonical(rows).includes('1.34.0')||canonical(rows)!==canonical(expected))return;
      proof.summariesSha256=sha(canonical(rows));
      const identity=identities.get(bearer),auth=identityAuth.get(bearer),summary=proof;
      if(!identity)return;
      identities.delete(bearer);
      identityAuth.delete(bearer);
      // A second token for the same account cannot complete J-28.
      // Preserve both pairs, without exporting either token or URI.
      if(accounts.size<2&&!accounts.has(identity.subjectSha256)&&
          ![...accounts.values()].some(p=>p.bearer===bearer)){
        accounts.set(identity.subjectSha256,{bearer,identity,summary,auth});
        if(accounts.size===2){
          const pairs=[...accounts.values()].map(({identity,summary})=>({
            subjectSha256:identity.subjectSha256,identityResponse:identity.responseDigest,
            summaryResponse:summary.responseDigest,summariesSha256:summary.summariesSha256
          }));
          extra.set('/mcp#who_am_i',{...identity,pairs});
          extra.set('/mcp#prismSummaries',{...summary,pairs});
        }
      }
    }
  };

  const observeExchange=async(request,response,origin)=>{
    let url;
    try{url=new URL(request.url)}catch{return}
    if(url.origin!==origin||url.pathname!=='/mcp')return;
    const method=String(request.method??'').toUpperCase();
    if(method!=='POST')return;
    const reqHeaders=request.headers instanceof Headers?request.headers:new Headers(request.headers??{});
    const resHeaders=response.headers instanceof Headers?response.headers:new Headers(response.headers??{});
    try{observeHeaders(resHeaders)}catch{return}
    if(bundleSha256&&resHeaders.get('x-prism-installation')!==bundleSha256){
      responsesOffLedger++;
      ledgerError=Error('Invalid x-prism-installation header');
      return;
    }
    const authorization=reqHeaders.get('authorization');
    if(!authorization||!/^Bearer \S+$/i.test(authorization))return;
    const readBuf=async(target,isReq)=>{
      if(typeof target.body==='string'||Buffer.isBuffer(target.body)||target.body instanceof Uint8Array){
        return Buffer.from(target.body);
      }
      if(typeof target.clone==='function'){
        return Buffer.from(await target.clone().arrayBuffer());
      }
      if(isReq&&typeof target.postData==='function')return Buffer.from(target.postData()??'');
      if(typeof target.arrayBuffer==='function')return Buffer.from(await target.arrayBuffer());
      return Buffer.alloc(0);
    };
    let reqBytes,resBytes;
    try{
      reqBytes=await readBuf(request,true);
      resBytes=await readBuf(response,false);
    }catch{return}
    let req={},json=null;
    try{req=JSON.parse(reqBytes.toString('utf8'))}catch{return}
    try{json=JSON.parse(resBytes.toString('utf8'))}catch{return}
    if(req.method!=='tools/call')return;
    const tool=req.params?.name;
    let key=null;
    if(tool==='who_am_i'){
      key='/mcp#who_am_i';
    }else if(tool==='execute_graphql'){
      const query=req.params?.arguments?.query;
      const compact=typeof query==='string'?query.replace(/\s/g,''):'';
      if(/^(?:query)?\{userAccount(?:\{[^}]*\})?\}$/.test(compact)){
        if(response.status===200)recordVerifiedProvider(authorization,json);
        return;
      }
      if(!/^(?:query)?\{prismSummaries\}$/.test(compact))return;
      key='/mcp#prismSummaries';
    }else return;
    const spec=specs.get(key);
    if(!spec)return;
    const meta={
      httpStatus:response.status,
      ledgerSha256:verified.ledgerSha256,
      requestDigest:sha(reqBytes),
      responseDigest:sha(resBytes),
    };
    recordAccountExchange(key,spec,tool,json,authorization,meta);
  };

  const handleResponse=async(response,origin)=>{
    let url;
    try{url=new URL(response.url())}catch{return}
    if(url.origin!==origin)return;
    const request=response.request(),method=request.method();
    const postData=request.postData()??'';
    let req={};
    try{req=JSON.parse(postData)}catch{}
    const tool=req.params?.name??req.method;
    const action=req.params?.arguments?.action;
    const matching=[];
    for(const [key,spec] of specs){
      if(!spec.path||spec.path.split('?')[0]!==url.pathname)continue;
      if(spec.path==='/?candidate=preview'){
        const ids=url.searchParams.getAll('candidate');
        const headers=response.headers();
        if(ids.length!==1||!/^[a-f0-9]{80}$/.test(ids[0])||response.status()!==200||
          headers['x-uor-candidate-uuid']!==ids[0]||!/^[a-f0-9]{64}$/.test(headers['x-uor-candidate-revision']??''))continue;
      }else if(spec.path.includes('?')&&spec.path!==url.pathname+url.search)continue;
      const selector=key.split('#')[1];
      if(selector==='who_am_i'||selector==='prismSummaries'){
        if(method!=='POST'||req.method!=='tools/call'||!/^Bearer \S+$/i.test(request.headers().authorization??''))continue;
        if(selector==='who_am_i'){
          if(tool!=='who_am_i')continue;
        }else{
          const query=req.params?.arguments?.query;
          if(tool!=='execute_graphql'||typeof query!=='string'||!/^(?:query)?\{prismSummaries\}$/.test(query.replace(/\s/g,'')))continue;
        }
        matching.push([key,spec]);
        continue;
      }
      const anonymousField=tool==='execute_graphql'&&method==='POST'&&!request.headers().authorization&&
        ['userAgents','roleBindings'].includes(selector)&&
        req.params?.arguments?.query?.replace(/\s/g,'')==='{'+selector+'}';
      if(selector&&selector!==tool&&!anonymousField&&selector!=='X-UOR-Capability'&&selector!=='ksel'&&selector!=='semverIsPatch')continue;
      if(selector==='X-UOR-Capability'&&!request.headers()['x-uor-capability'])continue;
      if(selector==='ksel'&&(method!=='GET'||!request.isNavigationRequest()))continue;
      matching.push([key,spec]);
    }
    const rpc=url.pathname==='/mcp'||url.pathname==='/graphql';
    if(!rpc&&!matching.length)return;
    try{observeHeaders(new Headers(response.headers()))}catch{return}
    // UI-only diagnostics run in short-lived frames. Playwright may never
    // resolve response.body() after a frame detaches. Always check its ledger.
    if(!captureBodies)return;
    const status=response.status();
    let bytes;
    try{bytes=await response.body()}catch{return}
    const responseDigest=sha(bytes),bodyText=bytes.toString('utf8');
    const requestDigest=sha(postData);
    const meta={httpStatus:status,ledgerSha256:verified.ledgerSha256,requestDigest,responseDigest};
    let json=null;
    if(rpc)try{json=JSON.parse(bodyText)}catch{}
    for(const [key,spec] of matching){
      if(key==='/oauth/authorize#ksel'){
        if(status===200)selectors.set(request,{...spec,...meta,method,operation:key,ok:true});
        continue;
      }
      if(key==='/mcp#who_am_i'||key==='/mcp#prismSummaries'){
        recordAccountExchange(key,spec,tool,json,request.headers().authorization,meta);
        continue;
      }
      if(spec.kind==='model'){
        if(spec.responseDigest===responseDigest&&status===200)extra.set(key,{...spec,httpStatus:status});
      }else{
        if(key.endsWith('#semverIsPatch')){
          const selection=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.releaseSelection;
          if(bodyText!==bundle.assets[spec.path].bodyText)continue;
          if(selection){
            if(!bodyText.includes('function versionAllows(')||
               !bodyText.includes('const releaseModel='+JSON.stringify(selection)+';'))continue;
          }else if(!bodyText.includes('function semverIsPatch('))continue;
        }
        extra.set(key,{...spec,...meta,method,operation:key,ok:status>=200&&status<400});
      }
    }
    if(!rpc)return;
    for(const key of [tool,action&&tool+'('+action+')']){
      if(specs.get(key)?.kind==='operation')recordOperation(key,{operation:key,...meta,
        ok:status===200&&!!json?.result&&!json.result.isError,summary:{}});
    }
    if(url.pathname==='/mcp'&&method==='POST'&&req.method==='tools/call'&&
       tool==='prism_workspace_draft'&&action==='get_artifact'&&specs.has('workspaceDraftArtifact')){
      if(draftParts===undefined)draftParts=draftReader(JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText));
      // Successful graph submission dismisses the draft. Keep the queue
      // used for this read, before the subsequent empty refresh arrives.
      const args=req.params.arguments;
      if(draftParts&&args.recordUuid&&!draftQueue){
        const queue=rawResults.get('workspaceDrafts'),proof=operations.get('workspaceDrafts');
        if(proof?.ok&&Array.isArray(queue?.data?.drafts)&&queue.data.drafts.some(d=>d?.draftId===args.draftId)){
          draftQueue={queue,proof};
        }
      }
      const row=json?.error||json?.result?.isError?null:json?.result?.structuredContent;
      await draftParts?.observe(args,row,meta);
    }
    const payload=json?.result?.structuredContent??json;
    const data=payload?.data??null;
    const errors=payload?.errors??null;
    if(url.pathname==='/mcp'&&status===200&&data?.userAccount?.account){
      recordVerifiedProvider(request.headers().authorization,json);
    }
    let queryText='';
    try{
      const req=JSON.parse(postData);
      queryText=req?.params?.arguments?.query??req?.query??'';
    }catch{}
    const fieldSet=new Set([
      ...(data&&typeof data==='object'?Object.keys(data):[]),
      ...(Array.isArray(errors)&&errors.length?extractRequestedFields(queryText):[]),
    ]);
    for(const field of fieldSet){
      const {ok,summary}=summarizeOperation(field,data,errors);
      rawResults.set(field,{status,data:data?.[field]??null,errors});
      recordOperation(field,{
        operation:field,
        httpStatus:status,
        ledgerSha256:verified.ledgerSha256,
        requestDigest,
        responseDigest,
        ok,
        summary,
      });
    }
  };

  return {
    id:sessionId,
    label,
    clean,
    ledgerHeaders,
    pageErrors,
    controls,
    operations,
    rawResults,
    get responsesOffLedger(){return responsesOffLedger},
    get ledgerError(){return ledgerError},
    observeHeaders,
    observeExchange,
    recordControl,
    recordOperation,
    async attachPage(page,origin){
      page.on('pageerror',error=>pageErrors.push(String(error?.message??error)));
      page.on('request',request=>{
        if(request.isNavigationRequest()&&request.frame()===page.mainFrame())navigation.set(page,request);
      });
      await page.exposeBinding('__prismCaptureControl',({frame},control,event,tag,nonEmpty)=>{
        const key='#account#acct-oidc-link-btn',spec=specs.get(key);
        if(spec&&control===spec.element&&tag==='BUTTON'&&['click','keydown'].includes(event)){
          const url=new URL(frame.url());
          if(url.origin===origin&&url.hash===spec.fragment)extra.set(key,{...spec,event,nonEmpty});
        }
        recordControl(control,{event,tag,nonEmpty});
      });
      await page.addInitScript(()=>{
        const report=(event,target)=>{
          const el=target?.closest?.('a,button,input,select,textarea');
          if(!el?.id)return;
          const nonEmpty='value' in el?String(el.value??'').length>0:true;
          void window.__prismCaptureControl(el.id,event,el.tagName,nonEmpty);
        };
        for(const type of ['click','input','change']){
          document.addEventListener(type,e=>report(type,e.target),true);
        }
        document.addEventListener('keydown',e=>{
          if(e.key==='Enter')report('keydown',e.target);
        },true);
      });
      page.on('response',response=>{
        const task=handleResponse(response,origin).finally(()=>pending.delete(task));
        pending.add(task);
      });
    },
    async observeView(page,origin,control){
      const spec=specs.get(control);
      const url=new URL(page.url());
      assert.equal(url.origin,origin);
      if(control==='/oauth/authorize#ksel'){
        await this.flush();
        const request=navigation.get(page),proof=selectors.get(request);
        assert.ok(proof&&url.pathname===spec.path&&new URL(request.url()).search===url.search);
        const select=page.locator('select#ksel');
        assert.ok(await select.isVisible());
        assert.ok(await select.evaluate(el=>Array.from(el.options).some(o=>!o.disabled&&o.value.trim())));
        assert.equal(navigation.get(page),request);
        const reqUrl=new URL(request.url());
        authorizeMeta={
          clientId:reqUrl.searchParams.get('client_id'),
          redirectUri:reqUrl.searchParams.get('redirect_uri'),
        };
        extra.set(control,{...proof,selector:'ksel',visible:true});
      }else if(spec?.kind==='fragment'){
        assert.equal(url.hash,control);
        extra.set(control,{...spec,fragment:url.hash});
      }else{
        assert.equal(spec?.kind,'render');
        const element=page.locator(spec.tag+'[id="'+control+'"]');
        assert.equal(await element.count(),1);
        assert.ok(await element.isVisible());
        extra.set(control,{...spec,visible:true});
      }
    },
    async flush(){
      while(pending.size){
        await Promise.allSettled([...pending]);
      }
    },
    j28Observation(){
      return {
        authorize:authorizeMeta?{...authorizeMeta}:null,
        pairs:[...accounts.values()].map(({identity,auth})=>({
          subjectSha256:identity.subjectSha256,
          bearerHash:auth?.bearerHash??null,
          hasPkce:Boolean(auth?.hasPkce),
          clientId:auth?.clientId??null,
          redirectUri:auth?.redirectUri??null,
          aud:auth?.aud??null,
          subjectMatchesClaim:Boolean(auth?.subjectMatchesClaim),
        })),
        verifiedProviders:[...verifiedProviders.values()].map(row=>({...row})),
      };
    },
    evidenceForStep(control,journey){
      if(control==='workspaceDraftArtifact'&&draftParts)return draftParts.evidence(draftQueue?.queue);
      if(control==='workspaceDrafts'&&draftQueue&&journey==='J-29-zero-host-web-agent-release-handoff'){
        return {kind:'operation',...draftQueue.proof};
      }
      if(extra.has(control))return extra.get(control);
      if(controls.has(control))return {kind:'control',...controls.get(control)};
      if(operations.has(control))return {kind:'operation',...operations.get(control)};
      return null;
    },
  };
}

export function sealJourneyObservation({store,subject,spec,sessionRec,readbackRec,facts={},observed}){
  assert.ok(store&&typeof store.writeCanonical==='function','Missing evidence store');
  assert.ok(spec&&typeof spec.id==='string'&&Array.isArray(spec.steps)&&typeof spec.postcondition==='string','Invalid journey spec');
  assert.notEqual(sessionRec.id,readbackRec.id,'Action and readback sessions must be distinct');
  for(const [name,rec] of [['action',sessionRec],['readback',readbackRec]]){
    assert.equal(rec.clean,true,name+' session must be clean');
    assert.equal(rec.ledgerError,null,name+' session observed invalid ledger header: '+rec.ledgerError?.message);
    assert.equal(rec.responsesOffLedger,0,name+' session read off the ledger');
    assert.equal(rec.pageErrors.length,0,name+' session recorded page errors: '+rec.pageErrors.join('; '));
    assert.ok(rec.ledgerHeaders.length>0,name+' session captured zero x-prism-ledger headers');
  }
  assert.ok(observed&&typeof observed==='object'&&!Array.isArray(observed)&&Object.keys(observed).length>0,
    'Observed outcome must be a non-empty plain object');
  same(observed.facts??{},facts,'observed.facts must match record.facts');

  function captureSteps(rec,controls){
    const missing=[];
    const steps=[];
    for(const control of controls){
      const ev=rec.evidenceForStep(control,spec.id);
      if(!ev){missing.push(control);continue}
      const evRecord=store.writeCanonical({
        type:'prism.browser.step-evidence.v1',
        id:spec.id,
        session:rec.id,
        control,
        ...ev,
      });
      const trace=store.writeCanonical({
        id:spec.id,
        subject,
        session:rec.id,
        control,
        observed:true,
        evidence:evRecord.hash,
      });
      steps.push({control,observed:true,trace:trace.hash});
    }
    assert.equal(missing.length,0,'Missing required journey step evidence for '+spec.id+': '+missing.join(', '));

    return steps;
  }
  const steps=captureSteps(sessionRec,spec.steps);
  const readbackSteps=spec.id==='J-28-multi-account-oidc-and-chatgpt-mcp-auth'
    ?captureSteps(readbackRec,spec.steps.filter(control=>control.startsWith('/mcp#'))):[];
  const sessionTrace=store.writeCanonical({
    id:spec.id,
    subject,
    session:sessionRec.id,
    postcondition:spec.postcondition,
    observed,
  });
  const readbackTrace=store.writeCanonical({
    id:spec.id,
    subject,
    session:readbackRec.id,
    postcondition:spec.postcondition,
    observed,
  });
  const traceIds=[sessionTrace.hash,readbackTrace.hash,...[...steps,...readbackSteps].map(s=>s.trace)];
  assert.equal(new Set(traceIds).size,traceIds.length,'Session, readback, and step traces must be pairwise distinct');

  const record=store.writeCanonical({
    type:'prism.browser.observation.v1',
    subject,
    id:spec.id,
    postcondition:spec.postcondition,
    facts,
    session:{
      id:sessionRec.id,
      clean:true,
      ledgerHeaders:[...sessionRec.ledgerHeaders],
      passed:true,
      trace:sessionTrace.hash,
    },
    readback:{
      id:readbackRec.id,
      clean:true,
      ledgerHeaders:[...readbackRec.ledgerHeaders],
      passed:true,
      trace:readbackTrace.hash,
      ...(readbackSteps.length?{steps:readbackSteps}:{}),
    },
    steps,
  });
  const expectedOutcome=sha(canonical({id:spec.id,postcondition:spec.postcondition,observed}));
  return {
    row:{id:spec.id,expectedOutcome,receipt:record.hash},
    recordHash:record.hash,
    sessionTrace:sessionTrace.hash,
    readbackTrace:readbackTrace.hash,
  };
}

export function writeReviewIndex({store,subject,engine,rows}){
  assert.ok(enginePattern.test(engine),'Engine must match "Chromium X.Y.Z.W", got: '+engine);
  assert.ok(Array.isArray(rows),'Review rows must be an array');
  const seen=new Set();
  for(const row of rows){
    assert.ok(policy.browser.includes(row.id),'Unexpected journey id in review index: '+row.id);
    assert.ok(!seen.has(row.id),'Duplicate journey id in review index: '+row.id);
    seen.add(row.id);
    hex64(row.receipt);
    hex64(row.expectedOutcome);
  }
  const index={type:'prism.browser.review.v1',subject,engine,rows};
  const written=store.writeNamed('review.json',index);
  return {reviewPin:written.hash,bytes:written.bytes,index};
}
