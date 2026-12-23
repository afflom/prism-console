import {combinedBrowser} from '../verifier/combined-origin.mjs';
import {effectLedgers} from '../verifier/effect-ledgers.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {fixtureDirectory} from './runtime.mjs';
import {publisherResolver,studioPin,ownedPin,reviewPin,edgeCallsPin} from './publisher-resolver.mjs';
import {imageFile,pinnedImage,images} from '../verifier/publisher-images.mjs';
import {fixtureBinding} from './rehearsal-ledger.mjs';
const variants=[...effectLedgers,['--combined-browser-bound','combined-browser-bound',combinedBrowser.originOnly,combinedBrowser.projected]].filter(([flag])=>process.argv.includes(flag));
const [variant]=variants;
const calls=process.argv.includes('--edge-calls');
const review=process.argv.includes('--studio-review');
const owned=process.argv.includes('--studio-owned');
assert.ok([...variants,calls,review,owned,process.argv.includes('--studio')].filter(Boolean).length<=1);
const studio=variant?variant[1]:calls?'edge-calls':review?'review':owned?'owned':process.argv.includes('--studio');
const prefix=variant?'build/publisher-'+studio:calls?'build/publisher-edge-calls':review?'build/publisher-studio-review':owned?'build/publisher-studio-owned':'build/publisher-studio';
if(!studio)assert.equal(pinnedImage,images.testnet[1]);
const raw=readFileSync(studio?prefix+'.json':imageFile);

const dir=mkdtempSync(join(tmpdir(),'ledger-'));
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const key=publicKey.export({format:'jwk'}).x,subject='uor://testnet-reviewer';
const directory=fixtureDirectory({subject,role:'maintainer',publicKey:{raw:key}});
const secret=randomBytes(32).toString('base64url');
let leaks=0,id=0;
const counts={probes:0,reads:0,writes:0};
const resolver=await publisherResolver(raw,async()=>{leaks++;throw Error("Workspace traffic outside binding")},false,undefined,false,undefined,studio);
const draftId='isolation-check';
async function call(worker,env,args){
 const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url');
 const response=await worker('/mcp',{method:'POST',headers:{authorization,'x-uor-draft-key':secret,'content-type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:++id,method:'tools/call',params:{name:'prism_workspace_draft',arguments:args}})},env);
 const reply=await response.json();
 if(response.status===503){assert.equal(reply.error,'WORKSPACE_LEDGER_UNAVAILABLE');return null}
 assert.equal(response.headers.get('x-prism-ledger'),env.PRISM_LEDGER_ID);
 assert.equal(reply.id,id);
 assert.ok(reply.result,reply.error?.message);
 return reply.result;
}
const put=note=>({action:'put',kind:'note',visibility:'private',draftId,operations:[{note}]});
const ids=[];
try{
 for(const engine of ['native','portable']){
   const worker=await resolver.open(engine);
   const ledgers=['first','second'].map(label=>fixtureBinding(dir,label,directory,counts));
   try{
     for(const [index,{env}] of ledgers.entries()){
       if(engine==='native'){
         const saved=await call(worker,env,put(index));
         assert.ok(saved.structuredContent.stored&&saved.structuredContent.sealed,saved.structuredContent.code);
         ids.push(saved.structuredContent.rekorUuid);
       }
       const list=await call(worker,env,{action:'list'});
       const rows=list.structuredContent.drafts;
       assert.equal(rows.length,1);
       assert.equal(rows[0].draftId,draftId);
       assert.equal(rows[0].rekorUuid,ids[index]);
     }
     if(engine==='native'){
       const [a,b]=ledgers;
       const altered=service=>({...a.env,PRISM_WORKSPACE_LEDGER:service});
       for(const service of [undefined,b.env.PRISM_WORKSPACE_LEDGER,{fetch:async()=>{throw Error('down')}}]){
         assert.equal(await call(worker,altered(service),put(3)),null);
       }
       const spoof=altered({fetch:async()=>Response.json({ledgerSha256:b.env.PRISM_LEDGER_ID},
         {headers:{'x-prism-ledger':a.env.PRISM_LEDGER_ID}})});
       assert.equal(await call(worker,spoof,put(3)),null);
       const redirected=altered({fetch:async()=>new Response(null,{status:307,
         headers:{location:'https://rekor.sigstore.dev','x-prism-ledger':a.env.PRISM_LEDGER_ID}})});
       assert.equal(await call(worker,redirected,put(3)),null);
       let failedWrites=0;
       const broken=altered({fetch:async req=>{
         if(new URL(req.url).pathname!=='/api/v1/log/entries')return a.env.PRISM_WORKSPACE_LEDGER.fetch(req);
         failedWrites++;
         throw Error('Disconnected after probe');
       }});
       const failed=await call(worker,broken,put(4));
       assert.equal(failedWrites,1);
       assert.ok(failed.isError&&!failed.structuredContent?.stored);
     }
   }finally{ledgers.forEach(x=>x.close())}
   console.log(engine,counts,leaks);
 }
 assert.equal(new Set(ids).size,2);
 assert.ok(ids.every(x=>/^[a-f0-9]{80}$/.test(x)));
 assert.equal(leaks,0);
 assert.equal(counts.writes,2);
 assert.deepEqual(resolver.unknown,[]);
 const report={scope:'Local resolver and two SQLite fixtures. No publisher installation.',bundleSha256:variant?variant[3]:calls?edgeCallsPin:review?reviewPin:owned?ownedPin:studio?studioPin:pinnedImage,
  engines:['native','portable'],ledgers:2,coldReopen:true,...counts,publicWorkspaceCalls:leaks,
  resolverCalls:resolver.reads,refusals:6,hostedInstallationVerified:false};
 writeFileSync(studio?prefix+'-ledger.json':'build/publisher-testnet-ledger.json',JSON.stringify(report,null,2)+'\n');
}finally{rmSync(dir,{force:true,recursive:true})}
