// Disposable scope checks. The owner signs the grant returned by the slot.
// Only the HTTP status matrix and non-identifying outcomes enter the review.
import {browserTransport} from './installed-browser.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';

export async function slotGrants({bundleBytes,origin,installation,files,engine,gateway,enroll}){
 const transport=browserTransport({origin,installation,gateway});
 const subject=captureSubject(installation);
 assert.equal(subject.imageSha256,sha(bundleBytes));
 const spec=journeySpec(bundleBytes,'J-27-capability-grant-and-stream-sharing');
 const store={writeCanonical:value=>{
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);return {hash,bytes};
 }};
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   assert.equal(engine,'Chromium '+browser.version());
   const inspect=async n=>{
     const ctx=await browser.newContext({serviceWorkers:'block'});
     const rec=createSessionRecorder({bundleBytes,ledger:subject.ledger});
     try{
       const page=await ctx.newPage();
       await page.route('**/*',route=>new URL(route.request().url()).origin===origin?transport.route(route):route.abort());
       await rec.attachPage(page,origin);
       await page.goto(origin+'/mcp-manifest.json');
       const path='/artifacts/edge-translator-shim.js';
       const source=await page.evaluate(async path=>(await fetch(path)).text(),path);
       assert.ok(source===JSON.parse(bundleBytes).assets[path].bodyText);
       const selection=JSON.parse(JSON.parse(bundleBytes).assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.releaseSelection;
       const exports=selection?'versionAllows,releaseModel':'semverIsPatch';
       const host=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {'+exports+'};').toString('base64'));
       // Newer translators project the patch rule from the operator signer.
       let allows=host.semverIsPatch;
       let patch={};
       if(selection){
         assert.deepEqual(host.releaseModel,selection);
         const operators=selection.signers.filter(row=>row.keys==='operator');
         assert.deepEqual(operators,[{keys:'operator',version:['same','same','greater']}]);
         const policy=operators[0].version;
         allows=(current,next)=>host.versionAllows(policy,current,next);
         patch={patchRule:{operation:'versionAllows',policy}};
       }
       const rpc=async(method,params,actor,cap)=>page.evaluate(async ({method,params,bearer,cap})=>{
         const response=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json',
           ...(bearer?{authorization:bearer}:{}),...(cap?{'x-uor-capability':cap}:{})},
           body:JSON.stringify({jsonrpc:'2.0',id:31,method,params})});
         const {result,error}=await response.json();
         return {contents:result?.contents,status:response.status,value:result?.structuredContent,error:!!(error||result?.isError)};
       },{method,params,bearer:actor?.bearer,cap});
       const signer=subject=>{
        const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519');
        const key=publicKey.export({format:'jwk'}).x;
        const sign=data=>data+'.'+crypto.sign(null,Buffer.from(data),privateKey).toString('base64url');
        const token=sign('uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,...(gateway?{aud:origin+'/mcp'}:{}),iat:Math.floor(Date.now()/1000)})).toString('base64url'));
        return {subject,key,sign,signature:data=>crypto.sign(null,data,privateKey).toString('base64'),bearer:'Bearer '+token,certificate:{subject,publicKey:{raw:key}}};
       };
       const owner=signer('uor://stream-owner-'+n),peer=signer('uor://reader-'+n),another=signer('uor://other-reader-'+n);
       await enroll([owner,peer,another].map(actor=>actor.certificate));
       const inbox=owner.subject+'/agents/helper/inbox',stream=owner.subject+'/streams/briefing',uri=owner.subject+'/prisms/briefing';
       const grant=async(uri,grantee,streamUri)=>rpc('tools/call',{name:'prism_issue_capability_grant',arguments:{issuer:owner.subject,grantee,issuerPublicKeyRaw:owner.key,resources:[uri],scopes:['read'],ttlSec:180,streamUri}},owner);
       const gql=async(query,variables)=>(await rpc('tools/call',{name:'execute_graphql',arguments:{query,variables}},owner)).value;
       // Isolated synthetic publication. This model does not attest to the release.
       const model={prism:'briefing',uri,title:'Shared briefing',operator:uri+'/operator',version:'0.1.0',visibility:'shared',
        facets:{humanStakeholder:{goal:'Read the briefing'},machineStakeholder:{goal:'Serve the shared edition'},concerns:[{id:'scope',title:'Limit sharing'}],
           standardsProfile: { implementationLevel: "full", conformanceStatus: "verified", catalogArtifact: "/artifacts/standards-catalog.json", standards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"], referencedStandards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"] },
        threats:[{id:'privacy',control:'Explicit capability'}],opl:{objects:['Edition'],processes:['Publish'],links:[{from:'Publish',to:'Edition',label:'produces'}]},
        uml:{initialState:'Draft',states:['Draft','Issued'],transitions:[{from:'Draft',to:'Issued',event:'publish'}]},
        authorization:{policy:'Stream capability'},aesthetics:{tokenSet:'w3c.dtcg-1.0'},desiredState:{version:'0.1.0',inSpec:true},
        health:{invariant:'orphans == 0'},api:{transport:'https://prism.uor.foundation/mcp',uri}}};
       const p=await gql('query($ns:String,$pm:JSON,$visibility:String){prepareNamespaceCommitStatement(namespace:$ns,prismModel:$pm,visibility:$visibility)}',{ns:owner.subject,pm:model,visibility:"shared"});
       const prep=p?.data?.prepareNamespaceCommitStatement;
       assert.deepEqual([prep?.admissible,prep?.visibility,prep?.sealed],[true,'shared',false]);
       const receipt=await gql('mutation($d:JSON!,$ns:String){publishNamespaceCommit(dsseEnvelope:$d,namespace:$ns)}',{ns:owner.subject,d:{payloadType:prep.payloadType,payloadBase64:prep.payloadBase64,publicKeyRaw:owner.key,signatureBase64:owner.signature(Buffer.from(prep.dssePaeBase64,'base64'))}});
       assert.equal(receipt?.data?.publishNamespaceCommit?.published,true);
       const run=(actor,token)=>rpc('tools/call',{name:'prism_run_app',arguments:{uri,state:0,event:'publish'}},actor,token);
       const read=(actor,token)=>rpc('resources/read',{uri:inbox},actor,token);
       const wildcard=await grant(inbox,'*',stream);
       assert.equal(wildcard.error,true);
       assert.equal(wildcard.value.code,'UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN');
       const proofs=[];
       for(const [resource,grantee,source,access] of [[inbox,peer.subject,undefined,read],[uri,'*',stream,run]]){
        const {value,error}=await grant(resource,grantee,source);
        assert.equal(error,false);
        const {signingInput,claims}=value;
        assert.equal(claims.iss,owner.subject);
        assert.equal(claims.sub,grantee);
        assert.equal(claims.streamUri,source);
        assert.deepEqual(claims.resources,[resource]);
        assert.deepEqual(claims.scopes,['read']);
        assert.equal(claims.issuerPublicKeyRaw,owner.key);
        assert.ok(signingInput.startsWith('uor_cap1.'));
        assert.deepEqual(JSON.parse(Buffer.from(signingInput.split('.')[1],'base64url')),claims);
        const cap=owner.sign(signingInput);
        const own=await access(owner),before=await access(peer),after=await access(peer,cap);
        const other=await (access===read?run:read)(peer,cap);
        const alternate=await access(another,cap);
        const anonymous=await access(null,cap);
        const changed=owner.sign('uor_cap1.'+Buffer.from(JSON.stringify({...claims,exp:claims.iat-1})).toString('base64url'));
        const expired=await access(peer,changed);
        const statuses=[own.status,before.status,after.status,other.status,alternate.status,anonymous.status,expired.status];
        assert.deepEqual(statuses,access===read?[200,403,200,403,403,403,403]:[200,403,200,403,200,200,403]);
        let result;
        if(access===read){
          assert.deepEqual(after.contents,own.contents);
          const item=JSON.parse(after.contents[0].text);
          assert.equal(item.uri,inbox);
          result=item.kind;
          assert.equal(result,'AgentInbox');
        }else{
          result=after.value.executionResult.nextStateName;
          assert.equal(result,'Issued');
          assert.equal(own.value.executionResult.nextStateName,result);
        }
        assert.equal((await access(peer,cap)).status,200);
        proofs.push({statuses,result});
       }
       const versions=['1.51.1','1.52.0','2.0.0','1.51.0','invalid'].map(v=>allows('1.51.0',v));
       assert.deepEqual(versions,[true,false,false,false,false]);
       await rec.flush();
       return {rec,observed:{proofs,wildcard:wildcard.value.code,versions,...patch}};
     }finally{await ctx.close()}
   };
   const first=await inspect(1),second=await inspect(2);
   assert.deepEqual(first.observed,second.observed);
   return sealJourneyObservation({store,subject,spec,sessionRec:first.rec,readbackRec:second.rec,observed:first.observed}).row;
 }finally{await browser.close()}
}
