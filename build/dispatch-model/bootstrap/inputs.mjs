import {replacements,replacementType,verifyReplacements} from './replacements.mjs';
import {bindCompiler} from './compiler.mjs';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
const read=p=>JSON.parse(fs.readFileSync(p));
const write=(p,obj)=>fs.writeFileSync(p,JSON.stringify(obj));
const model=read('models/workspace.json');
const lib=read('build/runtime.json');
const events=model.models['/artifacts/console-ui-model.json'].interactions;
if(lib.handlers)throw Error('Legacy handlers found');
console.log(events.length,'modeled event bindings');
// Discard the old vector implementations. Only their export and ABI are carried forward.
for(const name of Object.keys(model.models['/simd-lowering-manifest.json'].predicates)){
 const entry=lib.kernel.exports.find(([n])=>n===name);
 if(!entry||entry[1]!==0)throw Error('Missing vector export '+name);
 const slot=entry[2]-lib.kernel.imports.length;
 const {type}=lib.kernel.functions[slot];
 lib.kernel.functions[slot]={type,derive:'vector',predicate:name};
}
const plane=lib.kernel.functions[425];
if(plane.type!==16||plane.body.split('call 392\n').length!==8)throw Error('Control plane ABI drift');
lib.kernel.functions[425]={type:plane.type,derive:'controlPlane'};
const fn=lib.kernel.functions.at(-1);
if(fn.derive!=='transport.partBytes')throw Error('Unexpected seed kernel ABI');
lib.kernel.functions.splice(-2,1,{type:2,locals:[],derive:'builtInPrisms.uml'});
// Preserve only the ABI slots for the model's ledger lookup and admission identities.
const slots={227:'namespaceCommit',235:'namespaceCiphertext',290:'draftInbox',316:'admissionController',328:'accountHandle',329:'accountKey',369:'sealedDraft'};
const argumentsByKey={namespaceCommit:'namespace',namespaceCiphertext:'draftKey',draftInbox:'owner',admissionController:'kernelVersion',accountHandle:'handle',accountKey:'publicKey',sealedDraft:'draftKey'};
const [base,bytes]=lib.kernel.data[1];
for(const [index,name] of Object.entries(slots)){
 const {type,body}=lib.kernel.functions[index];
 const literals=[...body.matchAll(/i32.const (\d+)\ni32.const (\d+)\ncall 15/g)].map(([,a,b])=>bytes.slice(a-base,a-base+Number(b)));
 if(!literals.some(v=>v.startsWith(model.graph.identityKeys[name].domain)))throw Error('Seed identity ABI drift '+name);
 if(type!==(name==='admissionController'?3:1))throw Error('Wrong identity ABI');
 if(model.graph.identityKeys[name].input!==argumentsByKey[name])throw Error('Unexpected identity input');
}
const legacy='uor://uor/prisms/admission-controller@7.8.0';
if(bytes.split(legacy).length!==2)throw Error('Unrecognized controller identity');
lib.kernel.data[1][1]=bytes.replace(legacy,'\0'.repeat(legacy.length));
// Only the reviewed ABI linkage survives migration, with no executable fragments.
for(const [index,{seed,relation}] of Object.entries(read('bootstrap/lexicon.json'))){
 const f=lib.kernel.functions[index];
 if(f.type!==1||createHash('sha256').update(f.body).digest('hex')!==seed)throw Error('Lexical ABI drift');
 lib.kernel.functions[index]={type:f.type,derive:'lexicon',relation};
}
// The legacy response path treated any failed selection as a request
// for unrestricted output. Reserve -1 for explicit parse failure.
const router=lib.kernel.functions[147];
const queryEdge='call 167\nlocal.tee 0\ni32.eqz\nbr_if 0';
if(createHash('sha256').update(router.body).digest('hex')!=='960513e8c8e8f468dc9a01375f7f4e158621a7559c180e0dd4a5c163fe77d13d'||
   router.body.split(queryEdge).length!==2)throw Error('Selection handler ABI drift');
router.body=router.body.replace(queryEdge,'call 167\nlocal.tee 0\ni32.const -1\ni32.eq\nif\ni32.const 1341\ncall 193\nreturn\nend\nlocal.get 0\ni32.eqz\nbr_if 0');
const spans=read('bootstrap/spans.json');
const ports=read('bootstrap/ports.json');
const symbols=read('build/compiler-symbols.json');
bindCompiler(lib.kernel,ports,symbols);
// Removing the last string slice and unwrap paths eliminates these Rust
// symbols under LTO. The model still defines the four failure contracts.
// Allocate only their declared void signatures. Their generated bodies and
// failure behavior are checked just like the other compiler spans.
for(const [name,arity] of Object.entries({compilerText:4,compilerBoundary:4,compilerMissing:1,compilerPanic:1})){
 const id='compiler:'+name,record=spans[id];
 if(symbols.some(([sym])=>sym.endsWith(record.symbol)))continue;
 if(record.name!==name||JSON.stringify(lib.kernel.types[record.type])!==JSON.stringify([Array(arity).fill('i32'),[]]))
    throw Error('Invalid failure port '+name);
 lib.kernel.functions.push({type:record.type,derive:'span',name});
 delete spans[id];
}
bindCompiler(lib.kernel,spans,symbols);
for(const [index,{name,seed,order}] of Object.entries(spans)){
 const f=lib.kernel.functions[index];
 if(createHash('sha256').update(f.body).digest('hex')!==seed)throw Error('Span ABI drift '+name);
 // The former BagIt helper has no surviving callers. Reuse the slot
 // for both PNG and ZIP checksums after checking the surviving static edges.
 // Replaced ports (including the old ZIP writer) are hash-checked below.
 if(index==='192'){
   const id=Number(index)+lib.kernel.imports.length,readPorts=read('bootstrap/ports.json');
   if(name!=='checksum'||f.type!==7||lib.kernel.exports.some(([,kind,n])=>!kind&&n===id)||
      lib.kernel.functions.some((f,i)=>!Object.hasOwn(readPorts,i)&&f.body?.split('\n').includes('call '+id))||
      Object.values(readPorts).some(p=>Object.values(p.observers||{}).some(o=>o.target===id)))throw Error('Retired checksum entry is still in use');
   f.type=2;
 }
 lib.kernel.functions[index]={type:f.type,derive:'span',name,...(order?{order}:{})};
}
const pool=lib.kernel.data[0];
const suffix=83382-pool[0];
if(pool[1].slice(suffix,suffix+9)!=='/operator')throw Error('Unexpected suffix layout');
pool[1]=pool[1].slice(0,suffix)+'\0'.repeat(9)+pool[1].slice(suffix+9);

// Only these private helpers changed signatures. All previous call sites
// must be replaced by projections in this migration, including nested uses.
for(const [slot,type] of [[292,2],[310,8],[311,8]]){
 if(lib.kernel.exports.some(([,kind,id])=>kind===0&&id===slot+lib.kernel.imports.length))
   throw Error('Public helper cannot change type');
 for(const [i,row] of lib.kernel.functions.entries()){
   if(!ports[i]&&new RegExp('call '+(slot+lib.kernel.imports.length)+'\\b').test(row.body||row.fragments?.join(' ')||''))
     throw Error('Remaining historical caller '+i+' of '+slot);
 }
 lib.kernel.functions[slot].type=type;
}
// Observer targets use the module index space, including host imports.
// Validate the lowered signature before installing any projection.
// The new counter is self-contained. Reuse its old, private multiply
// slot only after proving that all references disappeared in this migration.
if(lib.kernel.functions[340].name!=='replaceText'||ports[423].observers.replace.target!==340+lib.kernel.imports.length)
 throw Error('Response rewrite port drift');
const retired=433,old=lib.kernel.functions[retired],absolute=retired+lib.kernel.imports.length;
if(createHash('sha256').update(old.body).digest('hex')!==ports[retired].retired||
    lib.kernel.exports.some(([,kind,id])=>kind===0&&id===absolute)||
    lib.kernel.functions.some(f=>new RegExp('call '+absolute+'\\b').test(f.body||f.fragments?.join(' ')||''))||
    Object.values(ports).some(p=>Object.values(p.observers||{}).some(o=>o.target===absolute)))
 throw Error('Retired multiplication slot is still referenced or changed');
old.type=13;
for(const {service,observers,destinations} of Object.values(ports)){
 for(const [label,{target,signature,result}] of Object.entries({...observers,...destinations})){
   const external=lib.kernel.imports[target];
   if(external){
     const reader={decode:[19,'v00','value'],encode:[22,'v0','value'],text:[19,'v01','value'],parse:[6,'v','value']};
     const allowed={"response.bundlePart": {"bytes": [19, "v00", "value"]}, "response.assembly": {"parse": [6, "v", "value"]}, "response.cache": {"parse": [6, "v", "value"]}, "response.drafts": {"parse": [6, "v", "value"]}, "response.readDrafts": {"parse": [6, "v", "value"]}, "response.ack": {"parse": [6, "v", "value"]}, "response.delta": {"parse": [6, "v", "value"]}, "response.accounts": {"parse": [6, "v", "value"]}, "response.identity": {"parse": [6, "v", "value"], "token": [19, "v11", "value"]}, "response.account": {"parse": [6, "v", "value"]},"response.bearer": {"parse": [6, "v", "value"]}, "response.google": {"parse": [6, "v", "value"]}, "response.grant": {"parse": [6, "v", "value"]}, "response.json": {"parse": [6, "v", "value"]}, "response.revision": {"parse": [6, "v", "value"]}, "response.owner": {"parse": [6, "v", "value"], "token": [19, "v11", "value"]}, "response.list": {"parse": [6, "v", "value"]}, "response.links": {"parse": [6, "v", "value"]}, "response.history": {"parse": [6, "v", "value"]}, "response.commit": {"parse": [6, "v", "value"]}, "response.receipt": {"parse": [6, "v", "value"]}, "response.enroll": {"parse": [6, "v", "value"]},"response.rules": {"parse": [6, "v", "value"]}, "response.catalog": {"parse": [6, "v", "value"]}, "response.context": {"parse": [6, "v", "value"]}, "response.documents": {"parse": [6, "v", "value"]}, "response.plane": {"parse": [6, "v", "value"]}, "response.snapshot": {"parse": [6, "v", "value"]}, "response.runtime": {"parse": [6, "v", "value"]}, "response.surface": {"parse": [6, "v", "value"]}, "response.media": {"parse": [6, "v", "value"]}, "response.preview": {"parse": [6, "v", "value"]}, "response.flow": {"parse": [6, "v", "value"]}, "response.causal": {"parse": [6, "v", "value"]},'admission.anchors':{parse:reader.parse},'admission.proof':{parse:reader.parse},'ingress.graph':{parse:reader.parse},'ingress.mcp':{parse:reader.parse},'ingress.exchange':{parse:reader.parse},'ingress.bearer':{token:[19,'v11','value']},"ledger.resume": {"parse": [6, "v", "value"]}, "ledger.bootstrap": {"parse": [6, "v", "value"]}, "ledger.identity": {"parse": [6, "v", "value"], "token": [19, "v11", "value"]}, "ledger.index": {"parse": [6, "v", "value"]}, "ledger.entries": {"parse": [6, "v", "value"]}, "ledger.signature": {"encode": [22, "v0", "value"], "loose": [19, "v10", "value"]}, "ledger.receipt": {"parse": [6, "v", "value"]}, "ledger.chunkIndex": {"parse": [6, "v", "value"]}, "ledger.assemble": {"decode": [19, "v00", "value"], "text": [19, "v01", "value"], "encode": [22, "v0", "value"]}, "ledger.staged": {"parse": [6, "v", "value"]}, "ledger.head": {"parse": [6, "v", "value"]}, "ledger.tags": {"parse": [6, "v", "value"]},'release.artifact':reader,'release.bundle':reader,'release.chunk':{encode:[22,'v0','value'],decode:[19,'v00','value'],checksum:[8,'v','digest']},
       'release.submit':{encode:[22,'v0','value'],loose:[19,'v10','value'],text:[19,'v01','value'],parse:[6,'v','value']}};
     if(JSON.stringify(allowed[service]?.[label])!==JSON.stringify([target,signature,result]))throw Error('Unknown codec port '+service+'.'+label);
   }
   if(result==='effect'&&(!['ledger.advance','ledger.workspace'].includes(service)||target!==192||signature!=='vv'))throw Error('Non-replay effect');
   const row=external?{type:external[1]}:lib.kernel.functions[target-lib.kernel.imports.length];
   const size=signature.replace(/[KsBTSR]/g,'vv').length+(result==='emission'?2:0)+Number(['outcome','route','presence','finding','pair','issues','checkedIssues','diagnostic'].includes(result));
   const returns=Number(!['emission','outcome','route','presence','finding','pair','issues','diagnostic','payload','effect'].includes(result));
   const [params,results]=row?lib.kernel.types[row.type]:[[],[]];
   if(!row||params.length!==size||results.length!==returns||!params.concat(results).every(t=>t==='i32'))
     throw Error('Observer signature mismatch for '+service+'.'+label);
 }
}
// Replace every private slot in the retired content signer together.
// All previous callers must be migrated projections.
const recycled=new Set([306,183,207,208,209,210,213,214,409,410,411,412,428,429]);
for(const slot of recycled){
 const f=lib.kernel.functions[slot],port=ports[slot];
 const id=slot+lib.kernel.imports.length;
 if(!port?.retired||port.seed||createHash('sha256').update(f.body).digest('hex')!==port.retired||
    lib.kernel.exports.some(([,kind,i])=>!kind&&i===id)||
    Object.values(ports).some(p=>Object.values(p.observers||{}).some(o=>o.target===id)))throw Error('Unexpected signer dependency '+slot);
 for(const [i,caller]of lib.kernel.functions.entries()){
   if(ports[i])continue;
   if((caller.body||caller.fragments?.join('\n')||'').split('\n').includes('call '+id))throw Error('Retained signing caller '+i+' for '+slot);
 }
 f.type={v:1,vv:2,vvv:0}[port.kinds];
}
lib.kernel.exports.push(['draft_entry',0,409+lib.kernel.imports.length]);
for(const [index,{seed,...binding}] of Object.entries(ports)){
 const extra={ 'compiler.markupProgram':2,'compiler.waveProgram':2,'compiler.midiProgram':2,'compiler.pngProgram':2,'compiler.programStep':2,'compiler.emitProgram':3,'compiler.archiveRecord':3,'compiler.language':3,'compiler.actionConstraints':3,'compiler.actionInstruction':2,'compiler.words':2,'compiler.byteClasses':1,'compiler.vocabulary':2,'compiler.bytePredicate':4,'compiler.portableTables':3 }[binding.service];
 if(extra){
   const type=lib.kernel.types.findIndex(([args,results])=>args.length===extra&&results.length===1&&args.concat(results).every(t=>t==='i32'));
   if(type<0||index!=='extension:'+binding.service||seed!==undefined||binding.kinds!=='v'.repeat(extra)||binding.action!=='return')throw Error('Invalid lexer port');
   lib.kernel.functions.push({type,derive:'projection',...binding});continue;
 }
 if(['compiler.generate','compiler.configure','compiler.lower','compiler.inspect','compiler.publish','syntax.workspaceTitle'].includes(binding.service)){
   const arity=binding.service==='compiler.generate'?3:1;
   if(index!=='extension:'+binding.service||seed!==undefined||binding.kinds!=='v'.repeat(arity)||
      binding.action!==(binding.service==='syntax.workspaceTitle'?'recognize':'return'))throw Error('Invalid generation port');
   lib.kernel.functions.push({type:arity===3?0:1,derive:'projection',...binding});
   continue;
 }
 if(binding.service==='account.enrollment'){
   const type=lib.kernel.types.findIndex(([args,results])=>args.length===6&&results.length===1&&args.concat(results).every(t=>t==='i32'));
   if(type<0||index!=='extension:'+binding.service||seed!==undefined||binding.kinds!=='vvvvvv'||binding.action!=='return')throw Error('Enrollment interface mismatch');
   lib.kernel.functions.push({type,derive:'projection',...binding});
   continue;
 }
 const proofPort={"compiler.byteSequence":1,"compiler.driverModule":1,"response.bundlePart": 3, "response.assembly": 1, "response.scope": 1, "response.edit": 3, "response.cache": 1, "response.drafts": 1, "response.readDrafts": 1, "response.listEntry": 2, "response.open": 1, "response.ack": 1, "response.anchored": 1, "response.delta": 1, "response.handoff": 1, "response.profile": 1, "response.accounts": 1, "response.agents": 2, "response.identity": 1, "response.account": 1,"response.token": 1, "response.bearer": 1, "response.google": 1, "response.grant": 1, "response.json": 1, "response.revision": 1, "response.owner": 1, "response.list": 1, "response.candidate": 1, "response.links": 1, "response.history": 2, "response.commit": 1, "response.receipt": 2, "response.enroll": 2,"response.rules": 2, "response.catalog": 2, "response.context": 1, "response.documents": 1, "response.plane": 1, "response.snapshot": 1, "response.artifact": 1, "response.runtime": 2, "response.surface": 1, "response.media": 1, "response.preview": 1, "response.flow": 1, "response.causal": 1,'admission.anchor':2,'admission.anchors':1,'admission.proof':2,"ingress.client": 2, "ingress.authorize": 1, "ingress.exchange": 1, "ingress.bearer": 2, "ingress.mcp": 1, "ingress.graph": 1,'namespace.history':1,'namespace.resolve':1,"ledger.bootstrap": 1, "ledger.identity": 1, "ledger.index": 1, "ledger.entries": 1, "ledger.integrate": 3, "ledger.replay": 1, "ledger.candidate": 1, "ledger.prepare": 1, "ledger.signature": 1, "ledger.receipt": 1, "ledger.delivery": 1, "ledger.chunkIndex": 1, "ledger.chunkEntries": 1, "ledger.assemble": 1, "ledger.staged": 1, "ledger.counter": 1, "ledger.artifact": 1, "ledger.head": 1, "ledger.tags": 1, "ledger.closure": 1, "ledger.coverage": 1, "ledger.admit": 1, "ledger.review": 1, "ledger.publish": 1, "ledger.submit": 1,'gateway.welcome':1,'gateway.discovery':2,'gateway.graph':2,'release.manifest':1,'release.snapshot':2,'release.bundle':2,'ledger.snapshot':1,'ledger.advance':2,'ledger.proposal':3,'ledger.workspace':2,'ledger.route':1,'release.evaluate':1,'release.agentProof':1,'release.chunk':1,'release.submit':1,'codec.chunkLength':1,'workspace.catalog':1,'workspace.visible':1,'workspace.agent':1,'workspace.query':1,'workspace.fields':2,'workspace.inventory':1,'admission.readVerdict':1,'release.prepare':2,'stage.document':3,'stage.head':2,'codec.unpack':1,'graph.operation':2,'protocol.replay':1,'standards.audit':1,'standards.report':2,'graphql.accountWrite':3,'graphql.enrollment':3,'graphql.account':3,'graphql.publish':2,'graphql.commit':3,'graphql.drafts':3,'graphql.resources':3,'graphql.catalog':1,'graphql.release':3,'graphql.flow':3,'graphql.media':3,'graphql.runtime':3,'capability.prepare':1,'flow.inspect':1,'flow.request':1,'mcp.compiler':2,'draft.document':2,'draft.artifact':2,'mcp.draft':2,'mcp.execute':3,'mcp.access':3,'mcp.initialize':1,'delta.operation':2,'delta.target':3,'delta.patterns':2,'delta.graph':3,'codec.frameLength':1,'codec.frameChecksum':1,'edge.resume':2,'edge.discovery':3,'release.fault':3,'oauth.validScope':1,'oauth.assessClient':3,'release.readCandidate':1,'release.candidateProof':2,'release.proofEffect':1,'release.artifactVerdict':3}[binding.service];
 if(proofPort&&!recycled.has(+index)){
   if(index!=='extension:'+binding.service||seed!==undefined||binding.kinds!=='v'.repeat(proofPort)||binding.action!=='return')throw Error('Proof interface mismatch');
   lib.kernel.functions.push({type:[null,1,2,0][proofPort],derive:'projection',...binding});
   continue;
 }
 if(!recycled.has(+index)&&['syntax.domain','syntax.asciiLetters','syntax.clientHost','syntax.numericLabel','syntax.clientUri','syntax.handleCharacters','syntax.oauthPort','syntax.pkceVerifier','syntax.revisionUuid'].includes(binding.service)){
   if(index!=='extension:'+binding.service||seed!==undefined||binding.kinds!=='v'||binding.action!=='recognize')throw Error('Handle grammar drift');
   lib.kernel.functions.push({type:1,derive:'projection',...binding});
   continue;
 }
 if(!recycled.has(+index)&&(binding.service==='oauth.permits'||binding.service==='oauth.session'||binding.service==='capability.covers'||binding.service==='draft.anchor'||binding.service==='release.preview'||binding.service.startsWith('agent.')||['media.description','media.graphic','flow.execute','flow.verdict','compiler.chunks','artifact.request','artifact.inspect','artifact.range','artifact.role','standards.document','oidc.issueClaims'].includes(binding.service))){
   const slot=lib.kernel.functions.length;
   if(index!=='extension:'+binding.service||seed!==undefined||binding.kinds!==(binding.service==='draft.anchor'?'vvv':'vv')||binding.action!=='return')throw Error('Extension ABI drift');
   lib.kernel.functions.push({type:binding.service==='draft.anchor'?0:2,derive:'projection',...binding});
   const entry={'oauth.permits':'oauth_permits','oauth.session':'oauth_session','oidc.issueClaims':'identity_claims','release.preview':'workspace_preview','agent.workspace':'workspace_dispatch','agent.permit':'workspace_permit','flow.execute':'workspace_flow'}[binding.service];
   if(entry)lib.kernel.exports.push([entry,0,slot+lib.kernel.imports.length]);
   continue;
 }
 const f=lib.kernel.functions[index];
 if(!f.body||createHash('sha256').update(f.body).digest('hex')!==(index==='433'||recycled.has(+index)?binding.retired:seed))throw Error('Unexpected seed implementation for '+binding.service);
 if(index==='260'){
   if(f.type!==8||lib.kernel.exports.some(([,kind,n])=>kind===0&&n===291)||
      lib.kernel.functions.some((row,n)=>row.body?.split('\n').includes('call 291')&&!['media.notes','media.raster','media.wave'].includes(ports[n]?.service)))
     throw Error('Unmigrated media caller');
   f.type=1;
 }
 // Internal app helpers move together to the handle ABI. Never change
 // a signature reachable by a retained caller or exported entry point.
 if(['336','337','370'].includes(index)){
   const target=Number(index)+lib.kernel.imports.length;
   if(lib.kernel.exports.some(([,kind,n])=>kind===0&&n===target)||
      lib.kernel.functions.some((row,n)=>row.body?.split('\n').includes('call '+target)&&!['app.compile','app.execute','program.reduce','app.module'].includes(ports[n]?.service)))throw Error('Unmigrated application caller');
   f.type=index==='336'?1:10;
 }
 if(replacements.has(+index))f.type=replacementType(lib.kernel,+index,binding);
 const [args,returns]=lib.kernel.types[f.type];
 if(args.length!==binding.kinds.replace(/[sS]/g,'xx').length||!args.concat(returns).every(t=>t==='i32'))throw Error('Bad projection signature');
 if(returns.length!==Number(!['assign','extend','extendWhen','append','appendItems','result','publishItem','textResult','lookup','cursorLookup','appendTo','audit','pair','variants','classify','diagnose','apply','mergeBy','frame','indexedFrame'].includes(binding.action)))throw Error('Bad result signature');
 lib.kernel.functions[index]={type:f.type,derive:'projection',...binding};
}
console.log(Object.keys(ports).length,'runtime projections');
// Remove the legacy bootstrap identities. Keep ABI offsets stable.
let table=lib.kernel.data[0][1];
for(const [offset,size,replacement=''] of [[2018,6],[7438,12],[7451,31],[10895,127,'[]'],[11204,24]]){
 if(table.charCodeAt(offset)!==size)throw Error('Unexpected identity slot');
 table=table.slice(0,offset)+String.fromCharCode(replacement.length)+replacement+'\0'.repeat(size-replacement.length)+table.slice(offset+size+1);
}
// The high-level vocabulary replaces the byte pool. The binding retains only
// the widths required by existing numeric callers. Field groups and route
// tables are now projections, so the old lists have no remaining readers.
const {widths,seed}=read('bootstrap/terms.json');
const tag=lib.kernel.functions[14];
if(tag.type!==1||createHash('sha256').update(tag.body).digest('hex')!==seed)throw Error('Term ABI drift');
const reserved=widths.reduce((n,width)=>n+1+width,0);
if(reserved!==16175||table.length!==18512||lib.kernel.data[0][0]!==65536)throw Error('Unexpected grammar boundary');
lib.kernel.functions[14]={type:1,derive:'vocabulary',widths};
const raw=table.slice(reserved,18004);
lib.kernel.data[0]=[65536+reserved,raw.slice(0,444)+'\0'.repeat(15)+raw.slice(459)];
let outer=lib.kernel.data[1][1];
// The consent model and the platform adapter replace both old inline scripts.
const consentStart=1081586-base;
if(!outer.startsWith('<!doctype html>',consentStart)||!outer.startsWith('</script><script>',consentStart+1358)||!outer.startsWith('</html>',consentStart+6386-7))throw Error('Consent page ABI drift');
outer=outer.slice(0,consentStart)+'\0'.repeat(6386)+outer.slice(consentStart+6386);
for(const [address,size] of [[1050225,12],[1050237,17],[1054398,12]]){
 const start=address-base;
 outer=outer.slice(0,start)+'\0'.repeat(size)+outer.slice(start+size);
}
// Replace example identities in historical help strings and rejection fixtures.
for(const address of [1076082,1076140,1092761,1116589,1116656,1118229]){
 const start=address-base;
 if(outer.slice(start-6,start)!=='uor://')throw Error('Unexpected identity example');
 outer=outer.slice(0,start)+'sample'+outer.slice(start+6);
}
lib.kernel.data[1][1]=outer;
lib.kernel.contextCells=read('bootstrap/context-cells.json');
verifyReplacements(lib.kernel);
write('build/runtime.json',lib);
model.library='blake3:'+Buffer.from(blake3(fs.readFileSync('build/runtime.json'))).toString('hex');
write('build/source.json',model);
