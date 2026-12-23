import {Worker} from 'node:worker_threads';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {generateKeyPairSync,randomBytes,createHash,sign} from 'node:crypto';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from 'playwright';
import {fixtureDirectory} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';

import {sharedEnrollmentImage,workerReviewImage,combinedEnrollmentImage} from '../verifier/signing-journey.mjs';
const shared=process.argv.includes('--shared-enrollment');
const combined=shared||process.argv.includes('--combined-enrollment');
const reviewed=combined||process.argv.includes('--worker-review');
const input=shared?'build/shared-enrollment':combined?'build/combined-enrollment':'build/worker-review';
const file=reviewed?input+'.json':'build/handoff-files-child.json';
const prefix=reviewed?input+'-flow':'build/flow';
const digest=createHash('sha256').update(readFileSync(file)).digest('hex');
if(reviewed)assert.equal(digest,shared?sharedEnrollmentImage:combined?combinedEnrollmentImage:workerReviewImage);
const dir=mkdtempSync(tmpdir()+'/mj38-'),database=dir+'/private.db';
const draftKey=randomBytes(32).toString('base64url');
function identity(subject){
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const raw=publicKey.export({format:'jwk'}).x;
  const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  return {privateKey,certificate:{subject,publicKey:{raw},role:'maintainer'},
    headers:{authorization:'Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url'),'x-uor-draft-key':draftKey}};
}
const owner=identity('uor://afflom/agents/antigravity'),other=identity('uor://bob');
const publisherDirectory=fixtureDirectory(owner.certificate,other.certificate);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const page=await browser.newPage({serviceWorkers:'block'});
const send=({path,headers,data})=>page.evaluate(async ({path,headers,data})=>{
  const res=await fetch(path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)});
  return {status:res.status,body:await res.json()};
},{path,headers,data});
let worker,seq=0;
const pending=new Map();
function start(){
  worker=new Worker(new URL('./flow-worker.mjs',import.meta.url),{workerData:{file,database,publisherDirectory}});
  worker.on('message',async msg=>{
    if(msg.ledger){
      const res=await fetch(msg.url,msg.init);
      worker.postMessage({ledger:msg.ledger,text:await res.text(),status:res.status});return;
    }
    if(msg.browserPost){
      worker.postMessage({browserReply:msg.browserPost,value:await send(msg)});return;
    }
    const {resolve,reject}=pending.get(msg.token);
    pending.delete(msg.token);
    if(msg.error)reject(Error(msg.error));else resolve(msg.result);
  });
}
function request(input){
  return new Promise((resolve,reject)=>{
    pending.set(++seq,{resolve,reject});
    worker.postMessage({...input,token:seq});
  });
}
const origin='https://prism.uor.foundation';
await page.route('**/*',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  if(req.url()===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>MJ-38</title>'});
  if(!['/graphql','/mcp'].includes(path))return route.abort();
  const {status,body}=await request({path,headers:req.headers(),data:req.postDataJSON()});
  return route.fulfill({status,json:body});
});
const report={id:'MJ-38',digest,engine:browser.version(),graphql:[],sequence:[],deliveries:[]};
const db=new DatabaseSync(database);
try{
  start();await page.goto(origin);
  const member=identity('uor://nova-user');
  const graphql=async(query,variables)=>(await request({path:'/mcp',headers:{},data:{jsonrpc:'2.0',id:38,
    method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}}})).body.result.structuredContent.data;
  const pk=member.certificate.publicKey.raw;
  const {prepareAccountEnrollmentStatement:pe}=await graphql(
    'query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:'nova-user',pk});
  const {registerUserAccount}=await graphql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',
    {d:{payloadType:pe.payloadType,payloadBase64:pe.payloadBase64,publicKeyRaw:pk,
      signatureBase64:sign(null,Buffer.from(pe.paeBase64,'base64'),member.privateKey).toString('base64')}});
  assert.ok(registerUserAccount.enrolled);
  const prior=capturedPosts.length;
  for(const [reader,headers] of [['member',member.headers],['guest',{}],['owner',owner.headers]]){
    for(const query of ['{ workspace { version revision } }','{ whoAmI }','{ userAccount }']){
      if(reader==='member'&&!query.includes('userAccount'))continue;
      const data={query,variables:{}};
      // The console's account client uses execute_graphql. A directory agent
      // without an enrollment record cannot open this field directly.
      const viaMcp=reader==='owner'&&query.includes('userAccount');
      const http=viaMcp?await send({path:'/mcp',headers,data:{jsonrpc:'2.0',id:39,method:'tools/call',
        params:{name:'execute_graphql',arguments:data}}}):await send({path:'/graphql',headers,data});
      if(viaMcp){
        const direct=await send({path:'/graphql',headers,data});
        assert.equal(direct.status,401);
        assert.equal(direct.body.error.code,-32001);
        report.directoryAgentAccount={direct:direct.status,console:http.status};
        http.body=http.body.result.structuredContent;
      }
      const rpc=await request({path:'/mcp',headers,data:{jsonrpc:'2.0',id:38,method:'tools/call',params:{name:'execute_graphql',arguments:data}}});
      console.log(reader,query,http.status,rpc.status,Object.keys(http.body.data??{}),rpc.body.error?.code);
      const denied=reader==='guest'&&query.includes('userAccount');
      assert.equal(http.status,denied?401:200);
      assert.equal(http.status,rpc.status);
      if(denied){
        assert.equal(http.body.error.code,-32001);
        assert.deepEqual(http.body.error,rpc.body.error);
      }else{
        assert.deepEqual(http.body,rpc.body.result.structuredContent);
        const {workspace,whoAmI,userAccount}=http.body.data;
        if(query.includes('workspace')){
          assert.match(workspace.version,/^\d+\.\d+\.\d+$/);
          assert.match(workspace.revision,/^[a-f0-9]{64}$/);
        }else if(query.includes('whoAmI')){
          assert.equal(whoAmI.authenticated,reader==='owner');
          assert.equal(whoAmI.role,reader==='owner'?'maintainer':'anonymous');
        }else assert.equal(userAccount.subject,reader==='member'?'uor://nova-user':'uor://afflom');
      }
      report.graphql.push({reader,query,route:viaMcp?'/mcp':'/graphql',status:http.status});
    }
  }
  const mutation={query:'mutation($flowId:String!,$steps:JSON!,$initialCredits:Int){createFlowRun(flowId:$flowId,steps:$steps,initialCredits:$initialCredits)}',
    variables:{flowId:'transport-check',steps:[{id:'first'},{id:'last',requires:['first']}],initialCredits:2}};
  const direct=await send({path:'/graphql',headers:owner.headers,data:mutation});
  const machine=await request({path:'/mcp',headers:owner.headers,data:{jsonrpc:'2.0',id:40,method:'tools/call',
    params:{name:'execute_graphql',arguments:mutation}}});
  assert.equal(direct.status,200);
  assert.deepEqual(direct.body,machine.body.result.structuredContent);
  const state=direct.body.data.createFlowRun;
  assert.equal(state.credits,2);
  assert.deepEqual(state.steps.map(x=>x.state),['Queued','Queued']);
  report.flowParity={credits:state.credits,steps:state.steps.length,checkpoint:state.checkpointKappa.slice(7,19)};
  if(process.argv.includes('--graphql-only')){
    writeFileSync(prefix+'-graphql-report.json',JSON.stringify(report,null,2)+'\n');
  }else{
    const reference=await request({operation:'save',headers:owner.headers,args:[{op:'setFlowPolicy',field:'initialCredits',value:2}]});
    const flowId='private-'+randomBytes(8).toString('hex');
    const run=(via,operation,...args)=>request({browser:via==='browser',operation,headers:via==='other'?other.headers:owner.headers,reference,flowId,args});
    function record(stage,{head,flow}){
      console.log(stage,flow.state,head.slice(0,12));
      report.sequence.push({stage,head:head.slice(0,12),checkpoint:flow.checkpointKappa.slice(7,19),states:flow.steps.map(s=>s.state)});
      return head;
    }
    const initial=await run('browser','create',[{id:'first'},{id:'last',requires:['first']}]);
    assert.equal(initial.flow.credits,2);
    const first=await run('browser','advance',record('create',initial),{type:'dispatch_ready'});
    assert.deepEqual(first.flow.dispatchedStepIds,['first']);
    const head=record('dispatch',first);
    const effect={message:randomBytes(16).toString('hex')};
    async function deliver(via,inserted){
      const result=await run(via,'deliver',head,'first',effect);
      assert.equal(result.inserted,inserted);
      const count=db.prepare('SELECT count(*) AS n FROM flow_deliveries').get().n;
      assert.equal(count,1);
      report.deliveries.push({via,inserted,count});
      return result.receipt;
    }
    const receipt=await deliver('browser',true);
    await worker.terminate();
    const time=performance.now();
    await sleep(3200);
    report.waitMs=Math.floor(performance.now()-time);assert.ok(report.waitMs>3000);
    start();
    const restored=await run('mcp','resume');
    assert.deepEqual(restored,first);record('cold reopen',restored);
    assert.equal(await deliver('mcp',false),receipt);
    await assert.rejects(run('other','resume'),/REVISION_UNAVAILABLE/);
    await assert.rejects(run('browser','resume',initial.head),/OBSOLETE_HEAD/);
    await assert.rejects(run('mcp','deliver',head,'first',{}),/DELIVERY_CONFLICT/);
    const {body}=db.prepare('SELECT body FROM flow_heads').get();
    const bad=body.slice();bad[15]^=1;
    db.prepare('UPDATE flow_heads SET body=?').run(bad);
    await assert.rejects(run('mcp','resume'),/INVALID_SEAL/);
    db.prepare('UPDATE flow_heads SET body=?').run(body);
    const ack=await run('mcp','advance',head,{type:'step_confirm',stepId:'first',causalWitness:{logIndex:12}});
    assert.equal(ack.flow.confirmedCount,1);
    const next=await run('browser','advance',record('confirm',ack),{type:'dispatch_ready'});
    record('advance',next);assert.deepEqual(next.flow.dispatchedStepIds,['last']);
    assert.deepEqual(next.flow.steps.map(s=>s.attempts),[1,1]);
    await assert.rejects(run('mcp','deliver',head,'first',effect),/OBSOLETE_HEAD/);
    assert.equal(capturedPosts.length-prior,1);
    assert.equal(db.prepare('SELECT count(*) AS n FROM flow_deliveries').get().n,1);
    for(const marker of [draftKey,flowId,effect.message])assert.ok(!readFileSync(database).includes(marker));
    report.refusals=['REVISION_UNAVAILABLE','OBSOLETE_HEAD','DELIVERY_CONFLICT','INVALID_SEAL'];
    writeFileSync(prefix+'-resume-report.json',JSON.stringify(report,null,2)+'\n');
  }
}finally{await worker?.terminate();await browser.close();db.close();rmSync(dir,{recursive:true})}
