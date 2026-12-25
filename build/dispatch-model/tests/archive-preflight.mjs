// Anonymous, read-only observations. A matching response cannot prove
// control of routing, continued pinning or approval to sign a kernel head.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindSigningPlan,openReleasePublisher} from '../publisher/release-entry.mjs';
import {bindConsentPlan,consentTarget} from '../publisher/consent-plan.mjs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {reconstructParent151} from '../verifier/publisher-rehearsal.mjs';
import {selectServingBytes} from '../verifier/serving-gate.mjs';
import {openCutover} from '../publisher/cutover.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const archive=reconstructParent151();
const archiveSha256=sha(archive);
const {assets}=JSON.parse(archive);
const asset=path=>{
 const a=assets[path];
 return Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8');
};
const expected=JSON.parse(asset('/mcp-manifest.json')).tools.filter(t=>t.minRoleRank<=0);
const shape=tools=>({names:tools.map(t=>t.name),
 actions:tools.find(t=>t.name==='prism_workspace_draft').inputSchema.properties.action.enum});
const origin='https://prism.uor.foundation';
const paths=['/','/mcp-manifest.json','/mcp'];

async function inspect(send,expectedIndex=asset('/index.html')){
 const findings=[];
 for(const path of paths){
   const options=path==='/mcp'?{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})}:{};
   const request=new Request(origin+path,{...options,redirect:'error',credentials:'omit',cache:'no-store',
     signal:AbortSignal.timeout(90000)});
   const errors=[];
   try{
     const reply=await send(request);
     if(reply.status!==200||reply.redirected)errors.push('status');
     if(reply.headers.get('x-prism-installation')!==archiveSha256)errors.push('installation');
     if(reply.headers.get('cache-control')!=='no-store')errors.push('cache');
     if(path==='/mcp'){
       const rpc=await reply.json();
       if(rpc.jsonrpc!=='2.0'||rpc.id!==1||rpc.error||!isDeepStrictEqual(shape(rpc.result.tools),shape(expected)))errors.push('tools');
     }else if(!Buffer.from(await reply.arrayBuffer()).equals(path==='/'?expectedIndex:asset(path)))errors.push('bytes');
   }catch{errors.push('request or decoding')}
   findings.push({path,errors});
 }
 return {archiveSha256,findings,matched:findings.every(f=>!f.errors.length)};
}

// Compare to an independently pinned plan, never to a digest taken from
// the served page. The temporary action changes only the closing HTML.
const action=readFileSync(new URL('../publisher/signing-action.mjs',import.meta.url));
const evidenceAction=readFileSync(new URL('../publisher/evidence-signing-action.mjs',import.meta.url));
const signingRoot=(pin,stage)=>stage==='evidence'?'/evidence-signing/'+sha(evidenceAction)+'/'+pin+'/':
 '/release-signing/'+sha(action)+'/'+pin+'/';
async function inspectSigning(send,pin,stage){
 assert.match(pin,/^[0-9a-f]{64}$/);
 const script=stage==='evidence'?evidenceAction:action;
 const root=signingRoot(pin,stage),end='</body></html>';
 const sri=createHash('sha256').update(script).digest('base64');
 const tag='<script type="module" src="'+root+'action.mjs" integrity="sha256-'+sri+'"></script>';
 const base=asset('/index.html').toString();
 assert.ok(base.endsWith(end));
 const index=Buffer.from(base.slice(0,-end.length)+tag+end);
 const {findings}=await inspect(send,index);
 for(const [path,digest,type] of [
   ['/index.html',sha(index),'text/html'],
   [root+'action.mjs',sha(script),'text/javascript'],
   [root+'plan.json',pin,'application/json']
 ]){
   const errors=[];
   try{
     const reply=await send(new Request(origin+path,{redirect:'error',credentials:'omit',
       cache:'no-store',signal:AbortSignal.timeout(90000)}));
     if(reply.status!==200||reply.redirected)errors.push('status');
     if(reply.headers.get('cache-control')!=='no-store')errors.push('cache');
     if(reply.headers.get('content-type')?.split(';')[0]!==type)errors.push('type');
     if(path==='/index.html'&&reply.headers.get('x-prism-installation')!==archiveSha256)errors.push('installation');
     const body=Buffer.from(await reply.arrayBuffer());
     if(sha(body)!==digest)errors.push('bytes');
     else if(stage&&path===root+'plan.json'){
       try{bindConsentPlan(stage,body,pin)}catch{errors.push('different release or malformed plan')}
     }
   }catch{errors.push('request or decoding')}
   findings.push({path,errors});
 }
 return {archiveSha256,signingPlanSha256:pin,findings,matched:findings.every(f=>!f.errors.length)};
}

const args=process.argv.slice(2);
if(args.length){
 assert.equal(args[0],'--live');
 assert.ok(args.length===1||(args.length===3&&['--signing','--consent-evidence','--consent-release'].includes(args[1])));
 const stage=args[1]?.startsWith('--consent-')?args[1].slice('--consent-'.length):undefined;
 const result=args.length===3?await inspectSigning(fetch,args[2],stage):await inspect(fetch);
 console.log(JSON.stringify(result));
 if(!result.matched)process.exitCode=1;
}else{
 const {fixtureDirectory}=await import('./runtime.mjs');
 const policy={route:{mode:'archive',archiveSha256},directory:fixtureDirectory()};
 const worker=openCutover({origin,selectServingBytes,snapshot:()=>({policy,archive})});
 const replies=new Map();
 const clean=await inspect(async request=>{
   assert.equal(request.headers.has('authorization'),false);
   assert.equal(request.redirect,'error');
   if(request.method==='POST')assert.equal((await request.clone().json()).method,'tools/list');
   const response=await worker.fetch(request);
   replies.set(new URL(request.url).pathname,response.clone());
   return response;
 });
 assert.ok(clean.matched,JSON.stringify(clean));
 let refused=0;
 for(const path of paths){
   for(const fault of ['installation','cache','status',path==='/mcp'?'tools':'bytes']){
     const result=await inspect(async request=>{
       const name=new URL(request.url).pathname;
       const response=replies.get(name).clone();
       if(name!==path)return response;
       const headers=new Headers(response.headers);
       if(fault==='installation')headers.delete('x-prism-installation');
       if(fault==='cache')headers.set('cache-control','no-cache');
       let body=await response.text();
       if(fault==='bytes')body+=' ';
       if(fault==='tools'){
         const rpc=JSON.parse(body);
         rpc.result.tools.pop();
         body=JSON.stringify(rpc);
       }
       return new Response(body,{headers,status:fault==='status'?503:200});
     });
     assert.equal(result.matched,false);
     assert.deepEqual(result.findings.filter(f=>f.errors.length),[{path,errors:[fault]}]);
     refused++;
   }
 }
 // An inert plan is enough for route transport. Actual signing is exercised
 // separately in signing-browser.mjs with the archived receiver.
 const stub={type:'prism.release-signing-plan.v1',parent:{version:'1.51.0'},version:'1.52.0',groups:[]};
 const plan=Buffer.from(JSON.stringify(stub));
 const pin=sha(plan),root=signingRoot(pin);
 assert.throws(()=>bindSigningPlan(plan,'0'.repeat(64)),/digest/);
 const stale=Buffer.from(JSON.stringify({...stub,version:'1.51.0'}));
 assert.throws(()=>bindSigningPlan(stale,sha(stale)),/transition/);
 const original=Uint8Array.from(plan);
 const binding=bindSigningPlan(original.buffer,pin);
 original.fill(0);
 plan.fill(0); // changing the operator's input cannot change the pinned response
 const state={policy,archive,signing:binding};
 const snapshot=()=>state;
 const open=()=>openReleasePublisher({origin,snapshot});
 const signing=open().fetch;
 const get=(path,entry=signing)=>entry(new Request(origin+path));
 const status=async(path,wanted,entry=signing)=>{
   const response=await get(path,entry);
   assert.equal(response.status,wanted);
   assert.equal(response.headers.get('cache-control'),'no-store');
 };
 assert.equal((await signing(new Request('https://other.test'+root+'plan.json'))).status,403);
 assert.ok((await inspectSigning(open().fetch,pin)).matched);
 const attached=await inspectSigning(signing,pin);
 assert.ok(attached.matched,JSON.stringify(attached));
 assert.equal((await inspect(signing)).matched,false);
 assert.equal((await inspectSigning(signing,'0'.repeat(64))).matched,false);
 for(const target of ['/','/index.html',root+'action.mjs',root+'plan.json']){
   const changed=await inspectSigning(async req=>{
     const reply=await signing(req);
     if(new URL(req.url).pathname!==target)return reply;
     return new Response(await reply.text()+' ',{headers:reply.headers});
   },pin);
   assert.deepEqual(changed.findings.filter(f=>f.errors.length),[{path:target,errors:['bytes']}]);
 }
 // Removal also applies to a warm entry and requests already in flight.
 for(const path of ['/',root+'action.mjs',root+'plan.json']){
   state.signing=binding;
   const pending=get(path);
   delete state.signing;
   assert.equal((await pending).status,503);
 }
 assert.equal((await inspectSigning(signing,pin)).matched,false);
 assert.ok((await inspect(signing)).matched);
 for(const file of ['action.mjs','plan.json'])await status(root+file,404);
 state.signing={...binding};
 await status('/',503);
 state.signing=binding;
 state.archive=Buffer.from('changed');
 await status(root+'plan.json',503);
 await status('/',503);
 state.archive=archive;
 const replacement=Buffer.from(JSON.stringify({...stub,summary:'replacement'}));
 state.signing=bindSigningPlan(replacement,sha(replacement));
 await status(root+'plan.json',404);
 assert.ok((await inspectSigning(signing,sha(replacement))).matched);
 // Even a stale signing binding cannot serve files on a reviewed route.
 state.policy={...policy,route:{...policy.route,mode:'reviewed'}};
 for(const handle of [signing,open().fetch]){
   await status(signingRoot(sha(replacement))+'plan.json',404,handle);
   await status('/',503,handle); // reviewed route has no signed queue here
 }
 state.policy=policy;
 delete state.signing;
 assert.ok((await inspect(signing)).matched);
 // Transport fixtures carry no real proposal, signature or private review.
 const evidence={...consentTarget,type:'prism.evidence-signing-plan.v1',publisher:'uor://uor.foundation',
   payloadType:'application/vnd.in-toto+json',predicateType:'https://uor.foundation/predicates/prism-evidence-review/v1',
   reviewer:'uor://fixture',publicKeyRaw:'A'.repeat(43),statementBytes:1,statementSha256:'a'.repeat(64),paeSha256:'b'.repeat(64)};
 const release={...stub,revision:'c'.repeat(64),summary:'fixture',signers:[evidence.publicKeyRaw],parent:{...stub.parent,revision:consentTarget.parentRevision},
   bundleSha256:consentTarget.finalBundleSha256,groups:[60,60,48,67].map((length,i)=>({
     kind:i===3?'release':'files',payloadSha256:'e'.repeat(64),releaseKappa:'blake3:'+'f'.repeat(64),
     records:Array.from({length},(_,j)=>({artifactUuid:i+'-'+j,path:'/fixture',
       statementSha256:'d'.repeat(64),tagSha256:'e'.repeat(64),...(i===3&&j===66?{head:true}:{})}))
   }))};
 const pack=x=>Buffer.from(JSON.stringify(x));
 for(const [stage,doc] of [['evidence',evidence],['release',release]]){
   const bytes=pack(doc),digest=sha(bytes);
   assert.throws(()=>bindConsentPlan(stage,bytes,'0'.repeat(64)));
   Object.assign(state,bindConsentPlan(stage,bytes,digest));
   assert.ok((await inspectSigning(signing,digest,stage)).matched);
   assert.equal((await inspectSigning(signing,digest,stage==='release'?'evidence':'release')).matched,false);
   delete state.signing;
   delete state.evidenceSigning;
   assert.equal((await inspectSigning(signing,digest,stage)).matched,false);
 }
 const reject=(stage,doc)=>assert.throws(()=>bindConsentPlan(stage,pack(doc),sha(pack(doc))));
 for(const field of Object.keys(consentTarget))reject('evidence',{...evidence,[field]:'0'.repeat(64)});
 reject('evidence',{...evidence,statement:'private'});
 reject('release',{...release,parent:{...release.parent,revision:'0'.repeat(64)}});
 reject('release',{...release,bundleSha256:'0'.repeat(64)});
 reject('release',{...release,groups:release.groups.slice(1)});
 reject('release',{...release,envelope:'private'});
 release.groups[0].records[0].head=true;
 reject('release',release);
 release.groups[0].records[0]=release.groups[1].records[0];
 reject('release',release);
 console.log('Both consent cards checked, stale, swapped and changed inputs refused.');
 console.log('Pinned signing page, action, plan, rejection of substitutions and removal passed.');
 console.log('Archive entry matched all three routes. Refused',refused,'changes.');
}
