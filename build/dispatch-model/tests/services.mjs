import {generationCases} from '../verifier/generation.mjs';
import {examples as admissionExamples} from '../verifier/release-artifact.mjs';
import {examples as gatewayExamples} from '../verifier/gateway.mjs';
import {examples as ledgerExamples,observations as ledgerRead,addresses as ledgerFields} from '../verifier/ledger.mjs';
import {examples as namespaceExamples,initialize as namespaceInitialize} from '../verifier/namespace.mjs';
import {examples as ingressExamples,seed as ingressSeed,readIngress} from '../verifier/ingress.mjs';
import {examples as auditExamples,initialize as auditInitialize,readAudit} from '../verifier/audit.mjs';
import {examples as routeResponseExamples,initialize as responseInitialize,readResponse} from '../verifier/response-routes.mjs';
import {examples as exchangeExamples,initialize as exchangeInitialize,readExchange} from '../verifier/exchange.mjs';
import {examples as dispatcherExamples,initialize as dispatcherInitialize,readDispatcher} from '../verifier/dispatcher.mjs';
import {examples as entryExamples,initialize as entryInitialize,readEntry} from '../verifier/entry.mjs';
import {examples as domainExamples} from '../verifier/domains.mjs';
const restoreChecks={};
import {examples as restoreExamples} from '../verifier/restore.mjs';
import {examples as readExamples} from '../verifier/workspace-read.mjs';
import * as workspaceCases from '../verifier/workspace.mjs';
import * as relayExamples from '../verifier/relay.mjs';
import * as stage from '../verifier/stage.mjs';
import {canonical as graphCanonical} from '../verifier/canonical.mjs';
import {graphInputs} from './graph-inputs.mjs';
import {operations as graphOperations} from '../verifier/graph.mjs';
import * as payload from '../verifier/payload.mjs';
import * as clients from '../verifier/client-url.mjs';
import {protocolCases} from '../verifier/dispatch.mjs';
import {responseExamples} from './response-cases.mjs';
import {markupCases,markupPolicy,assignedMarkup} from './markup-cases.mjs';
import {deltaExamples} from '../verifier/delta.mjs';
import {stagedBytes} from '../verifier/uorc.mjs';
import {ruleCases,portableRules} from './admission-rules.mjs';
import {resumeCases,checkResumes} from './resume-cases.mjs';
import {authTransitions} from './authorization-cases.mjs';
import {examples as discoveryCases,checkDiscoveryPhases} from './discovery-phases.mjs';
import {resourceCases} from "./resolution-cases.mjs";
import {reviewCases} from './review-cases.mjs';
import {exerciseOAuth,oauthCases} from './oauth.mjs';
import {exerciseClosure,proofCases} from "./closure.mjs";
import {exerciseCompiler,compilerCases} from './compiler.mjs';
import {renderCases,exerciseRenderer} from './render.mjs';
import {formatCases,exerciseFormats} from './formats.mjs';
import {guestCases,exerciseGuest} from './guest.mjs';
import {blake3} from '@noble/hashes/blake3';
// Temporary exports allow direct coverage of internal projections. No network or ledger.
import {gateCases} from './gates.mjs';
import {contractCases} from './contracts.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {loadHost,sourcePath,boot} from './runtime.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
// Development mode still runs every direct ABI example. The additional
// suite and full mutation set are mandatory for a release report.
const directOnly=process.argv[2]==='--direct';
const requested=new Set(process.argv.slice(3));
assert.ok(directOnly?requested.size>0:process.argv.length===2,'Use --direct with service names or run the full suite without options');
const raw=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const source=JSON.parse(bundle.assets[sourcePath].bodyText);
const binding=JSON.parse(fs.readFileSync('bootstrap/ports.json'));
const functions=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel.functions;
for(const [id,item] of Object.entries(binding))if(id.startsWith('extension:')||id.startsWith('compiler:')){
 const pos=functions.findIndex(row=>row.service===item.service);
 assert.ok(pos>=0&&!binding[pos]);binding[pos]=item;delete binding[id];
}
const methods=Object.entries(binding);
const lex=JSON.parse(fs.readFileSync('bootstrap/lexicon.json'));
const old=fs.readFileSync('work/merged.wasm');
assert.equal(sha(old),'f196b0b56345c56fafa5a91c2ee1ac655b9e309e6469c281d224db4886a23f11');
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,signDraftContent};');
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
const instantiate=(bytes,legacy=false)=>{
 const convert=(args,input)=>execFileSync('wasm-tools',args,{input,maxBuffer:12<<20});
 const text=convert(['print','-'],bytes).toString();
 const count=WebAssembly.Module.imports(new WebAssembly.Module(bytes)).length;
 // Numeric seeds can also identify retired compiler slots. The archived
 // admission module only contains the original application definitions.
 const historical=text.match(/^  \(func /gm)?.length;
 if(legacy)assert.equal(historical,434);
 const extra=methods.filter(([slot,f])=>!legacy||(f.seed&&Number(slot)<historical)||f.service==="draft.anchor").map(([i,{service}])=>'(export "'+service+'" (func '+((legacy&&service==="draft.anchor"?409:Number(i))+count)+'))').join('\n');
 const chars='(export "term" (func '+(14+count)+'))'+Object.keys(lex).map(i=>'(export "lex'+i+'" (func '+(Number(i)+count)+'))').join('\n');
 const mod=new WebAssembly.Module(convert(['parse','-'],text.slice(0,text.lastIndexOf(')'))+extra+chars+')'));
 const ops=host.createHostEnv();
 const refs=new WebAssembly.Instance(mod,ops.imports);
 ops.attach(refs);
 return (i,args,context={})=>{
  if(i===14)return ops.get(refs.exports.term(args));
  if(lex[i])return refs.exports['lex'+i](args);
  const {service,kinds:current,action}=binding[i];
  const kinds=legacy&&+i===114?'t':legacy&&+i===292?'vs':current;
  const {get,alloc,imports,attach}=host.createHostEnv();
  // Compare both modules at the same second. Private draft records include
  // the fixture clock in their sealed payload. Never change the runtime clock.
  if(service==="capability.prepare"||+i===358||+i===299||service==="oauth.session"||service==="draft.seal"||service==="draft.write"||service==="account.enrollment")imports.uor_host.now_sec=()=>1700000000;
  const instance=new WebAssembly.Instance(mod,imports);
  attach(instance);
  const memory=new Uint8Array(instance.exports.memory.buffer);
  const words=new DataView(memory.buffer);
  let address=800000;
  if(binding[i].symbol)address=800128;
  for(const [off,k] of [[691316,'delegationRequest'],[1462256,'providerProofs'],[1462284,'proposedAccount'],[1462212,'actorUri'],[1462176,'actorRole'],[1462220,'actorOwner'],[1462352,'publisherUri'],[1462240,'publisherEmail'],[1462356,'lookupUri'],[1462280,'lookupKey'],[1462160,'pendingStatement'],[1462164,'pendingPublicKey'],[691368,'manifest'],[691292,'artifactIndex'],[691284,'workspaceDigest'],[691280,'responseName'],[691328,'httpRequest'],[691332,'rpcRequest'],[691336,'workspace'],[691376,'releaseState'],[691380,'admissionState'],[691348,'reader'],[1462512,'resolvedKey'],[1462232,'draftParameters'],[691356,'directory'],[691304,'session'],[691360,'gatewayId'],[1462484,'requestId'],[691364,'publication']]) words.setInt32(off,alloc(context[k]),true);
  words.setInt32(1462436,63,true);
  if(+i===374){memory[1462392]=+!!context.agentsMerged;memory[1462368]=+!!context.filterUserScope;words.setInt32(1462276,alloc(context.sessionAccount),true);}
  if(service==='edge.resume'){
    words.setInt32(1462436,args[0],true);
    for(const [key,address]of Object.entries({pendingRpc:1462268,pendingUri:1462272,clientRequest:1462508}))
      words.setInt32(address,alloc(context[key]),true);
  }
  words.setInt32(1462420,context.savedGraph||0,true);
  words.setInt32(1462208,alloc(context.savedQuery),true);
  words.setInt32(1462304,alloc(context.savedVariables),true);
  words.setInt32(691340,alloc(context.snapshot),true);
  words.setInt32(1462496,alloc(context.token),true);
  words.setInt32(691288,alloc(context.imperativeKeys),true);
  words.setInt32(1462464,alloc(context.incomingVariables),true);
  words.setInt32(1462452,alloc(context.incoming),true);
  words.setInt32(1462192,99,true);
  words.setInt32(691372,Number(context.proposalRead===true),true);
  if(context.ledgerPhase!==undefined||service==='ledger.integrate'){
   for(const [name,addr] of Object.entries(ledgerFields))words.setInt32(addr,alloc(context[name]),true);
   memory[691324]=context.ledgerPhase??0;
  }
  memory[691325]=context.operationCode??0;
  memory[1462216]=Number(context.omitAuthorization===true);
  memory[1462236]=Number(context.verifiedOidc===true);
  memory[1462288]=Number(context.verified===true);
  for(const [off,name] of [[691344,'variables'],[691352,'query'],[691300,'artifactReference'],[1462388,'graphField'],[1462320,'directGraph']])
    words.setInt32(off,alloc(context[name]),true);
  for(const [off,name] of [[1462340,'refreshGrant'],[1462332,'oauthSession'],[1462244,'actorDelegated'],[691312,'viaResource'],[1462348,'graphRoute'],[1462360,'resetCache'],[1462393,'cacheCleared']])
    memory[off]=Number(context[name]===true);
  if(context.personalFixture)namespaceInitialize(memory,alloc,context);
  if(context.ingressFixture&&service==='ingress.request')ingressSeed(memory,alloc);
  if(context.auditFixture)auditInitialize(memory,alloc,context);
  if(context.responseFixture)responseInitialize(memory,alloc,context);
  if(context.exchangeFixture)exchangeInitialize(memory,alloc,context);
  if(context.dispatchFixture)dispatcherInitialize(memory,alloc,context);
  if(context.entryFixture)entryInitialize(memory,alloc,context);
  const values=structuredClone(args);
  const params=values.flatMap((v,index)=>{
    switch(kinds[index]){
      case 't':case 'b':case 'i':return [v];
      case 'd':words.setInt32(800000,alloc(v),true);return [800000];
      case 'p':{
        if(index===1&&['compiler.emitLiteral','compiler.emitSpan'].includes(service)){
          const base=242*65536;
          for(const [offset,value] of [[8,alloc(v.data)],[12,alloc(v.literals)],[16,base+v.used],[20,base+655360],[40,alloc(v.code)]])
            words.setUint32(800128+offset,value,true);
          return [800128];
        }
        if(!Array.isArray(v)||!binding[i].symbol)return [800000];
        words.setInt32(800016,v[0],true);words.setInt32(800020,v[1],true);return [800016];
      }
      case 'z':{const b=Buffer.from(v);memory.set(b,1265552);return [b.length]}
      case 'v':return [alloc(v)];
      case 's':case 'S':{
        const b=Buffer.from(v||''),start=address;
        memory.set(b,start);address+=b.length+1;return [start,b.length];
      }
      default:throw Error('Unknown ABI binding');
    }
  });
  assert.equal(values.length,kinds.length);
  if(legacy&&+i===114)params[0]=[...statementTypes].find(([,name])=>name===args[0])[0];
  const result=instance.exports[service](...params);
  if(+i===153 && result===-1)return {value:null,denied:true};
  const span=offset=>Buffer.from(memory.buffer,words.getUint32(800000+offset,true),words.getUint32(800004+offset,true)).toString();
  function typed(){
   if(['compiler.emitLiteral','compiler.emitSpan'].includes(service)){
     values[1].used=words.getUint32(800144,true)-242*65536;
     return [words.getUint32(800000,true)?span(0):null,values[1]];
   }
   const word=offset=>words.getUint32(800000+offset,true);
   switch(action){
     case 'result':return word(0)?span(0):Object.hasOwn(source.runtime.services[service].output,'value')?get(word(4)):word(4);
     case 'publishItem':return word(0)?span(0):values[1];
     case 'insert':return result?Buffer.from(memory.buffer,result,21).toString():values[0];
     case 'textResult':return span(4);
     case 'lookup':return word(0)?word(4):null;
     case 'cursorLookup':return [word(0)?word(4):null,word(16)];
     case 'quantify':return [result,word(16)];
     case 'appendTo':return values[0];
   }
  }
  const value=['result','insert','publishItem','textResult','lookup','cursorLookup','quantify','appendTo'].includes(action)?typed():binding[i].collect?(words.getUint32(800000,true)?span(0):get(words.getUint32(800004,true))):action==='allocate'?{index:result,locals:values[0]}:action==='stamp'?{tag:get(result),document:values[0]}:action==='indexedFrame'?{predicate:get(words.getInt32(800000,true)),uuid:get(words.getInt32(800004,true)),logIndex:words.getBigInt64(800008,true).toString()}:action==='frame'?Object.fromEntries(binding[i].slots.map((key,index)=>[key,get(words.getInt32(800000+index*4,true))])):action==='diagnose'?(words.getUint32(800000,true)?binding[i].messageOnly?span(0):[span(0),span(8)]:null):['supply','reviseRows','mergeRows'].includes(action)?{changed:result,record:values[0]}:action==='classify'?[binding[i].width===1?memory[800000]:words.getInt32(800000,true),get(words.getInt32(800004,true))]:
    action==='ensure'?[values[0],get(result),get(result)===values[0][binding[i].field??get(instance.exports.term(args[1]))]]:
    action==='pair'?{authority:get(words.getInt32(800000,true)),mixed:Boolean(memory[800004])}:
    action==='assess'?{assessment:get(result),issues:values[1]}:
    ['audit','check'].includes(action)?{accepted:result,issues:values[binding[i].sink??1]}:['test','integer','recognize','tagged'].includes(action)?result:result===undefined?values[0]:get(result);
  if(+i===151&&value?.op==='ed25519_verify'){
    assert.equal(memory[691324],3);
    const candidate=context.directory.activeDelegations.find(d=>d.predicate?.agentPublicKeyRaw===context.delegationRequest.pubRaw);
    assert.deepEqual(get(words.getInt32(691376,true)),{verifyPhase:true,isAgentDelegation:true,deleg:candidate,pubRaw:context.delegationRequest.pubRaw??null});
  }
  if(+i===383){
    const ok=value?.op==='batch';
    assert.equal(words.getInt32(1462436,true),ok?24:0);
    if(ok)assert.deepEqual(get(words.getInt32(1462496,true)),JSON.parse(Buffer.from(args[0].split('.')[1],'base64url')));
    else assert.equal(words.getInt32(1462496,true),0);
  }
  if(+i===394&&value?.op==='batch'){
    assert.equal(words.getInt32(1462436,true),43);
    assert.equal(get(words.getInt32(1462384,true)),values[0]);
    assert.equal(get(words.getInt32(1462364,true)),values[1]);
    if(legacy)assert.equal(value.ops[0].url,'https://rekor.sigstore.dev/api/v1/log/entries');
    else assert.equal(value.ops[0].op,'draft_anchor');
    assert.equal(value.ops[1].op,args[2]?'cache_del':'cache_set');
    if(!args[2])assert.deepEqual(JSON.parse(value.ops[1].value),JSON.parse(JSON.stringify(values[1])));
  }
  if(+i===399&&value){
    assert.equal(get(words.getInt32(1462164,true)),value.ops[0].publicKeyRaw);
    assert.equal(words.getInt32(1462228,true),5);
    assert.equal(words.getInt32(1462248,true),args[1]);
    assert.equal(words.getInt32(1462436,true),61);
  }
  if(+i===330&&words.getInt32(1462436,true)===66){
    const rows=get(words.getInt32(1462292,true));
    assert.deepEqual(rows.map(r=>r.idToken),value.ops.slice(1).map(r=>r.url.split('id_token=')[1]));
    assert.deepEqual(rows.map(r=>[r.subject,r.email]),context.proposedAccount.linkedIdentities.map(r=>[r.subject,r.email]));
  }
  if(+i===234){
    for(const [at,expected] of [[1462196,args[1]],[1462188,args[3]],[1462192,0],[1462436,52]])assert.equal(words.getInt32(at,true),expected);
    for(const [at,expected] of [[1462200,args[0]],[1462476,args[2]]])assert.equal(get(words.getInt32(at,true)),expected);
  }
  if(Number(i)===388){
    assert.equal(words.getInt32(1462228,true),args[1]);
    assert.equal(words.getInt32(1462248,true),args[2]);
    assert.equal(words.getInt32(1462436,true),61);
  }
  if([219,232].includes(+i)){
    assert.equal(memory[1462348],0);
    for(const at of [1462320,1462388])assert.equal(words.getInt32(at,true),0);
  }
  if(+i===138)assert.deepEqual(get(words.getInt32(691376,true)),{previous:1,cand:values[1],pred:JSON.parse(value.text),isPromo:Boolean(values[0])});
  if(+i===325)assert.equal(memory[1462393],Number(context.resetCache&&args[0]?.op==='cache_get'));
  if(+i===202)assert.equal(memory[1462393],0);
  const checkpoint=action==='checkpoint'?(+i===144?
    {chunks:get(words.getInt32(691308,true)),via:memory[691312],reference:get(words.getInt32(691300,true))}:
    get(words.getInt32(691376,true))):null;
  const dispatch={};
  if(+i===382){
    const read=off=>get(words.getInt32(off,true));
    Object.assign(dispatch,{body:values[0].bodyText,verified:memory[1462409],key:read(1462280),filter:memory[1462368],
      savedGraph:words.getInt32(1462420,true),owner:read(1462312),original:read(1462204),resume:memory[1462428]});
  }
  if([177,324,373].includes(+i)){
    const read=off=>get(words.getInt32(off,true));
    for(const [label,address] of Object.entries(binding[177].scratch))dispatch[label]=read(address);
    dispatch.operation=memory[691325];dispatch.via=memory[691312];dispatch.request=read(691328);
    if(+i===324){
      assert.equal(dispatch.request.headers?.authorization,undefined);
      assert.deepEqual([read(1462468),read(1462492),read(1462224),memory[1462316]],args);
    }
    if(+i===373)dispatch.direct=words.getInt32(1462320,true);
  }
  if(+i===374)for(const n of [1462252,1462308,1462268,1462272])dispatch[n]=get(words.getInt32(n,true));
  if([119,163,172].includes(+i))dispatch.release=get(words.getInt32(691376,true));
  if(restoreChecks[+i]){
    if(context.ledgerPhase!==undefined)Object.assign(dispatch,ledgerRead(off=>get(words.getInt32(off,true)),memory[691324]));
    if(context.personalFixture)dispatch.mode=words.getInt32(1462436,true);
    if(context.ingressFixture)Object.assign(dispatch,readIngress(memory,get));
    if(context.auditFixture)Object.assign(dispatch,readAudit(memory,get));
    if(context.responseFixture)Object.assign(dispatch,readResponse(memory,get));
    if(context.exchangeFixture)Object.assign(dispatch,readExchange(memory,get));
    if(context.dispatchFixture)Object.assign(dispatch,readDispatcher(memory,get));
    if(context.entryFixture)Object.assign(dispatch,readEntry(memory,get));
    dispatch.field=get(words.getInt32(691280,true));
    dispatch.session=get(words.getInt32(691304,true));dispatch.code=memory[691325];
    dispatch.site=get(words.getInt32(691336,true));
    dispatch.pending=get(words.getInt32(691376,true));
    dispatch.continuation=memory[691324];
  }
  return {value,dispatch,mode:words.getInt32(1462436,true),boot:memory[691324],checkpoint};
 };
};
const run=instantiate(decoded.wasmBytes),baseline=instantiate(old,true);
const widths=JSON.parse(fs.readFileSync('bootstrap/terms.json')).widths;
let offset=0,termChecks=0;
for(const [i,width] of widths.entries()){
 const value=source.runtime.lexicon.terms[i];
 const previous=baseline(14,offset);
 assert.equal(run(14,offset),value,'Generated term '+i);
 if([2018,7438,7451,10895,11204].includes(offset))assert.equal(value,offset===10895?'[]':'');
 else assert.equal(value,previous,'Archived term '+i);
 offset+=width+1;termChecks++;
}
assert.equal(offset,16175);assert.equal(run(14,offset),null);
let byteChecks=0;
for(const i of Object.keys(lex)){
 for(let c=0;c<256;c++){assert.equal(run(i,c),baseline(i,c),'Character '+c+' in '+i);byteChecks++}
}
const fixture={uri:'uor://uor/user',id:'identifier',name:'Item name',title:'A document',predicate:{uri:'urn:sample'},workspace:{uri:'uor://scope'},admissionController:{uri:'urn:engine'},uuid:'6b83'};
const principal={issuer:'uor://uor.foundation',subject:'uor://example',role:'maintainer',revoked:false};
const special={
 66:[principal.issuer],94:[{certificate:principal}],
 354:["blake3:"+"f".repeat(64)],361:["/test.json",{value:"short"},"uor://uor/containers"],
 2:['uor://example'],3:['uor://example',7423],18:[200,{'content-type':'text/plain'},'body'],26:[fixture,0],27:['uri',0],
 44:[{},fixture,0,7265],46:['uuid'],49:[7,{owner:'user'},fixture],51:[fixture,8125],
 53:[fixture],57:['application/vnd.in-toto+json','payload'],58:[5304],63:[fixture,0],69:[8377,{hash:'abc'}],
 85:['0'.repeat(64)],103:[{},fixture],106:[fixture,0,7265],109:[fixture,0],115:['urn:item',null,'value'],
 185:[fixture,'name','fallback'],198:[fixture],199:['DENIED','Bad input'],212:[200,fixture,'no-store',''],
 286:['https://accounts.google.com','unit'],321:['source','text/plain','output','render','urn:target'],
 380:['source','text/plain','output','render'],420:['/path','digest','tag','emission','runtime']
};
const more={
 66:['uor://uor','uor://personal','uor://uor.foundation.fake',null].map(x=>[x]),
 94:[{issuer:'uor://uor'},{issuer:'uor://foreign'},{revoked:true},{revoked:null},{subject:'anonymous'},{role:'contributor',attestedClaims:[{role:'maintainer'}]}].map(x=>[{certificate:{...principal,...x}}]),
 354:[["blake3:"+"0".repeat(64)]],361:[["/a.json",{kappa:"model",text:"Δ 雪"},"urn:test"],["/b.json",{modelKappa:"primary",kappa:"secondary"},"urn:test"]],
 23:[['https://uor.foundation/predicates/uri/v1',0],[null,0]],
 45:[[{},fixture,0],[fixture,{},0]],100:[['uri',0],[null,0]],
 101:[['|one|two|','two'],['|one|','on'],[null,'x'],['||','']],
 105:['steward','maintainer','operator','contributor','viewer','unknown',null].map(x=>[x]),
 217:[[false],[true],[1],[{}],[null]],222:[['λόγος'],[null]],
 239:[['/','/'],['https://domain/','https://domain'],[null,'']],
 240:[['/'],['//'],['https://domain/'],[null]],
 242:[[fixture,'uri'],[null,'x']],249:[[fixture,'id'],[[],null],[null,'x']],
 253:[['accounts.google.com'],['https://accounts.google.com'],[null]],
 293:[null,[],[0],{}, {x:null},0,42,true,false,'','text'].map(x=>[x]),
 309:[null,[],[0],{}, {x:null},0,42,true,false,'','text'].map(x=>[x]),
 318:[[fixture,'workspace.uri'],[null,'key']],
 327:[[null],[''],['https://prism.uor.foundation/mcp/'],['https://prism.uor.foundation'],['https://elsewhere.invalid']],

 2:[['https://example.com'],[null]],3:[['https://example.com',7423],[null,7423]],
 18:[[404,{},null]],26:[[null,0]],27:[[null,0]],44:[[null,null,0,7265]],
 48:[[null,null,{value:42}]],51:[[null,8125]],53:[[{}]],57:[['type','']],70:[[null,{}]],
 74:[[{},0,null,46]],88:[[null,400,-32001,'invalid']],103:[[null,{u:'second'}]],
 185:[[{name:1},'name','fallback'],[{name:''},'name','fallback']],198:[['display'],[{}],[{id:'id'}],[{name:'',title:'test'}],[null]],
 212:[[200,{foo:2},'public, max-age=30',''],[401,{},'no-store','Bearer'],[404,{},'private','']],
 321:[['source','application/json','output','emit',null]]
};
const contracts=contractCases(bundle);
const hexInputs=[bundle.manifest.sha256,bundle.manifest.sourceBlake3.slice(7),'0'.repeat(64),'abcde'.repeat(12)+'abcd',
 'ABCDEF'.repeat(10)+'ABCD','5'.repeat(63),'5'.repeat(65),'z'+bundle.manifest.sha256.slice(1),
 ...['c3d4e5f6','a1b2c3d4','01234567','deadbeef','cafebabe'].map(tag=>bundle.manifest.sha256.slice(0,56)+tag)];
contracts[211]=hexInputs.map(x=>[x]);
contracts[244]=[...hexInputs.map(x=>['blake3:'+x]),['sha256:'+hexInputs[0]],['blake3:']];
contracts[245]=[...hexInputs.map(x=>['sha256:'+x]),['blake3:'+hexInputs[0]],['sha256:']];
contracts[247]=[null,13,'uor://','uor://a','uor://uor.foundation','uor://org#ref','uor://Δ/雪','urn:abc','uor://a b',
 'uor://a'+ 'a'.repeat(247),'uor://a'+'a'.repeat(248),...['/','?','#','<','>','"','\\','\x00','\t'].map(c=>'uor://'+c+'test')].map(x=>[x]);
const tightened=['01.0.0','1.00.0','1.0.03','2.0.0-alpha.01','1.0.0-01','1.2.3-.','1.0.0+A..B','1.0.0-rc!','1.0.0-rc+','1.0.0-a+b+c','1.0.0-X.'];
contracts[248]=[null,3,'','1.2','1.0.0','1.02','1.2.3.4','1.2.3-','0.0.0','0.0.1-dev','12.3.4-0','12.3.4-00r',
 '1.2.3-rc.1+abc.001','1.2.3+001','1.0.0--','1.0.0+'+'a'.repeat(57),'1.0.0+'+'a'.repeat(58),...tightened].map(x=>[x]);
const namedRoutes=i=>Object.keys(binding[i].routes);
const fields=Object.keys(source.runtime.services['record.select'].output).flatMap(key=>Object.keys(source.runtime.services['record.select'].output[key]));
const allFields=Object.fromEntries(fields.map((k,i)=>[k,[false,0,[],{},'value'][i%5]]));
contracts[16]=Object.values(binding[16].selectors).map(code=>[{keep:true},code]);
contracts[92]=Object.values(binding[92].selectors).flatMap(code=>[[{keep:true},allFields,code],[{keep:true},{},code]]);
contracts[56]=[0,-1,1,10,-1717,-2147483648,2147483647].map(n=>[n]);
for(const i of [59,60])contracts[i]=[{},...['text',null,false,0,[],[1],{test:'ok'}].map(uri=>({uri}))].map(x=>[x,0]);
contracts[67]=[...namedRoutes(67),'unknown'].flatMap(name=>[[null,name],[null,'mutation { '+name+'(input:$args) }']]);
contracts[68]=[...namedRoutes(68),'unknown'].flatMap(name=>[[null,name,225,1],[null,name+'Extra',225,1],[null,'call '+name+'()',225,0]]);
// Exercise both generated and archived implementations on the same inputs.
const issued={candidateRevision:'new',targetVersion:'1.52.0',releaseKappa:'blake3:fixture',unrelated:'omit'};
const staged=[{uuid:'id1',predicate:issued},{uuid:'id2',predicate:{releaseKappa:'hash'}},{uuid:'missing'},{}];
const token=doc=>'eyJhbGciOiJ0ZXN0In0.'+Buffer.from(JSON.stringify(doc)).toString('base64url')+'.signature';
const tokens=[token({client_id:'app',sub:'subject',iss:'issuer'}),token({sub:'',iss:'issuer'}),token({iss:'issuer'}),token({}),token([]),'not-a-jwt','invalid.!.segment',null];
const column=items=>items.map(x=>[x]);
const registry={admissionController:{corePatterns:'|goal|machine|'}};
Object.assign(contracts,{
 13:column(['uor://uor/patterns/validated/goal','uor://uor/patterns/anti/goal','uor://uor/patterns/goal','pat.goal','uor://other/patterns/goal','',null]),
 22:column([...['uorc-chunk','edge-kernel','edge-kernel-head'].flatMap(n=>['','staged-'].map(p=>'https://uor.foundation/predicates/'+p+n+'/v1')),'edge-kernel','https://uor.foundation/predicates/edge-kernel/v2',null]),
 43:column([{}, {op:'upsert_policy',resourcePrefix:'a',payload:{prefix:'b'}},{op:'upsert_policy',payload:{prefix:'b'}},
  {op:'upsert_policy',prefix:'a',payload:{resourcePrefix:'b'}},{op:'other',prefix:'a',payload:{resourceUri:'c'}},
  {uri:'uor://alias'},{payload:{uri:'uor://nested'}},{uri:'uor://top',payload:{resourceUri:'uor://nested'}},
  {resourceUri:'uor://direct',uri:'uor://alias'},{'':'uor://invalid',prism:'console-ui'},
  {organization:'uor://org',prism:'other'},{payload:{organization:'uor://org'}},{prism:'console-ui'}]),
 65:[...['pat.goal','pat.go','anti.goal','pat.machine','machine',null].map(p=>[p,registry]),['pat.goal',{}]],
 73:[[{},6982,{steward:'primary'},{steward:'secondary'},7438],[{keep:true},6982,{},{steward:'secondary'},7438],[{},6982,{},{},7438]],
 75:[['pk','signature',0,'ZGF0YQ==',0],['pk','sig',1,'text',1],['pk','sig',1,'bytes',0],['pk','sig',0,'text',1]],
 91:staged.map(x=>[x,'base']),
 99:column([null,false,true,0,1,-3,4294967296,'','false','x',[],[0],{},{active:true}]),
 118:[['uor://org','uor://*'],['uor://org','uor://org/*'],['uor://org/a/b','uor://org/*'],['uor://org2','uor://org/*'],
   ['uor://org/a','uor://org'],['uor://org','uor://org'],['uor://org','uor://org2'],[null,'uor://*'],['uor://org',null],['a','a']],
 139:column(staged),221:column([null,'','xyz','Δ','雪🌐','\u0000']),
 250:[[4456000000,161032704],[false,true],[0,false],[1,1],[3,4],['a','a'],['a','b'],[null,null],[[],[]],[[1],[1,2]],[{b:2,a:1},{a:1,b:2}],[{n:1},{n:2}]],
 375:column([Buffer.alloc(32,0).toString('base64url'),Buffer.alloc(32,255).toString('base64url'),Buffer.alloc(31).toString('base64url'),Buffer.alloc(33).toString('base64url'),'short',null]),
 397:column(tokens),405:column(tokens)
});
const table=JSON.parse(bundle.assets['/artifacts/uorc-rule-table-v1.json'].bodyText);
const malformed={op:'upsert_concern',prism:'console-ui',payload:{bad:'function() {}'}};
const clean={op:'upsert_concern',prism:'console-ui',payload:{id:'test-a',summary:'Testnet evaluation'}};
const telemetry={op:'record_otel_signal',prism:'testnet'};
const testExpression={op:'eq',path:'allowed',value:true};
const vectors={plantedDefectVector:{allowed:false},validVector:{allowed:true}};
const extraRank={rank:43,ruleExpr:testExpression,...vectors};
const extension=changes=>({...table,ranks:[...table.ranks,{...extraRank,...changes}]});
contracts[190]=[[{operations:[malformed]},table],[{operations:[clean]},table],[{operations:[{op:'upsert_concern',prism:'console-ui'}]},table]];
contracts[206]=[[testExpression,vectors],[testExpression,{...vectors,validVector:{allowed:false}}],[testExpression,{...vectors,plantedDefectVector:{allowed:true}}],[testExpression,{}]];
contracts[266]=[[table,null],[table,[]],[table,[{code:'REJECTED'}]],[extension({}),[]],[extension({validVector:{allowed:false}}),[]],[extension({validVector:undefined}),[]]];
contracts[268]=[[table],[{ranks:[]}]];
contracts[269]=[[[clean]],[[telemetry,clean]],[[{...telemetry,prism:'otel',payload:{prism:'testnet'}},clean]],[[{...telemetry,prism:'otel'},clean]],[[clean,malformed]],[[]],[null]];
const invalidActors=[{}, {uri:''},{uri:42},{uri:'https://project'}, {uri:'uor://project',role:'anonymous'},
 {uri:'uor://project',authenticated:false},{uri:'uor://project',authenticated:'yes'},{uri:'uor://project',authenticated:null}];
const accessCases={};
const accessCase=(i,args,context={})=>(accessCases[i]??=[]).push([args,context]);
{
 const uri='uor://example',target=uri+'/application',peer='uor://peer';
 const scoped={uri,role:'operator',authorizedResources:[uri+'/*'],isDelegatedAgent:true};
 const assigned=(role,subject=uri,resourceUri=uri)=>({role,subject,resourceUri});
 const workspace={roleBindings:[assigned('viewer'),assigned('operator'),assigned('maintainer',peer),assigned('contributor')]};
 for(const identity of [null,{uri},{uri,isDelegatedAgent:true},scoped,{...scoped,role:'viewer'},
   {...scoped,authorizedResources:[]},{...scoped,isMaintainer:true},{...scoped,uri:peer}]){
   for(const doc of [{},workspace])for(const name of [target,peer])accessCase(28,[doc,identity,name]);
   for(const item of [{},{visibility:'public'},{visibility:'private',owner:uri},{visibility:'private',owner:peer}])
     accessCase(25,[{},item,target],{reader:identity});
 }
 const statement={predicate:{targetVersion:'1.52.1',operations:[]}};
 for(const actor of [null,{},scoped,{isMaintainer:true},{isOperator:true},{isOperator:true,operatorScopes:[uri]}])
   accessCase(110,[{version:'1.52.0'},actor,statement]);
 const inventory={candidates:[{uuid:'first',predicate:{releaseKappa:'a'}},{uuid:'second',predicate:{releaseKappa:'b'}}]};
 for(const query of [{candidateUuid:'first'},{releaseKappa:'b'},{proposal:'first'},{p:'second'},{proposal:'b'},{}])
   accessCase(125,[inventory,query]);
 const req={headers:{authorization:'Bearer isolated',accept:'text/plain'}};
 for(const request of [{},req,{headers:{accept:'*/*'}}])for(const omitAuthorization of [true,false])accessCase(218,[request],{omitAuthorization});
 for(const [header,draftKey,dk,other]of [['one','x','y','z'],['','two','y','z'],[null,'','three','z'],['','','','four'],[null,null,null,null]])
   accessCase(322,[{headers:{'x-uor-draft-key':header}},{draftKey},{dk}],{draftParameters:{dk:other}});
 const encoded=Buffer.from(JSON.stringify({publicKeyRaw:Buffer.alloc(32,224).toString('base64url')})).toString('base64url');
 for(const authorization of ['Bearer uor1.'+encoded+'.fixture','Bearer uor1.e30.fixture','Bearer oauth','Other',null]){
   for(const resolvedKey of [null,'registered'])accessCase(401,[{headers:{authorization}}],{resolvedKey});
 }
 for(const invalid of [0,1])for(const requestId of [0,10,null])accessCase(416,['Sign in Δ',invalid],{requestId});
}
{
 const response={verified:true,items:['header','report']};
 for(const responseName of [null,'proposal','viewer']){
   const context={responseName,reader:{uri:'uor://tester'}};
   accessCase(47,[response],context);
   const cand={predicate:{releaseKappa:'k1',candidateRevision:'r1',targetVersion:'1.52.0'}};
   for(const stmt of [null,{predicate:{targetVersion:'1.52.1'}}])
     accessCase(108,['proposal-1',7,{status:'pending'}],{...context,releaseState:{cand,stmt}});
   const report={contradictions:[{why:'held'}],missingFacetsGraph:{items:[]},kernelSha256:'sample'};
   for(const field of [1920,1982])accessCase(121,[report,field],context);
 }
 for(const authorization of [null,'Bearer uor1.abc.123','Bearer other','basic'])for(const agentToken of ['uor1.fallback.123','other',null])
   accessCase(50,[],{httpRequest:{headers:{authorization}},rpcRequest:{params:{arguments:{variables:{agentToken}}}}});
 const workspace={revision:'a',roleBindings:[],prisms:{}};
 for(const revision of ['a','b',null])for(const operations of [[],[{kind:'other'}]]){
   accessCase(71,[workspace,revision,operations],{admissionState:{}});
   accessCase(134,[{predicate:{expectedRevision:'a',operations}},revision],{workspace,admissionState:{}});
 }
 for(const uri of ['uor://uor','uor://uor/prisms/app','uor://uor/unknown','bad','',null])for(const allowed of [null,'prisms|adrs'])
   accessCase(104,[uri,allowed]);
 const statement={uuid:'proposal-1',predicate:{releaseKappa:'k1'}};
 for(const approval of [{},{isMaintainer:true},{isOperator:true,operatorScopes:[]}]){
   for(const candidateUuid of ['proposal-1','proposal-2'])for(const releaseKappa of ['k1','k2']){
     const approvals=[{}, {...approval,predicate:{candidateUuid,releaseKappa}}];
     accessCase(160,[workspace,statement],{directory:{approvals}});
   }
 }
 const token=iss=>'e30.'+Buffer.from(JSON.stringify({iss,sub:'abc'})).toString('base64url')+'.fixture';
 const linked=token('accounts.google.com');
 const other={idToken:token('https://example.test')};
 for(const issuer of ['accounts.google.com','https://accounts.google.com','https://example.test','https://unrelated.test'])
   for(const subject of ['abc','other'])for(const links of [[null,other,linked],[{idToken:linked},other],[]])
     accessCase(252,[links,issuer,subject]);
}
for(const invalid of invalidActors)accessCase(28,[{},{...invalid,isMaintainer:true},'uor://project']);
const invalidReaders=[{authenticated:false},{authenticated:1},{role:'anonymous'}];
for(const detail of invalidReaders)accessCase(25,[{},{owner:'uor://alice',visibility:'private'},'uor://alice/app'],{reader:{uri:'uor://alice',...detail}});
for(const [index,rows]of Object.entries(accessCases))contracts[index]=rows.map(([args])=>args);
const gates=gateCases({table,clean,contracts,run,bundle});
const grant=(agentPublicKeyRaw,role,authorizedResources)=>({predicate:{agentPublicKeyRaw,role,authorizedResources}});
const directory={activeDelegations:[grant('agent','reader',['other']),grant('agent','operator',['scope']),grant('agent','operator',['later']),{}]};
const stagedProposal={predicate:{stagedArtifacts:[{artifactUuid:'id',n:1},{artifactUuid:'id',n:2},{}]}};
const confirmed=(causalWitness,state='Confirmed')=>({id:'open',state,causalWitness});
contracts[111]=[[directory,'agent'],[directory,'unknown'],[directory,null],[null,'agent'],[{},'agent'],[{activeDelegations:[grant('agent','reader',['scope'])]},'agent']];
contracts[117]=[[['uor://org/*'],'uor://org/item'],[['uor://other','uor://org'],'uor://org'],[['uor://org'],'uor://org2'],[[],'uor://item'],[null,'uor://item'],[['uor://*'],null]];
contracts[159]=[[stagedProposal,'id'],[stagedProposal,'other'],[{},'id'],[null,'id'],[stagedProposal,null]];
contracts[167]=[['agent'],['agent'],['other'],[null]];
contracts[196]=[1,0,-1,-2147483648,2147483647,1048576].map(n=>[n]);
contracts[371]=[...[{logIndex:1},{logIndex:0},{logIndex:-2},{artifactUuid:'id'},{artifactUuid:''},{tagSha256:'tag'},null,{},[]].map(w=>[[confirmed(w)],'open']),
 [[confirmed({logIndex:1},'Queued')],'open'],[[confirmed({}),confirmed({logIndex:1})],'open'],[[confirmed({logIndex:1})],'other'],[null,'open'],[[],'open']];
contracts[372]=[[{},'createFlowRun'],[{flowId:'machine',steps:[{id:'a'}]},'advanceFlowRun'],
 [{checkpointKappa:'old',cloudEvent:{id:'old'},emissionReceipt:{old:true},title:'Δ',active:true,amount:3},'advanceFlowRun']];
const flowCases=[{id:'start'},{id:'submit',requires:['start'],payloadKappa:bundle.manifest.sourceBlake3}];
const flowStart=baseline(349,['workspace',flowCases,4]).value;
const flowSent=baseline(350,[flowStart,{type:'dispatch_ready'}]).value;
const emission=flowSent.emissionReceipt;
contracts[348]=[[null,null,null,null],...[{},emission,{...emission,type:'other'},{...emission,origin:'other'},
 {...emission,emittedVia:''},{...emission,mediaType:''},{...emission,sourceModelKappa:'other'},
 {...emission,outputBlake3:'other'},{...emission,emissionTagSha256:'invalid'},{...emission,emissionTagSha256:'f'.repeat(64)}]
 .map(r=>[r,null,null,null]),[emission,'wrong',null,null],[emission,null,'wrong',null],[emission,null,null,'wrong']];
contracts[349]=[['workspace',flowCases,4],['',[],0],['flow',[{id:'first',payloadKappa:'tag'}],1],['Δ',flowCases,8],['default',flowCases,12]];
contracts[350]=[[flowStart,{type:'dispatch_ready'}],[flowSent,{type:'step_confirm',stepId:'start',causalWitness:{logIndex:9}}]];
contracts[351]=[flowStart,flowSent,{...flowSent,credits:7},{...flowSent,checkpointKappa:'other'},{...flowSent,emissionReceipt:{...emission,origin:'other'}},null,{}].map(x=>[x]);
contracts[357]=[[flowCases,0,[]],[[{id:'a',requires:['a']}],0,[]],[[{id:'a',requires:['b']},{id:'b',requires:['a']}],0,[]],[[{id:'a',requires:['no']}],0,[]],[[{id:'a',state:'other'}],1,[]]];
const records=[];
contracts[386]=[[null,'uor://example'],[{},''],[{prism:'local'},'uor://example'],[{prismModel:{uri:'uor://example'}}],[
 {uri:'uor://explicit',prism:'example',title:'Name',version:'2.0.0',facets:{},operator:'user'},'uor://example'],
 [{prism:'test',facets:{}},'']].map(([v,n=''])=>[v,n]);
contracts[417]=[{},null,{prisms:{}},{prisms:{retained:true}},{prisms:[]},{prisms:null}].map(v=>[v]);
const surface={builtInPrisms:[{prism:'a',uri:'uor://example/a',route:'#one'},{prism:'prism-shell',uri:'uor://example/shell',route:'#home'}]};
const contexts=[
 {snapshot:{pureKappaGenesis:{genesisHeader:{proposalIpns:'inner'}},proposalIpns:'outer'},verified:true,token:{scopes:['read'],resources:['','uor://a/']}},
 {snapshot:{proposalIpns:'outer'},verified:false,token:{scopes:['read'],resources:['uor://a/']}},
 {snapshot:{},verified:true,token:{scopes:['read'],resources:['uor://a/']}},
 {verified:true,token:{scopes:['read'],resources:['']}},
 {verified:true,token:{scopes:['read'],resources:[]}},
 {verified:true,token:{scopes:['read'],resources:'uor://a/'}},
 {verified:true}
];
contracts[135]=contexts.slice(0,4).map(()=>[]);
contracts[148]=contexts.slice(0,4).map(()=>[]);
contracts[186]=contexts.map((_,i)=>[i===2?'uor://ab/private':'uor://a/private']);
contracts[226]=[[]];contracts[254]=[['denied'],[''],['private Δ']];
contracts[339]=[...['a','uor://example/shell','#one','shell','console','other',null,''].map(key=>[surface,key]),[{},'a'],[null,null],[{builtInPrisms:[]},'x']];
for(const slot of [384,385]){
 contracts[slot]=[['query { item(id:$ref) }','id',{ref:'direct',input:{id:'fallback'}}],
 ['query { item(id:"direct") }','id',{input:{id:'nested'}}],
 ['query { item(input:$input) }','id',{input:{id:'nested'}}],
 ['query { item(input:$input) }','id',{input:{id:''}}],
 ['query { item(input:$input) }','id',{input:{id:false}}],
 ['query { item(id:$ref) }','id',{ref:0,input:{id:'nested'}}],
 [null,'label',{input:{label:'a Δ'}}],['','field',{input:[]}],['','field',null]];
}
contracts[391]=[[],['assistants','profile','profile','other'],['identities'],['profile','identities','assistants'],{},null].map(v=>[v]);
contracts[392]=[[]];contracts[393]=[[]];
const policySamples={ranks:[{rank:5,forbiddenIdentifiers:['driftA','driftB']},{rank:11,forbiddenMarkers:['localhost']},{rank:26,forbiddenMarkers:['noCompiler']}]};
const controllerSamples=['','const x = 1','providers.push(','OAuth 2.1 CIMD ready:',"stage.innerHTML = '<strong>'",
 'resolveOmniboxUri(', 'resolveOmniboxUri( <pre class="mono">\' + JSON.stringify','driftA','driftB',
 "put('ed25519-keypair'", "custodyPut('ed25519-keypair'",'RegExp(','new RegExp','localhost',
 ...['','waitForCausalWrite','waitForRekor','causalConfirm'].map(ack=>'submitReleaseSignature preparePromotionStatement '+ack),
 "gqlFull('{ whoAmI userAgents }', {}, {requireAuth: Boolean(",'noCompiler','compiledInsidePrism: true',
 'samePrincipalInvariant: true',"badge.textContent = 'PASS'",'new RegExp providers.push(','driftA localhost',
 'uor://test','UOR://uor.foundation/x','uor://example-user','uor://peer/path','uor://prism','uor://...','uor://your-handle','uor://example-org','uor://',
 'uor://private-owner','uor://prism_', 'UoR://Private', "const a={o: 'x'}", '{o: "y"}', 'uor://uor/aΔuor://user'];
contracts[224]=controllerSamples.map(t=>[null,t,policySamples]);
const markupSamples=[...markupCases(),...assignedMarkup()];
contracts[263]=markupSamples.map(({source})=>[null,source,markupPolicy]);
contracts[225]=[...['driftA','ΔdriftB','drift','localhost',''].map(t=>[policySamples,5,'forbiddenIdentifiers',t]),
 [policySamples,26,'forbiddenMarkers','noCompiler'],[policySamples,11,'forbiddenMarkers','localhost'],
 [policySamples,11,'forbiddenIdentifiers','localhost'],[policySamples,12,'forbiddenMarkers','localhost'],
 [{ranks:[{rank:5,key:'bad'}]},5,'key','bad'],[{},0,'key',''],[null,0,'key','']];
const markerCases=['','a','a1','3','X','AZx1','a_b','foo.bar','foo-bar','pat.','pat.a','pat.A','pat.1-x','pat.5','pat.a_b','pat..x','regex','aReGeX','αβ','a'.repeat(512),'pat.'+'a'.repeat(508)];
for(const i of [64,84,123])contracts[i]=markerCases.map(x=>[x]);
contracts[127]=[0,1,9,10,11,20,25,31].map(n=>[Array.from({length:n},(_,i)=>i+'Δ')]);
contracts[131]=[[],[{id:'a'}],[{id:'b'}],[{id:'a',keep:'value'},{id:'a'}],[{id:'0'},{id:'a'}],[{id:'a'},{}]].map(rows=>[rows,49,{id:'a',name:'new'}]);
const protocolClaims={iss:'https://accounts.google.com',sub:'subject',aud:'client',exp:'2000000000',nonce:'key',email:'signed@example.test',email_verified:true};
contracts[418]=[null,{},...[{},{iss:'bad'},{aud:'unregistered'},{exp:0},{sub:'other'},{nonce:'unknown'},{email:'changed'},{email_verified:'true'},{email_verified:false},{email_verified:1},{exp:2000000000}].map(diff=>({...protocolClaims,...diff}))]
 .map(row=>[null,row,['client'],'subject',protocolClaims.email,'key']);
contracts[418].push([null,protocolClaims,[],'subject','','key'],[null,{...protocolClaims,email_verified:false},['client'],'subject','','key']);
for(const diff of [{exp:'2000-000-000'},{exp:'02000000000'},{nonce:''},{sub:''}]){
 const row={...protocolClaims,...diff};
 contracts[418].push([null,row,['client'],row.sub,row.email,row.nonce]);
}
contracts[388]=[[1,0],[2,0],[4,0],[5,4],[5,3],[5,6],[5,7]].map(([op,resume])=>['a'.repeat(64),op,resume]);
const sealFor=version=>run(420,['/out',emission.outputBlake3,'tag',emission.emissionTagSha256,
   'blake3:'+Buffer.from(blake3(Buffer.from('uor://uor/prisms/admission-controller@'+version))).toString('hex')]).value;
const validSeal=sealFor('7.9.0'),oldSeal=sealFor('7.8.0');
contracts[315]=[null,{},[],{...emission,emissionTagSha256:'other'},emission].flatMap(row=>[null,validSeal,'wrong',oldSeal].map(seal=>[null,'/out',emission.outputBlake3,'tag',row,seal]));
const replyInputs={};
function sampleReply(slot,args,context={}){
 (contracts[slot]??=[]).push(args);
 (replyInputs[slot]??=[]).push(context);
}
const handleCharacters=functions.findIndex(f=>f.service==='syntax.handleCharacters');
const reserved=['uor','prism','uor.foundation','admin','root','system','guest','anonymous','oauth','mcp','api','www','console','default','operator','maintainer','user','account','profile','onboarding'];
const handles=[...reserved,null,undefined,false,1,'','x','ab','abc','a-1','9aa','Aaa','zzz-','ab--cd','ab.','a雪a','a--!','a!--','user-2','user2','a'.repeat(32),'a'.repeat(33)];
for(const handle of handles){
 sampleReply(389,[null,handle]);
 sampleReply(handleCharacters,[handle]);
}
const linkIssuer='https://accounts.google.com',linkSubject='owner';
const proofToken=(iss,sub)=>'e30.'+Buffer.from(JSON.stringify({iss,sub})).toString('base64url')+'.sig';
const linked={issuer:linkIssuer,subject:linkSubject,verified:true,email:'reader@example.invalid'};
const knownLinks={linkedIdentities:[{...linked,verifiedAt:120,providerName:'old'}]};
const contactRow={...linked,verified:false,providerName:'Stored locally',linkedAt:72};
const proofRow=proofToken(linkIssuer,linkSubject);
for(const [links,existing,proofs] of [
 [null],[[]],[[null]],[[false]],[[{}]],[[{issuer:'http://x'}]],[[contactRow]],[[{issuer:'https://x'}]],[[contactRow,{}]],
 [Array(8).fill(contactRow)],[Array(9).fill(contactRow)],[[linked]],[[linked],knownLinks],[[{...linked,subject:''}]],
 [[linked],null,[proofRow]],[[linked],null,[{idToken:proofRow}]],[[linked],null,[proofToken('other',linkSubject)]],
 [[{...linked,issuer:'https://other'}],null,[proofToken('https://other',linkSubject)]],
 [[contactRow,linked],null,[proofToken('accounts.google.com',linkSubject)]],
 [[linked,{issuer:'https://other'}],knownLinks],[[linked,{...linked,subject:'second'}],knownLinks,[proofToken(linkIssuer,'second')]]
])sampleReply(358,[null,links,existing??null,proofs??null]);
for(const invalid of [{},'identity',false,42])sampleReply(358,[null,invalid,null,null]);
const delegated={pubRaw:'agent',msgStr:'signed message',sigB64:'signature'};
const delegates={activeDelegations:[{predicate:{agentPublicKeyRaw:'other'}},{predicate:{agentPublicKeyRaw:'agent',role:'operator'}}]};
for(const [delegationRequest,directory] of [[delegated,delegates],[delegated,{}],[delegated,null],[{...delegated,pubRaw:'unknown'},delegates],[{...delegated,sigB64:''},delegates],[{...delegated,msgStr:''},delegates],[{}, {activeDelegations:[{}]}]])
 sampleReply(151,[],{delegationRequest,directory});
const coverage=functions.findIndex(x=>x.service==='capability.covers');
const grantResults={},expectGrant=(i,input,output,ctx={})=>{
 sampleReply(i,input,ctx);
 (grantResults[i]??=[]).push(output);
};
const grantIssuer='uor://a',grantUri=grantIssuer+'/prisms/read',grantee='uor://client';
for(const [scope,ok] of [['uor://a',true],['uor://a/',true],['uor://a/*',true],[grantUri,true],[grantUri+'s',false],[grantUri.slice(0,-1),false],['',false],[null,false],[1,false],['uor://b',false]]){
 expectGrant(coverage,[[scope],grantUri],ok);
}
const grantKey=Buffer.alloc(32,7).toString('base64url'),grantSig=Buffer.alloc(64,3).toString('base64url');
const claimSet={iss:grantIssuer,sub:grantee,resources:[grantUri],scopes:['read'],exp:2147483647,issuerPublicKeyRaw:grantKey,typ:'uor.capability-grant.v1'};
for(const [diff,ok,ctx={}] of [[{},true],[{typ:'bad'},false],[{iss:'uor://b'},false],[{sub:''},false],[{sub:'*'},false],
 [{sub:'*',streamUri:'uor://b/s'},false],[{sub:'*',streamUri:'uor://a/s'},true],[{exp:1},false],[{exp:'2147483647'},false],
 [{issuerPublicKeyRaw:'x'},false],[{scopes:[]},false],[{resources:['uor://a/prisms/re']},false],[{resources:[grantUri+'/s']},false],
 [{resources:['uor://a/prisms']},true],[{},true,{verifiedOidc:true,publisherUri:grantee}],
 [{},false,{verifiedOidc:true,publisherUri:'uor://other'}],[{},true,{verifiedOidc:true,lookupUri:grantee}]]){
 const body=Buffer.from(JSON.stringify({...claimSet,...diff})).toString('base64url');
 const message='uor_cap1.'+body;
 expectGrant(383,[message+'.'+grantSig,grantUri],ok?message:null,ctx);
}
for(const token of [null,'uor_cap1..','uor_cap1.e30.'+grantSig+'.','other.e30.'+grantSig])expectGrant(383,[token,grantUri],null);
const signContent=effect=>host.signDraftContent(effect,(payload,pair)=>run(409,[payload,pair]).value);
const validPair=[new Uint8Array(32),new Uint8Array(64)];
for(const pair of [null,[],[validPair[0]],validPair.concat(0),[new Uint8Array(31),validPair[1]],
  [validPair[0],new Uint8Array(65)],['A'.repeat(32),'A'.repeat(64)]])sampleReply(409,['payload',pair]);
for(const text of ['',null,'UTF-8 ☁','A'.repeat(98176),'雪'.repeat(32726)])sampleReply(409,[text,validPair]);
const anchorSlot=functions.findIndex(f=>f.service==='draft.anchor');
const tag='b'.repeat(64),subject='uor://example/drafts';
const room=98176-Buffer.byteLength(JSON.stringify({_type:'https://in-toto.io/Statement/v1',subject:[{name:subject,digest:{sha256:tag}}],predicateType:'https://uor.foundation/predicates/workspace-draft/v1',predicate:{body:''}}));
for(const predicate of [{},{body:'Δ ☀️'},{body:'x'.repeat(room)},{body:'x'.repeat(room+1)},...Array.from({length:8},(_,i)=>({part:i,body:'雪'.repeat(i*71)}))])
 sampleReply(anchorSlot,[tag,subject,predicate]);
for(const visibility of ['private','public',undefined])for(const deleting of [0,1])for(const lookupKey of [null,'test-key-not-a-credential']){
 sampleReply(394,['local-id',{id:'draft',visibility,title:'Δ',operations:[]},deleting],{lookupUri:'uor://example',lookupKey});
}
const marker={kind:'workspace-draft-tombstone',draftId:'sample',owner:'uor://example',tombstone:true,updatedAt:1700000000};
for(const mutation of [{},{extra:'private'},{owner:'wrong'},{tombstone:false},{kind:'other'}])
 sampleReply(394,['local-id',{...marker,...mutation},1],{lookupUri:'uor://example'});
const accountKeyTest=Buffer.alloc(32,29).toString('base64url');
for(const payload of ['', 'a','a'.repeat(9),'a'.repeat(10),'a'.repeat(99),'雪🌐','{"subject":"uor://account"}', 'Δ'.repeat(1024)])
 sampleReply(301,[payload]);
const accountFixture={subject:'uor://agent-test',handle:'agent-test',publicKeyRaw:accountKeyTest,profile:{displayName:'Δ'}};
for(const linkedIdentities of [[],null,[{issuer:'iss',subject:'sub',verified:true},{issuer:'skip',subject:'n',verified:false}],[{issuer:'',subject:'s',verified:true}]]){
 for(const agents of [[],[{agentAlias:'pending'},{agentPublicKeyRaw:accountKeyTest},{agentPublicKeyRaw:accountKeyTest,agentAlias:'agent-alias'}]])sampleReply(390,[{...accountFixture,linkedIdentities,agents}]);
}
for(const doc of [{},{subject:"uor://a"},{handle:'a'},{publicKeyRaw:accountKeyTest}])sampleReply(390,[doc]);
for(const fields of [{},{abi:'custom',version:'1.0.0'},{kernelChunks:[{offset:1}],bytes:528,compressionModelKappa:'k',requiredChunkTags:['tag']}]){
 for(const blobTagSha256 of ['', 'abcdef', 'c'.repeat(64)])sampleReply(355,[{kernelSha256:sha('bytes'),kernelBlake3:'blake3:'+'a'.repeat(64),kernelBundleBlake3:'blake3:'+'b'.repeat(64),modelKappa:'model',blobTagSha256,...fields}]);
}
const accountClaims=Buffer.from(JSON.stringify({publicKeyRaw:accountKeyTest})).toString('base64url');
const accountTokenExample='Bearer uor1.'+accountClaims+'.AA';
for(const auth of [null,'','Bearer uor1.','Bearer uor1.bad.token','Bearer uor1.e30.token',accountTokenExample+'.part',accountTokenExample,accountTokenExample+'.',accountTokenExample+' ',accountTokenExample.replace('Bearer','Other')]){
 for(const context of [3,4,5])sampleReply(399,[auth,context]);
}
const proofLink=i=>({issuer:'https://accounts.google.com',subject:'s'+i,email:'a'+i+'@example.test',verified:true});
const proofText=i=>'e30.'+Buffer.from(JSON.stringify({iss:proofLink(i).issuer,sub:'s'+i})).toString('base64url')+'.AA';
for(const linkedIdentities of [null,[],{},[{}],[{verified:0}],[{verified:'true'}],[{verified:true}],[proofLink(1)],[proofLink(1),proofLink(2)],[proofLink(1),proofLink(2),proofLink(3)],[1,2,3,4].map(proofLink)]){
 for(const providerProofs of [[],[1,2,3,4].map(proofText)])sampleReply(330,[{}],{proposedAccount:{linkedIdentities},providerProofs});
}
sampleReply(330,[{linkedIdentities:[proofLink(1)]}],{proposedAccount:{linkedIdentities:[proofLink(1)]},providerProofs:[]});
// Dispatch never inherits headers, identity, accumulated proposals or pagination from an earlier request.
const baseRequest={origin:'https://example.test',method:'GET',pathname:'/mcp',headers:{}};
const oldRoute={session:'stale-session',gatewayId:42,reader:{role:'maintainer'},releaseState:{test:1},snapshot:{old:true},query:'old',admissionState:{old:true},proposalRead:true,viaResource:true};
for(const method of ['GET','POST','OPTIONS','HEAD'])for(const pathname of [null,'','/','/index.html','/mcp','/mcp-snapshot.json','/.well-known/oauth-authorization-server','/.well-known/oauth-protected-resource','/.well-known/oauth-protected-resource/mcp','/elsewhere']){
 sampleReply(177,[{...baseRequest,method,pathname}],oldRoute);
}
for(const accept of [null,'','text/event-stream','application/json, text/event-stream','application/json'])for(const id of [null,'','test-session']){
 sampleReply(177,[{...baseRequest,headers:{accept,'mcp-session-id':id}}],oldRoute);
}
for(const authorization of [null,'Bearer other','Bearer uor1.example']){
 for(const message of [null,{}, {method:'ping',id:42},{method:'ping',id:0},{method:'notifications/initialized'}, {method:'notifications/x',id:'notice'}, {method:'tools/list',id:1},{method:'tools/call',id:'test',params:{name:'execute_graphql'}}]){
   sampleReply(177,[{...baseRequest,method:'POST',headers:{authorization},bodyText:JSON.stringify(message)}],oldRoute);
 }
}
for(const incoming of [baseRequest,{...baseRequest,method:'PATCH',headers:{authorization:'Bearer secret',accept:'text/plain'}}]){
 for(const ops of [[],null,[{op:'example'}]])for(const strict of [0,1]){
   sampleReply(324,[{candidate:'test'},ops,{ref:'present'},strict],{incoming});
 }
 for(const direct of [0,1])for(const omitAuthorization of [false,true])for(const incomingVariables of [null,{name:'query'}]){
   sampleReply(373,[incoming,'{whoAmI}',direct],{omitAuthorization,incomingVariables});
 }
}
for(const item of [null,{}, {safe:1},'ordinary prose','eval','eval(x)','function() {}','x => x','let y = 0;','<script>test</script>',{script:'x'},{unsafe:'x'},{ok:'eval(x)',unsafe:'x'}]){
 for(const nested of [item,[item],{a:{b:[item]}}])sampleReply(95,[nested],{imperativeKeys:'|unsafe|script|'});
}
const rankEntry=(violationId,ruleExpr={op:'not-registered'},targetPath='/test')=>({targetPath,violationId,ruleExpr});
sampleReply(367,['/test',{}, {ranks:[rankEntry('IGNORED',{},'/other'),rankEntry('PASS',{op:'compose',steps:[]})]},[]]);
for(const ranks of [[rankEntry('INVALID')],[null,{},rankEntry('A'),rankEntry('B')],[rankEntry('X'.repeat(64))],[rankEntry('test.λ')],[rankEntry('A',{op:'first_admit',branches:[]})]]){
 sampleReply(367,['/test',{}, {ranks},[]]);
}
// Ledger readback and continuation state.
const packLedger=text=>Buffer.from(text).toString('base64'),readKey=Buffer.alloc(32,0xcd).toString('base64url');
const mockRelease={payloadType:'application/vnd.in-toto+json',payloadBase64:packLedger('{"label":"λ"}'),signatureBase64:packLedger(Buffer.alloc(64,3)),publicKeyRaw:readKey};
const mockCert={certificate:{publicKey:{raw:readKey},subject:'uor://placeholder',issuer:'uor://uor.foundation',role:'maintainer',revoked:false}};
const otherCert={certificate:{publicKey:{raw:'mismatch'}}};
const ledgerRecord=(mode='valid')=>{
 const content=baseline(362,[mockRelease.payloadBase64,mockRelease.signatureBase64,readKey]).value;
 const sig=content.spec.content.envelope.signatures[0];
 if(mode==='single')sig.sig=mockRelease.signatureBase64;
 if(mode==='noSig')delete sig.sig;
 if(mode==='noKey')delete sig.publicKey;
 if(mode==='badKey')sig.publicKey=packLedger('unknown key');
 return {body:packLedger(JSON.stringify(content)),attestation:{data:mode==='badData'?'?':mockRelease.payloadBase64}};
};
const recordsFromLog=[null,{},...['valid','single','noSig','noKey','badData','badKey'].map(ledgerRecord)];
for(const item of recordsFromLog)for(const [list,count]of [[null,0],[[],0],[[mockCert],1],[[otherCert,mockCert],1],[[otherCert,mockCert],2],[[{...mockCert,disabled:true},mockCert],2]]){
 sampleReply(93,[item,list,count]);
}
const readLedger=(records,ok=true)=>({ok,bodyText:JSON.stringify(records.map((r,i)=>({['key'+i]:r})))});
for(const responses of [null,[],[null],[{}],[{ok:true,bodyText:'broken'}],[readLedger(recordsFromLog)],[readLedger(recordsFromLog,false)],[readLedger([ledgerRecord()]),readLedger([ledgerRecord('single')])],[{ok:true,bodyText:'[{},null,3]'}]]){
 for(const asIndex of [0,1])for(const list of [[],[mockCert]])sampleReply(124,[responses,list,list.length,asIndex]);
}
for(const envelope of [mockRelease,{...mockRelease,publicKeyRaw:'bad'},{}]){
 sampleReply(169,[envelope],{releaseState:{preserve:'ok'}});
 for(const stagedArtifacts of [null,[],[null], [{kind:'chunk',artifactUuid:'one'}], [{kind:'kernel-head',artifactUuid:'first'}],
   [{kind:'kernel-head',artifactUuid:'first'},{kind:'chunk',artifactUuid:'one'},{kind:'kernel-head',artifactUuid:'last'},{kind:'chunk',artifactUuid:'two'}]]){
  for(const promo of [0,1])sampleReply(175,[{stagedArtifacts},envelope,promo],{releaseState:{preserve:'ok'}});
 }
}
for(const reference of [null,{path:'/index.html'},{substrate:'other',path:'/file'},... [null,[],[{}],[{tagSha256:'one'},{tagSha256:'two'}]].map(chunks=>({substrate:'uorc-chunks',chunks}))]){
 for(const via of [0,1])for(const proposalRead of [true,false])for(const snapshot of [null,{proposalIpns:'test-ledger'}]){
  sampleReply(144,[reference,via],{snapshot,proposalRead,session:'test',gatewayId:19});
 }
}
for(const mutation of [{revoked:true},{revoked:null},{role:'member'},{issuer:'uor://elsewhere'},{subject:'someone'}]){
 const invalid={certificate:{...mockCert.certificate,...mutation}};
 sampleReply(93,[ledgerRecord(),[invalid],1]);
}
// Account and public session projections.
const testAccount={handle:'example',publicKeyRaw:'test'};
for(const profile of [null,{}, {displayName:'Sample',link:'https://example.test',visibility:'contacts'},{bio:'Unicode 🐾',contacts:['member']},{avatarDataUrl:'test'},{orgs:['org']},{link:'https://example.test'}]){
 for(const links of [[],[{verified:false,email:'contact@example.invalid'}],[{verified:false,email:'contact@example.invalid'},{verified:true,issuer:'https://issuer.example',subject:'test'}]]){
  for(const agents of [[],[{revoked:true}],[{revoked:true},{revoked:false,agentAlias:'example',agentPublicKeyRaw:'key'}]]){
   for(const onboardingSkips of [[],['profile','identities','assistants'],['profile','unknown','profile']]){
    const account={...testAccount,profile,linkedIdentities:links,agents,onboardingSkips};
    sampleReply(360,[account]);if(links.length===2&&agents.length===2)sampleReply(408,[account,'example']);
   }
  }
 }
}
for(const account of [null,{},testAccount,{handle:'',profile:{bio:'test'}},{...testAccount,agents:[],linkedIdentities:null}]){
 sampleReply(360,[account]);sampleReply(408,[account,'example']);
}
for(const lookupUri of [null,'uor://other','uor://example'])for(const lookupKey of [null,'','test'])for(const op of [0,1,2])
 sampleReply(234,['uor://example',op,'urn:test',0],{lookupUri,lookupKey});
const signedAccount=(index,mode,alias)=>{
 const predicate={type:mode==='type'?'unknown':'uor.user-account.v1',handle:alias};
 const statement={predicateType:mode==='predicate'?'other':'https://uor.foundation/predicates/user-account/v1',predicate};
 const encoded=packLedger(JSON.stringify(statement)),payload=packLedger(encoded);
 const obj={logIndex:index,...(mode==='body'?{body:packLedger(JSON.stringify({spec:{content:{envelope:{payload}}}}))}:{attestation:{data:encoded}})};
 return {['id-'+alias]:obj};
};
for(const mode of ['data','body','predicate','type']){
 for(const index of [0,1,100,4294967298,Number.MAX_SAFE_INTEGER]){
  sampleReply(256,[null,[signedAccount(1,'data','a'),signedAccount(index,mode,'b')]]);
 }
}
for(const data of [null,[],[null,{}],[{a:{body:'x'}}], [signedAccount(9,'body','c'),signedAccount(2,'data','b'),signedAccount(9,'body','a')]])sampleReply(256,[null,data]);
for(const directGraph of [0,1]){
 for(const query of ['{ whoAmI }','{whoAmI policies}', '{whoAmI roleBindings}', '{userAgents whoAmI}', '{whoAmI2}', '{other}', '']){
  for(const rpcName of ['execute_graphql','other','who_am_i']){
   const message=directGraph?{query}:{method:'tools/call',params:{name:rpcName,arguments:{query}}};
   sampleReply(426,[],{directGraph:directGraph||null,incoming:{bodyText:JSON.stringify(message)},gatewayId:19,requestId:4});
  }
 }
 sampleReply(426,[],{directGraph:directGraph||null,incoming:{bodyText:'not json'}});
}
const firstAgent={agentPublicKeyRaw:'pk1',agentAlias:'alias',revoked:false};
const secondAgent={agentPublicKeyRaw:'pk2',agentAlias:'two',revoked:false,role:'operator',addedAt:'test'};
for(const response of [{}, {userAgents:{}},{userAgents:{agents:[]}}, {userAgents:{agents:[{agentPublicKeyRaw:'pk2',agentAlias:'other'}],owner:'prior'}}]){
 for(const agents of [null,[],[firstAgent],[firstAgent,secondAgent],[{...firstAgent,revoked:true}],[firstAgent,firstAgent,secondAgent],[firstAgent,{...secondAgent,agentAlias:'alias'}],[firstAgent,{...secondAgent,agentPublicKeyRaw:'pk1'}]]){
   for(const owner of [null,'uor://test'])sampleReply(422,[response,{agents},owner]);
 }
}
// Identity, namespace, ledger and supersession records are compared with the archived kernel.
for(const oauthSession of [true,false]){
 for(const actorRole of [undefined,'member','maintainer','operator','unknown']){
  for(const actorDelegated of [true,false])for(const actorOwner of [undefined,'uor://sample']){
    sampleReply(400,[],{actorRole,actorUri:'uor://sample/user',actorOwner,actorDelegated,oauthSession,resolvedKey:actorOwner?'synthetic':undefined});
  }
 }
 for(const publisherEmail of [undefined,'test@example.invalid'])for(const draftParameters of [null,{}, {client_id:'',scope:''},{client_id:'urn:example'},{scope:'read'},{client_id:'urn:example',scope:'read write'}])
   sampleReply(407,[],{publisherUri:'uor://publisher',publisherEmail,draftParameters,oauthSession});
}
for(const lookupUri of [null,'','uor://example','uor://sample/user'])for(const lookupKey of [undefined,'','abcdef','zn8'])
 sampleReply(395,[],{lookupUri,lookupKey});
for(const uri of [null,'','uor://uor/containers','uor://uor/containers/test','uor://example/user','urn:no','uor://origin/site']){
 for(const operations of [null,[],[{}],[{uri:'uor://test/user'}],[{targetNamespace:'uor://someone/user'}],[{uri:'uor://test/user'},{uri:'uor://other/part'}]]){
  sampleReply(396,[{extra:2,prismModel:{uri},operations}]);
 }
}
for(const doc of [null,false,'bad',[],{},{targetLayer:'other'}])sampleReply(396,[doc]);
for(const model of [null,{}, {uri:'uor://test',title:'Preview',route:'#test'}, {uri:'',title:'',route:''}]){
 for(const input of [null,{},'hello',{bodyText:'Example'}]) for(const route of ['', '#fallback'])sampleReply(282,[model,input,'preview',route]);
}
for(const text of [null,'','abc','☁','\n\0','x'.repeat(98304),'é'.repeat(49152)])sampleReply(228,[text]);
const ledgerB64=t=>Buffer.from(t).toString('base64');
for(const pendingPublicKey of [null,'','bad key',Buffer.alloc(31).toString('base64url'),Buffer.alloc(32,243).toString('base64url')]){
 for(const payloadBase64 of [null,'','?!!',ledgerB64('hello'),ledgerB64('{"key":"☁"}')])for(const signatureBase64 of [null,ledgerB64('sample')]){
   sampleReply(362,[payloadBase64,signatureBase64,pendingPublicKey]);
   sampleReply(332,[],{pendingStatement:{payloadBase64,signatureBase64},pendingPublicKey});
 }
}
const proposalAt=(logIndex,candidateUuid,targetVersion='1.52.0',status='ready_to_sign')=>({status,targetVersion,candidateUuid,logIndex});
for(const vals of [[],[1],[0,1],[3,1,2],[1,2,3],[6,6,6],[0,4,4],[null,4],[-2,8],['10',5],[1,4294967297,2147483649],[0,Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER-1]]){
 const rows=vals.map((n,j)=>proposalAt(n,'candidate-'+j));
 sampleReply(424,[rows]);sampleReply(424,[[null,...rows,proposalAt(999,'other','2.0.0'),proposalAt(1000,'closed','1.52.0','submitted')]]);
}
for(const set of [null,{},[proposalAt(1,'low'),proposalAt(99,undefined)],[proposalAt(1,'low'),proposalAt(10,'mid'),proposalAt(99,null)]]) sampleReply(424,[set]);
for(const item of [null,1,true,'','regex','str_regex_test','new RegExp','new regexp','x new RegExp(',{regex:0},{name:'a',reGeXRule:true},{x:[]},{},[],{name:'ok'}]){
 for(const x of [item,[item],{value:item},[{nested:[null,item]},1]])sampleReply(97,[x]);
}
for(const doc of [null,false,42,'ok',[],{}, {a:null,b:3}, {a:'ok',b:false,__typename:'Document'},
 {a:[{b:'ñ',extra:true},{b:'ok'},null]}, [{a:{b:1,c:2}},{y:'ok'}]]){
 for(const mask of [null,true,[],{}, {__typename:true},{a:null},{a:true,b:true,c:true},{a:{b:true}},{a:{z:true}}])sampleReply(156,[doc,mask]);
}
for(const list of [null,[],[{from:'a',to:'b'}],[{from:'a',to:'b'},{from:'a',to:'c'},{from:'b',to:'d'}]]){
 for(const rows of [null,[],[{}],[null],[{uri:'a'}],[{uri:'a',payload:{uri:'b'}}],[{payload:{uri:'a'}},{uri:'a',value:'a'}],[{uri:'b',payload:null},{uri:'x'}]]){
   sampleReply(130,[rows,{admissionController:{upcasters:list}}]);
 }
}
for(const operationCode of Array.from({length:32},(_,n)=>n).concat([128,255])){
 for(const text of [null,'query {invalid}','{workspace}', 'prefixworkspace','releaseProposals'])sampleReply(10,[text],{operationCode});
}
for(const text of ['','{roleBindings}','userAgents','identity','userAgents2','newPrisms','prisms','v1_prisms','listResources','runContainer','agentSubscriptions','WhoAmI','whoAmI','query { getReleaseStatus }'])sampleReply(10,[text]);
for(const text of [null,'','0','1.2','v1.5.0','4.11.2','v2.01.0','5.2b','1.0.0-beta','test','v0.10.0','v3.99.2'])sampleReply(55,[text]);
for(const rules of [null,{}, {admissionController:{ste100ForbiddenWords:'|never|maybe|',lexleanKeywords:'|assert|lemma|'}}]){
 for(const text of [null,'','Short.','A precise statement.','You might change the graph.','MAYBE rewrite it.','MaybeLater does not match.','Do this ETC. before that.','Never update a key.','Check the exact value.'])sampleReply(62,[text,rules]);
 for(const ste100Statement of ['A precise statement.','This could change.',null]){
   for(const lexleanClaim of [null,'','theorem','theorem ','lemma valid','axioM x','axiom x','def  f','theorem\tlabel','assert entry',' structure X','structure\nObj'])sampleReply(102,[{ste100Statement,lexleanClaim},rules]);
 }
}
for(const reader of [null,{}, {uri:'uor://x',role:'contributor'}, {uri:'uor://y',role:'maintainer',isMaintainer:true,isDelegatedAgent:false,authorizedResources:[]},
 {uri:'uor://x',isDelegatedAgent:true,delegatorUri:'uor://y',authorizedResources:['a','b']}]){
 for(const site of [null,{}, {roleBindings:[{subject:'uor://x',a:1},{subject:'uor://y'},{subject:'uor://x',a:2}]}])sampleReply(133,[site],{reader});
}
for(const strict of [false,true])for(const artifactIndex of [null,{artifacts:[]},{artifacts:[{id:'alpha',canonicalUri:'urn:a',path:'/a',mcpResourceUri:'uor://demo/a',downloadUrl:'https://example.test/a'},{id:'a',path:'/alpha'}]}]){
 for(const ref of [null,'missing','alpha','/a','/alpha','/artifacts/alpha','urn:a','uor://demo/a','https://example.test/a'])sampleReply(143,[ref,strict],{artifactIndex});
}
const statementTypes=new Map([[11629,'channel-promotion'],[13670,'release-approval'],[13705,run(14,13705)],[14073,run(14,14073)],[11187,run(14,11187)],[11146,run(14,11146)]]);
const checkEnvelope=(v,args)=>{
 const [parent,digest,target,tag,kind,predicate]=args;
 const document={_type:'https://in-toto.io/Statement/v1',subject:[{name:parent,digest:{sha256:digest}},{name:target,digest:{sha256:tag}}],
   predicateType:'https://uor.foundation/predicates/'+kind+'/v1',predicate};
 const bytes=Buffer.from(JSON.stringify(document)),type='application/vnd.in-toto+json';
 const framed=Buffer.concat([Buffer.from(['DSSEv1',type.length,type,bytes.length,''].join(' ')),bytes]);
 assert.deepEqual(v,{document,payloadBase64:bytes.toString('base64'),paeBase64:framed.toString('base64')});
};
for(const [token,kind] of statementTypes){
 sampleReply(114,[kind]);
 for(const predicate of [{},{candidate:'a',value:'☕'}, {namespace:'uor://example',title:'é'},{items:[false,true,0,null,'雪']}]){
   const values=['uor://project','a'.repeat(64),'uor://project/a','b'.repeat(64)];
   sampleReply(54,[0,...values,token,predicate]);
   sampleReply(433,[...values,kind,predicate]);
 }
}
for(const promo of [0,1])for(const root of [null,'uor://uor/containers','uor://project']){
 for(const predicate of [{decision:'approved'},{title:'Å',channel:'stable'}, {sequence:[1,2,'Δ']}]){
   sampleReply(52,[0,promo,{uuid:'test-release'},predicate,'d'.repeat(64)],{workspace:root?{workspace:{uri:root}}:{},workspaceDigest:'a'.repeat(64)});
 }
}
for(const kind of [-1,0,1,2,3,200])sampleReply(24,[kind]);
for(const input of [null,[],{},['z'],['a','x','x'],['x','z'],['','x']])for(const key of ['','x','z'])sampleReply(262,[input,key]);
for(const promotion of [0,1])for(const parent of [null,{}, {revision:'base'}])sampleReply(138,[promotion,{uuid:'a',predicate:{releaseKappa:'b',targetVersion:'1.6.0'}},parent,14],{releaseState:{previous:1}});
for(const viaResource of [false,true])for(const responseName of [null,'compiled','myArtifact']){
 sampleReply(171,['hello'],{viaResource,responseName,gatewayId:7,reader:'guest',artifactReference:{mcpResourceUri:'uor://example/asset',contentType:'text/plain',preserved:1}});
}
for(const directGraph of [null,{}])for(const graphRoute of [false,true])for(const graphField of [null,'status']){
 const ctx={directGraph,graphRoute,graphField,requestId:17};
 for(const row of ['ok',true,{},[1,2],{field:5}])sampleReply(219,[row],ctx);
 for(const row of [null,'failed',{error:'bad'},{error:'fail',errors:['first']},{code:3}])sampleReply(232,[row],ctx);
}
for(const flag of [true,false]){
 for(const row of [null,{}, {op:'cache_get',key:'a'},{op:'cache_del',key:'b'}])sampleReply(325,[row],{resetCache:flag});
 for(const row of [null,{}, {value:'payload'}])sampleReply(202,[row],{cacheCleared:flag});
}
{
 const base='uor://project',scope=[base,base+'/*'],peer='uor://other';
 const workspace={workspace:{uri:base},version:'1.52.3'};
 const actor={uri:'uor://test',role:'operator',authorizedResources:scope};
 const others=[null,{},actor,{...actor,authorizedResources:[peer]},{uri:'uor://maintainer',isMaintainer:true}];
 const proposals=[];
 for(const version of [null,'','abc','1.52.2','1.52.3','1.52.4','v1.52.5','1.53.0','2.0.0','1.52.04','1.52.3.1','1.52.4-rc1','1.52.999999999','1.52.1000000000']){
   proposals.push({predicate:{targetVersion:version,operations:[]}});
 }
 const normal={op:'add',resourceUri:base},outside={op:'add',resourceUri:peer},
  policy={op:'upsert_policy',resourcePrefix:base};
 for(const operations of [[normal],[outside],[policy],[normal,policy],[outside,policy],[policy,outside],
    ...['viewer','contributor','operator','steward','maintainer','unknown'].flatMap(role=>
     [[{op:'upsert_role_binding',resourceUri:base,role}],[{op:'upsert_role_binding',resourceUri:base,payload:{r:role}}]])]){
   proposals.push({predicate:{targetVersion:'1.52.4',operations}});
   for(const identity of others)sampleReply(120,[workspace,identity,operations]);
 }
 for(const kind of ['kernel','kernel-head','chunk','unknown'])proposals.push({predicate:{targetVersion:'1.52.4',operations:[normal],stagedArtifacts:[{kind}]}});
 for(const statement of proposals){
   sampleReply(112,[workspace,scope,statement]);
   for(const identity of others)sampleReply(157,[workspace,identity,statement]);
 }
 for(const id of ['adr-1234-one','adr-0000-x','adr-1234-a-0','adr-1234-B','adr-1234-','adr-123-b','adr-12345-x','adr-1234-b.c','adr-1234--','ADR-1234-b','adr-0000-x_','adr-0000-1',null])sampleReply(82,[id]);
 for(const name of ['',null,'main.js','main.JS','P.MJS','.css','file.html','foo.html#','file.wat','.mjsa','a/b.CSS','Δ.JS','file.htm'])sampleReply(126,[name]);
 for(const text of [null,'','0'.repeat(64),'abcdef01'.repeat(8),'F'.repeat(64),'g'.repeat(64),'1'.repeat(63),'1'.repeat(65)])sampleReply(174,[text]);
}
for(const flag of ['false',1,{}])sampleReply(157,[{},{uri:'uor://test',isMaintainer:flag},{predicate:{}}]);
for(const invalid of invalidActors)sampleReply(157,[{},{...invalid,isMaintainer:true},{predicate:{}}]);
for(const query of [null,'','{call(id:"ref")}','{call(id:"")}','{call(id:$x)}','{call(id : $x)}','{call(uid:$x)}','id:$absent, id:$x','(id:"Δ")']){
 for(const variables of [null,{}, {id:'direct',x:'alias'},{x:'alias'},{id:'',name:'second'},{artifact:'asset'}]){
   sampleReply(141,[query,variables,'id']);
   sampleReply(146,[query,variables]);
 }
}
for(const document of [null,{kappa:'current'},{}])for(const [query,variables] of [
 [null,{}],['{doc(ifNoneMatch:"current")}',{}],['{doc(ifNoneMatch:$etag)}',{etag:'current'}],
 [null,{ifNoneMatch:'wrong'}],[null,{ifNoneMatch:'current'}],[null,{ifNoneMatch:''}]
])sampleReply(140,[document,'uor://test'],{query,variables});
const guestAssertions={...guestCases({run,baseline,contracts,bundle}),...formatCases(contracts),...renderCases({functions,contracts,baseline,bundle})};
// Preserve the old field semantics on bounded input, and reject partial requests.
{
 const digest='blake3:'+sha('payload'),tag=sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uorc-chunk-v1:'+digest);
 const marker='Source Model Kappa: ';
 contracts[345]=['',marker,marker+digest,'<!-- '+marker+digest+' -->','雪'+marker+digest+'\n',
   marker.toLowerCase()+digest,marker+digest.slice(0,-1),marker+digest.toUpperCase(),marker+'blake3:'+'0'.repeat(64),
   marker+'blake3:'+'a1b2c3d4'+sha('other').slice(8),marker+'blake3:'+sha('a')+marker+digest,
   'a'.repeat(60000)+marker+digest].map(x=>[x]);
 contracts[246]=[tag,null,'',tag.toUpperCase(),sha('wrong'),tag+'x','0'.repeat(64)].flatMap(token=>[digest,null,'',digest+'x',digest.toUpperCase(),digest.slice(7)].map(id=>[token,id]));
 contracts[265]=[null,'',sha('kernel'),'sha256:'+sha('kernel'),'雪','a'.repeat(96),'a'.repeat(97)].map(x=>[x]);
 contracts[229]=[null,'','?','?key=abc','hello','a=','ignore&x=2','empty=&=hello','k=v=w&key=+',
   '?q=%E9%9B%AA&lang=%ce%94','x=%2B%26%3D%3f','k=%&x=%%0A&y=%XX+%0a','?x=old&x=new','empty&&x=1&',
   '雪=😀','q=bad%2','?xxx=%00%FF','a'.repeat(128)+'=1','x='+'a'.repeat(8192),'k=v&'+'a'.repeat(129)+'=abc',
   'k=v&oversize='+'a'.repeat(8193),'x=1&z='+'%41'.repeat(8193),'k=v&'+'a'.repeat(98301)].map(x=>[x]);
}
const newContracts=[];
const protocol=source.models['/artifacts/oauth-protocol-model.json'];
const pageRows=[
 {candidateUuid:'one',releaseKappa:'a',state:'pending'},
 {candidateUuid:'two',releaseKappa:'b',status:'approved'},
 {candidateUuid:'three',releaseKappa:'c',status:'pending'},
 {candidateUuid:'four',releaseKappa:'d',status:'rejected',state:'pending'}
];
for(const status of [null,'pending','approved','unknown'])for(const first of [-1,0,1,3])for(const cursor of [null,'one','c','unknown','1','-1'])sampleReply(155,[pageRows,status,first,cursor]);
for(const row of [[],null])sampleReply(155,[row,null,-1,null]);
resourceCases(sampleReply);
reviewCases(sampleReply,bundle);
for(const {effect,state} of responseExamples())sampleReply(374,[effect],state);
const resumeSlot=functions.findIndex(f=>f.service==='edge.resume'),resumes=resumeCases();
for(const {phase,reply,state}of resumes)sampleReply(resumeSlot,[phase,reply],state);
if(!directOnly)await checkResumes(bundle);
const ruleExamples=ruleCases(source);
if(!directOnly)await portableRules(bundle,source);
for(const {args}of ruleExamples)sampleReply(241,args);
const authSamples=authTransitions(sampleReply);
const discoverySlot=functions.findIndex(f=>f.service==='edge.discovery'),discovery=discoveryCases(source);
for(const {args} of discovery)sampleReply(discoverySlot,args,{requestId:89});
if(!directOnly)await checkDiscoveryPhases(bundle,source);
const faultSlot=functions.findIndex(f=>f.service==='release.fault');
for(const args of [[400,-32001,'Bad request'],[403,-32003,'Authority required'],[404,-32004,'No candidate'],[500,-32000,'Rekor err']])
 sampleReply(faultSlot,args);
const oauth=oauthCases(functions,contracts);
const releaseResults=proofCases(functions,contracts);
const templateKeys=source.models['/mcp-manifest.json'].graphqlSchema.mandatoryFacets;
contracts[274]=[{}, {facets:'invalid'}, {facets:{extra:'keep'}}, ...templateKeys.map(name=>({facets:{[name]:{supplied:true}}}))]
  .map((input,i)=>[input,'Name Δ '+i,'uor://prism/prisms/sample-'+i]);
{
 const valid={type:'PrismApp',route:'/studio',uri:'uor://prism/studio',kappa:'blake3:'+sha('studio')};
 contracts[302]=[[[valid,null,{},false],1,[]],
  ...['apps','launcher','desktop','catalog'].map(segment=>[{nested:['uor://uor/'+segment+'/demo']},0,[]]),
  ...['blake3:','blake3:'+('0'.repeat(64)),{keyREGEXInput:true},[{type:'PrismApplication'}],
    {'@type':'PrismApp'}, {...valid,uri:'https://example.org'}, {...valid,route:''},
    {RegEx:['blake3:bad','uor://uor/catalog/item']}, {nested:[{x:{regex:'bad'}}]}].map(node=>[node,1,[]])];
}
contracts[423]=[null,'','|wasi.p2|','|ietf.rfc7517|','|ietf.rfc7517|w3c.wasm-core-1.0|',
  '|wasi.p2|ietf.oauth-cimd|','"version":"1.34.0"'.padEnd(97791,'_'),'"version":"1.34.0"'.padEnd(97792,'_'),
  ...['1.34.0','1.40.3','1.42.0','1.46.0','1.47.0','1.48.0','1.49.0','1.49.1','1.50.0','1.51.0','1.52.0','1.99.0'].flatMap(version=>
  ['version','specVersion','admissionSpecVersion'].map(key=>JSON.stringify({[key]:version,nested:{[key]:version},unrelated:version,language:'Δ'})))].map(body=>[body]);
const compilerResults=compilerCases(functions,contracts,source);
for(const row of protocolCases(source)){
 const slot=functions.findIndex(f=>f.service===row.name);
 assert.ok(slot>0);sampleReply(slot,row.args,{requestId:51});
 (compilerResults[slot]??=[]).push(row.expected);
}
for(const {name,args,want} of deltaExamples()){
 const id=functions.findIndex(f=>f.service===name);assert.ok(id>0);
 (contracts[id]??=[]).push(args);
 if(name!=="admission.delta")(compilerResults[id]??=[]).push(want);
}
{
 const samples=['','x','=>','==>','<script','<ScRipT>','<styles>','EVAL','new Function','new FunctionName','new FunctionΔ','new function(','function()', 'a.eval',' eval','x;eval','x;EVAL','if\t(','switch (x)','α => β','<scrιpt','constructor.'];
 for(const word of ['eval','return','new','function','while','for','if','switch','import','export','var','let','const'])
   for(const after of ['',';','(',' (','  (',' {',' $',' *',' _',' Function',' Function_','\n(','α',' 1','  x','x('])
     samples.push('prefix '+word+after);
 assert.equal(samples.length,230);
 contracts[158]=samples.map(x=>[x]);
}
{
 const sizes=[0,1,127,128,129,16383,16384,38000,40000];
 const length=functions.findIndex(f=>f.service==='codec.frameLength');
 const seal=functions.findIndex(f=>f.service==='codec.frameChecksum');
 contracts[length]=sizes.map(n=>[n]);
 compilerResults[length]=sizes.map(n=>{
   const encoded=[];
   do{encoded.push((n&127)|(n>127?128:0));n>>>=7;}while(n);
   return Uint8Array.from(encoded);
 });
 contracts[seal]=[new Uint8Array(0),new Uint8Array([0,127,128,255]),new TextEncoder().encode('Prism Δ')].map(x=>[x]);
 compilerResults[seal]=contracts[seal].map(([data])=>Uint8Array.from(blake3(data)));
 contracts[352]=[[0,1024,0,0],[1,1024,0,1],[127,1024,1,2],[128,1024,0,0],[1025,1024,0,0],[2049,1024,1,5],[16383,38000,0,0],[16384,38000,0,0],[38000,38000,0,0],[38001,38000,0,0]].map(
   ([n,width,start,count])=>['/parts/Δ.bin','application/octet-stream',Uint8Array.from({length:n},(_,i)=>i&255),width,start,count]);
}
{
 const id=functions.findIndex(f=>f.service==='account.enrollment');
 assert.ok(id>0);
 const publicKeyRaw=Buffer.alloc(32,3).toString('base64url'),addr='ivy';
 const examples=[
   ...['','everyone','private','contacts','communities'].map(visibility=>[addr,publicKeyRaw,'Ada Δ','sample','https://example.org',visibility]),
   [addr,publicKeyRaw,'','','',''],[addr,publicKeyRaw,'','','','unknown'],[addr,'invalid','','','','unknown']];
 contracts[id]=examples;
 compilerResults[id]=examples.map(([handle,pk,displayName,bio,link,visibility])=>{
   if(pk!==publicKeyRaw)return {code:'INVALID_ED25519_PUBLIC_KEY',error:'publicKeyRaw must be a 32-byte base64url Ed25519 key'};
   if(visibility==='unknown')return {code:'INVALID_VISIBILITY',error:'visibility must be everyone, communities, contacts, or private'};
   return {type:'uor.user-account.v1',subject:'uor://'+handle,handle,publicKeyRaw,role:'member',
     profile:{displayName,bio,link,visibility:visibility||'everyone',avatarDataUrl:'',orgs:[],contacts:[]},
     linkedIdentities:[],agents:[],onboardingStep:1,createdAt:1700000000,updatedAt:1700000000};
 });
}
{
 const letters=functions.findIndex(x=>x.service==='syntax.asciiLetters');
 contracts[letters]=payload.alpha.map(([s])=>[s]);compilerResults[letters]=payload.alpha.map(x=>x[1]);
 contracts[272]=payload.words.map(row=>row.slice(0,3));compilerResults[272]=payload.words.map(row=>Number(row[3]));
 const examples=JSON.parse(fs.readFileSync('tests/payload-examples.json'));
 const trial=(doc,ranks=payload.admissionTable,root=1,strict=1)=>[doc,ranks,[],'test-prism',root,strict];
 contracts[307]=[trial({clean:'ok'}),...examples.map(doc=>trial(doc)),...payload.policies.map(([doc,want,...rest])=>trial(doc,...rest))];
}
const legacyStatements=stage.trials('7.8.0');
contracts[353]=stage.trials().map(([pl])=>[null,pl,{}]);
{
 const bind=(service,args,values)=>{
   const id=functions.findIndex(f=>f.service===service);
   contracts[id]=args;compilerResults[id]=values;
 };
 bind('codec.unpack',stage.frames.map(([x])=>[x]),stage.frames.map(([,x])=>Buffer.isBuffer(x)?new Uint8Array(x):x));
 bind('stage.head',stage.heads.map(x=>x.slice(0,2)),stage.heads.map(x=>x[2]));
 bind('stage.document',stage.documents.map(([file,text,,whole=true])=>[file,{text,whole},{}]),stage.documents.map(x=>x[2]));
}
{
 const id=name=>functions.findIndex(x=>x.service===name),read=id('admission.readVerdict'),prepare=id('release.prepare');
 contracts[read]=relayExamples.reads.map(([x])=>[x]);compilerResults[read]=relayExamples.reads.map(([,x])=>x);
 contracts[prepare]=relayExamples.prep.map(([args])=>args);compilerResults[prepare]=relayExamples.prep.map(([,x])=>x);
 contracts[326]=relayExamples.passthrough.slice(0,2).map(x=>[x]);
 contracts[398]=relayExamples.passthrough.map(x=>[x]);
}
for(const {name,args,test} of admissionExamples()){
 const slot=functions.findIndex(f=>f.service===name);
 sampleReply(slot,args,{workspace:null});
 (restoreChecks[slot]??=[]).push(test);
}
for(const {name,context,args,test} of [...domainExamples(source),...generationCases(),...entryExamples(),...dispatcherExamples(),...exchangeExamples(),...routeResponseExamples(),...auditExamples(),...ingressExamples(),...namespaceExamples(),...ledgerExamples(),...gatewayExamples(),...restoreExamples()]){
 const slot=functions.findIndex(f=>f.service===name);
 sampleReply(slot,args,context);
 (restoreChecks[slot]??=[]).push(test);
}
const readChecks={};
for(const {name,context,args,test} of readExamples(source)){
 const slot=functions.findIndex(f=>f.service===name);
 sampleReply(slot,args,context);
 (readChecks[slot]??=[]).push(test);
}
contracts[161]=workspaceCases.examples();
for(const context of workspaceCases.requests())sampleReply(119,[],context);
contracts[356]=graphInputs().map(x=>[x]);
{
 const step=functions.findIndex(f=>f.service==='graph.operation');
 const changes=graphOperations();
 contracts[step]=changes.map(x=>x.args);
 compilerResults[step]=changes.map(x=>x.expected);
}
contracts[294]=[...clients.accepted,...clients.list(clients.denied).map(([url])=>url)].map(url=>[null,url]);
for(const [name,[yes,no]]of Object.entries(clients.labels)){
 const id=functions.findIndex(f=>f.service===name);
 contracts[id]=[...yes,...no].map(x=>[x]);
 compilerResults[id]=contracts[id].map(([value])=>Number(yes.includes(value)));
}
// Compare valid envelopes byte for byte with the retained 7.9 executable.
contracts[323]=[2,31,32,33,63,64,65,319,320,321,4096,73644].map(n=>['fixture',n===2?{}:{a:'x'.repeat(n-8)}]);
contracts[323].push(['Ω'.repeat(114)+'z',{value:'Δ 雪'}],['key',{draftId:'test',ops:[null,true,1]}]);
for(const [key,{service,kinds,action}] of methods){
 const i=Number(key);
 const primary=special[i]||[...kinds].map((k,j)=>{
   if(!j&&action==='append')return [];
   if(!j&&['extend','assign'].includes(action))return {preserve:'yes'};
   return ({i:400,b:1,t:46,s:'description',v:'field'+j})[k];
 });
 const cases=contracts[i]||[primary,...(more[i]||[])];
 const changed=[];
 for(const [j,args] of cases.entries()){
   const context=j===0?{directory,session:'session1',gatewayId:14,requestId:51,publication:{ipnsName:'test-publisher'}}:{};
   if(oauth.contexts[i])Object.assign(context,oauth.contexts[i][j]);
   if(replyInputs[i])Object.assign(context,structuredClone(replyInputs[i][j]));
   if(accessCases[i])Object.assign(context,accessCases[i][j][1]);
   if([135,148,186].includes(i))Object.assign(context,contexts[j]);
   // These slots have new signatures and no corresponding historical result.
   const oldValue=restoreChecks[i]||readChecks[i]||i===resumeSlot||i===discoverySlot||i===409||oauth.answers[i]||releaseResults[i]||i===handleCharacters||grantResults[i]||compilerResults[i]||guestAssertions[i]||gates.has(i)||[433,190,206,266,268].includes(i)?null:baseline(i===faultSlot?122:i,i===353?[null,legacyStatements[j][0],{}]:args,[163,172].includes(i)?structuredClone(context):context);
   const current=run(i,args,context);
   if(i===382)authSamples[j].verify(current);
   if(i===241)assert.equal(current.value,ruleExamples[j].want);
   if(i===163&&j>=21){
     assert.equal(current.boot,22);assert.equal(current.value.op,'sha256');
     assert.equal(current.dispatch.release.isPromo,[22,23].includes(j));
   }
   if(i===anchorSlot&&current.value){
     current.value=JSON.parse((await signContent(current.value)).body);
   }else if(i===394&&current.value.op==='batch'){
     current.value.ops[0]=await signContent(current.value.ops[0]);
   }
   if(i===409){
     if([9,10].includes(j)){
       assert.equal(current.value.method,'POST');
       const c=JSON.parse(current.value.body).spec.content;
       assert.equal(c.hash.value,sha(args[0]));
       assert.equal(Buffer.from(Buffer.from(c.envelope.payload,'base64').toString(),'base64').toString(),args[0]);
     }else assert.ok(!current.value);
   }
   else if(i===resumeSlot){
     assert.equal(current.mode,0);assert.equal(current.value.length,1);resumes[j].verify(current.value[0]);
   }
   else if(i===discoverySlot)discovery[j].verify(current.value);
   else if(oauth.answers[i])oauth.answers[i][j](current.value);
   else if(restoreChecks[i])restoreChecks[i][j](current.value,current.dispatch);
   else if(readChecks[i])readChecks[i][j](current.value);
   else if(releaseResults[i])releaseResults[i][j](current.value);
   else if(i===151&&j>=4){
     assert.equal(current.value.status,401);assert.equal(oldValue.value.op,'ed25519_verify');
     if(!changed.length)changed.push('reject incomplete delegation requests');
   }else if(i===358&&j>=21){
     assert.deepEqual(oldValue.value,[]);
     assert.equal(current.value,'Linked identity entries must be objects (Rank 42 / Gate 22)');
     if(!changed.length)changed.push('reject malformed identity lists');
   }else if(i===handleCharacters)assert.equal(current.value,Number(typeof args[0]==='string'&&/^[a-z0-9-]{1,32}$/.test(args[0])));
   else if(i===coverage)assert.equal(current.value,grantResults[i][j]);
   else if(i===383){
     const message=grantResults[i][j];
     if(message)assert.deepEqual(current.value,{op:'batch',ops:[
       {op:'ed25519_verify',publicKeyRaw:grantKey,signatureBase64:grantSig,text:message,urlSafeSig:true},
       {op:'fetch_cid',path:'/proposals.json'}]});
     else assert.equal(current.value.status,403);
   }else if(i===394&&[0,2,6,8,10,13,14,15,16].includes(j)){
     assert.equal(oldValue.value.op,'batch');
     assert.equal(current.value.op,'respond');
     assert.equal(JSON.parse(current.value.body).result.structuredContent.error,'DRAFT_E2EE_KEY_REQUIRED');
     assert.equal(current.mode,0);
     if(!changed.length)changed.push('refuse unsealed private draft writes');
   }else if(compilerResults[i]){
     assert.deepEqual(current.value,compilerResults[i][j],service+' case '+j);
   }else if(i===352){
     // The archived 7.9 seed still seals frames with its 7.8 controller identity.
     // Derive both statements from the raw bytes and compare every field.
     assert.deepEqual(oldValue.value,stagedBytes(...args,'7.8.0'));
     assert.deepEqual(current.value,stagedBytes(...args,'7.9.0'));
     assert.notEqual(current.value.rtKappa,oldValue.value.rtKappa);
     assert.deepEqual({...oldValue,value:current.value},current);
     if(!j)changed.push('seal chunks with the current controller');
   }else if(i===355){
     const {value:x}=current,previous=oldValue.value;
     const content=JSON.stringify(x.statement);
     assert.equal(x.rtKappa,'blake3:'+Buffer.from(blake3(Buffer.from('uor://uor/prisms/admission-controller@7.9.0'))).toString('hex'));
     assert.notEqual(x.rtKappa,previous.rtKappa);
     const seal=sha(['uor-admitted-stage-v1',x.path,x.blake3,x.tagSha256,x.emissionReceipt.emissionTagSha256,x.rtKappa].join(':'));
     assert.equal(x.admissionSealSha256,seal);
     assert.equal(x.payloadBase64,Buffer.from(content).toString('base64'));
     assert.equal(x.dssePaeBase64,Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+Buffer.byteLength(content)+' '+content).toString('base64'));
     const normalized=structuredClone(previous);
     for(const dest of [normalized,normalized.statement.predicate]){
       dest.rtKappa=x.rtKappa;dest.admissionSealSha256=seal;
     }
     normalized.payloadBase64=x.payloadBase64;normalized.dssePaeBase64=x.dssePaeBase64;
     assert.deepEqual(x,normalized);
     if(!j)changed.push('seal the current controller');
   }else if(i===390){
     const {onboardingProgress,...signed}=current.value;
     const {onboardingProgress:historical,...legacy}=oldValue.value;
     assert.deepEqual(signed,legacy);
     assert.deepEqual(onboardingProgress,run(360,args).value);
     if(args[0].agents?.length){
       assert.equal(historical.activeAgentsCount,3);
       assert.equal(onboardingProgress.activeAgentsCount,0);
       if(!changed.length)changed.push('apply the account progress model');
     }
   }else if(i===399&&j>=21){
     assert.equal(oldValue.mode,61);assert.equal(current.value,null);assert.equal(current.mode,63);
     if(!changed.length)changed.push('require an exact bearer envelope');
   }else if(i===229&&j>=cases.length-4){
     assert.deepEqual(current.value,{});assert.equal(oldValue.value.k??oldValue.value.x,j===cases.length-2?'1':'v');
   }else if(i===265&&j===cases.length-1){
     assert.equal(current.value,null);assert.equal(oldValue.value,baseline(265,['a'.repeat(96)]).value);
   }else if(guestAssertions[i])guestAssertions[i][j](current.value);
   else if(i===25&&j>=cases.length-invalidReaders.length){
     assert.equal(oldValue.value,1);assert.equal(current.value,0);
     if(!changed.length)changed.push('reject malformed owner identity');
   }else if(i===153&&/\/agents\/[^/]+\/(storage(?:\/.*)?|inbox|subscriptions)$/.test(args[1])){
     assert.equal(oldValue.denied,undefined);
     assert.deepEqual(current,{value:null,denied:true});
     if(!changed.length)changed.push('require the agent owner for private records');
   }else if(i===161&&[35,38,45,47,48].includes(j)){
     const prior=oldValue.value;
     const removeDefault=(row,key)=>{
       const {kappa,...fields}=row;
       assert.match(fields[key],/^uor:\/\/[a-z]+(?:\/agents\/[a-z]+)?$/);
       const hash=value=>'blake3:'+Buffer.from(blake3(Buffer.from(graphCanonical(value)))).toString('hex');
       assert.equal(kappa,hash(fields));fields[key]='';
       Object.assign(row,fields,{kappa:hash(fields)});
     };
     if([35,38].includes(j))removeDefault(prior.organizations[0],'steward');
     if([35,47].includes(j))removeDefault(prior.agentInbox[0],'to');
     if([35,45,48].includes(j))for(const row of Object.values(prior.agentStorage)){
       removeDefault(row,'agentUri');
       if(j===48){
         delete prior.agentStorage[row.uri];row.uri='/storage/second';
         const {kappa,...fields}=row;
         row.kappa='blake3:'+Buffer.from(blake3(Buffer.from(graphCanonical(fields)))).toString('hex');
         prior.agentStorage[row.uri]=row;
       }
     }
     assert.deepEqual(current,oldValue);
     if(!changed.length)changed.push('omit implicit personal identifiers');
   }else if(i===119&&j===5){
     assert.equal(oldValue.value.op,'sha256');assert.equal(current.value.status,403);
     assert.equal(current.boot,0);assert.equal(current.dispatch.release,null);changed.push('viewer cannot prepare a delta');
   }else if(i===28&&args[1]?.role==='viewer'&&current.value!==oldValue.value){
     assert.equal(oldValue.value,2);assert.equal(current.value,1);
     if(!changed.length)changed.push('scopes cannot promote a viewer');
   }else if([28,157].includes(i)&&j>=cases.length-invalidActors.length-(i===157?3:0)){
     assert.equal(oldValue.value,i===28?4:null);
     assert.equal(current.value,i===28?0:'Authority required');
     if(!changed.includes('reject malformed authority records'))changed.push('reject malformed authority records');
   }else if(i===120&&args[1]&&Object.keys(args[1]).length===0){
     const resource=run(43,[args[2][0]]).value;
     assert.equal(current.value,'RESOURCE_SCOPE_UNAUTHORIZED: '+resource);
     if(current.value!==oldValue.value&&!changed.length)changed.push('no contributor default for missing identity');
   }else if(i===315&&[17,19].includes(j)){
     const rejected=['OUT_OF_BAND_STAGING_FORBIDDEN','Staged artifact missing or invalid admissionSealSha256 (Rank 36)'];
     assert.deepEqual(current.value,j===17?null:rejected);
     assert.deepEqual(oldValue.value,j===19?null:rejected);
     if(!changed.length)changed.push('controller identity follows the kernel version');
   }else if(i===418&&j>=cases.length-4){
     assert.equal(oldValue.value,null);
     assert.ok(current.value?.length>0);
     if(!changed.length)changed.push('canonical expiry and nonempty account binding');
   }else if(i===356){
     // The archive asserts full verification on newly created templates.
     // Review that change at the graph boundary as well as in facets.defaults.
     const g=oldValue.value,model=g.prismModel;
     const profile=model?.facets?.standardsProfile;
     if(profile&&!args[0]?.prismModel?.facets?.standardsProfile){
       const digest=m=>'blake3:'+Buffer.from(blake3(Buffer.from(graphCanonical(m)))).toString('hex');
       const {modelKappa,...payload}=model;
       assert.equal(modelKappa,digest(payload));assert.equal(g.modelKappa,modelKappa);
       assert.equal(profile.implementationLevel,'full');
       assert.equal(profile.conformanceStatus,'verified');
       delete profile.implementationLevel;delete profile.conformanceStatus;
       if(g.graphDeltaOperations)assert.equal(g.graphDeltaOperations[0].facets.standardsProfile,profile);
       g.modelKappa=model.modelKappa=digest(payload);
       if(!changed.length)changed.push('graph template makes no standards claim');
     }
     for(const item of g.contradictions){
       if(item.code==='UNPINNED_STANDARD_REFERENCE'){
         const binding=args[0].ops.find(op=>op.op==='bind_standard');
         const id=binding.standardId||binding.name;
         assert.ok(id);
         assert.equal(item.message,'Standard ID not in canonical 35-standard pinned catalog: '+id);
         item.message='Standard ID not in the pinned catalog: '+id;
         if(!changed.includes('catalog size omitted from diagnostics'))changed.push('catalog size omitted from diagnostics');
       }
     }
     assert.deepEqual(current,oldValue,'graph.project '+j);
   }else if(i===274){
     const [doc,facets,linked]=oldValue.value;
     assert.ok(linked);
     if(!args[0].facets?.standardsProfile){
       const profile=facets.standardsProfile;
       assert.equal(profile.implementationLevel,'full');
       assert.equal(profile.conformanceStatus,'verified');
       delete profile.implementationLevel;delete profile.conformanceStatus;
       changed.push('template makes no standards claim');
     }
     assert.deepEqual(current.value,[doc,facets,true]);
   }else if(i===263){
     const sample=markupSamples[j];
     assert.equal(current.value?.[0]??null,sample.expected);
     if(sample.expected==='UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN'){
       assert.equal(oldValue.value,null);
       if(!changed.includes('reject private markup authority'))changed.push('reject private markup authority');
     }else if(j>=markupCases().length&&sample.expected!==null){
       assert.equal(oldValue.value,null);
       if(!changed.includes('require assigned metadata names'))changed.push('require assigned metadata names');
     }else assert.deepEqual(current.value,oldValue.value);
   }else if(i===224&&j>=controllerSamples.length-6){
     assert.equal(oldValue.value,null);
     assert.equal(current.value[0],'UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN');
     if(!changed.length)changed.push('reject private namespaces and owner literals');
   }else if(i===225){
     assert.equal(current.value,Number(Boolean(oldValue.value)));
     if(!changed.length)changed.push('boolean membership result');
   }else if(i===433)checkEnvelope(current.value,args);
   else if(gates.has(i))gates.verify(i,j,current.value);
   else if(i===357&&(j===1||j===3)){
     const code=j===1?'FLOW_SELF_DEPENDENCY':'FLOW_DANGLING_STEP_DEPENDENCY';
     assert.deepEqual(oldValue.value.issues.map(issue=>issue.code),[code,'FLOW_DEPENDENCY_CYCLE']);
     assert.deepEqual(current.value.issues,[oldValue.value.issues[0]]);
     if(!changed.length)changed.push('distinguish invalid edges from cycles');
   }else if(i===190){
     assert.deepEqual(current.value.map(r=>r.code),[
        ['EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN','IMPERATIVE_CODE_MUTATION_FORBIDDEN'],[],['EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN']][j]);
   }else if(i===206){
     assert.equal(current.value,j===0);
   }else if(i===266){
     const r=current.value;
     assert.equal(r.allPassed,[0,1,3].includes(j));
     assert.equal(r.plantedDefectsCaught,52+Number(j===3));
     assert.equal(r.plantedDefectsTotal,52+Number(j>=3));
     assert.equal(r.userOperationsEvaluated,j!==0);
     assert.equal(r.userAdmissible,j===0?undefined:j!==2);
     assert.equal(r.cloudEvent.data.allPassed,r.allPassed);
     assert.deepEqual(r.plantedDefectInventory.at(-1),{id:'D-dynamic-rule-table',tested:Number(j>=3),caught:Number(j===3)});
   }else if(i===268){
     assert.equal(current.value.length,52);
     assert.deepEqual(current.value.filter(x=>x.caught!==true).map(x=>x.id),j?['D-37','D-40']:[]);
   }else if([342,364,312].includes(i)){

     const before=oldValue.value.issues,after=current.value.issues;
     const normalize=errors=>errors.map(({code,prism})=>[code,prism]);
     assert.deepEqual(normalize(after.slice(0,before.length)),normalize(before),service+' case '+j);
     assert.equal(after.length===0,before.length===0,service+' case '+j);
     if(i===312)assert.equal(current.value.accepted,oldValue.value.accepted);
   }else if(i===248&&tightened.includes(args[0])){
     assert.equal(oldValue.value,1,args[0]);assert.equal(current.value,0,args[0]);
     if(!changed.length)changed.push('strict version grammar');
   }else if(i===250&&j===0){
     assert.equal(oldValue.value,1);assert.equal(current.value,0);
     changed.push('full-width numeric equality');
   }else if(i===99&&args[0]===4294967296){
     assert.equal(oldValue.value,0);assert.equal(current.value,1);
     changed.push('full-width numeric truth');
   }else if(i===73&&j===2){
     assert.deepEqual(oldValue.value,{steward:'uor://afflom'});
     assert.deepEqual(current,{...oldValue,value:{steward:''}});
     changed.push('removed default steward');
   }else if(i===93||i===124){
     const expected=structuredClone(oldValue);
     for(const row of i===93?[expected.value]:Object.values(expected.value)){
       if(!row)continue;
       const cert=row.cert?.certificate;
       row.isMaintainer=!!(cert&&['uor://uor','uor://uor.foundation'].includes(cert.issuer)&&cert.role==='maintainer'&&cert.revoked===false&&cert.subject.startsWith('uor://'));
     }
     assert.deepEqual(current,expected);
     if(!j)changed.push('publisher authority policy');
   }else if(i===66||i===94){
     const cert=args[0]?.certificate;
     const trusted=['uor://uor.foundation','uor://uor'].includes(i===66?args[0]:cert.issuer);
     assert.equal(current.value,i===66?trusted:Number(trusted&&cert.role==='maintainer'&&cert.revoked===false&&cert.subject.startsWith('uor://')));
     if(!j)changed.push('publisher authority policy');
   }else if([237,288,289,343].includes(i)){
     const name=source.runtime.services[service].output.$model;
     assert.deepEqual(current.value,protocol[name]);
     if(JSON.stringify(oldValue.value)!==JSON.stringify(current.value))changed.push('protocol model');
   }else if(i===293&&args[0]?.x===null){
     // The old implementation measured an object using array length, discarding populated maps.
     assert.deepEqual(args,[{x:null}]);
     assert.equal(oldValue.value,0);
     assert.deepEqual(current,{...oldValue,value:Number(Object.keys(args[0]).length>0)});
     changed.push('object cardinality');
   }else{
     try{assert.deepEqual(current,oldValue)}catch(e){console.log(service,j,e.message.slice(0,480));throw e}
   }
 }
 if(['check','audit'].includes(action)){
   const positives=run(i,cases[0]).value.issues;
   assert.deepEqual(positives,[],service+' valid fixture');
   for(const [j,args]of cases.slice(1).entries()){
     if(i===307&&j>=131){
       const got=run(i,args).value.issues;
       assert.deepEqual(got.map(x=>x.code),payload.policies[j-131][1]);continue;
     }
     if(i===298&&j===cases.length-2)continue; // An empty schema is valid.
     const issues=run(i,args).value.issues;
     assert.ok(issues.length>0,service+' negative fixture '+j);
     assert.ok(issues.every(e=>e.code&&e.prism&&e.message));
   }
 }
 records.push({service,cases:cases.length,changed});
}
// Shape-valid claims which formerly slipped past the validator registry.
for(const [i,name,mutate] of [
 [342,'missing-standard',v=>{v.verifications.pop();v.verifiedCount--}],
 [342,'wrong-validator-version',v=>v.verifications[0].validatorVersion='0.0.0'],
 [342,'wrong-validator-integrity',v=>v.verifications[0].validatorIntegrity='sha256:'+sha('unregistered validator')],
 [342,'unknown-standard',v=>v.verifications[0].standardId='unknown.standard'],
 [342,'missing-failure-count',v=>delete v.verifications[0].failedChecks],
 [342,'kernel-mismatch',v=>v.kernelSha256=sha('different kernel')],
 [364,'stale-count',v=>v.standardCount--],
 [364,'renamed-package',v=>v.standards[0].validatorPackage='other@1.2.3'],
 [364,'swapped-uri',v=>v.standards[0].uri=v.standards[1].uri]
]){
 const args=structuredClone(contracts[i][0]);
 mutate(args[0]);
 assert.deepEqual(baseline(i,args).value.issues,[],name+' archive');
 const {issues}=run(i,args).value;
 assert.ok(issues.length>0,name+' was accepted');
 newContracts.push([name,issues[0].code]);
}
// DSSE framing uses octet counts for both strings.
for(const [type,body] of [['application/vnd.in-toto+json','Prism Δ · 雪'],['type','😀'],['text/plain','é']]){
 const expected='DSSEv1 '+Buffer.byteLength(type)+' '+type+' '+Buffer.byteLength(body)+' '+body;
 assert.equal(run(57,[type,body]).value,expected);
 assert.notEqual(baseline(57,[type,body]).value,expected);
}
const caller=await boot(host,decoded.wasmBytes,decoded.assets);
const model=(await caller({action:'rebuild_workspace',context:{view:'model'}})).structuredContent;
assert.deepEqual(model.runtime,source.runtime);
const graph=await caller({action:'rebuild_workspace',context:{view:'graph'}});
assert.deepEqual(graph.structuredContent.graph.contextSchema.properties.edits.items.properties.service.enum,Object.keys(source.runtime.services));
if(!directOnly)await exerciseGuest({host,decoded,source,caller,graph});
const appConfig=name=>source.runtime.services[name].output;
if(!directOnly)await exerciseFormats({host,decoded,source,caller,graph});
if(!directOnly)await exerciseRenderer({host,decoded,source,caller});
const badEdits=[
 ['UNREVIEWED_COMPILER_LAYOUT','facets.defaults',{}],
 ...['agentContext','exportByName','resourceContracts','prismIndex','runMachine','testMachines','spanLimits','classMask','spanCharacter'].map(k=>['UNREVIEWED_COMPILER_LAYOUT','compiler.'+k,{}]),
 ['UNREVIEWED_COMPILER_LAYOUT','compiler.spanContract',true],
 ['UNREVIEWED_COMPILER_LAYOUT','compiler.spanCatalog',{$data:{abort:{fixed:{onFailure:'ignore'}}}}],
 ['INVALID_CONSTANT_DOCUMENT','field.member',{$data:{test:1}}],
 ["UNREVIEWED_COMPILER_LAYOUT","admission.rule",true],
 ["UNREVIEWED_COMPILER_LAYOUT","edge.resume",{"$send":["exchange",{},{}]}],
 ["UNREVIEWED_COMPILER_LAYOUT","edge.authorize",{"$transition":[{"verified":true},{"$input":"request"}]}],
 ["UNREVIEWED_COMPILER_LAYOUT","edge.discovery",{"value":"public"}],
 ["UNREVIEWED_COMPILER_LAYOUT","resource.resolve",{"value":"public"}],
 ...['review','acknowledge','fault'].map(name=>['UNREVIEWED_COMPILER_LAYOUT','release.'+name,{}]),
 ['UNREVIEWED_DRAFT_LAYOUT','draft.entry',{}],
 ['UNREVIEWED_COMPILER_LAYOUT','oauth.validScope',{}],['UNREVIEWED_COMPILER_LAYOUT','oauth.permits',{}],
 ['UNREVIEWED_COMPILER_LAYOUT','oauth.session',{}],['UNREVIEWED_COMPILER_LAYOUT','oauth.checkClient',{}],['UNREVIEWED_COMPILER_LAYOUT','oauth.authorize',{}],['UNREVIEWED_COMPILER_LAYOUT','oauth.exchange',{}],['UNREVIEWED_COMPILER_LAYOUT','oauth.assessClient',{}],['UNREVIEWED_COMPILER_LAYOUT','syntax.pkceVerifier',{}],['UNREVIEWED_COMPILER_LAYOUT','syntax.oauthPort',{}],
 ['UNREVIEWED_PROFILE_LAYOUT','delegation.verify',{dispatch:{}}],
 ['UNREVIEWED_PROFILE_LAYOUT','account.links',{decision:'accepted',items:[]}],
 ['UNREVIEWED_PROFILE_LAYOUT','account.handle','accepted'],
 ['UNREVIEWED_PROFILE_LAYOUT','syntax.handleCharacters',{accept:['word']}],
 ['UNREVIEWED_GRANT_LAYOUT','capability.verify',{guards:[]}],
 ['UNREVIEWED_GRANT_LAYOUT','capability.covers',true],
 ['UNREVIEWED_GRANT_LAYOUT','capability.allowsUri',true],
 ['UNREVIEWED_DRAFT_LAYOUT','draft.anchor',{kind:'unreviewed'}],
 ['UNREVIEWED_DRAFT_LAYOUT','draft.seal',{sealed:false}],
 ['UNREVIEWED_DRAFT_LAYOUT','draft.write',{dispatch:'unreviewed'}],
 ...['byteSequence','rangeLayout','rangeFields','rangePlan','modelInput','contextPlan','transitionPlan','cacheParts','driverModule','machinePlan','vectorPlan','parameters','inputBinding','recordFields','unsigned','document','assemblyText','unknownField','recordId','recordRequest','recordBatch','recordIndex','recordReply','workspaceCall','workspaceCheck','workspaceReply','scalarTarget','editBatch','coverage','testnetPolicy','documentParts','styleParts','viewParts','elements','effects','interactions','intrinsicCatalog','intrinsicBindings','projectionBindings','spanBindings','spanRule','flowBindings','controller','edgeHost','outputs','reviewSubject','handoff','handoffPolicy','editDecision','history','checkpoint','readerLimits','privateRequest','segment'].map(id=>['UNREVIEWED_COMPILER_LAYOUT','compiler.'+id,{}]),
 ...["readCandidate","candidateProof","proofEffect","artifactVerdict","checkArtifacts"].map(id=>["UNREVIEWED_COMPILER_LAYOUT","release."+id,{}]),
 ['UNREVIEWED_COMPILER_LAYOUT','compiler.serviceLine',[{$input:'text'},'\nunreachable\n']],
 ['UNREVIEWED_COMPILER_LAYOUT','compiler.contentId','static'],
 ...['key.namespaceCommit','key.namespaceCiphertext','key.draftInbox','key.admissionController','key.accountHandle','key.accountKey','key.sealedDraft','syntax.domain','compiler.start','compiler.continue','compiler.finish','response.dispatch','response.bundlePart','response.assembly','response.scope','response.edit','response.cache','response.drafts','response.readDrafts','response.listEntry','response.open','response.ack','response.anchored','response.delta','response.handoff','response.profile','response.accounts','response.agents','response.identity','response.account','response.token','response.bearer','response.google','response.grant','response.json','response.revision','response.owner','response.list','response.candidate','response.links','response.history','response.commit','response.receipt','response.enroll','response.rules','response.catalog','response.context','response.documents','response.plane','response.snapshot','response.artifact','response.runtime','response.surface','response.media','response.preview','response.flow','response.causal','admission.failure','admission.proof','admission.anchor','admission.anchors','ingress.request','ingress.client','ingress.authorize','ingress.exchange','ingress.bearer','ingress.mcp','ingress.graph','namespace.prepare','namespace.resume','namespace.visible','namespace.history','namespace.resolve','draft.open','ledger.resume','ledger.bootstrap','ledger.identity','ledger.index','ledger.entries','ledger.integrate','ledger.replay','ledger.candidate','ledger.prepare','ledger.signature','ledger.receipt','ledger.delivery','ledger.chunkIndex','ledger.chunkEntries','ledger.assemble','ledger.staged','ledger.counter','ledger.artifact','ledger.head','ledger.tags','ledger.closure','ledger.coverage','ledger.admit','ledger.review','ledger.publish','ledger.submit','gateway.request','gateway.welcome','gateway.discovery','gateway.graph','release.script','release.markup','release.artifact','codec.release','release.manifest','release.snapshot','release.bundle','workspace.restore','ledger.snapshot','ledger.advance','ledger.proposal','ledger.workspace','ledger.route','release.evaluate','release.agentProof','release.chunk','release.submit','codec.chunkLength','workspace.read','workspace.visible','workspace.catalog','workspace.agent','workspace.inventory','workspace.fields','workspace.query','workspace.apply','release.prepareDelta','access.effectiveRank','admission.readVerdict','release.prepare','admission.annotate','admission.resume','codec.unpack','stage.document','stage.head','admission.stage','graph.operation','graph.project','admission.payload','admission.match','syntax.asciiLetters','oauth.clientUrl','syntax.clientHost','syntax.numericLabel','syntax.clientUri','protocol.replay','standards.audit','standards.report','graphql.accountWrite','graphql.enrollment','graphql.account','graphql.publish','graphql.commit','graphql.drafts','graphql.resources','graphql.dispatch','graphql.catalog','graphql.flow','graphql.media','graphql.runtime','graphql.release','draft.document','draft.artifact','mcp.draft','mcp.compiler','flow.request','flow.inspect','capability.prepare','mcp.access','mcp.execute','mcp.initialize','mcp.dispatch','edge.response','admission.markup','admission.delta','delta.operation','delta.target','delta.patterns','delta.graph','agent.permit','agent.revisionAccess','syntax.revisionUuid'].map(name=>['UNREVIEWED_COMPILER_LAYOUT',name,{}]),
 ['UNREVIEWED_COMPILER_LAYOUT','syntax.executable',{words:[]}],
 ['UNREVIEWED_COMPILER_LAYOUT','admission.jsonClosure',[]],
 ['UNREVIEWED_COMPILER_LAYOUT','mcp.compatibility','unapproved'],
 ['UNREVIEWED_COMPILER_LAYOUT','emission.stage',{encoded:true,chunks:[]}],
 ['UNREVIEWED_COMPILER_LAYOUT','codec.frameLength',0],
 ['UNREVIEWED_COMPILER_LAYOUT','codec.frameChecksum','unchecked'],
 ['UNREVIEWED_COMPILER_LAYOUT','compiler.temporary',{append:'i32',index:0}],
 ['UNREVIEWED_COMPILER_LAYOUT','compiler.stamp',{field:{$input:'field'},value:'wrong'}],
 ['INVALID_PROJECTION_DEPENDENCY','graphql.releasePage',{$project:['release.nextMinor','1.0.0']}],
 ['INVALID_PROOF_PORT','account.authenticate',{select:'skip'}],
 ['INVALID_PROOF_PORT','account.checkLinks',{dispatch:{}}],
 ['UNDECLARED_OBSERVER','account.statement',{$observe:['foreign','x']}],
 ['INVALID_PROJECTION_DEPENDENCY','statement.signingBytes',{$project:['account.progress','x']}],
 ['INVALID_PARAMETER_RULE','request.parameters',{...appConfig('request.parameters'),maxNameBytes:129}],
 ['INVALID_PARAMETER_RULE','request.parameters',{...appConfig('request.parameters'),overflow:'truncate'}],
 ['UNKNOWN_DIGEST_FORMAT','admission.sourceMarker',{$validDigest:['unknown',{$input:'document'}]}],
 ['INVALID_PROJECTION_DEPENDENCY','emission.matchChunk',{$project:['emission.blobTag',{$input:'digest'}]}],
 ['INVALID_ARCHIVE_LAYOUT','media.archive',{...appConfig('media.archive'),digest:'none'}],
 ['INVALID_ARCHIVE_MEMBER','media.archive',{...appConfig('media.archive'),entries:appConfig('media.archive').entries.map((e,i)=>i===1?{...e,path:'unlisted'}:e)}],
 ['INVALID_MEDIA_FIELD','app.execute',{$implode:[]}],
 ['INVALID_MEDIA_MODULE','media.description',{$mediaScript:['label','route','title',true]}],
 ['INVALID_CANVAS','media.description',{$canvas:['','invalid']}],
 ['INVALID_PROJECTION_DEPENDENCY','media.description',{$project:['media.render',{},'text/html']}],
 ['INVALID_PNG_LAYOUT','media.raster',{...appConfig('media.raster'),height:64}],
 ['INVALID_MEDIA_EXPRESSION','media.notes',{...appConfig('media.notes'),degree:'column'}],
 ['INVALID_MEDIA_OPERATOR','media.wave',{...appConfig('media.wave'),sample:['indirect',0,1]}],
 ['INVALID_MEDIA_ARITY','media.wave',{...appConfig('media.wave'),sample:['multiply',0]}],
 ['INVALID_WAVE_LAYOUT','media.wave',{...appConfig('media.wave'),samples:469}],
 ['INVALID_MIDI_LAYOUT','media.notes',{...appConfig('media.notes'),velocity:128}],
 ['INVALID_MARKUP_RULE','text.escapeMarkup',{...appConfig('text.escapeMarkup'),entities:{...appConfig('text.escapeMarkup').entities,'<':'<'}}],
 ['INVALID_MEDIA_DIGEST','media.seed',{...appConfig('media.seed'),bytes:33}],
 ['INVALID_APP_ALGEBRA','program.reduce',{...appConfig('program.reduce'),maxDepth:25}],
 ['INVALID_APP_OPERATOR','program.reduce',{...appConfig('program.reduce'),operators:{add:'i32.add'}}],
 ['INVALID_APP_PROGRAM','program.normalize',{...appConfig('program.normalize'),stackLimit:33}],
 ['INVALID_APP_EXPORT','app.module',{...appConfig('app.module'),evaluation:'uml_step'}],
 ['INVALID_APP_LAYOUT','app.module',{...appConfig('app.module'),pages:2}],
 ['INVALID_PROJECTION_DEPENDENCY','app.compile',{$project:['program.reduce',{},0,0,0]}],
 ['INVALID_TREE_RULE','syntax.imperative',{...source.runtime.services['syntax.imperative'].output,arrays:'some'}],
 ['UNDECLARED_RUNTIME_CONTEXT','request.route',{$context:'incomingVariables'}],
 ['UNDECLARED_OBSERVER','admission.relay',{$observe:['unknown']}],
 ['INVALID_PROJECTION_DEPENDENCY','graphql.relay',{$project:['request.route',{}]}],
 ['INVALID_LIST_MERGE','account.agents',{}],
 ['INVALID_LEDGER_FRAME','account.latest',{...source.runtime.services['account.latest'].output,ties:'first'}],
 ['UNDECLARED_RUNTIME_CONTEXT','account.progress',{$context:'incoming'}],
 ['UNDECLARED_OBSERVER','identity.anonymous',{$observe:['notRegistered']}],
 ['INVALID_PROJECTION_DEPENDENCY','account.profile',{$project:['identity.publisher']}],
 ['INVALID_RELATION','account.progress',{$count:{from:[],as:'row'}}],
 ['UNDECLARED_OBSERVER','release.closure',{$observe:['notDeclared',{}]}],
 ['UNDECLARED_RUNTIME_CONTEXT','ledger.statement',{$context:'releaseState'}],
 ['INVALID_RELATION','ledger.observations',{$indexBy:{from:[],as:'k',where:true,select:true}}],
 ['INVALID_RELATION','ledger.observations',{$flatMap:{from:[],as:'k',where:true}}],
 ['INVALID_WRITE_SET','release.supersede',{...source.runtime.services['release.supersede'].output,set:{status:'signed',role:'maintainer'}}],
 ['INVALID_EXTENSION_PORT','namespace.defaults',{$input:'document'}],
 ['INVALID_WRITE_SET','namespace.defaults',{$let:[['x',1],{$when:[true,{role:'maintainer'}]}]}],
 ['INVALID_DIGEST_PORT','http.json',{$sha256Bytes:'message'}],
 ['INVALID_DISPATCH_PORT','account.publish',{dispatch:1}],
 ['UNDECLARED_RUNTIME_CONTEXT','identity.enrolled',{$context:'publisherEmail'}],
 ['UNDECLARED_OBSERVER','identity.lookup',{$observe:['getUser','other']}],
 ['INVALID_RELATION','release.supersede',{...source.runtime.services['release.supersede'].output,select:{$latest:{from:[],as:'other'}}}],
 ['INVALID_VERSION_TOKEN','http.json',{$parseJson:'123'}],
 ['INVALID_TOKEN_MATCH','syntax.claim',{$tokens:{mode:'leading',input:'a',members:'b',fold:true,contains:'ignore'}}],
 ['INVALID_TOKEN_MATCH','syntax.rejectStatement',{$tokens:{mode:'word',input:'a',members:'b',fold:'no',contains:''}}],
 ['INVALID_TOKEN_MATCH','graphql.requiresContext',{$tokens:{mode:'other',input:'a',members:'b',fold:true,contains:''}}],
 ['UNDECLARED_RUNTIME_CONTEXT','http.json',{$context:'operationCode'}],
 ['INVALID_STATEMENT_ENCODING','http.json',{$encode64:'unrelated'}],
 ['INVALID_PROJECTION_DEPENDENCY','statement.envelope',{$project:['statement.envelope',1,2,3,4,5,6]}],
 ['UNSUPPORTED_PORT_TYPE','statement.prepare',{$input:'frame'}],
 ['INVALID_TREE_RULE','syntax.hasRegex',{...source.runtime.services['syntax.hasRegex'].output,arrays:'map'}],
 ['INVALID_TREE_RULE','graphql.select',{...source.runtime.services['graphql.select'].output,keys:'node'}],
 ['INVALID_TREE_RULE','graphql.select',{...source.runtime.services['graphql.select'].output,descend:'node'}],
 ['INVALID_PROJECTION_DEPENDENCY','syntax.hasRegex',{...source.runtime.services['syntax.hasRegex'].output,matchValue:{$project:['syntax.hasRegex',{$input:'node'}]}}],
 ['UNKNOWN_PROJECTION_TERM','artifact.kind',{$termOffset:'unregistered-term'}],
 ['UNDECLARED_RUNTIME_CONTEXT','collection.position',{$graphField:1}],
 ['INVALID_CACHE_ACTION','cache.invalidateRead',{when:true,replace:{op:'cache_put'}}],
 ['INVALID_CACHE_ACTION','cache.invalidateRead',{when:true,replace:{op:'cache_del',key:'unrelated'}}],
 ['INVALID_RELEASE_EFFECT','release.attest',{$let:[['x',1],{resume:4,effect:{$project:['text.sha256','wrong']}}]}],
 ['INVALID_GROUP_SIZE','ledger.retrieveEntries',{$groups:[{$input:'ids'},0]}],
 ['INVALID_GROUP_SIZE','ledger.retrieveEntries',{$groups:[{$input:'ids'},1025]}],
 ['INVALID_MERGE_INPUTS','workspace.upsert',{into:'change',match:'key',update:'rows'}],
 ['INVALID_MERGE_INPUTS','workspace.upsert',{into:'rows',match:'key',update:'change',extra:1}],
 ['INVALID_INTEGER_DIVISOR','flow.advance',{$quotient:[1,0]}],
 ['BAD_PROJECTION_CHOICE','flow.advance',{$branch:[true,'a']}],
 ['INVALID_PROJECTION_DEPENDENCY','flow.create',{$project:['flow.checkpoint',{},'createFlowRun']}],
 ['INVALID_PROJECTION_DEPENDENCY','flow.advance',{$refresh:['collection.includes',[],'a']}],
 ['INVALID_RELATION','flow.advance',{$map:{from:[],as:'x',where:true}}],
 ['INVALID_RELATION','flow.advance',{$closure:{from:[],as:'x',where:true,initial:['seed'],select:'a'}}],
 ['INVALID_REFRESH_FIELDS','flow.checkpoint',{checkpointKappa:'partial'}],
 ['INVALID_REFRESH_FIELDS','flow.checkpoint',{checkpointKappa:'partial',other:true}],
 ['EXPECTED_SLICE_INTEGER','pattern.shortName',{$slice:[{$input:'pattern'},'0',3]}],
 ['EXPECTED_SLICE_INTEGER','access.covers',{$slice:[{$input:'scope'},0,2147483648]}],
 ['UNDECLARED_OBSERVER','http.json',{$observe:['admission',{}]}],
 ['OBSERVER_ARITY','testnet.issues',{$observe:['admission',{}]}],
 ['INVALID_TESTNET_INVENTORY','testnet.inventory',{$cases:[]}],
 ['INVALID_TESTNET_CASE','testnet.inventory',{$cases:[{id:'D-1',label:'Arbitrary claim',expect:true}]}],
 ['INVALID_BINDINGS','http.json',{$let:[{}]}],
 ['DUPLICATE_ROW_BINDING','testnet.issues',{$let:[['request','duplicate'],{}]}],
 ['DUPLICATE_ROW_BINDING','collection.includes',{$some:{from:[],as:'expected',where:true}}],
 ['INVALID_RELATION','admission.rank',{$find:{from:[],as:'row',where:true}}],
 ['INVALID_AUDIT_RULES','policy.emission',[]],
 ['INVALID_AUDIT_DIAGNOSTIC','policy.flow',[{require:false,failure:{code:'FAIL'}}]],
 ['INVALID_SCHEMA_DESCENT','mcp.schemaContract',[{each:{from:[{$input:'node'}],as:'element',rules:[{descend:'element'}]}}]],
 ['UNKNOWN_AUDIT_RULE','facets.concerns',[{schema:{$input:'document'}}]],
 ['UNKNOWN_DIGEST_FORMAT','model.resolvedKappa',{$validDigest:['bogus','value']}],
 ['UNKNOWN_RUNTIME_OPERATOR','http.json',{$script:'unsafe'}],
 ['UNBOUND_RUNTIME_INPUT','http.json',{$input:'secret'}],
 ['UNDECLARED_RUNTIME_CONTEXT','http.json',{$context:'session'}],
 ['INVALID_PROJECTION_DEPENDENCY','rpc.result',{$project:['rpc.result',{}]}],
 ['UNKNOWN_RUNTIME_SERVICE','unknown',{}],
 ['BAD_PROJECTION_ARITY','text.compose',{$join:[]}],
 ['AMBIGUOUS_RUNTIME_EXPRESSION','text.compose',{$join:['a','b'],ignore:true}],
 ['INVALID_FIELD_ASSIGNMENT','field.token',[]]
];
const checkedEdits=[];
if(directOnly)for(const name of requested)assert.ok(badEdits.some(row=>row[1]===name),'No edit refusal fixture for '+name);
for(const [code,service,value] of badEdits){
 if(directOnly&&!requested.has(service))continue;
 checkedEdits.push(service);
 const invalid=await caller({action:'rebuild_workspace',context:{view:'edit',expectedSource:graph.structuredContent.sourceBlake3,edits:[{op:'setProjection',service,value}]}});
 assert.equal(invalid.isError,true,code);
 assert.equal(invalid.structuredContent.code,code);
}
if(directOnly){
 assert.deepEqual([...new Set(checkedEdits)].sort(),[...requested].sort());
 const diagnostic={scope:'Development only',records,checked:checkedEdits,rejectedEdits:checkedEdits.length,bundleSha256:sha(raw)};
 fs.mkdirSync('build/diagnostics',{recursive:true});
 fs.writeFileSync('build/diagnostics/direct.json',JSON.stringify(diagnostic));
 console.log('Direct development checks passed for',records.length,'projections. Invalid edits rejected',checkedEdits.length);
}else{
assert.equal(checkedEdits.length,badEdits.length);
const service='facets.concerns';
const value=structuredClone(source.runtime.services[service].output);
const failure={code:'REVIEW_TWO_CONCERNS',prism:'concerns',message:'At least two concerns are required.'};
value.push({require:{$atLeast:[{$length:{$input:'document'}},2]},failure});
const fork=await caller({action:'rebuild_workspace',context:{view:'bundle',expectedSource:graph.structuredContent.sourceBlake3,edits:[{op:'setProjection',service,value}]}});
assert.ok(!fork.isError,fork.structuredContent.code);
const {bundle:edited,sourceBlake3}=fork.structuredContent;
assert.notEqual(sourceBlake3,graph.structuredContent.sourceBlake3);
const revised=instantiate(Buffer.from(edited.wasmBase64,'base64'));
const single=[[{id:'one'}],[]],pair=[[{id:'one'},{id:'two'}],[]];
const observations=[run(314,single),revised(314,single),revised(314,pair)].map(r=>r.value.issues);
assert.deepEqual(observations,[[],[failure],[]]);
await exerciseClosure();
await exerciseOAuth();
await exerciseCompiler(bundle);
const rewrite={service,sourceBlake3,observations};
const results={termChecks,newContracts,rewrite,byteChecks,unicodeFrames:3,rejectedEdits:badEdits.length,bundleSha256:sha(raw),baseline:sha(old),scope:'Isolated projection calls against the archived ABI and authoritative protocol model',records};
fs.writeFileSync('build/services-report.json',JSON.stringify(results,null,2));
console.log('Exercised',records.length,'runtime projections and',records.reduce((n,r)=>n+r.cases,0),'cases. Changed defaults',records.filter(r=>r.changed.length).map(r=>r.service));
}
