import {sharedEnrollmentImage,requestReviewImage,projectionReviewImage,workerReviewImage,combinedEnrollmentImage} from '../verifier/signing-journey.mjs';
// Independent review of the three worker groups serveGraphPreview,
// runKernelRequest and renderBootstrapAnchorHtml. This branch wrote none of
// them. Every answer is worked out again here from the models and compared.
// node tests/worker-dispatch-review.mjs [sessions] [--flow|--loop|--build|--page]
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {openDispatch,reviewedDispatch} from '../verifier/worker-dispatch.mjs';

const args=process.argv.slice(2),parts=args.filter(a=>a.startsWith('--')&&!/^--(change|image)=/.test(a)),on=name=>!parts.length||parts.includes(name),count=Number(args.find(a=>/^\d+$/.test(a))??4000);
const sha=x=>createHash('sha256').update(x).digest('hex'),edge='/artifacts/edge-translator-shim.js';
// The common input, the build with the corrected recovery page, and on top of
// it the build with the worker's decisions in the model.
import {recoveryPolicyImage,sharedInteractionsImage} from '../verifier/proposal-decisions.mjs';
const name=args.includes('--recovery')?'recovery-page':args.find(a=>a.startsWith('--image='))?.slice(8)??'issuer-transport',recovery=name!=='issuer-transport',reviewedWorker=name==='shared-interactions'||name==='recovery-policy'||name==='shared-enrollment'||name==='request-review'||name==='projection-review'||name==='worker-review'||name==='combined-enrollment',modeled=name==='edge-dispatch'||reviewedWorker;
const raw=readFileSync('build/'+name+'.json');
assert.equal(sha(raw),{'issuer-transport':'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','recovery-page':'f78d6e9fb7e77d43624a8252b45fbc95604b0452eef383f8a0f5983b03ba0e9e',
 'shared-interactions':sharedInteractionsImage,'recovery-policy':recoveryPolicyImage,
 'shared-browser':'51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb',
 'shared-enrollment':sharedEnrollmentImage,'request-review':requestReviewImage,'projection-review':projectionReviewImage,'worker-review':workerReviewImage,'combined-enrollment':combinedEnrollmentImage,'edge-dispatch':'0236dabf2bb9051482a4ba283433bbc1d90ddc1be7de3113205075f20d11d4f1'}[name]);
const image=JSON.parse(raw),original=image.assets[edge].bodyText;
const source=JSON.parse(image.assets['/artifacts/prism-workspace-source.json'].bodyText),{runtime}=source;
// Changes that the comparisons below must notice, each in a reviewed adapter
// or in a rule around it. --refusals runs them all.
const changes=[
 ['--loop',"const reject=status=>new Response(null,{status,headers})","const reject=status=>new Response(null,{status:200,headers})"],
 ['--loop',"()=>'<body>'+details","'<body>'+details"],
 ['--build',"if(!target)return {error:'UNKNOWN_PRISM'};","if(!target)target=machines[0];"],
 ['--build',"if(actual!==expected)throw Error('Transition mismatch in '+machine.prism);",""],
 ['--build',"const expected=edge?offset+states.indexOf(edge.to):-1;","const expected=edge?states.indexOf(edge.to):-1;"],
 ['--build',"get:()=>deny","get:()=>()=>0"],
 ['--build',"a.generated!==true||a.releaseReady!==false||c.length!==a.bundleBytes","a.generated!==true||c.length!==a.bundleBytes"],
 ['--build',"c.length!==a.bundleBytes||\nhash(c)!==a.bundleBlake3||","c.length!==a.bundleBytes||"],
 ['--build',"if(bytes.length!==a.kernel.bytes||hash(bytes)!==a.kernel.blake3||\nbundle.manifest.blake3!==a.kernel.blake3||","if(bytes.length!==a.kernel.bytes||"],
 ['--build',"if(hash(TE.encode(text))!==a.outputs[path])throw Error('Unverified model');",""],
 ['--build',"a.outputs[path]!==a.sourceBlake3||JSON.stringify(d)","JSON.stringify(d)"],
 ['--build',"path=>execute({op:'fetch_cid',path})","path=>({ok:true})"],
 ['--build',"if(!item||item.key!==key)throw Error('Changed external read');",""],
 ['--build',"if(tape.length)throw Error('External reads omitted');",""],
 ['--build',"i.includes(eff.url)","eff.url.startsWith(i[1])"],
 ['--flow',"/^[A-Za-z0-9_-]{43}$/.test(k)&&",""],
 ['--flow',"&&bytesToB64(b64ToBytes(k,true),true)===k;",";"],
 ['--flow',"if(route.write&&writes++)return","if(false)return"],
 ['--loop',".text().catch(()=>\"\")",".text()"],
 ['--page',"html+='<dt>'+esc(label)+'</dt><dd>'+esc(facts[key])+'</dd>'","html+='<dt>'+esc(label)+'</dt><dd>'+(facts[key]??'')+'</dd>'"],
 ['--page','"<div>" + esc(edgeDisplay.offline.tag) + ": <code id=\\"lt\\">"+ esc(ledgerTag)','"<div>" + esc(edgeDisplay.offline.tag) + ": <code id=\\"lt\\">"+ ledgerTag'],
 ['--page',"(man.dynamicPrefixes||[]).some((p)=>url.pathname.startsWith(p))","(man.dynamicPrefixes||[]).some((p)=>url.pathname.includes(p.slice(1)))"]
];
// The same for the build with the rules in the model.
const modelChanges=[
 ['--loop',"every(([d,e])=>c[d]===e)","every(()=>true)"],
 ['--loop',"if(!dispatchFits(u,c,B))continue;let h","let h"],
 ['--loop',"if(d instanceof Response)h=d;break;",";break;"],
 ['--loop',"('\"','&quot;')","('\"','\"')"],
 ['--build',"a.ledger.some(h=>releaseModel.ledger.origin+releaseModel.ledger[h]===d.url)","a.ledger"],
 ['--build',"d.method===a.method&&",""],
 ['--build',"if(!c.known.has(e))throw Error('Testnet needs an unavailable publisher input');",""],
 ['--build',"if(!b||b.key!==e)throw Error('Changed external read');",""],
 ['--page',"if(j!==PRIVATE_DIRECTORY.path)break;",""],
 ['--page',"(!e.query||f.searchParams.has(e.query))","true"],
 ['--page',"y!=='gateway'&&m===\"HEAD\"?null:",""]
];
if(['shared-enrollment','request-review'].includes(name))modelChanges.push(
 ['--loop','b.status===policy.grant.status','true'],
 ['--loop','b.ops?.[0]?.op===effects.anchor','false'],
 ['--loop','i.headers[policy.authorization]=d[policy.grant.header]','void 0'],
 ['--loop','w<MAX_REQUEST_STEPS','w<1']
);
if(modeled)changes.splice(0,Infinity,...modelChanges);
const change=args.find(a=>a.startsWith('--change='))?.slice(9),text=change===undefined?original:original.replace(changes[change][1],()=>changes[change][2]);
for(const [i,[,from]] of changes.entries())assert.equal(original.split(from).length,2,'Change '+i);
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body;
if(parts[0]==='--refusals'){
 const {spawn}=await import('node:child_process'),shard=args.filter(a=>/^\d+$/.test(a)).map(Number),queue=[...changes.keys()].filter(i=>i%(shard[1]??1)==(shard[0]??0));let refused=0;
 assert.ok((!shard.length||shard.length===2&&shard[0]<shard[1])&&queue.length,'Empty or invalid refusal shard');
 const expected=queue.length;
 await Promise.all([0,1,2].map(async()=>{for(let i;(i=queue.shift())!==undefined;){
  const run=spawn(process.execPath,[process.argv[1],'1500',changes[i][0],'--change='+i,'--image='+name]);let out='';run.stderr.on('data',d=>out+=d);
  const code=await new Promise(r=>run.on('close',r));if(code===1&&!/SyntaxError|ReferenceError/.test(out))refused++;else console.log('Not refused',i,changes[i][1],out.slice(0,400));
 }}));
 console.log({refused});process.exit(refused===expected?0:1);
}
// Each reviewed or open function occurs in this worker, at its place.
if(change===undefined&&!modeled){
 const {runtimeReview}=await import('../verifier/runtime-interface.mjs');
 const groups=['serveGraphPreview','runKernelRequest','renderBootstrapAnchorHtml'];
 const rows=runtimeReview(image).callbacks.modules.find(m=>m.path===edge).rows.filter(r=>groups.includes(r.entry));
 const listed=reviewed=>rows.flatMap(r=>r.callbacks.filter(c=>!!c.reviewed===reviewed).map(c=>[r.entry,c.name,c.sha256].join()));
 assert.deepEqual(listed(false).sort(),openDispatch.map(r=>recovery&&r[1]==='renderBootstrapAnchorHtml'
   ?[r[0],r[1],'4376ebaa209086a12d83d53583781710b2fe5632aff34eb3cbe48f8220b51931'].join():r.join()).sort());
 for(const row of reviewedDispatch)assert.ok(listed(true).includes(row.slice(0,3).join()),row[1]);
}
// The functions around the reviewed ones are replaced by recorders.
const doubles=['runKernelRequest','compareIsolated','runSavedMachine','createHostEnv','instantiateKernel','execEffect','openGrant','finishGrant','renderConsent','identityRequest',
 'projectionRequest','runWorkspaceFlow','signDraftContent','serveGraphPreview','resolveDnsAuthority','resolveEdgeKernel','resolveIpnsCid','resolveChunkedAsset','fetchImmutable','renderBootstrapAnchorHtml'];
const own=['executeMachine','renderPublisherView','workspaceProtocol','edgeDisplay','edgeCalls','PRIVATE_DIRECTORY','ISSUER','INTEROP','HOST_HDR','DATA_CACHE','DirectoryUnavailable','MAX_REQUEST_STEPS','releaseModel'];
// Each suite replaces exports. Reusing an import URL would leave the
// previous suite's substitutes installed when all suites run together.
let instance=0;
const load=async(change=x=>x)=>import('data:text/javascript;base64,'+Buffer.from(change(text)+'\nexport {'+[...doubles,...own].join(',')+'};export const swap={'+doubles.map(n=>n+':f=>{'+n+'=f}').join(',')+'};').toString('base64')+'#suite-'+(++instance));
const rowsOf=()=>structuredClone(runtime.edgeDispatch),rowText=x=>'const edgeDispatch='+JSON.stringify(x);
const withRows=part=>load(t=>{const from=rowText(runtime.edgeDispatch);assert.equal(t.split(from).length,2);return t.replace(from,()=>rowText({...rowsOf(),...part}))});
const chance=p=>Math.random()<p,pick=(...x)=>x[Math.floor(Math.random()*x.length)],seen={},saw=k=>{seen[k]=(seen[k]??0)+1};
const plain=()=>({alloc:x=>({h:x}),get:h=>h?.h,attach(){},imports:{}});
const readable=async r=>r&&({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()});

if(on('--flow')){
 const other=structuredClone(runtime.workspaceProtocol);
 Object.assign(other,{endpoint:'/other',method:'PUT',version:'2.1',call:'other/call',draft:'other_draft',defaults:['x'],steps:3});
 other.channels={a:{effect:'compare'},b:{effect:'execute',flow:true},c:{effect:'draft',write:true},d:{effect:'draft',write:false,recover:'back'},e:{effect:'sameTool',auth:true},f:{effect:'public'},g:{effect:'unknown'}};
 const marker='const workspaceProtocol='+JSON.stringify(runtime.workspaceProtocol);assert.equal(text.split(marker).length,2);
 const key=n=>Buffer.alloc(32,n).toString('base64url');assert.equal(key(1).at(-1),'E'); // The same 32 bytes also decode from ...F.
 // With the rows in the model, also a model that spells the key, the marker and
 // every refusal differently. The sessions stay the same, and are respelled.
 const spelled=x=>x.replaceAll('draftKey','dk').replaceAll('x-uor-draft-key','x-dk').replaceAll('"instance"','"only"').replaceAll('\\"instance\\"','\\"only\\"'),back=x=>x.replaceAll('x-dk','x-uor-draft-key').replaceAll('"only"','"instance"').replaceAll('"Z_','"');
 const renamed=async()=>{
  const flow={...rowsOf().flow,draftKey:{field:'dk',header:'x-dk'},alone:'only',notification:207};flow.refusals=Object.fromEntries(Object.entries(flow.refusals).map(([k,v])=>[k,'Z_'+v]));
  return withRows({flow});
 };
 for(const [label,rules,host] of [['current',runtime.workspaceProtocol,await load()],['other',other,await load(t=>t.replace(marker,()=>'const workspaceProtocol='+JSON.stringify(other)))],...modeled?[['renamed',runtime.workspaceProtocol,await renamed()]]:[]]){
  const names=Object.keys(rules.channels),part={draftId:'d',path:'/p',contentType:'t',chunkIndex:0,chunkCount:1};
  for(let n=0;n<count;n++){
   const tool=pick(rules.draft,rules.draft,...rules.defaults,'t1','t2'),k=pick(key(1),key(1),key(2),'short',key(1).slice(0,-1)+'F',key(1)+'=',undefined),h=pick(undefined,undefined,key(1),key(3));
   const fields={action:pick('put','patch_graph','put_artifact','resume_artifact','back','get'),...(chance(.2)?{instance:1}:{}),...part,contentBase64:'AA',recordUuid:'u'};
   const params={name:tool,arguments:pick({...fields,...(k===undefined?{}:{draftKey:k})},{...fields,...(k===undefined?{}:{draftKey:k})},{...fields},JSON.stringify(fields),'{',null,[1])};
   const rpc=pick(...Array(12).fill({jsonrpc:rules.version,id:pick(7,'id',7,null,1.5),method:rules.call,params}),{jsonrpc:'9',id:1,method:rules.call,params},{jsonrpc:rules.version,id:1,method:'x',params},{jsonrpc:rules.version,id:1,method:rules.call},[],null);
   const request={method:chance(.96)?rules.method:'GET',pathname:chance(.96)?rules.endpoint:'/graphql',bodyText:chance(.98)?JSON.stringify(rpc):'{',headers:{...(chance(.8)?{authorization:'Bearer a'}:{}),...(h?{'x-uor-draft-key':h}:{})}};
   const script=Array.from({length:rules.steps+1},()=>({plan:pick(...Array(14).fill(0).map(()=>({invoke:{name:pick(tool,tool,'t9'),arguments:{...part,contentBase64:'AA'}},state:{s:Math.random()}})),{result:{done:1}},{error:'E'},{error:'E',reference:'r'},{invoke:{name:'x'}},{invoke:{arguments:{}}},null,5),
    permit:pick(...Array(12).fill(0).map(()=>({channel:pick(...names),...(chance(.2)?{useRetained:true}:{}),...(chance(.2)?{retainReply:true}:{}),...(chance(.2)?{isolated:true}:{}),...(chance(.2)?{requireReply:true}:{})})),{error:'NO'},{channel:'missing'},{channel:'constructor'},{},null),
    fail:chance(.06),
    call:{status:pick(200,200,200,200,200,200,401,403,500),json:chance(.95),id:chance(.96),error:chance(.04),tool:chance(.08),reply:pick({},{code:'X'},undefined,{...part,contentBase64:'AA',stored:true,found:true,sealed:true,durable:true,visibility:'private',rekorUuid:'u'},{...part,contentBase64:'AA',stored:true,found:true,sealed:true,durable:true,visibility:'private',rekorUuid:'u'},{...part,contentBase64:'AB',stored:true,found:true,sealed:true,durable:true,visibility:'public',rekorUuid:'u'})}}));
   // Some sessions begin with two good steps, each on a channel that may write.
   if(chance(.2)){const writing=names.filter(name=>rules.channels[name].write);for(const step of script.slice(0,2)){step.plan={invoke:{name:rules.draft,arguments:{...part,contentBase64:'AA'}},state:{s:1}};step.permit={channel:pick(...writing)};step.fail=false;Object.assign(step.call,{status:200,json:true,id:true,error:false,tool:false,reply:{...part,contentBase64:'AA',stored:true,found:true,sealed:true,durable:true,visibility:'private',rekorUuid:'u'}})}}
   const answer=(id,data,isError)=>({kind:'answer',id,data,isError});
   // What should happen, in this review's own words.
   const run=()=>{
    const log=[],end=x=>({log,...x});
    if(request.method!==rules.method||request.pathname!==rules.endpoint)return end({kind:'none'});
    let call;try{call=JSON.parse(request.bodyText)}catch{return end({kind:'none'})}
    if(!call||call.jsonrpc!==rules.version||call.method!==rules.call||!call.params)return end({kind:'none'});
    let given=call.params.arguments;if(typeof given==='string'){try{given=JSON.parse(given)}catch{given=null}}
    if(given===null||typeof given!=='object'||Array.isArray(given)){if(!rules.defaults.includes(call.params.name))return end({kind:'none'});given={}}
    const inBody=given.draftKey,rest={...given};delete rest.draftKey;
    const held=request.headers['x-uor-draft-key']??inBody,valid=x=>typeof x==='string'&&/^[\w-]{43}$/.test(x)&&Buffer.from(x,'base64url').toString('base64url')===x;
    const bad=code=>end(answer(call.id,{code},true)),clash=inBody!==undefined&&inBody!==held;
    if(call.params.name===rules.draft&&['put','patch_graph','put_artifact'].includes(rest.action)&&(held!==undefined&&!valid(held)||clash))return bad('INVALID_DRAFT_KEY');
    let state={phase:'start'},reply,kept,writes=0;
    for(const [step,{plan,permit,fail,call:back}] of script.slice(0,rules.steps).entries()){
     log.push(['dispatch',{name:call.params.name,arguments:rest},state,reply]);
     if(plan===null&&step===0)return end({kind:'none'});
     if(plan===null||typeof plan!=='object')return bad('INVALID_WORKSPACE_FLOW');
     if(typeof call.id!=='string'&&!Number.isSafeInteger(call.id))return end({kind:'accepted'});
     if(plan.error)return end(answer(call.id,plan.reference?{code:plan.error,reference:plan.reference}:{code:plan.error},true));
     if(plan.result)return end(answer(call.id,plan.result,false));
     if(!plan.invoke?.arguments||!plan.state)return bad('INVALID_WORKSPACE_FLOW');
     log.push(['permit',step,writes,reply]);
     if(permit?.error)return bad(permit.error);
     const way=permit&&Object.hasOwn(permit,'channel')&&Object.hasOwn(rules.channels,permit.channel)?rules.channels[permit.channel]:undefined;
     if(!way)return bad('WORKSPACE_CALL_DENIED');
     if(way.effect==='compare'){
      log.push(['compare',permit.useRetained?kept:reply,plan.invoke.arguments,!!permit.isolated||'instance' in rest]);
      if(fail)return bad('REVISION_REPLAY_FAILED');reply={compared:step};kept=undefined;state=plan.state;continue;
     }
     if(way.effect==='execute'){log.push(['execute',reply,plan.invoke.arguments,way.flow]);if(fail)return bad('REVISION_EXECUTION_MISMATCH');reply={executed:step};state=plan.state;continue}
     const sent={'content-type':'application/json'},signedIn=request.headers.authorization;
     if(way.effect==='draft'){
      if(call.params.name!==rules.draft||plan.invoke.name!==rules.draft)return bad('WORKSPACE_CALL_DENIED');
      if(!signedIn)return bad('AUTHENTICATION_REQUIRED');
      if(!valid(held)||clash)return bad('INVALID_DRAFT_KEY');
      if(way.write){if(writes>0)return bad('WORKSPACE_WRITE_DENIED');writes=1}
      sent.authorization=signedIn;sent['x-uor-draft-key']=held;
     }else if(way.effect==='sameTool'){
      if(plan.invoke.name!==call.params.name)return bad('WORKSPACE_CALL_DENIED');
      if(way.auth&&!signedIn)return bad('AUTHENTICATION_REQUIRED');if(signedIn)sent.authorization=signedIn;
     }else if(way.effect!=='public')return bad('WORKSPACE_CALL_DENIED');
     state=plan.state;if(permit.retainReply)kept=reply;
     log.push(['request',sent,{jsonrpc:rules.version,method:rules.call,id:call.id,params:plan.invoke}]);
     const okay=back.status===200;
     if(way.effect==='sameTool'&&!okay)return end({kind:'passed',status:back.status});
     if(!back.json)return bad('WORKSPACE_CALL_FAILED');
     if(!back.id)return bad('WORKSPACE_CALL_FAILED');
     if(back.error||!okay)return bad([401,403].includes(back.status)?'WORKSPACE_ACCESS_DENIED':'WORKSPACE_CALL_FAILED');
     reply=back.reply;const same=(...ks)=>ks.every(x=>reply?.[x]===({...part,contentBase64:'AA'})[x]),sealed=reply?.sealed===true&&reply?.durable===true&&reply?.visibility==='private';
     if(way.recover&&rest.action===way.recover&&(back.tool||!(sealed&&reply.found===true&&same('draftId','path','contentType','chunkIndex','chunkCount','contentBase64')&&reply.rekorUuid==='u')))return bad('PRIVATE_RECOVERY_MISMATCH');
     if(way.write&&!back.tool&&!(sealed&&reply.stored===true&&same('draftId','path','contentType','chunkIndex','chunkCount')))return bad('REVISION_CONFIRMATION_MISMATCH');
     if(back.tool&&(!way.recover||permit.requireReply))return bad(reply?.code||'WORKSPACE_CALL_FAILED');
    }
    return bad('WORKSPACE_FLOW_LIMIT');
   };
   const want=structuredClone(run()),log=[];let at=-1;const E={},I='cid',url=new URL('https://a.test'+rules.endpoint);
   host.swap.compareIsolated(async(e,a,g,isolated)=>{assert.equal(e,E);log.push(['compare',a,g,isolated]);if(script[at].fail)throw Error();return {compared:at}});
   host.swap.runSavedMachine(async(e,a,b,flow)=>{assert.equal(e,E);log.push(['execute',a,b,flow]);if(script[at].fail)throw Error();return {executed:at}});
   host.swap.runKernelRequest(async(e,i,r,u,internal)=>{
    assert.deepEqual([e,i,u,internal,r.method,r.url],[E,I,url,true,rules.method,url.href]);const body=JSON.parse(await r.text());log.push(['request',Object.fromEntries(r.headers),body]);
    const b=script[at].call,payload={jsonrpc:'2.0',id:b.id?body.id:'other',...(b.error?{error:{}}:{result:{structuredContent:b.reply,...(b.tool?{isError:true}:{})}})};
    return new Response(b.json?JSON.stringify(payload):'<',{status:b.status});
   });
   const api={workspace_dispatch:(j,p)=>{at++;log.push(['dispatch',j.h,p.h.state,p.h.reply]);return {h:script[at].plan}},workspace_permit:(j,p)=>{log.push(['permit',p.h.step,p.h.writes,p.h.reply]);assert.deepEqual(p.h.plan,script[at].plan);return {h:script[at].permit}}};
   const twist=label==='renamed',r=await host.runWorkspaceFlow(E,I,url,twist?{...request,bodyText:spelled(request.bodyText),headers:JSON.parse(spelled(JSON.stringify(request.headers)))}:request,plain(),api);
   const {log:expectedLog,...shape}=want;let got;
   if(!r)got={kind:'none'};else if(r.status===(twist?207:202))got={kind:'accepted'};else if(shape.kind==='passed')got={kind:'passed',status:r.status};
   else{const b=JSON.parse(twist?back(await r.text()):await r.text());assert.deepEqual([r.headers.get('cache-control'),r.headers.get('content-type'),b.jsonrpc],['private, no-store','application/json',modeled?rules.version:'2.0']);assert.equal(twist?b.result.content[0].text.replaceAll('"Z_','"'):b.result.content[0].text,JSON.stringify(b.result.structuredContent));got=answer(b.id,b.result.structuredContent,!!b.result.isError)}
   assert.deepEqual(JSON.parse(JSON.stringify(got)),JSON.parse(JSON.stringify(shape)),JSON.stringify([request,script]));
   assert.deepEqual(JSON.parse(twist?back(JSON.stringify(log)):JSON.stringify(log)),JSON.parse(JSON.stringify(expectedLog)));
   saw(label+' '+(shape.data?.code??shape.kind));
  }
 }
}

const readsOnly=m=>m==='GET'||m==='HEAD';
if(on('--loop')){
 const host=await load(),{edgeCalls,INTEROP,HOST_HDR,DATA_CACHE,DirectoryUnavailable,MAX_REQUEST_STEPS}=host,real=host.runKernelRequest,realPreview=host.serveGraphPreview;
 const timers=new Map();let made=0;const setReal=globalThis.setInterval,clearReal=globalThis.clearInterval;
 globalThis.setInterval=(f,ms)=>{timers.set(++made,[f,ms]);return made};globalThis.clearInterval=id=>void timers.delete(id);
 for(let n=0;n<count;n++){
  // The loop: hand the request to the model, run each effect it names, and
  // return its answer. Only the three listed effects are handled here.
  const log=[],bundle={compiled:{c:1},assets:new Map()},internal=chance(.3),path=pick('/mcp','/','/x',INTEROP.route),hostName=pick('a.test','x.workers.dev'),method=pick('GET','POST','HEAD','PUT','OPTIONS');
  const url=new URL('https://'+hostName+path+pick('','?a=1&b=2&a=3','?candidate=1')),body=pick('','x','{"a":1}'),lost=chance(.05);
  const request=new Request(url,{method,headers:{'X-A':'1',authorization:'Bearer z'},...(['GET','HEAD'].includes(method)?{}:{body})});
  if(lost)request.text=()=>Promise.reject(Error('body gone')); // The connection ends while the body is read.
  const early=pick('identity','flow','grant',...Array(9).fill('none')),grant=pick(undefined,undefined,{header:'Bearer g'},{use:{},header:'Bearer u'},{use:{}});
  const steps=Math.floor(Math.random()*4)+(chance(.02)?60:0),effects=Array.from({length:steps},(_,i)=>pick({op:'fetch',i},{op:'draft_anchor',i},{op:'batch',ops:[{op:'draft_anchor',i},{op:'fetch',i}]},{op:'batch',ops:[{op:'fetch',i}]}));
  const last=pick(null,{op:'consent',c:1},...Array(9).fill(0).map(()=>({op:'respond',...pick({status:200},{status:404},{},{status:200}),...pick({body:'text'},{bodyBase64:'aGk='},{},{body:'data: 1\n\n'}),...pick({headers:{'content-type':'text/event-stream'}},{headers:{'content-type':'application/json'}},{}),...pick({},{},{invalidateAllCache:true},{invalidateCacheKeys:['k1','k3']},{invalidateCacheKey:'k2'})})));
  if(last&&[204,304].includes(last.status))delete last.body;
  const down=chance(.04)&&steps?pick('directory','other'):null,at=down?Math.floor(Math.random()*Math.min(steps,MAX_REQUEST_STEPS)):-1;let made=0;
  DATA_CACHE.clear();for(const k of ['k1','k2','k3'])DATA_CACHE.set(k,1);
  const marker=name=>({name}),queue=[...effects,last];let index=0;
  const api={edge_init:h=>{log.push(['init',structuredClone(h.h)]);return {h:queue[index++]}},edge_step:h=>{log.push(['step',h.h]);return {h:queue[index++]}}};
  for(const [k,name] of Object.entries(edgeCalls.exports))api[name]=(a,b)=>({h:[k,a.h,b.h]});
  host.swap.createHostEnv(plain);host.swap.instantiateKernel(async c=>{assert.equal(c,bundle.compiled);return {exports:api}});
  host.swap.serveGraphPreview((...a)=>{assert.deepEqual(a,[bundle,'cid',url,method]);return 'preview'});
  host.swap.projectionRequest(()=>'projection');
  host.swap.identityRequest(async(b,c,u,claims)=>{log.push(['identity',claims(1,2)]);return early==='identity'?'identity':null});
  host.swap.openGrant(async(b,session,f,permits)=>{log.push(['grant',session(1,2),permits(3,4),f.method]);return early==='grant'?new Response(null,{status:401}):grant});
  host.swap.runWorkspaceFlow(async(b,d,u,f,a,e)=>{assert.equal(e,api);log.push(['flow']);return early==='flow'?'flow':null});
  host.swap.signDraftContent(async(eff,finalize)=>({op:'signed',i:eff.i,f:finalize(5,6)}));
  host.swap.renderConsent(e=>['consent',e]);host.swap.finishGrant(async(b,s,g,e)=>{assert.equal(g,grant);return ['finished',e,s(1,2)]});
  host.swap.execEffect(async(eff,d,b,authorization)=>{assert.deepEqual([d,b,authorization],['cid',bundle,grant?.header??'Bearer z']);log.push(['effect',eff]);if(made++===at)throw down==='directory'?new DirectoryUnavailable():Error('other');return {did:eff.op}});
  let got,failed;try{got=await real(bundle,'cid',request,url,internal)}catch(error){failed=error.message}
  // Expected.
  const expected=[],sign=e=>({op:'signed',i:e.i,f:['finalize',5,6]});let want,wantFail;
  const go=()=>{
   if(path==='/'&&url.searchParams.has('candidate'))return 'preview';
   if(!internal){if(path===INTEROP.route)return 'projection';expected.push(['identity',['claims',1,2]]);if(early==='identity')return 'identity'}
   expected.push(['grant',['session',1,2],['permits',3,4],method]);if(early==='grant')return {status:401};
   if(!internal){expected.push(['flow']);if(early==='flow')return 'flow'}
   expected.push(['init',{method,origin:'https://'+(hostName==='a.test'?'a.test':'prism.uor.foundation'),pathname:path,search:url.search,headers:{...Object.fromEntries(request.headers),...(grant?.header?{authorization:grant.header}:{})},query:Object.fromEntries(url.searchParams),bodyText:lost||['GET','HEAD','OPTIONS'].includes(method)?'':body}]);
   for(let i=0;i<MAX_REQUEST_STEPS;i++){
    let e=queue[i];
    if(e===null){wantFail='Null effect from edge kernel';return}
    if(e.op==='consent')return ['consent',e];
    if(e.op==='respond')return grant?.use&&e.status===200?['finished',e,['session',1,2]]:{answer:e};
    if(e.op==='draft_anchor')e=sign(e);else if(e.op==='batch'&&e.ops[0].op==='draft_anchor')e={...e,ops:[sign(e.ops[0]),...e.ops.slice(1)]};
    expected.push(['effect',e]);
    if(i===at){if(down==='other'){wantFail='other';return}return {status:503,down:true}}
    expected.push(['step',{did:e.op}]);
   }
   wantFail='Effect step limit exceeded';
  };
  want=go();assert.equal(failed,wantFail);assert.deepEqual(log,expected);
  if(wantFail){saw('loop '+wantFail);continue}
  if(!(got instanceof Response)){assert.deepEqual(got,want);saw('loop '+(Array.isArray(want)?want[0]:want));continue}
  if(want.down){assert.deepEqual([got.status,got.headers.get('cache-control'),await got.json()],[503,'no-store',{error:'PUBLISHER_DIRECTORY_UNAVAILABLE'}]);saw('loop directory');continue}
  if(!want.answer){assert.equal(got.status,want.status);saw('loop grant');continue}
  const e=want.answer,left=['k1','k2','k3'].filter(k=>DATA_CACHE.has(k));
  assert.deepEqual(left,e.invalidateAllCache?[]:e.invalidateCacheKeys?['k2']:e.invalidateCacheKey?['k1','k3']:['k1','k2','k3']);
  assert.equal(got.status,e.status??200);for(const [k,v] of Object.entries(e.headers??HOST_HDR))assert.equal(got.headers.get(k),v);
  const words=e.bodyBase64?'hi':e.body??null;
  if(e.headers?.['content-type']==='text/event-stream'&&words!==null){
   assert.equal(timers.size,1);const [id,[tick,ms]]=[...timers][0];assert.equal(ms,edgeCalls.streamKeepaliveMs);tick();
   const reader=got.body.getReader(),read=async()=>new TextDecoder().decode((await reader.read()).value);
   assert.deepEqual([await read(),await read()],[words,': keepalive\n\n']);await reader.cancel();assert.equal(timers.has(id),false);saw('loop stream');
  }else{assert.equal(await got.text(),words??'');saw('loop answer')}
  assert.equal(timers.size,0);
 }
 globalThis.setInterval=setReal;globalThis.clearInterval=clearReal;
 // The preview: the model picks the candidate and the page only shows it.
 const {preview}=runtime.edgeDisplay,id='a'.repeat(80),escaped=x=>x.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);
 for(let n=0;n<count;n++){
  const method=pick('GET','GET','GET','HEAD','POST'),ids=pick([id],[id],[id],[id],[],[id,id],['A'.repeat(80)],['a'.repeat(79)]),url=new URL('https://a.test/?'+ids.map(x=>'candidate='+x).join('&'));
  const reply=pick(...Array(12).fill('ok'),'status','json','rows','throw'),view=pick(...Array(12).fill(0).map(()=>({candidateUuid:id,revision:'b'.repeat(64),heading:pick('H','<b>"&$&'),notice:pick('N','$1</p>'),x:'</pre><script>'})),null,{candidateUuid:'c',revision:'b'.repeat(64)},{candidateUuid:id,revision:'x'});
  const shell=pick(...Array(12).fill('<html><body><p>'),undefined,'<html>',Buffer.from([255])),bundle={compiled:{},assets:new Map(shell===undefined?[]:[[preview.shell,{body:Buffer.from(shell)}]])},rows={workspace:{version:'v'},releaseProposals:[1]};
  host.swap.runKernelRequest(async(a,c,r,u)=>{
   assert.deepEqual([a,c,r.method,u.pathname,u.search,r.headers.get('authorization')],[bundle,'cid','POST','/graphql','',null]);assert.deepEqual(await r.json(),{query:'{ workspace { version revision } releaseProposals }'});
   if(reply==='throw')throw Error();return new Response(reply==='json'?'<':JSON.stringify({data:reply==='rows'?{workspace:{}}:rows}),{status:reply==='status'?500:200});
  });
  host.swap.createHostEnv(plain);host.swap.instantiateKernel(async()=>({exports:{workspace_preview:(a,b)=>{assert.deepEqual([a.h,b.h],[id,rows]);return {h:view}}}}));
  const r=await realPreview(bundle,'cid',url,method),{status}=preview;
  const want=!readsOnly(method)?status.method:ids.length!==1||!/^[a-f0-9]{80}$/.test(ids[0])?status.candidate:reply!=='ok'?status.unavailable:!view?status.absent:view.candidateUuid!==id||view.revision==='x'||typeof shell!=='string'||!shell.includes('<body>')?status.unavailable:200;
  assert.equal(r.status,want);for(const [k,v] of Object.entries(preview.headers))assert.equal(r.headers.get(k),v);
  if(want===200){
   assert.deepEqual([r.headers.get(preview.revision),r.headers.get(preview.uuid)],[view.revision,id]);const page=await r.text();
   if(method==='HEAD')assert.equal(page,'');else{
    assert.equal(page.split('<body>').length,2);assert.ok(!page.includes('<script>'));
    const start=page.indexOf('<aside'),end=page.indexOf('</aside>')+8;assert.equal(page.slice(0,start)+page.slice(end),shell);
    assert.equal(page.slice(start,end),'<aside id="graph-preview" aria-label="'+escaped(view.heading).replace(/"/g,'&quot;')+'"><details open><summary>'+escaped(view.heading)+' · <code>'+view.revision+'</code></summary><p>'+escaped(view.notice)+'</p><pre>'+escaped(JSON.stringify(view,null,2))+'</pre></details></aside>');
   }
  }else assert.equal(await r.text(),'');
  saw('preview '+want);
 }
}

if(on('--build')){
 const host=await load(),{runSavedMachine:runSaved,compareIsolated:compare,executeMachine}=host,kappa=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
 // Random machines against a table that this review fills from the model.
 for(let n=0;n<count/4;n++){
  const machines=Array.from({length:1+Math.floor(Math.random()*4)},(_,i)=>{
   const states=['s0','s1','s2'].slice(0,1+Math.floor(Math.random()*3)),transitions=[];
   for(const from of states)for(const event of ['e0','e1','e2'])if(chance(.5))transitions.push({from,event,to:pick(...states)});
   transitions.sort(()=>Math.random()-.5);return {prism:'p'+i,facets:{uml:{states,transitions}}};
  });
  const table=new Map();let cells=0;
  for(const [i,m] of machines.entries()){const {states,transitions}=m.facets.uml,events=[...new Set(transitions.map(t=>t.event))];cells+=states.length*events.length;
   for(const t of transitions)table.set((256*i+states.indexOf(t.from))+'/'+events.indexOf(t.event),256*i+states.indexOf(t.to))}
  const wrong=chance(.15)&&cells,asked={prism:pick('p0','p1','p9'),state:pick('s0','s1','s2','zz'),event:pick('e0','e1','e2','zz')};let calls=0,hostCall;
  const instantiate=async imports=>{hostCall=imports.uor_host.anything;return {exports:{workspace_transition:(s,e)=>{calls++;const v=table.get(s+'/'+e)??-1;return wrong&&calls===cells?v+1:v}}}};
  const m=machines.find(x=>x.prism===asked.prism),uml=m?.facets.uml,code=!m?'UNKNOWN_PRISM':!uml.states.includes(asked.state)?'UNKNOWN_STATE':!uml.transitions.some(t=>t.event===asked.event)?'UNKNOWN_EVENT':null;
  const next=uml?.transitions.find(t=>t.from===asked.state&&t.event===asked.event)?.to;
  let got,failed;try{got=await executeMachine(machines,asked,instantiate)}catch(error){failed=error.message}
  if(code){assert.deepEqual([got,calls],[{error:code},0]);saw('machine '+code);continue}
  assert.throws(()=>hostCall(),/host access/);assert.equal(calls,cells);
  if(wrong){assert.match(failed,/^Transition mismatch in /);saw('machine mismatch');continue}
  assert.deepEqual(got,next===undefined?{error:'TRANSITION_UNAVAILABLE'}:{prism:asked.prism,from:asked.state,event:asked.event,nextState:next,checked:cells});saw('machine '+(next?'moved':'unavailable'));
 }
 // A saved revision: the image itself, with a report like the assembler's.
 const bodyOf=a=>a.bodyText===undefined?Buffer.from(a.bodyBase64,'base64'):Buffer.from(a.bodyText),wasm=Buffer.from(image.wasmBase64,'base64');
 const report={generated:true,releaseReady:false,bundle:image,bundleBytes:raw.length,bundleBlake3:kappa(raw),sourceBlake3:image.manifest.sourceBlake3,
  kernel:{bytes:wasm.length,blake3:kappa(wasm),sha256:sha(wasm)},outputs:Object.fromEntries(Object.entries(image.assets).map(([k,a])=>[k,kappa(bodyOf(a))]))};
 assert.equal(Buffer.from(JSON.stringify(image)).equals(raw),true);
 const {instantiateKernel}=host,compiled={mod:await WebAssembly.compile(wasm)},live={compiled,assets:new Map(Object.entries(image.assets).map(([k,a])=>[k,{body:bodyOf(a),contentType:a.contentType}]))};
 const uml=source.models['/artifacts/console-ui-model.json'].builtInPrisms;let moves=0;
 for(const m of uml.slice(0,3)){const t=m.facets.uml.transitions[0],r=await runSaved(live,report,{prism:m.prism,state:t.from,event:t.event});assert.deepEqual([r.nextState,r.prism],[t.to,m.prism]);moves++}
 saw('saved machine moved');seen['saved machine moved']=moves;
 const shallow=(change)=>{const r={...report,kernel:{...report.kernel},outputs:{...report.outputs},bundle:{...image,manifest:{...image.manifest}}};change(r);return r};
 const wrongs={generated:r=>{r.generated=false},ready:r=>{r.releaseReady=true},digest:r=>{r.bundleBlake3=kappa('x')},source:r=>{r.sourceBlake3=kappa('x')},sha256:r=>{r.kernel.sha256=sha('x')},blake3:r=>{r.kernel.blake3=kappa('x')},
  bundle:r=>{r.bundle.version='x'},wasm:r=>{r.bundle.wasmBase64=Buffer.from([0]).toString('base64')},manifest:r=>{r.bundle.manifest.sha256=sha('x')}};
 const onlySaved={bytes:r=>{r.bundleBytes++},length:r=>{r.kernel.bytes++},model:r=>{r.outputs['/artifacts/console-ui-model.json']=kappa('x')},workspace:r=>{r.outputs['/artifacts/prism-workspace-source.json']=kappa('x')}};
 const onlyCompare={asset:r=>{r.outputs['/index.html']=kappa('x')},missing:r=>{r.outputs['/extra']=kappa('x')}};
 host.swap.instantiateKernel(()=>{throw Error('Reached the kernel')});
 const ask={prism:uml[0].prism,state:uml[0].facets.uml.transitions[0].from,event:uml[0].facets.uml.transitions[0].event};
 for(const [name,change] of Object.entries({...wrongs,...onlySaved})){await assert.rejects(runSaved(live,shallow(change),ask),/^Error: (Unverified|Machine definition)/,name);saw('saved refused')}
 for(const [name,change] of Object.entries({...wrongs,...onlyCompare})){await assert.rejects(compare(live,shallow(change),{a:{}}),/^Error: (Changed|Missing) revision/,name);saw('compare refused')}
 // A whole revision whose named source is not the one that it holds.
 {
  const bundle={...image,manifest:{...image.manifest,sourceBlake3:kappa('other')}},bytes=Buffer.from(JSON.stringify(bundle));
  await assert.rejects(runSaved(live,{...report,bundle,bundleBytes:bytes.length,bundleBlake3:kappa(bytes),sourceBlake3:kappa('other')},ask),/^Error: Machine definition mismatch/);saw('saved refused');
 }
 // The replay: reads of the published records are kept from the running kernel
 // and given to the candidate. Anything else is refused.
 const calls=[],entry='https://rekor.sigstore.dev/api/v1/log/entries/retrieve',post=n=>({op:'fetch',method:'POST',url:entry,body:n});
 let program;
 host.swap.instantiateKernel(async module=>{const mine=module===live.compiled?'running':'candidate',steps=program[mine]();let i=0;
  const next=h=>{if(h.h?.results||h.h?.op||h.h!==undefined)calls.push([mine,h.h]);return {h:steps[Math.min(i++,steps.length-1)]}};return {exports:{edge_init:next,edge_step:next}}});
 host.swap.createHostEnv(plain);
 host.swap.execEffect(async(e,d)=>{assert.equal(d,null);calls.push(['host',e]);return {ok:program.ok!==false,value:e.body}});
 const reply=content=>({op:'respond',status:200,body:JSON.stringify({jsonrpc:'2.0',id:1,result:{structuredContent:content}})}),same=list=>({running:()=>[...list,reply({who:'r'})],candidate:()=>[...list,reply({who:'c'})]});
 const attempt=async(p,label,isolated=false)=>{program=p;calls.length=0;try{return await compare(live,report,{one:{name:'x',arguments:{}}},isolated)}catch(error){return error.message}};
 const cases=[
  [same([post(1),post(2)]),{one:{reference:{who:'r'},candidate:{who:'c'}}}],
  [same([{op:'batch',ops:[post(1),{op:'cache_get'},{op:'sha256'}]}]),{one:{reference:{who:'r'},candidate:{who:'c'}}}],
  [same([{op:'fetch_cid',path:'/index.html'},{op:'fetch_cid_batch',paths:['/index.html']},{op:'cache_set'}]),{one:{reference:{who:'r'},candidate:{who:'c'}}}],
  [{running:()=>[post(1),reply({})],candidate:()=>[post(2),reply({})]},'Changed external read'],
  [{running:()=>[post(1),reply({})],candidate:()=>[reply({})]},'External reads omitted'],
  [{running:()=>[reply({})],candidate:()=>[post(1),reply({})]},'Changed external read'],
  [same([{op:'fetch',method:'GET',url:entry}]),'Effect not permitted in replay'],
  [same([{op:'fetch',method:'POST',url:'https://rekor.sigstore.dev/api/v1/log/entries'}]),'Effect not permitted in replay'],
  [same([{op:'fetch',method:'POST',url:entry+'?x'}]),'Effect not permitted in replay'],
  [same([{op:'ed25519_verify'}]),'Effect not permitted in replay'],[same([{op:'cache_del'}]),'Effect not permitted in replay'],
  [same([{op:'fetch_cid',path:'/none'}]),'Unbound local read'],[{...same([post(1)]),ok:false},'Unavailable reference'],
  [same(Array(40).fill({op:'cache_get'})),'Replay exceeded step limit'],
  [{running:()=>[{op:'respond',status:500,body:'{}'}],candidate:()=>[]},'Incomplete replay'],
  [{running:()=>[{...reply({}),body:'{"jsonrpc":"2.0","id":1,"result":{"isError":true,"structuredContent":{}}}'}],candidate:()=>[]},'Incomplete replay']];
 for(const [p,want] of cases){assert.deepEqual(await attempt(p),want);saw('replay '+(typeof want==='string'?want:'compared'));
  for(const [,e] of calls.filter(([w,e])=>w!=='host'&&e.results&&JSON.stringify(p.running()).includes('fetch_cid_batch')))assert.deepEqual([e.results.length,e.results[0].bodyText],[1,bodyOf(image.assets['/index.html']).toString()]);
  if(typeof want!=='string'){const sent=calls.filter(([w,e])=>w==='host'&&e.op==='fetch').length,asked=p.running().flatMap(e=>e.ops??[e]).filter(e=>e.op==='fetch').length;assert.equal(sent,asked,'The candidate reached the network')}}
 // Alone: the candidate gets only what the running workspace read has fetched.
 assert.deepEqual(await attempt({running:()=>[post(1),reply({})],candidate:()=>[post(1),post(1),reply({who:'c'})]},'',true),{one:{candidate:{who:'c'}}});
 assert.equal(await attempt({running:()=>[post(1),reply({})],candidate:()=>[post(2),reply({})]},'',true),'Testnet needs an unavailable publisher input');saw('replay alone');
 // The request that both kernels get.
 let first;host.swap.instantiateKernel(async()=>({exports:{edge_init:h=>{first??=h.h;return {h:reply({})}}}}));await compare(live,report,{one:{name:'x',arguments:{q:1}}});
 assert.deepEqual(first,{method:'POST',origin:'https://prism.uor.foundation',pathname:'/mcp',search:'',query:{},headers:{'content-type':'application/json'},bodyText:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'x',arguments:{q:1}}})});
 host.swap.instantiateKernel(instantiateKernel);
}

if(on('--page')){
 const host=await load(),{PRIVATE_DIRECTORY,ISSUER,INTEROP,HOST_HDR,releaseModel}=host,worker=host.default,realPage=host.renderBootstrapAnchorHtml;
 const html=x=>String(x??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
 // The worker entry: model first, then the bundled file, its chunks, the public
 // gateways, and at the end the page for an address without a kernel.
 for(let n=0;n<count;n++){
  const log=[],method=pick('GET','GET','GET','HEAD','POST'),name=pick('a.test','b.workers.dev'),path=pick('/','/','/x.js','/api','/pre/x','/a/pre/x','/blocks-a','/f.woff2',PRIVATE_DIRECTORY.path),query=pick('','','?bootstrap','?candidate=1','?rev=1','?shown=1');
  const man=pick({dynamicPaths:['/api'],dynamicPrefixes:['/pre/'],previewParam:'shown',staticHeaders:{'x-static':'1'}},{},undefined),assets=pick(new Map(),new Map([['/index.html',{body:Buffer.from('home'),contentType:'text/html'}],['/x.js',{body:Buffer.from('js'),contentType:'text/javascript'}]]));
  const kernel=chance(.75)?{manifest:man,assets,chunkManifest:pick(undefined,new Map([['/x.js',{chunks:1}],['/index.html',{chunks:2}]])),trustedKeys:pick(undefined,new Set(['k']))}:null,chunk=pick(null,'throw',{body:Buffer.from('parts'),contentType:'text/x'});
  const hit=pick(null,{status:200,body:Buffer.from('gate'),contentType:'text/g',etag:'"e"'},{status:200,body:Buffer.from('gate'),contentType:'text/g'}),accept=pick('text/html','*/*'),fails=chance(.1),env={[PRIVATE_DIRECTORY.binding]:'D',[ISSUER.binding]:'I',[INTEROP.binding]:'P'};
  host.swap.resolveDnsAuthority(async h=>{assert.equal(h,name==='a.test'?name:'prism.uor.foundation');return {ipns:'name',authKeys:['key']}});
  host.swap.resolveIpnsCid(async n=>{assert.equal(n,'name');log.push('cid');return '/ipfs/c'});
  host.swap.resolveEdgeKernel(async(n,cid,dns)=>{assert.deepEqual([n,typeof cid,dns.ipns],['name','function','name']);return kernel});
  host.swap.runKernelRequest(async(b,cid,r,u)=>{log.push(['model',cid]);assert.deepEqual([b.publisherDirectory,b.issuerBinding,b.identityPeer],['D','I','P']);if(fails)throw Error('down');return new Response('model')});
  host.swap.resolveChunkedAsset(async(spec,keys)=>{log.push('chunk');assert.ok(keys instanceof Set);if(chunk==='throw')throw Error();return chunk});
  host.swap.fetchImmutable(async(cid,p,m,diag)=>{log.push(['gate',cid,p,m]);diag.push('g:1');return hit});
  host.swap.renderBootstrapAnchorHtml((...a)=>{while(a.at(-1)===undefined)a.pop();log.push(['page',...a]);return 'page'});
  const url='https://'+name+path+query,r=await worker.fetch(new Request(url,{method,headers:{accept}}),env),got=await readable(r),q=new URL(url).searchParams;
  const file=path==='/'?'/index.html':path,read=readsOnly(method),steps=[],tag=sha('name'+releaseModel.tags.release),head=method==='HEAD';
  const dynamic=kernel&&man&&(!read||(man.dynamicPaths??[]).includes(path)||(man.dynamicPrefixes??[]).some(x=>path.startsWith(x))||(man.previewParam&&q.has(man.previewParam)));
  const statics=(kernel?man?.staticHeaders:undefined)??HOST_HDR,csp="default-src 'self' 'unsafe-inline'; connect-src 'self' https://rekor.sigstore.dev",want=()=>{
   if(dynamic){const local=assets.size>0;if(!local)steps.push('cid');steps.push(['model',local?'':'/ipfs/c']);return fails?[500,{'content-type':'application/json'},'{"error":"down"}']:[200,{},'model']}
   if(method==='GET'&&path==='/'&&q.has('bootstrap')){steps.push(['page','name',tag,['key'],'cid=lazy;kernel='+(kernel?'ok':'none')+';bootstrap=1',...(kernel&&man?[man]:[])]);return [200,{'cache-control':'no-store','content-security-policy':csp},'page']}
   if(path===PRIVATE_DIRECTORY.path||path==='/'&&q.has('candidate'))return [503,{'cache-control':'no-store'},''];
   let shown='cid=none;kernel='+(kernel?'ok':'none')+';gw=none';
   if(read){
    const bundled=kernel&&assets.get(file);if(bundled)return [200,{'content-type':bundled.contentType,'cache-control':'no-cache','x-uor-genesis-substrate':'dns-uor+rekor+uorc',...statics},head?'':String(bundled.body)];
    if(kernel?.chunkManifest?.has(file)){steps.push('chunk');if(chunk&&chunk!=='throw')return [200,{'content-type':'text/x','cache-control':'no-cache','x-uor-genesis-substrate':'dns-uor+rekor+uorc-chunks',...statics},head?'':'parts']}
    steps.push('cid',['gate','/ipfs/c',file,method]);
    if(hit)return [200,{'content-type':'text/g','cache-control':file.startsWith('/blocks-')&&q.has('rev')||file.endsWith('.woff2')?'public, max-age=31536000, immutable':'no-cache',...(hit.etag?{etag:hit.etag}:{}),...statics},'gate'];
    shown='cid=/ipfs/c;kernel='+(kernel?'ok':'none')+';gw=g:1';
   }
   if(method==='GET'&&path==='/'&&!kernel&&accept==='text/html'){steps.push(['page','name',tag,['key'],shown]);return [503,{'cache-control':'no-store','content-security-policy':csp,'x-uor-host-diag':shown},'page']}
   if(!read&&!kernel)return [503,{'x-uor-host-diag':shown},JSON.stringify({error:'Edge WASM kernel not yet anchored on uor://uor Rekor/IPNS',edgeKernelLedgerTag:tag,ipns:'name'})];
   return [502,{'x-uor-host-diag':shown},'{"error":"Resource unavailable from public DHT substrates"}'];
  };
  const [status,headers,body]=want();assert.deepEqual([got.status,got.body],[status,body],url+method);for(const [k,v] of Object.entries(headers))assert.equal(got.headers[k],v,k);assert.deepEqual(log,steps);
  saw('entry '+(body.startsWith('{')?JSON.parse(body).error.slice(0,24):body||status));
 }
 // The publisher page is the view model and three facts of the manifest.
 const running=runtime.edgeDisplay.running,facts={sha256:'<a>&"',admissionKernelVersion:'7',sourceBlake3:undefined},view=realPage('<ipns>','tag',[],'',facts);
 const inner=view.slice(view.indexOf('<main>'));assert.equal(inner,'<main><small>'+html(runtime.edgeDisplay.publisher)+'</small><h1>'+html(running.title)+'</h1><p>'+html(running.description)+'</p><nav>'+
  running.links.map(([l,r])=>'<a href="/'+(r==='home'?'':'#'+encodeURIComponent(r))+'">'+html(l)+'</a>').join('')+'</nav><dl>'+running.facts.map(([l,k])=>'<dt>'+html(l)+'</dt><dd>'+html({...facts,ipns:'<ipns>'}[k])+'</dd>').join('')+'</dl></main></body></html>');saw('publisher page');
 // The recovery page: every value is text, and the program runs as below.
 const page=realPage('<i>&"','<t>',['k"<b>'],'<d>');const markup=page.slice(0,page.indexOf('<script>'));
 for(const [value,times] of [['<i>&"',1],['<t>',1],['k"<b>',1],['<d>',1]])assert.equal(markup.split(html(value)).length-1,times,value);
 assert.ok(!/<i>|<t>|<b>|<d>/.test(markup));saw('recovery page text');
 // Its program, with a page, a key store and a ledger of its own.
 const start=async({keys,packages,answers=[201],record=true,swapKey=false,force=false,edit=false})=>{
  const pair=await webcrypto.subtle.generateKey('Ed25519',true,['sign','verify']),rawKey=Buffer.from(await webcrypto.subtle.exportKey('raw',pair.publicKey)).toString('base64');
  const other=swapKey?await webcrypto.subtle.generateKey('Ed25519',true,['sign','verify']):pair;
  let signatures=0;
  const subtle=new Proxy(webcrypto.subtle,{get(target,key){
   return (...a)=>{if(key==='sign')signatures++;return target[key](...a)};
  }});
  const t=realPage('name','tag',keys==='own'?[rawKey]:keys,'d'),program=t.slice(t.indexOf('<script>')+8,t.lastIndexOf('</script>')),nodes={},posts=[],listeners={},requests=[];
  const node=id=>nodes[id]??={id,disabled:id==='anchorBtn',addEventListener:(k,f)=>{listeners[id+' '+k]=f}};
  const later=(o,k)=>queueMicrotask(()=>o[k]?.());
  const indexedDB={open:()=>{const r={result:{objectStoreNames:{contains:()=>true},transaction:()=>({objectStore:()=>({get:()=>{const g={result:record?{publicKeyRaw:rawKey,keyPair:other}:undefined};later(g,'onsuccess');return g}})})}};later(r,'onsuccess');return r}};
  const location={href:''};
  vm.runInNewContext(program,{document:{getElementById:node},indexedDB,btoa,atob,crypto:{subtle},TextEncoder,Uint8Array,location,setTimeout:f=>f(),fetch:async(u,o)=>{posts.push([u,JSON.parse(o.body)]);return new Response('no',{status:answers[posts.length-1]??201})}});
  await new Promise(r=>setImmediate(r));
  node('pkgText').value=typeof packages==='string'?packages:JSON.stringify(packages);
  listeners['pkgText input']({target:node('pkgText')});
  if(edit)node('pkgText').value+=' ';
  if(force||!nodes.anchorBtn.disabled)await listeners['anchorBtn click']();
  return {nodes,posts,pair,rawKey,location,signatures};
 };
 const pae=(type,payload)=>Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(type)+' '+type+' '+payload.length+' '),payload]),type='application/vnd.in-toto+json';
 const statement=(body,signed=body)=>({payloadType:type,payloadBase64:Buffer.from(body).toString('base64'),paeBase64:pae(type,Buffer.from(signed)).toString('base64')});
 {const all={...statement('head'),edgeKernelLedgerTag:'tag',chunkStatements:[statement('c1'),statement('c2')],kernelBlobStatement:statement('blob'),kernelHeadStatement:statement('last')},r=await start({keys:'own',packages:all});
  assert.deepEqual(r.posts.map(([,b])=>Buffer.from(Buffer.from(b.spec.content.envelope.payload,'base64').toString(),'base64').toString()),['c1','c2','blob','last']);
  for(const [u,b] of r.posts){assert.equal(u,releaseModel.ledger.origin+'/api/v1/log/entries');const e=b.spec.content.envelope,payload=Buffer.from(atob(e.payload),'base64');assert.equal(b.spec.content.payloadHash.value,sha(payload));assert.equal(b.spec.content.hash.value,sha(JSON.stringify(e)));assert.ok(await webcrypto.subtle.verify('Ed25519',r.pair.publicKey,Buffer.from(atob(e.signatures[0].sig),'base64'),pae(type,payload)))}
  assert.equal(r.location.href,'/');saw('recovery signs in order');}
 for(const [packages,why] of [['{',/^Invalid JSON/],[{payloadType:type},/Missing payloadBase64/],[{...statement('a'),edgeKernelLedgerTag:'other'},/Ledger tag mismatch/]]){const r=await start({keys:'own',packages});assert.match(r.nodes.out.textContent,why);assert.equal(r.posts.length,0);saw('recovery refused')}
 {const r=await start({keys:'own',packages:statement('a'),record:false});assert.equal(r.nodes.anchorBtn.disabled,true);saw('recovery without a key');}
 {const r=await start({keys:'own',packages:{...statement('x'),kernelHeadStatement:statement('b'),chunkStatements:[statement('a')]},answers:[500]});assert.equal(r.posts.length,1);assert.match(r.nodes.out.textContent,/HTTP 500 on step 1/);saw('recovery stops at an error');}
 // Preserve the three observations on the original image as controls.
 const findings=[];
 {const r=await start({keys:['another'],packages:statement('a')});if(r.posts.length)findings.push('signs with a key that DNS does not list');}
 {const r=await start({keys:'own',packages:statement('shown','something else')});
  if(r.posts.length){const e=r.posts[0][1].spec.content.envelope;assert.ok(await webcrypto.subtle.verify('Ed25519',r.pair.publicKey,Buffer.from(atob(e.signatures[0].sig),'base64'),pae(type,Buffer.from('something else'))));findings.push('signs bytes that differ from the statement in the package')}}
 {const t=realPage('n','t',['</script><script>x()</script>'],'d');if(t.split('</script>').length>2)findings.push('puts a DNS key into the program without escaping </script>');}
 if(recovery){
  assert.deepEqual(findings,[]);
  const valid=statement('valid'),wrong=statement('visible','different');
  for(const options of [
    {keys:[]},{keys:['unknown']},{swapKey:true},{edit:true},{packages:wrong},
    {packages:{...valid,payloadType:'other'}},{packages:{...valid,paeBase64:'invalid'}},
    {packages:{...valid,chunkStatements:[valid,wrong]}},
    {packages:{...valid,chunkStatements:[valid],kernelBlobStatement:wrong,kernelHeadStatement:valid}},
    {packages:{...valid,chunkStatements:[valid],kernelHeadStatement:wrong}},
    {packages:{...valid,chunkStatements:[{...valid,edgeKernelLedgerTag:'stale'}]}}
  ]){
    const r=await start({keys:'own',packages:valid,force:true,...options});
    assert.equal(r.signatures,0);assert.equal(r.posts.length,0);saw('refused before signing');
  }
  const tag='</script><i>',key='</ScRiPt>Δ';
  const page=realPage('name',tag,[key],'d');
  assert.equal(page.match(/<\/script>/gi).length,1);
  const program=page.slice(page.indexOf('<script>')+8,page.lastIndexOf('</script>'));
  assert.ok(!program.includes('<'+'/script>')&&!program.includes(key));
  const unicode=await start({keys:'own',packages:statement('Δ ✔'),answers:[409]});
  assert.equal(unicode.posts.length,1);assert.equal(unicode.location.href,'/');
  saw('recovery Unicode and existing entry');
 }else assert.equal(findings.length,3);
 console.log({findings});
}
// Changed rows change the answers, with the same functions.
if(modeled&&(on('--rows'))){
 const {request,replay,preview,entry}=rowsOf(),wire=async(host,{kernel=null,hit=null}={})=>{
  host.swap.resolveDnsAuthority(async name=>({ipns:name,authKeys:[]}));host.swap.resolveIpnsCid(async()=>'cid');host.swap.resolveEdgeKernel(async()=>kernel);host.swap.fetchImmutable(async()=>hit);
  host.swap.renderBootstrapAnchorHtml((...a)=>JSON.stringify(a));
  return (url,init={})=>host.default.fetch(new Request(url,init),{});
 };
 const kernel={manifest:{},assets:new Map([['/x.js',{body:'js',contentType:'t'}],['/start.html',{body:'s',contentType:'t'}]])},hit={status:200,body:'g',contentType:'t'};
 {const ask=await wire(await withRows({entry:{...entry,index:'/start.html',steps:entry.steps.filter(x=>x.run!=='recovery'),kept:[{prefix:'/a',value:'kept'}],substrate:{...entry.substrate,header:'x-s'},missing:{status:418,error:'none'}}}),{kernel,hit});
  assert.equal(await (await ask('https://h/?bootstrap')).text(),'s');assert.equal((await ask('https://h/ab')).headers.get('cache-control'),'kept');assert.equal((await ask('https://h/f.woff2')).headers.get('cache-control'),'no-cache');
  assert.equal((await ask('https://h/x.js')).headers.get('x-s'),entry.substrate.bundled);
  const none=await (await wire(await withRows({entry:{...entry,missing:{status:418,error:'none'}}})))('https://h/ab');assert.deepEqual([none.status,await none.json()],[418,{error:'none'}]);saw('rows entry');}
 {const ask=await wire(await withRows({hosts:[{suffix:'.dev.test',host:'main.test'}]}));const names=[];for(const h of ['a.dev.test','a.workers.dev','b.test'])names.push(JSON.parse(await (await ask('https://'+h+'/?bootstrap')).text())[0]);assert.deepEqual(names,['main.test','a.workers.dev','b.test']);saw('rows host');}
 {// An order in which the grant comes before the identity routes.
  const order=[],host=await withRows({request:[request[1],request[4],request[5],request[3]]}),real=host.runKernelRequest;
  host.swap.createHostEnv(plain);host.swap.instantiateKernel(async()=>({exports:{}}));host.swap.openGrant(async()=>{order.push('grant')});host.swap.identityRequest(async()=>{order.push('identity');return 'done'});host.swap.serveGraphPreview(()=>assert.fail());
  assert.equal(await real({compiled:{}},'c',new Request('https://a.test/'),new URL('https://a.test/?candidate')),'done');assert.deepEqual(order,['grant','identity']);
  await assert.rejects((await withRows({request:[{run:'other'}]})).runKernelRequest({},'c',new Request('https://a.test/'),new URL('https://a.test/')),/Unknown request step/);saw('rows request');}
 {const host=await withRows({preview:{...preview,path:'/q',query:'{ x }',candidate:{length:1,characters:'c'},revision:{length:1,characters:'r'},before:'<main>',panel:['[',{value:'notice'},'|',{value:'heading',quoted:true},']']}}),realPreview=host.serveGraphPreview;let sent;
  host.swap.createHostEnv(plain);host.swap.runKernelRequest(async(a,c,r,u)=>{sent=[u.pathname,await r.json()];return Response.json({data:{workspace:{},releaseProposals:[]}})});host.swap.instantiateKernel(async()=>({exports:{workspace_preview:()=>({h:{candidateUuid:'c',revision:'r',heading:'"',notice:'<'}})}}));
  const r=await realPreview({assets:new Map([[runtime.edgeDisplay.preview.shell,{body:Buffer.from('<main>')}]])},'cid',new URL('https://a.test/?candidate=c'),'GET');
  assert.deepEqual([sent,await r.text()],[['/q',{query:'{ x }'}],'<main>[&lt;|&quot;]']);saw('rows preview');}
 {// A replay that may read only the index, and that may also drop a cache row.
  const host=await withRows({replay:{...replay,origin:'https://o.test',first:{name:'first'},effects:{...replay.effects,cache_del:{answer:{ok:7}},fetch:{...replay.effects.fetch,ledger:['index']}}}}),wasm=Buffer.from(image.wasmBase64,'base64'),kappa=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
  const small={manifest:{sha256:sha(wasm),sourceBlake3:'s'},wasmBase64:image.wasmBase64,assets:{}},saved={bundle:small,generated:true,releaseReady:false,bundleBlake3:kappa(Buffer.from(JSON.stringify(small))),sourceBlake3:'s',kernel:{sha256:sha(wasm),blake3:kappa(wasm)},outputs:{}};
  const {ledger}=runtime.releaseSelection;let plan,asked,back;host.swap.createHostEnv(plain);host.swap.execEffect(async()=>({ok:true}));
  host.swap.instantiateKernel(async()=>{let i=0;const next=h=>{if(i)back.push(h.h);else asked.push(h.h);return {h:[...plan,{op:'respond',status:200,body:JSON.stringify({jsonrpc:'2.0',id:1,result:{structuredContent:{a:1}}})}][i++]}};return {exports:{edge_init:next,edge_step:next}}});
  const go=async(steps,alone)=>{plan=steps;asked=[];back=[];try{return await host.compareIsolated({compiled:{parsed:true},assets:new Map()},saved,{c:{name:'n'}},alone)}catch(e){return e.message}};
  assert.deepEqual(await go([{op:'cache_del'},{op:'fetch',method:'POST',url:ledger.origin+ledger.index}]),{c:{reference:{a:1},candidate:{a:1}}});assert.deepEqual(back[0],{ok:7});assert.equal(asked[0].origin,'https://o.test');
  assert.equal(await go([{op:'fetch',method:'POST',url:ledger.origin+ledger.entries}]),'Effect not permitted in replay');
  await go([],true);assert.equal(JSON.parse(asked[0].bodyText).params.name,'first');saw('rows replay');}
}
if(['shared-enrollment','request-review'].includes(name)&&on('--rows')){
 const {request,review}=rowsOf(),policy=review.request;
 Object.assign(policy,{scheme:'custom://',authorization:'test-auth',
  grant:{header:'token',complete:'commit',status:201},
  exports:{begin:'start',advance:'resume'},
  effects:{anchor:'seal',batch:'many',consent:'approve',answer:'done'}});
 const host=await withRows({review,request:[request[1],request[4],request[5]]});
 const url=new URL('https://a.test/'),run=()=>host.runKernelRequest({},'cid',new Request(url),url);
 let steps,seen;
 host.swap.createHostEnv(plain);
 host.swap.openGrant(async()=>({token:'test',commit:true}));
 host.swap.instantiateKernel(async()=>({exports:{
  start:x=>{assert.equal(x.h.origin,'custom://a.test');assert.equal(x.h.headers['test-auth'],'test');return {h:steps.shift()}},
  resume:()=>({h:steps.shift()})
 }}));
 host.swap.finishGrant(async()=> 'commit');
 host.swap.renderConsent(()=> 'consent');
 host.swap.signDraftContent(async row=>({...row,signed:true}));
 host.swap.execEffect(async row=>{seen=row;return {}});
 steps=[{op:'many',ops:[{op:'seal'},{op:'seal'}]},{op:'done',status:201}];
 assert.equal(await run(),'commit');
 assert.deepEqual(seen,{op:'many',ops:[{op:'seal',signed:true},{op:'seal'}]});
 steps=[{op:'seal'},{op:'done',status:200,body:'reply'}];
 assert.equal(await (await run()).text(),'reply');
 assert.deepEqual(seen,{op:'seal',signed:true});
 steps=[{op:'approve'}];
 assert.equal(await run(),'consent');
 saw('rows kernel request');
}
if(reviewedWorker&&on('--rows')){
 const {review,preview}=rowsOf();
 Object.assign(review.preview,{record:'doc',list:'versions',operation:'other_preview',identity:'id',revision:'rev',method:'PUT'});
 const host=await withRows({review,preview:{...preview,candidate:{length:1,characters:'c'},revision:{length:1,characters:'r'},panel:['checked']}});
 const {shell,status,revision}=runtime.edgeDisplay.preview;
 const invoke=()=>host.serveGraphPreview({assets:new Map([[shell,{body:Buffer.from('<body>')}]])},'cid',new URL('https://a.test/?candidate=c'),'GET');
 let rows={workspace:{},releaseProposals:[]},method;
 host.swap.createHostEnv(plain);
 host.swap.runKernelRequest(async(a,b,r)=>{method=r.method;return Response.json({data:rows})});
 host.swap.instantiateKernel(async()=>({exports:{other_preview:(id,data)=>{
  assert.deepEqual([id.h,data.h],['c',rows]);
  return {h:{id:'c',rev:'r'}};
 }}}));
 assert.equal((await invoke()).status,status.unavailable);
 rows={doc:{},versions:[]};
 const response=await invoke();
 assert.deepEqual([method,response.headers.get(revision),await response.text()],['PUT','r','<body>checked']);
 review.comparison.eligible={other:true};
 review.comparison.failures.revision='Different revision';
 const changed=await withRows({review});
 await assert.rejects(changed.compareIsolated({},{bundle:{wasmBase64:'AA=='}},{}),/Different revision/);
 Object.assign(review.flow,{dispatch:'dispatch',permit:'allow',state:{phase:'begin'}});
 const flow=await withRows({review}),protocol=runtime.workspaceProtocol;
 const req={method:protocol.method,pathname:protocol.endpoint,headers:{},bodyText:JSON.stringify({jsonrpc:protocol.version,id:1,method:protocol.call,params:{name:'test',arguments:{}}})};
 let phases=[];
 const api={dispatch:(call,args)=>{phases.push(args.h.state.phase);return {h:{invoke:{name:'test',arguments:{}},state:{}}}},
  allow:()=>({h:{error:'Denied by permit'}})};
 const reply=await flow.runWorkspaceFlow({},'',null,req,plain(),api);
 assert.deepEqual(phases,['begin']);
 assert.equal((await reply.json()).result.structuredContent.code,'Denied by permit');
 saw('rows worker review');
}
console.log(seen);
