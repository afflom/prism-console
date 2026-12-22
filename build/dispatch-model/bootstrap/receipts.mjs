// One installation pass. Domain fields and comparisons are data consumed
// by the installed compiler on every subsequent browser and edge build.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/forms-seed.json');
assert.equal(sha(raw),'4a0f7619ddc14926af29ae5bdc022890e622e9f4c2b4126aa6d0de7373a7470b');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const driver=source.runtime.services['compiler.driverModule'],port=lib.kernel.functions[773];
assert.equal(pin(driver),port.layouts[0]);
const bindings=driver.output.$let[3][1].$data,{browserBindings:browser,issuerBindings:edge}=bindings;
// Each rule compares the first record to a scalar or one named field of a
// companion record. The compiler never interpolates a supplied expression.
const same=(record,...keys)=>keys.map(field=>({field,record,key:field}));
const fixed=values=>Object.entries(values).map(([field,value])=>({field,value}));
const link=(field,record,key)=>({field,record,key});
const receipt=(name,arity,value)=>({name,arity,rows:[{operation:'receipt',value}],output:0,effect:false});
const stored=fixed({stored:true,sealed:true,durable:true});
const part=receipt('committedPrivatePart',2,[
 ...stored,...fixed({visibility:'private'}),...same(1,'draftId','path','contentType','chunkIndex','chunkCount')
]);
browser.push(part,
 receipt('confirmedRevision',2,[...stored,...same(1,'sourceBlake3','checkpointBlake3')]),
 receipt('confirmedHeader',2,[...stored,...same(1,'draftId'),...fixed({targetLayer:'system',visibility:'private'})]),
 receipt('confirmedBytes',2,same(1,'blake3','rawBytes','chunkIndex')),
 receipt('privateUpload',3,[...fixed({action:'put_artifact',visibility:'private'}),...same(1,'draftId'),...same(2,'path','contentType','chunkCount')]),
 receipt('privateHeader',3,[...fixed({action:'put',visibility:'private',kind:'prism.workspace.handoff.v1',bundleRebuild:true}),
    link('expectedRevision',1,'parentRevision'),link('candidateRevision',1,'resultSource'),link('releaseKappa',2,'bundleBlake3')]),
 receipt('handoffIdentity',3,[...same(1,'parentRevision','sourceBlake3','libraryBlake3','bundleBlake3','checkpointBlake3','reviewSubjectBlake3'),
    ...same(2,'kernelSha256','ruleTableKappa','publisher','target'),link('targetVersion',2,'version')]),
 receipt('checkpointSource',3,[link('baseSource',1,'expectedSource'),link('resultSource',2,'sourceBlake3')]));
edge.push(part,receipt('workspaceEnvelope',2,[...same(1,'id'),...fixed({jsonrpc:'2.0'})]));
// Bounded operands and quoted property access. Strict equality does not
// establish a match when the fields are absent on both sides.
const i=$input=>({$input}),op=k=>(...args)=>({[k]:args});
const eq=op('$equal'),get=op('$get'),join=op('$join'),at=op('$item'),branch=op('$branch'),json=$json=>({$json});
const row=i('criterion'),lhs=join('p0?.[',json(get(row,'field')),']');
const rhs=branch({$present:get(row,'record')},
 join(at(['p0','p1','p2'],get(row,'record')),'?.[',json(get(row,'key')),']'),json(get(row,'value')));
const expression={$reduce:{from:i('operand'),as:'criterion',where:true,initial:'true',
 select:join(i('criterion.current'),'&&',lhs,'!=null&&',lhs,'===',rhs)}};
const steps=driver.output.$let[6][1].$reduce.select.$let[0][1].$reduce.select.$let;
steps[1][1].$get[0].$data.receipt='predicates';
const printer=source.runtime.services['compiler.driverPredicate'],printerPort=lib.kernel.functions[814];
assert.equal(pin(printer),printerPort.layouts[0]);
printer.output.$branch[2]=branch(eq(i('opcode'),'receipt'),join('(',expression,')'),printer.output.$branch[2]);
printerPort.layouts=[pin(printer)];
console.log('Predicate',printerPort.layouts[0]);
port.layouts=[pin(driver)];
console.log('Driver',port.layouts[0]);
if(process.argv.includes('--compile')){
 await (await import('../tests/decision-compile.mjs')).compile(parent,source,lib.kernel,[773,814]);
 process.exit(process.exitCode??0);
}
const {controller,edgeHost}=lib.drivers;
function replace(list,n,find,value){
 assert.equal(list[n].split(find).length,2,find);list[n]=list[n].replace(find,()=>value);
}
function block(from,to,value){
 const script=controller[4],a=script.indexOf(from),b=script.indexOf(to,a);
 assert.ok(a>=0&&b>a,from);
 replace(controller,4,script.slice(a,b),value);
}
const change=(before,after)=>replace(controller,4,before,after);
replace(edgeHost,3,"if(payload.id!==rpc.id||payload.jsonrpc!=='2.0')","if(!workspaceEnvelope(payload,rpc))");
replace(edgeHost,3,"    reply=payload.result?.structuredContent;\n    if(payload.result?.isError",`    reply=payload.result?.structuredContent;
    if(channel==='save'&&!payload.result?.isError&&!committedPrivatePart(reply,input))return fail('REVISION_CONFIRMATION_MISMATCH');
    if(payload.result?.isError`);
block('      if (result.durable!==true','      el(\'workspace-draft\').value=result.reference;',`      if(!confirmedRevision(result,p.result))throw Error('No durable private receipt.');
`);
change('if (!checkpoint || checkpoint.baseSource!==expectedSource || checkpoint.resultSource!==result.sourceBlake3 ||',
 'if (!checkpointSource(checkpoint,ctx,result) ||');
change('  return {bundle, receipt};','  return {bundle, receipt, handoff};');
change('const {receipt,bundle}=await rebuildWorkspace({expectedSource,checkpoint,checkpointBlake3:result.checkpointBlake3});',
 'const {receipt,bundle,handoff}=await rebuildWorkspace({expectedSource,checkpoint,checkpointBlake3:result.checkpointBlake3});');
change('editor.preview={result,form,edits:ctx.edits,reference:editor.reference};',
 'editor.preview={result,form,edits:ctx.edits,reference:editor.reference,receipt,handoff};');
// Each confirmation uses the exact snapshot presented for review. Only the
// request identifier is cached across clicks along with the private plan.
block("      const context={view:'handoff',expectedSource","      status.textContent='Saved SCM draft",`      const request=canonJsonStr({expectedSource,checkpointBlake3,summary,operations});
      if(editor.review?.request!==request){
        clearReview();
        await checkedGraphOperations(operations);
        const plan=await workspaceRequest({view:'handoff',expectedSource,checkpoint,checkpointBlake3,summary,operations,includeUploads:true});
        checkPrivatePlan(p,plan,summary,operations);
        const display={summary,operations,edits:checkpoint.operations,files:plan.finish.arguments.artifactManifest.map(f=>f.path),
          parent:plan.parentRevision,bundle:plan.bundleBlake3,revision:checkpointBlake3,subject:plan.reviewSubjectBlake3};
        editor.review={request,plan,seal:releaseDigest(UOR_TE.encode(canonJsonStr(plan)))};
        txt('comp-output',JSON.stringify(display,null,2));
        txt('workspace-handoff','Save SCM draft');
        status.textContent='Review the changes below. Saving creates a private draft only.';
        return;
      }
      const {plan,seal}=editor.review;
      clearReview();
      requireMatch(releaseDigest(UOR_TE.encode(canonJsonStr(plan)))===seal,'The reviewed handoff changed.');
      const result=await saveHandoff(p,plan,summary,operations,status);
`);
block('async function saveHandoff(','  for(const [index,call] of tasks.entries()){',`function checkPrivatePlan(preview,plan,summary,operations){
  const {checkpoint,checkpointBlake3}=preview.result,receipt=preview.receipt;
  const header=plan.finish?.arguments,binding=plan.binding;
  requireMatch(handoffIdentity(binding,receipt,receipt.reviewSubject)&&
    plan.reviewSubjectBlake3===receipt.reviewSubjectBlake3&&plan.bundleBlake3===receipt.bundleBlake3&&
    plan.parentRevision===checkpoint.parentRevision&&plan.checkpointBlake3===checkpointBlake3&&
    binding.baseSource===checkpoint.baseSource&&binding.summary===summary&&sameRecord(binding.operations,operations)&&
    privateHeader(header,checkpoint,receipt)&&plan.finish.name==='prism_workspace_draft'&&
    Object.keys(header).length===12&&binding.type===preview.handoff.type&&plan.sourceBlake3===receipt.sourceBlake3&&
    header.draftId==='release-'+releaseDigest(UOR_TE.encode(canonJsonStr(binding))).slice(7)&&
    header.targetVersion===binding.targetVersion&&header.summary===summary&&sameRecord(header.operations,operations)&&
    Array.isArray(plan.uploads)&&plan.uploadCount===plan.uploads.length&&plan.uploadCount>0,'Private handoff receipt mismatch.');
  const files=draftFiles(header.artifactManifest);
  const policy=preview.handoff;
  requireMatch(sameRecord([...files.keys()],policy.files.map(f=>f.path)),'Unexpected private file list.');
  let n=0;
  for(const slot of policy.files){
    const file=files.get(slot.path),data=[];
    const expected=slot.role==='revision'?checkpointBlake3:receipt.outputs[slot.path];
    requireMatch(file.blake3===expected&&Array.isArray(file.chunks)&&file.chunkCount===file.chunks.length&&file.chunkCount>0,'Private file mismatch.');
    for(const [index,chunk] of file.chunks.entries()){
      const call=plan.uploads[n++],a=call?.arguments;
      requireMatch(call?.name==='prism_workspace_draft'&&privateUpload(a,header,file)&&
        Object.keys(a).length===8&&a.chunkIndex===index&&chunk.chunkIndex===index&&!Object.hasOwn(chunk,'recordUuid')&&
        typeof a.contentBase64==='string'&&a.contentBase64.length<=52000,'Unexpected private upload.');
      const bytes=b64d(a.contentBase64);
      requireMatch(bytes.length===chunk.rawBytes&&bytes.length>0&&bytes.length<=policy.chunkBytes&&releaseDigest(bytes)===chunk.blake3,'Private part digest mismatch.');
      data.push(bytes);
    }
    const size=data.reduce((sum,part)=>sum+part.length,0),whole=new Uint8Array(size);
    let offset=0;
    for(const part of data){whole.set(part,offset);offset+=part.length}
    requireMatch(file.rawBytes===size&&releaseDigest(whole)===expected,'Private file digest mismatch.');
  }
  requireMatch(n===plan.uploads.length,'Unexpected private upload count.');
  return files;
}
async function saveHandoff(preview,plan,summary,operations,status){
  const files=checkPrivatePlan(preview,plan,summary,operations);
  const header=plan.finish.arguments,tasks=plan.uploads;
`);
block('    requireMatch(!part.recordUuid&&r.stored===true', '    part.recordUuid=r.rekorUuid;',String.raw`    requireMatch(!part.recordUuid&&committedPrivatePart(r,a)&&confirmedBytes(r,part)&&
      /^[a-f0-9]{64,128}$/.test(r.rekorUuid),'Private part receipt mismatch.');
`);
change("saved.draftId===header.draftId&&saved.stored===true&&saved.sealed===true&&saved.durable===true&&saved.targetLayer==='system'&&saved.rekorUuid",
 "confirmedHeader(saved,header)&&/^[a-f0-9]{64,128}$/.test(saved.rekorUuid)");
import {compactDriver} from './compact-driver.mjs';
compactDriver(parent.assets['/manager-app.js'].bodyText,JSON.parse(parent.assets[library].bodyText).drivers.controller,controller);
source.library='blake3:'+host.blake3Hex(pack(lib));
console.log('Models',sha(pack(source)),sha(pack(lib)));
const inputs=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
async function build(parent){
 const run=await boot(host,Buffer.from(parent.wasmBase64,'base64'),inputs);
 const response=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,310));
 const {bundle,releaseReady}=response.structuredContent;
 assert.equal(releaseReady,false);
 assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(pack(source)));
 assert.equal(sha(bundle.assets[library].bodyText),sha(pack(lib)));
 console.log('Generated',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
 return bundle;
}
// First pass gets a new compiler. Only that compiler can emit the receipt checks.
const first=await build(parent);
globalThis.gc?.();
const seed=await build(first);
assert.equal(first.manifest.sha256,seed.manifest.sha256);
assert.ok(seed.assets['/manager-app.js'].bodyText.includes('function confirmedHeader(p0,p1)'));
writeFileSync('build/receipts-seed.json',pack(seed));
