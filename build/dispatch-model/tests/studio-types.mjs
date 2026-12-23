// Typed Studio operations on the rebuilt controller. The installer applies the
// model and source sections to the contributor seed; every check below reads
// the generated bundle. Local fixture: disposable Ed25519 key, simulated ledger.
//   node --expose-gc --max-old-space-size=1900 tests/studio-types.mjs [--bundle file] [--save file] [--controller file]
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {mixedBatch,reviewEdit,reviewStage,reviewStatement,semanticDiff,typeMap} from '../verifier/studio-types.mjs';
import {installStudioTypes,typeFailure} from '../bootstrap/studio-types.mjs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';

const option=name=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1]};
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const here=path=>new URL(path,import.meta.url);
const raw=fs.readFileSync(here('../build/handoff-files-seed.json'));
assert.equal(sha(raw),'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
let seed=JSON.parse(raw);
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
const reused=option('--bundle');
const bundle=reused?JSON.parse(fs.readFileSync(reused)):await installStudioTypes(seed,host);
// The rebuilt bundle is kept for the staging and browser checks.
if(!reused)fs.writeFileSync(option('--save')??here('../build/studio-types-bundle.json'),JSON.stringify(bundle));
const seedManager=seed.assets['/manager-app.js'].bodyText;
seed=null;globalThis.gc?.();
// --controller swaps in an altered controller text; used only by the mutation check.
const altered=option('--controller');
const manager=altered?fs.readFileSync(altered,'utf8'):bundle.assets['/manager-app.js'].bodyText;
assert.notEqual(manager,seedManager);
const report={environment:'local fixture, disposable Ed25519 key, simulated ledger',node:process.version,
  seedSha256:sha(raw),bundleSha256:sha(JSON.stringify(bundle)),controllerSha256:sha(manager),kernelSha256:bundle.manifest.sha256};
let checks=0;

// ---- The generated page carries the model.
const page=bundle.assets['/index.html'].bodyText;
const model=JSON.parse(fs.readFileSync(here('../models/studio-types.json')));
const embedded=page.match(/<script[^>]*id="uor-model"[^>]*>([\s\S]*?)<\/script>/);
assert.ok(embedded,'uor-model');
const config=JSON.parse(embedded[1]);
assert.deepEqual(config.studio,model);
checks++;

// ---- Sections of the generated controller, run against a stand-in text box.
function cut(text,from,to){
 const start=text.indexOf(from),end=text.indexOf(to,start);
 assert.ok(start>=0&&end>start&&text.indexOf(from,start+1)<0,from);
 return text.slice(start,end);
}
const sameRecord=(a,b)=>canonical(a)===canonical(b);
const own=(o,k)=>Object.hasOwn(o,k);
const output={textContent:''};
const updateStudioValue=new Function('el','txt','sameRecord','config',
 cut(manager,'function updateStudioValue(row,raw){','async function runPrivateRow(')+'\nreturn updateStudioValue;')(
 id=>id==='studio-output'?output:null,(id,text)=>{assert.equal(id,'studio-output');output.textContent=text},sameRecord,config);
const head='for(const[k,val,inPl,origVal,fieldPath]of rows){';
const fieldRows=new Function('config','opObj','pl','state',cut(manager,'const studio=config.studio.fields',head)+'\nreturn {rows,parseTypedValue};');
const last='return [...batch,next];';
const chooseTemplate=new Function('sub','v','own','OP_TEMPLATES','state','el','sameRecord','config',cut(manager,'const op=sub(v.template);',last)+last);

// The vocabulary rows the form reads. The generated manifest carries the
// declared field types of the model on the same entry.
const published=JSON.parse(bundle.assets['/mcp-manifest.json'].bodyText).graphqlSchema.operationVocabulary;
assert.deepEqual(published.filter(row=>row?.fieldTypes).map(row=>[row.op,row.fieldTypes]),Object.entries(model.types));
checks++;
const vocabulary=[{op:'upsert_concern',required:['prism','payload'],fieldTypes:model.types.upsert_concern},{op:'upsert_adr',required:['id','pattern','ste100Statement','lexleanClaim']},
 {op:'upsert_resource',required:['uri','kind','spec']},{op:'archive_resource',required:['uri']}];
const schema={lastSchema:{operationVocabulary:vocabulary}};
// One render of the form for the operation at `index`: every field shares one snapshot.
function render(input,index){
 const operation=JSON.parse(input.value)[index];
 const payload=operation.payload&&typeof operation.payload==='object'?operation.payload:{};
 const {rows,parseTypedValue:parse}=fieldRows(config,operation,payload,schema);
 assert.equal(new Set(rows.map(r=>r[0])).size,rows.length,'unique labels');
 return Object.fromEntries(rows.map(([label,text,inPayload,original,path])=>
   [label,{document:input,operation,index,payload:inPayload,field:label,path,original,parse,text}]));
}
const box=batch=>({value:JSON.stringify(batch,null,2)});
const original=mixedBatch();
const sep=model.fields.separator;

// Every top-level field and every nested leaf has its own field.
assert.deepEqual(Object.keys(render(box(original),1)),['prism','id','pattern','summary','sampled','count','ratio','tags'+sep+'0','tags'+sep+'1','parent',
 'limits'+sep+'retries','limits'+sep+'enabled','limits'+sep+'window'+sep+'seconds','limits'+sep+'window'+sep+'label',
 'limits'+sep+'steps'+sep+'0','limits'+sep+'steps'+sep+'1','limits'+sep+'steps'+sep+'2']);
assert.deepEqual(Object.keys(render(box(original),2)),['prism','id','severity','status','standard']);
const resource=[{op:'upsert_resource',uri:'uor://prism/prisms/user',spec:{standard:'x',limits:{}},id:'top',payload:{id:'inner'}}];
const resourceFields=render(box(resource),0);
assert.deepEqual(Object.keys(resourceFields),['uri','spec'+sep+'standard','spec'+sep+'limits','id','payload'+sep+'id','kind']);
assert.deepEqual([resourceFields.kind.path,resourceFields.kind.original,resourceFields['spec'+sep+'limits'].text],[['kind'],'','{}']);
checks+=4;

// 1. Load the mixed batch and change one nested value in the middle operation.
const input=box(original);
const fields=render(input,1);
const seconds='limits'+sep+'window'+sep+'seconds';
assert.deepEqual(fields[seconds].path,['payload','limits','window','seconds']);
updateStudioValue(fields[seconds],'45');
const result=JSON.parse(input.value);
const change=reviewEdit(original,result,[1,'payload','limits','window','seconds'],45);
assert.deepEqual(change,{path:[1,'payload','limits','window','seconds'],before:30,after:45});
checks++;
Object.assign(report,{original,result,diff:[change],types:typeMap(result[1])});

// A second field of the same render still writes after the first edit.
{
 const twice=box(result),rows=render(twice,1);
 updateStudioValue(rows.count,'4');updateStudioValue(rows.ratio,'0.25');
 assert.deepEqual(semanticDiff(result,JSON.parse(twice.value)),
   [{path:[1,'payload','count'],before:3,after:4},{path:[1,'payload','ratio'],before:0.5,after:0.25}]);
 checks++;
}
// Each type keeps its type through an edit, at any depth and at the top level.
for(const [field,text,value] of [['sampled','false',false],['ratio','0.75',0.75],['count','-7',-7],['summary','5','5'],
  ['prism','other','other'],['parent','',null],['parent','null',null],['tags'+sep+'1','gamma','gamma'],
  ['limits'+sep+'enabled','true',true],['limits'+sep+'steps'+sep+'2','9',9],['limits'+sep+'window'+sep+'label','long','long']]){
 const fresh=box(original);
 updateStudioValue(render(fresh,1)[field],text);
 const after=JSON.parse(fresh.value);
 if(value===null)reviewStage(original,after,'null kept');
 else{
   const [row]=semanticDiff(original,after);
   assert.deepEqual(row.after,value);
   reviewEdit(original,after,row.path,value);
 }
 checks++;
}
// A missing required field and an empty record can be filled; nothing else moves.
{
 const fresh=box(resource),rows=render(fresh,0);
 updateStudioValue(rows.kind,'PrismUserContract');
 updateStudioValue(rows['spec'+sep+'limits'],'{"depth":2}');
 assert.deepEqual(semanticDiff(resource,JSON.parse(fresh.value)),
   [{path:[0,'spec','limits','depth'],after:2},{path:[0,'kind'],after:'PrismUserContract'}]);
 checks++;
}
// Choosing an operation type keeps the batch.
const templates={upsert_concern:{op:'upsert_concern',prism:'console-ui',payload:{id:'schema-driven-check'}}};
function choose(text,op){
 const state={...schema};
 const batch=chooseTemplate(x=>x,{template:op},own,templates,state,id=>id==='studio-payload-input'?{value:text}:null,sameRecord,config);
 return [batch,state._studioIdx];
}
assert.deepEqual(choose('','archive_resource'),[[{op:'archive_resource',uri:''}],0]);
assert.deepEqual(choose(JSON.stringify([templates.upsert_concern]),'archive_resource'),[[{op:'archive_resource',uri:''}],0]);
assert.deepEqual(choose(JSON.stringify([{op:'archive_resource',uri:''}]),'upsert_concern'),[[templates.upsert_concern],0]);
assert.deepEqual(choose(JSON.stringify(original),'archive_resource'),[[...original,{op:'archive_resource',uri:''}],3]);
const touched=[{...templates.upsert_concern,prism:'edited'}];
assert.deepEqual(choose(JSON.stringify(touched),'upsert_concern'),[[...touched,templates.upsert_concern],1]);
assert.notEqual(choose('[]','upsert_concern')[0][0],templates.upsert_concern);
assert.throws(()=>choose('[{"op":','archive_resource'),/Correct the operation list/);
assert.throws(()=>choose('{}','archive_resource'),/Correct the operation list/);
assert.throws(()=>choose(JSON.stringify(original),'unlisted'),/Unknown graph operation/);
checks+=9;

// 3a. Local refusals leave the text box exactly as it was.
const local=[];
function refuse(field,text,message,prepare,batch=original,index=1){
 const fresh=box(batch),rows=render(fresh,index);
 prepare?.(fresh);
 const before=fresh.value;
 assert.ok(rows[field],field);
 let reason;
 assert.throws(()=>updateStudioValue(rows[field],text),error=>{reason=error.message;return message===SyntaxError?error instanceof SyntaxError:message.test(reason)},field+' '+text);
 assert.equal(fresh.value,before);
 local.push({field,entered:text,refused:reason});
 checks++;
}
// JSON.parse accepts overflowing exponents. Object or array edits must
// reject them before JSON.stringify could silently store a null.
for(const [initial,invalid,valid] of [
 [{},'{"count":1e999}','{"count":1e3}'],
 [[], '[{"deep":[-1e999]}]', '[{"deep":[-1.25]}]']
]){
 const batch=structuredClone(original);
 batch[1].payload.extra=initial;
 refuse('extra',invalid,/Finite numeric value required/,null,batch);
 const fresh=box(batch),rows=render(fresh,1);
 updateStudioValue(rows.extra,valid);
 batch[1].payload.extra=JSON.parse(valid);
 assert.deepEqual(JSON.parse(fresh.value),batch);
 checks++;
}
for(const text of ['yes','1','TRUE',''])refuse('sampled',text,/Boolean value required/);
refuse('limits'+sep+'enabled','0',/Boolean value required/);
for(const text of ['','abc','0x10',' 3','3 ','1e999','01','.5','Infinity'])refuse('count',text,/Finite numeric value required/);
refuse(seconds,'thirty',/Finite numeric value required/);
refuse('limits'+sep+'steps'+sep+'1','"2"',/Finite numeric value required/);
refuse('count','9007199254740993',/fits without rounding/);
for(const text of ['x','0','false','{}'])refuse('parent',text,/This field is null/);
for(const text of ['[]','7','"x"','null'])refuse('spec'+sep+'limits',text,/Keep the type/,null,resource,0);
refuse('spec'+sep+'limits','{"depth":',SyntaxError,null,resource,0);

// The form writes on every keystroke. A refused entry keeps the last accepted
// entry, names it in the refusal, and a later valid entry still writes.
const kept=[];
for(const [field,typed,refusedText,next] of [['count',['9','900719925474099'],'9007199254740993','4'],['sampled',['false'],'falsey','true'],
  [seconds,['4','45'],'45x','46'],[seconds,['45'],'','46']]){
 const fresh=box(original),rows=render(fresh,1),path=rows[field].path;
 for(const text of typed)updateStudioValue(rows[field],text);
 const accepted=JSON.parse(fresh.value),value=path.reduce((node,key)=>node[key],accepted[1]);
 assert.deepEqual(semanticDiff(original,accepted).map(row=>row.path),[[1,...path]]);
 let reason;
 assert.throws(()=>updateStudioValue(rows[field],refusedText),error=>{reason=error.message;return true});
 // Nothing moved: the list still holds the last accepted entry, not the drawn value.
 assert.equal(fresh.value,JSON.stringify(accepted,null,2));
 assert.notDeepEqual(value,path.reduce((node,key)=>node[key],original[1]));
 assert.ok(reason.endsWith(' The list keeps '+JSON.stringify(value)+'.'),reason);
 // A second refusal changes nothing either, and the next valid entry writes over the kept one.
 assert.throws(()=>updateStudioValue(rows[field],refusedText));
 assert.equal(fresh.value,JSON.stringify(accepted,null,2));
 updateStudioValue(rows[field],next);
 const [row]=semanticDiff(accepted,JSON.parse(fresh.value));
 assert.deepEqual([row.path,row.before,JSON.stringify(row.after)],[[1,...path],value,next]);
 kept.push({field,typed,refused:refusedText,reason,listHolds:value});
 checks++;
}
report.lastAccepted=kept;
// A whole number that cannot round-trip anywhere in the batch stops every edit.
const large=box(original);
large.value=large.value.replace('"First operation"','"First operation",\n      "serial": 9007199254740993');
assert.ok(large.value.includes('9007199254740993'));
const untouched=large.value;
assert.throws(()=>updateStudioValue(render(large,1).count,'4'),/too large to edit/);
assert.equal(large.value,untouched);
checks++;

// A field rendered before a raw edit must not write into the changed list.
const rewrite=edit=>fresh=>{const list=JSON.parse(fresh.value);fresh.value=JSON.stringify(edit(list)??list,null,2)};
refuse('count','4',/Operation changed/,rewrite(list=>{list[1].payload.summary='Edited as raw text'}));
refuse('count','4',/Operation changed/,rewrite(list=>{[list[1],list[0]]=[list[0],list[1]]}));
refuse(seconds,'45',/Operation changed/,rewrite(list=>{list[1].payload.limits.window=null}));
refuse('count','4',/Refresh the operation list/,rewrite(list=>[list[0]]));
refuse('count','4',/Refresh the operation list/,fresh=>{fresh.value='{}'});
for(const path of [['__proto__'],['payload','constructor','x'],[]]){
 const fresh=box(original),row={...render(fresh,1).count,path},before=fresh.value;
 assert.throws(()=>updateStudioValue(row,'4'),/Refresh the operation list/);
 assert.equal(fresh.value,before);checks++;
}
assert.deepEqual(Object.keys(render(box([JSON.parse('{"op":"archive_resource","uri":"u","constructor":{"x":1},"payload":{"__proto__":{"y":2}}}')]),0)),['uri']);
checks++;
report.localRefusals=local;

// ---- 2 and 3b. The edited batch through the generated kernel: preview,
// private save, reload, signing preparation and signed submission.
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const signer=crypto.generateKeyPairSync('ed25519').privateKey;
const publicKeyRaw=crypto.createPublicKey(signer).export({format:'jwk'}).x,subject='uor://studio-types-reviewer';
// The page's own signer: a browser-style key the controller holds.
const pageKeys=await crypto.webcrypto.subtle.generateKey('Ed25519',false,['sign','verify']);
const pageKey=(await crypto.webcrypto.subtle.exportKey('jwk',pageKeys.publicKey)).x,pageSubject='uor://studio-types-editor';
const kernel={...decoded,compiled:await host.compileKernel(decoded.wasmBytes),
  publisherDirectory:fixtureDirectory({subject,publicKey:{raw:publicKeyRaw},role:'maintainer'},{subject:pageSubject,publicKey:{raw:pageKey},role:'maintainer'})};
const claims=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer uor1.'+claims+'.'+crypto.sign(null,Buffer.from('uor1.'+claims),signer).toString('base64url');
const draftKey=crypto.createHash('sha256').update(crypto.sign(null,Buffer.from('uor.draft-box-key.v1:'+subject),signer)).digest('base64url');
let id=0;
async function mcp(name,args,headers={}){
 const request=new Request('https://prism.uor.foundation/mcp',{method:'POST',headers:{'content-type':'application/json',...headers},
   body:JSON.stringify({jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}})});
 const reply=await (await host.runKernelRequest(kernel,null,request,new URL(request.url))).json();
 return {isError:reply.result?.isError===true||Boolean(reply.error),content:reply.result?.structuredContent??reply.error,text:JSON.stringify(reply).slice(0,600)};
}
const gql=(query,variables={},headers={})=>mcp('execute_graphql',{query,variables},headers);
const signedIn={authorization,'x-uor-draft-key':draftKey};
async function evaluate(operations){
 const reply=await gql('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',{ops:operations});
 return reply.content?.data?.evaluateGraphDelta??{admissible:false,contradictions:[{code:reply.text.slice(0,160)}]};
}
const prepare=(operations,revision,summary)=>gql('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
  {r:revision,s:summary,o:operations},{authorization});
const submit=(payloadBase64,payloadType,paeBase64)=>gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:{payloadType,payloadBase64,
  signatureBase64:crypto.sign(null,Buffer.from(paeBase64,'base64'),signer).toString('base64'),publicKeyRaw}},{authorization});
const stages=[];

// Preview.
const preview=await evaluate(result);
assert.equal(preview.admissible,true,JSON.stringify(preview.contradictions));
stages.push(reviewStage(result,structuredClone(result),'preview input'));
checks++;

// Private save, then reload from the ledger with the draft key.
const revision=(await gql('{ workspace { version revision } }')).content.data.workspace.revision;
const posts=capturedPosts.length,draftId='studio-types-mixed';
const saved=await mcp('prism_workspace_draft',{action:'put',kind:'graph-delta',visibility:'private',draftId,expectedRevision:revision,
  summary:'Typed Studio batch',operations:result},signedIn);
assert.ok(!saved.isError&&saved.content.stored&&saved.content.sealed&&saved.content.durable,saved.text);
const listed=await gql('query($dk:String){workspaceDrafts(draftKey:$dk)}',{dk:draftKey},signedIn);
const draft=listed.content.data.workspaceDrafts.drafts.find(d=>d.draftId===draftId);
assert.ok(draft,listed.text);
stages.push(reviewStage(result,draft.operations,'reloaded private draft'));
const afterSave=capturedPosts.length;
assert.ok(afterSave>posts,'the private draft reached the ledger');
const withoutKey=await gql('query($dk:String){workspaceDrafts(draftKey:$dk)}',{dk:null},{authorization});
assert.ok(!(withoutKey.content?.data?.workspaceDrafts?.drafts??[]).some(d=>d.draftId===draftId&&d.operations),'private draft readable without its key');
checks+=3;

// Signing preparation on the reloaded batch, with the kernel's Testnet witness.
const reloaded=draft.operations;
async function witnessed(operations){
 const t=(await mcp('prism_verify_testnet',{operations})).content;
 return [...operations,{op:'record_otel_signal',prism:'otel',payload:{prism:'testnet',severity:'INFO',allPassed:t.allPassed,userAdmissible:t.userAdmissible,
   userContradictions:t.userContradictions,orphans:t.orphans,plantedDefectsCaught:t.plantedDefectsCaught,plantedDefectsTotal:t.plantedDefectsTotal,
   ruleTableRankCount:t.ruleTableRankCount,closureGates:t.closureGates,operationsKappa:t.operationsKappa,batteryRevision:t.batteryRevision,
   ruleTableKappa:t.ruleTableKappa,specVersion:t.specVersion,admissionKernelVersion:t.admissionKernelVersion}}];
}
const first=await prepare(await witnessed(reloaded),revision,'Typed Studio batch');
const statementOf=reply=>JSON.parse(Buffer.from(reply.content.data.prepareGraphDeltaStatement.payloadBase64,'base64'));
assert.ok(first.content.data?.prepareGraphDeltaStatement?.paeBase64,first.text);
const prepared=first.content.data.prepareGraphDeltaStatement;
const signal=reviewStatement(result,statementOf(first).predicate);
stages.push('prepared statement');
assert.equal(signal.payload.allPassed,true);
checks+=2;

// 3c. A later edit makes the earlier preparation unusable for the new batch.
const later=structuredClone(result);later[1].payload.limits.window.seconds=60;
reviewEdit(result,later,[1,'payload','limits','window','seconds'],60);
assert.throws(()=>reviewStatement(later,statementOf(first).predicate),'earlier statement accepted for the edited batch');
const second=await prepare(await witnessed(later),revision,'Typed Studio batch');
const repeated=second.content.data.prepareGraphDeltaStatement;
assert.ok(repeated?.paeBase64,second.text);
assert.notEqual(repeated.paeBase64,prepared.paeBase64);
reviewStatement(later,statementOf(second).predicate);
// The earlier signature does not cover the new statement.
const crossed=await gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:{payloadType:repeated.payloadType,payloadBase64:repeated.payloadBase64,
  signatureBase64:crypto.sign(null,Buffer.from(prepared.paeBase64,'base64'),signer).toString('base64'),publicKeyRaw}},{authorization});
assert.equal(crossed.isError,true,crossed.text);
assert.equal(capturedPosts.length,afterSave,'only the private draft was written');
checks+=4;
report.invalidation={editedPath:[1,'payload','limits','window','seconds'],earlierStatementMatchesEditedBatch:false,
  statementsDiffer:true,earlierSignatureOnNewStatement:crossed.text.slice(0,200)};

// 3b. The server refuses invalid operations at preview, preparation and submission.
const server=[];
const invalid={
  'unknown operation':b=>{b[1].op='upsert_unlisted'},
  'missing required payload':b=>{delete b[1].payload},
  'empty payload':b=>{b[1].payload={}},
  'missing required prism':b=>{delete b[1].prism},
  'text where a record is required':b=>{b[1].payload='typed-middle'},
  'operation is not a record':b=>{b[1]='upsert_concern'},
  'decision record with an invalid claim':b=>{b[1]={op:'upsert_adr',payload:{id:'adr-typed',pattern:'pat.schema-generated-forms',
    ste100Statement:'Keep every typed value.',lexleanClaim:'theorem typed_values_kept : True'}}},
};
for(const [name,edit] of Object.entries(invalid)){
 const bad=structuredClone(result);edit(bad);
 const verdict=await evaluate(bad);
 assert.equal(verdict.admissible,false,name);
 const attempt=await prepare(bad,revision,'Invalid typed batch');
 const refused=attempt.isError||attempt.content?.admissible===false||!attempt.content?.data?.prepareGraphDeltaStatement?.paeBase64;
 assert.ok(refused,name+' prepared '+attempt.text);
 server.push({case:name,preview:verdict.contradictions.map(c=>c.code),prepared:false});
 checks++;
}
// A correctly signed statement that carries an invalid batch is refused too.
{
 const forged=statementOf(first);forged.predicate.operations[1]={op:'upsert_unlisted'};
 const payload=Buffer.from(JSON.stringify(forged)),type=prepared.payloadType;
 const pae=Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(type)+' '+type+' '+payload.length+' '),payload]);
 const reply=await submit(payload.toString('base64'),type,pae.toString('base64'));
 assert.equal(reply.isError,true,reply.text);
 server.push({case:'signed statement with an unknown operation',submitted:false,reply:reply.text.slice(0,200)});
 checks++;
}
assert.equal(capturedPosts.length,afterSave,'a refusal wrote to the ledger');
// The server enforces the declared field types: the same two fields the editor
// guards are refused as any other type, at preview and before preparation.
const typeCases={
  'count sent as text':b=>{b[1].payload.count='3'},
  'sampled sent as text':b=>{b[1].payload.sampled='true'},
  'count and sampled sent as text':b=>{b[1].payload.count='3';b[1].payload.sampled='true'},
  'count sent as a boolean':b=>{b[1].payload.count=true},
  'sampled sent as a number':b=>{b[1].payload.sampled=1},
  'count sent as a list':b=>{b[1].payload.count=[3]},
  'count sent as text at the top level':b=>{b[1].count='3'},
  'sampled sent as text at the top level':b=>{b[1].sampled='false'},
};
const typeRefusals=[];
for(const [name,edit] of Object.entries(typeCases)){
 const bad=structuredClone(result);edit(bad);
 const verdict=await evaluate(bad);
 assert.equal(verdict.admissible,false,name);
 assert.deepEqual(verdict.contradictions.map(c=>c.code),[typeFailure.code],name);
 const attempt=await prepare(await witnessed(bad),revision,'Mistyped batch');
 assert.ok(attempt.isError||!attempt.content?.data?.prepareGraphDeltaStatement?.paeBase64,name+' prepared '+attempt.text);
 typeRefusals.push({case:name,admissible:false,preview:verdict.contradictions.map(c=>c.code),prepared:false});
 checks++;
}
// Controls: the declared types are admitted and can be prepared, in the payload
// and at the top level; an undeclared operation keeps text in fields of the same name.
const typeControls=[];
for(const [name,edit] of Object.entries({
  'count 3 and sampled true':b=>{},
  'count 0.5 and sampled false':b=>{b[1].payload.count=0.5;b[1].payload.sampled=false},
  'count -7 and sampled false at the top level':b=>{b[1].count=-7;b[1].sampled=false},
  'neither field':b=>{delete b[1].payload.count;delete b[1].payload.sampled},
  'text in the same field names of an operation without declared types':b=>{b[2].payload.count='3';b[2].payload.sampled='true'},
})){
 const good=structuredClone(result);edit(good);
 const verdict=await evaluate(good);
 assert.equal(verdict.admissible,true,name+' '+JSON.stringify(verdict.contradictions));
 const attempt=await prepare(await witnessed(good),revision,'Typed control');
 assert.ok(attempt.content?.data?.prepareGraphDeltaStatement?.paeBase64,name+' '+attempt.text);
 typeControls.push({case:name,admissible:true,prepared:true});
 checks++;
}
assert.equal(capturedPosts.length,afterSave,'a type refusal or control wrote to the ledger');
report.serverTypeCheck={declared:model.types,code:typeFailure.code,refused:typeRefusals,controls:typeControls};
report.serverRefusals=server;

// 2. Sign and submit the prepared statement; compare the signed statement.
const receipt=await submit(prepared.payloadBase64,prepared.payloadType,prepared.paeBase64);
const candidate=receipt.content?.data?.submitGraphDelta;
assert.ok(candidate?.candidateUuid,receipt.text);
assert.equal(capturedPosts.length,afterSave+1);
// The ledger entry holds the signed payload, base64 inside base64.
const inner=Buffer.from(capturedPosts.at(-1).spec.content.envelope.payload,'base64').toString();
assert.equal(inner,prepared.payloadBase64);
const signedStatement=JSON.parse(Buffer.from(inner,'base64').toString());
reviewStatement(result,signedStatement.predicate);
assert.deepEqual(signedStatement,statementOf(first));
stages.push('signed statement');
checks+=2;
// ---- The whole generated controller in a stand-in page, joined to the same
// kernel: select, typed field, Evaluate, and Verify & Submit with an edit in between.
{
 const ids=new Map(),all=[];
 const node=(id='')=>{
  const attrs=new Map(),listeners=new Map();
  const n={id,value:'',textContent:'',innerHTML:'',hidden:false,className:'',children:[],style:{},dataset:{},
   setAttribute(k,v){attrs.set(k,String(v))},getAttribute(k){return attrs.get(k)??null},removeAttribute(k){attrs.delete(k)},
   addEventListener(e,fn){listeners.set(e,[...(listeners.get(e)||[]),fn])},
   async dispatch(e){for(const fn of listeners.get(e)||[])await fn({isTrusted:true,target:n,currentTarget:n,preventDefault(){}})},
   replaceChildren(...c){n.children=c},append(...c){n.children.push(...c)},appendChild(c){n.children.push(c);return c},
   querySelector(){return null},querySelectorAll(){return []},focus(){},classList:{add(){},remove(){},toggle(){},contains(){return false}}};
  if(id)ids.set(id,n);all.push(n);return n;
 };
 node('uor-model').textContent=JSON.stringify({...config,servedByApi:false});
 for(const id of ['studio-op-select','studio-schema-fields','studio-payload-input','studio-eval-btn','studio-submit-btn','studio-output'])node(id);
 const calls=[];let during=null;
 const pageFetch=async(url,init)=>{
  const body=JSON.parse(init.body),args=body.params?.arguments??{};
  const name=body.params?.name==='execute_graphql'?(args.query.match(/(evaluateGraphDelta|prepareGraphDeltaStatement|submitGraphDelta|workspace)\b/)||[])[1]:body.params?.name;
  calls.push(name);
  const request=new Request(String(url),{method:'POST',headers:init.headers,body:init.body});
  const response=await host.runKernelRequest(kernel,null,request,new URL(request.url));
  if(during?.after===name){const edit=during.edit;during=null;await edit()}
  return response;
 };
 const page={location:{origin:'https://prism.uor.foundation',hash:'#studio'},
  document:{getElementById:id=>ids.get(id)||null,createElement:()=>node(),querySelectorAll:()=>[],querySelector:()=>null,documentElement:node(),addEventListener(){}},
  navigator:{clipboard:{writeText:async()=>{}}},
  localStorage:{_m:new Map(),getItem(k){return this._m.get(k)??null},setItem(k,v){this._m.set(k,v)},removeItem(k){this._m.delete(k)}},
  sessionStorage:{_m:new Map(),getItem(k){return this._m.get(k)??null},setItem(k,v){this._m.set(k,v)}},
  indexedDB:{open(){return {set onerror(fn){},set onsuccess(fn){}}}},matchMedia:()=>({matches:false}),addEventListener(){},
  getComputedStyle:()=>({getPropertyValue:()=>'oklch(0.97 0 0)'}),crypto:crypto.webcrypto,TextEncoder,TextDecoder,URL,Blob};
 const runnable=manager.replace(/\nloadExistingCustody\(\)[\s\S]*$/,'\nreturn {renderStudioFields,state};\n')
  .replace(/export async function /g,'async function ').replace(/export function /g,'function ');
 assert.notEqual(runnable,manager);
 const app=new Function('window','document','navigator','localStorage','sessionStorage','indexedDB','matchMedia','location','fetch','crypto','getComputedStyle',
  'globalThis.window=window;\n'+runnable)(page,page.document,page.navigator,page.localStorage,page.sessionStorage,page.indexedDB,page.matchMedia,page.location,
  pageFetch,page.crypto,page.getComputedStyle);
 // The controller wires its events once, as it loads.
 Object.assign(app.state,{custody:{keyPair:pageKeys,publicKeyRaw:pageKey},issuance:{certificate:{subject:pageSubject,publicKey:{raw:pageKey}}},
  sessionLocked:false,custodyUnissued:false,lastSchema:{operationVocabulary:vocabulary}});
 const text=ids.get('studio-payload-input'),out=ids.get('studio-output'),form=ids.get('studio-schema-fields');
 const field=label=>{
  const found=[];const walk=n=>{for(const c of n.children||[]){if(c?.getAttribute?.('aria-label')===label)found.push(c);if(c?.children)walk(c)}};
  walk(form);assert.equal(found.length,1,label);return found[0];
 };
 const type=async(label,value)=>{const control=field(label);control.value=value;await control.dispatch('input')};
 const click=id=>ids.get(id).dispatch('click');
 const shown=()=>JSON.parse(text.value);
 // Load, open the middle operation, change one nested value.
 text.value=JSON.stringify(original,null,2);
 app.renderStudioFields(1);
 await type(seconds,'45');
 assert.deepEqual(shown(),result);
 const kept=text.value;
 // A refused entry keeps the last accepted entry (45), not the value the field was drawn with (30).
 await type(seconds,'thirty');
 assert.equal(out.textContent,'Field type error: Finite numeric value required. The list keeps 45.');
 assert.equal(text.value,kept);
 await type(seconds,'45');
 assert.equal(text.value,kept);
 assert.equal(out.textContent,'');
 await type('sampled','yes');
 assert.match(out.textContent,/^Field type error: Boolean value required/);
 assert.equal(text.value,kept);
 // Choosing an operation type adds one operation and keeps the three.
 const select=ids.get('studio-op-select');select.value='archive_resource';
 await select.dispatch('change');
 assert.deepEqual(shown(),[...result,{op:'archive_resource',uri:''}]);
 assert.equal(app.state._studioIdx,3);
 text.value=kept;app.renderStudioFields(1);
 checks+=4;
 // Evaluate shows the kernel's verdict for the edited batch.
 await click('studio-eval-btn');
 assert.equal(JSON.parse(out.textContent).admissible,true,out.textContent.slice(0,300));
 checks++;
 const submitted=()=>calls.filter(name=>name==='submitGraphDelta').length;
 const writes=capturedPosts.length;
 // An edit after the review and before preparation: nothing is prepared.
 calls.length=0;during={after:'prism_verify_testnet',edit:()=>type(seconds,'50')};
 await click('studio-submit-btn');
 assert.equal(out.textContent,'Graph review required.');
 assert.deepEqual([calls.includes('prepareGraphDeltaStatement'),submitted()],[false,0]);
 // An edit after preparation and before signing: the prepared statement is dropped.
 calls.length=0;during={after:'prepareGraphDeltaStatement',edit:()=>type(seconds,'60')};
 await click('studio-submit-btn');
 assert.equal(out.textContent,'Graph changed. Review it again.');
 assert.deepEqual([calls.includes('prepareGraphDeltaStatement'),submitted()],[true,0]);
 assert.equal(capturedPosts.length,writes);
 assert.deepEqual(semanticDiff(result,shown()),[{path:[1,'payload','limits','window','seconds'],before:45,after:60}]);
 checks+=2;
 // With no edit in between, the same button prepares, signs and submits what the box shows.
 calls.length=0;
 await click('studio-submit-btn');
 const answer=JSON.parse(out.textContent);
 assert.ok(answer.candidateUuid,out.textContent.slice(0,300));
 assert.equal(submitted(),1);
 assert.equal(capturedPosts.length,writes+1);
 const pageStatement=JSON.parse(Buffer.from(Buffer.from(capturedPosts.at(-1).spec.content.envelope.payload,'base64').toString(),'base64').toString());
 reviewStatement(shown(),pageStatement.predicate);
 checks++;
 report.controller={steps:['typed field edit','refused field entries','operation select','Evaluate','edit after review','edit after preparation','Verify & Submit'],
  editAfterReview:'Graph review required.',editAfterPreparation:'Graph changed. Review it again.',submittedWhileEdited:0,
  finalBatchDiff:semanticDiff(result,shown()),candidate:answer.candidateUuid,calls:[...calls]};
}
Object.assign(report,{stages,revision,candidate:{uuid:candidate.candidateUuid,status:candidate.status,admitted:candidate.admitted},
  statement:{predicateType:signedStatement.predicateType,expectedRevision:signedStatement.predicate.expectedRevision,
    operationsEqualEditedBatch:true,appendedSignal:signal.payload.prism,operationsKappa:signal.payload.operationsKappa},
  ledgerWrites:capturedPosts.length-posts,checks});
if(!altered)fs.writeFileSync(here('../build/studio-types.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,original:undefined,result:undefined,localRefusals:local.length,types:undefined},null,2));
console.log(checks,'typed Studio checks on bundle',report.bundleSha256);
