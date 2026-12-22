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
 lib.kernel.functions[index]={type,derive:'identityKey',key:name,argument:argumentsByKey[name],locals:[]};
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
   const row=lib.kernel.functions[target-lib.kernel.imports.length];
   const size=signature.replace(/[KsBTSR]/g,'vv').length+Number(['presence','pair','issues','checkedIssues','diagnostic'].includes(result));
   const returns=Number(!['presence','pair','issues','diagnostic','payload'].includes(result));
   const [params,results]=row?lib.kernel.types[row.type]:[[],[]];
   if(!row||params.length!==size||results.length!==returns||!params.concat(results).every(t=>t==='i32'))
     throw Error('Observer signature mismatch for '+service+'.'+label);
 }
}
// Replace every private slot in the retired content signer together.
// All previous callers are either migrated projections or the single
// draft continuation checked below. No former dependency may remain.
const recycled=new Set([207,208,209,210,213,214,409,410,411,412,428,429]);
for(const slot of recycled){
 const f=lib.kernel.functions[slot],port=ports[slot];
 const id=slot+lib.kernel.imports.length;
 if(!port?.retired||port.seed||createHash('sha256').update(f.body).digest('hex')!==port.retired||
    lib.kernel.exports.some(([,kind,i])=>!kind&&i===id)||
    Object.values(ports).some(p=>Object.values(p.observers||{}).some(o=>o.target===id)))throw Error('Unexpected signer dependency '+slot);
 for(const [i,caller]of lib.kernel.functions.entries()){
   if(ports[i]||slot===409&&i===415)continue;
   if((caller.body||caller.fragments?.join('\n')||'').split('\n').includes('call '+id))throw Error('Retained signing caller '+i+' for '+slot);
 }
 f.type={v:1,vv:2,vvv:0}[port.kinds];
}
lib.kernel.exports.push(['draft_entry',0,409+lib.kernel.imports.length]);
for(const [index,{seed,...binding}] of Object.entries(ports)){
 if(binding.service==='account.enrollment'){
   const type=lib.kernel.types.findIndex(([args,results])=>args.length===6&&results.length===1&&args.concat(results).every(t=>t==='i32'));
   if(type<0||index!=='extension:'+binding.service||seed!==undefined||binding.kinds!=='vvvvvv'||binding.action!=='return')throw Error('Enrollment interface mismatch');
   lib.kernel.functions.push({type,derive:'projection',...binding});
   continue;
 }
 const proofPort={'codec.frameLength':1,'codec.frameChecksum':1,'edge.resume':2,'edge.discovery':3,'release.fault':3,'oauth.validScope':1,'oauth.assessClient':3,'release.readCandidate':1,'release.candidateProof':2,'release.proofEffect':1,'release.artifactVerdict':3}[binding.service];
 if(proofPort&&!recycled.has(+index)){
   if(index!=='extension:'+binding.service||seed!==undefined||binding.kinds!=='v'.repeat(proofPort)||binding.action!=='return')throw Error('Proof interface mismatch');
   lib.kernel.functions.push({type:[null,1,2,0][proofPort],derive:'projection',...binding});
   continue;
 }
 if(!recycled.has(+index)&&['syntax.handleCharacters','syntax.oauthPort','syntax.pkceVerifier'].includes(binding.service)){
   if(index!=='extension:'+binding.service||seed!==undefined||binding.kinds!=='v'||binding.action!=='recognize')throw Error('Handle grammar drift');
   lib.kernel.functions.push({type:1,derive:'projection',...binding});
   continue;
 }
 if(!recycled.has(+index)&&(binding.service==='oauth.permits'||binding.service==='oauth.session'||binding.service==='capability.covers'||binding.service==='draft.anchor'||binding.service==='release.preview'||binding.service.startsWith('agent.')||['media.description','media.graphic','flow.execute','flow.verdict','compiler.chunks','artifact.request','artifact.inspect','artifact.range','artifact.role','standards.document','oidc.issueClaims'].includes(binding.service))){
   const slot=lib.kernel.functions.length;
   if(index!=='extension:'+binding.service||seed!==undefined||binding.kinds!==(binding.service==='draft.anchor'?'vvv':'vv')||binding.action!=='return')throw Error('Extension ABI drift');
   lib.kernel.functions.push({type:binding.service==='draft.anchor'?0:2,derive:'projection',...binding});
   const entry={'oauth.permits':'oauth_permits','oauth.session':'oauth_session','oidc.issueClaims':'identity_claims','release.preview':'workspace_preview','agent.workspace':'workspace_dispatch','flow.execute':'workspace_flow'}[binding.service];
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
 const [args,returns]=lib.kernel.types[f.type];
 if(args.length!==binding.kinds.replace(/[sS]/g,'xx').length||!args.concat(returns).every(t=>t==='i32'))throw Error('Bad projection signature');
 if(returns.length!==Number(!['assign','extend','extendWhen','append','appendItems','result','publishItem','textResult','lookup','cursorLookup','appendTo','audit','pair','variants','classify','diagnose','mergeBy','frame','indexedFrame'].includes(binding.action)))throw Error('Bad result signature');
 lib.kernel.functions[index]={type:f.type,derive:'projection',...binding};
}
// Replace just the two response builders. The remaining dispatcher is counted
// as inherited, including the payload scans, model audit and DAG validation.
// The in-memory authorization header uses one URL-safe segment for the
// whole verifier, including valid periods. The external token is never
// forwarded into the kernel until the publisher session has been checked.
const init=lib.kernel.functions[430];
if(createHash('sha256').update(init.body).digest('hex')!=='4b337220c8d8a6e23a98293833fd678d8f41ddf5bb1a107dd2883b660451e747')
 throw Error('Unexpected authorization ABI');
const lines=init.body.split('\n');
if(lines[1629]!=='local.set 4'||lines[1628]!=='call 11')throw Error('Verifier port drift');
lines.splice(1629,0,'i32.const 1','i32.const 1','call 19');
init.body=lines.join('\n');
const dispatch=lib.kernel.functions[414];
if(createHash('sha256').update(dispatch.body).digest('hex')!=='1d328850affcaeaa9213764c06404dc625ee1c8a3eb077b37c35f160406c480c')
 throw Error('Unexpected MCP dispatcher ABI');
const program=dispatch.body.split('\n');
const invoke=(service,kinds='vv')=>{
 const slot=lib.kernel.functions.findIndex(f=>f.service===service);
 if(slot<0||lib.kernel.functions[slot].kinds!==kinds)throw Error('Unavailable MCP projection '+service);
 return 'call '+(lib.kernel.imports.length+slot);
};
// The caller validates and normalizes the handle before passing the six
// enrollment fields to the model. Keep the gateway reply ABI and select
// its error channel when the enrollment model returns a diagnostic.
const gql=lib.kernel.functions[381];
if(createHash('sha256').update(gql.body).digest('hex')!=='78c9876e0bed930a6a1daaa696ba74da8e533e064353d5626cffb86848f30334')
 throw Error('Unexpected GraphQL enrollment ABI');
const enrollment=gql.body.split('\n');
if(enrollment[1444]!==invoke('identity.keyShape','v')||enrollment[1702]!==invoke('account.statement','v')||bytes.slice(1048780-base,1048784-base)!=='code')
 throw Error('Unexpected account statement binding');
enrollment.splice(1442,1705-1442,
 ...[3,0,8,5,6,1].map(n=>'local.get '+n),invoke('account.enrollment','vvvvvv'),'local.tee 1',
 'i32.const 1048780','i32.const 4','call 15','call 17','if',
 'local.get 1',invoke('gateway.error','v'),'local.set 1','else',
 'local.get 1',invoke('account.statement','v'),invoke('gateway.success','v'),'local.set 1','end');
gql.body=enrollment.join('\n');
// The dispatcher holds arguments in local 5 and the compile action in local 2.
program.splice(5339,5597-5339,'local.get 5','local.get 2',invoke('compiler.chunks'));
// The release reader receives the original request. Only the signed
// statement returned by the verification continuation supplies its ledger.
if(program[4412]!=='i32.const 1105604'||program[4451]!=='call 390'||program[4533]!=='br 6')throw Error('Proof dispatch changed');
program.splice(4411,4534-4411,
 'i32.const 0','local.get 5','i32.store offset=1462184',
 'i32.const 0','i32.const 0','i32.store offset=1462500',
 'local.get 5',invoke('release.readCandidate','v'),'local.set 0',
 'i32.const 0','i32.const 65','i32.store offset=1462436','br 6');
// Local 0 accumulates issues from the existing validators. The model owns
// the seal check even if a caller has omitted the checkpoint property.
program.splice(3834,3859-3834,'local.get 5','local.get 0',invoke('flow.verdict'));
program.splice(3781,3800-3781);
// Keep the existing continuation register. The model authorizes the path
// before issuing a fetch. The completion receives the original arguments
// and the exact returned bytes, including for non-text media.
program.splice(1932,1946-1932,'local.get 2','local.get 5',invoke('artifact.request'),'local.set 0');
const resume=lib.kernel.functions[415];
if(createHash('sha256').update(resume.body).digest('hex')!=='d304c718fef403b0ecd2231b457a67cba6d49c00699d0264d94202d2c86ceafa')
 throw Error('Unexpected artifact continuation ABI');
const continuation=resume.body.split('\n');
// This check used to inspect a 96 KiB prefix. Bind the document and
// rule table to the complete-document contract and retain the existing finding.
continuation.splice(15962,16009-15962,'local.get 10','local.get 2',invoke('standards.document'),
  'call 12','local.set 7','i32.const 0','local.set 0','local.get 7','br_if 1');
continuation.splice(13415,13591-13415,'local.get 0','i32.const 0','i32.load offset=1462456',invoke('artifact.inspect'));
// The model returns the signing effect. Before dispatch the host supplies
// a public key and a signature to the generated envelope projection.
if(continuation[5869]!=='call 440'||continuation.filter(x=>x==='call 440').length!==1||
   continuation[5925]!=='i32.const 46')throw Error('Draft anchor caller changed');
continuation[5869]=invoke('draft.anchor','vvv');
continuation.splice(5882,42,'local.get 4','local.set 0');
// Mode 65 seals the pending proof in the request's own memory. Mode 67
// consumes it once. No external argument can supply the verification result.
const clear=['i32.const 0','i32.const 0','i32.store offset=1462436'];
const verdict=[ 'i32.const 0','i32.load offset=1462500','i32.const 0','i32.load offset=1462184',
 invoke('release.artifactVerdict','vvv'),
 'i32.const 0','i32.const 0','i32.store offset=1462184',
 'i32.const 0','i32.const 0','i32.store offset=1462500'];
continuation.splice(5012,5135-5012,...clear,
 'i32.const 0','local.get 0','i32.const 0','i32.load offset=1462184',invoke('release.candidateProof'),
 'local.tee 2','i32.store offset=1462500','local.get 2','if',
 'i32.const 0','i32.const 67','i32.store offset=1462436',
 'local.get 2',invoke('release.proofEffect','v'),'local.set 0','else',
 'i32.const 0',...verdict,'local.set 0','end','br 69');
// The response model returns a singleton for every selected effect, including
// a null effect. Only an absent selection reaches the remaining handlers.
// Remove the original cases and tail-shared returns, preserving nesting
// depths used by the still-unmigrated branches of the sealed jump table.
const retire=(a,b,...body)=>{
 if(continuation[a-1]!=='end'||continuation[b]!=='end')throw Error('Unrecognized response layout '+a);
 continuation.splice(a,b-a,...body);
};
if(continuation.length!==17131 || continuation[591]?.split(' ')[0]!=='br_table')throw Error('Response table drift');
retire(17064,17125,'unreachable'); // standards failure
retire(16983,17063,'unreachable'); // resource
retire(16972,16982,'unreachable'); // compiled artifact return
retire(12062,12117,'unreachable'); // authorization
retire(12006,12061,'unreachable'); // exchange
retire(593,664,'unreachable'); // compiled artifact update
if(continuation[17126-79-9-54-54-70-60]!=='local.get 1')throw Error('Response epilogue drift');
continuation.splice(7,531-7,
 'i32.const 0','i32.load offset=1462436','local.tee 2','call 28','local.get 0',invoke('edge.resume'),
 'local.tee 3','if','local.get 3','i32.const 0','call 20','local.set 0','br 2','end');
resume.body=continuation.join('\n');
dispatch.body=program.join('\n');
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
write('build/runtime.json',lib);
model.library='blake3:'+Buffer.from(blake3(fs.readFileSync('build/runtime.json'))).toString('hex');
write('build/source.json',model);
