import {templateEnd} from './unused-data.mjs';
import {editedGuards} from './testnet-receipt-editor.mjs';
import {sharedGuards} from './testnet-result-model.mjs';
import {ledgerBinding} from './testnet-lifecycle.mjs';
import {expandAssetLookup,revisionMutation} from './rebind.mjs';
import {measureMutation} from './measure.mjs';
import {factorMutation} from './factor.mjs';
import {catalogLayout,corePort,isCore,evaluatorPort} from './core.mjs';
import {originSource} from './modeled-origin.mjs';
import {assemblySlots,writerPorts,renderWriter} from './assembly-rules.mjs';
import {readMutation} from './read-service.mjs';
import {projection} from './authoring.mjs';
import {generationLinks} from './generation.mjs';
import {assertPlanCatalog} from './expressions.mjs';
import {unpack} from './unpack.mjs';
import {canonical as canonicalDocument} from './canonical.mjs';
import {resultProjection} from './results.mjs';
import {parameters} from './parameters.mjs';
import {renderField,archive} from './render.mjs';
import {encodeMedia} from './formats.mjs';
import {guest,guestExports} from './guest.mjs';
import {verificationBatch} from './subjects.mjs';
import {language} from './languages.mjs';
import {observations} from './observers.mjs';
import {contracts} from './contracts.mjs';
import {reviewedRule} from './compact-image.mjs';
import {presencePorts,withoutPresence} from './combined-image.mjs';
import {synthesize} from './plane.mjs';
// Reference compiler for independent reconstruction with wasm-tools. Only declarative
// projections are accepted. The assembler never reads instructions from these slots.
import fs from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
import {documentPorts} from "./asset-ports.mjs";
const basePorts=JSON.parse(fs.readFileSync(new URL('../bootstrap/ports.json',import.meta.url)));
import {context,bits,cells} from './contexts.mjs';
export function services(kernel,source,documents=false){
 const factor=documents?.factor;
 const writer=['writer-trial','components-trial','core-trial','evaluator-trial'].includes(documents?.profile)?documents.profile:false;
 const values=!!writer||documents?.profile==='values-trial';
 const diagnostic=values||documents?.profile==='diagnostic-trial';
 const linked=diagnostic||documents?.profile==='linked-trial';
 const planProfile=linked||documents?.profile==='plan-trial';
 const readEdits=planProfile||documents?.profile==='read-trial'?documents.edits:undefined;
 if(readEdits)documents='audit';
 const auditProfile=documents==='audit',workspace=auditProfile||documents==='workspace',publication=workspace||documents==='publication';
 // Read the rules of the combined image as reviewed, and lower them as installed.
 const combined=factor?.combined,view=combined?withoutPresence(kernel,factor):{kernel,factor};
 const declared=documents?documentPorts(basePorts,view.kernel,source.runtime.services,source.runtime,documents,readEdits,planProfile,linked,diagnostic,values,writer,view.factor):basePorts;
 if(combined)presencePorts(declared,kernel,combined.callers,factor?.studioImage);
 // The rules above are pinned as reviewed. Emit them at the reviewed origin.
 let installed=combined?.rules;
 if(factor?.origin){
  if(installed)installed=originSource({...source,runtime:{...source.runtime,services:installed}},factor.origin).runtime.services;
  source=originSource(source,factor.origin,kernel.functions,Object.values(declared));
 }
 const {runtime,models,version}=source;
 kernel.globals.push(0); // Recursion guard for Testnet revalidation.
 assert.equal(runtime.type,'prism.runtime.projections.v1');
 const rules=runtime.services;
 const catalogOutput=rules['compiler.intrinsicCatalog'].output;
 const catalogData=auditProfile?{...catalogOutput.$let[1].$with[0].$data,...catalogOutput.$let[0][1].$data}:catalogOutput.$data;
 assertPlanCatalog(catalogData,documents,planProfile,linked);

 const registryWidths=JSON.parse(fs.readFileSync(new URL('../bootstrap/terms.json',import.meta.url))).widths;
 assert.deepEqual(kernel.contextCells,cells);
 const refs=new Map();
 const installerOutput=rules['compiler.installProjection']?.output;
 const activeInstaller=factor?.measures?installerOutput.$branch[2]:installerOutput;
 const projectionRuntime=readEdits?{...runtime,services:{...rules,
   'compiler.installProjection':{output:factor?activeInstaller.$branch[2].$branch[2]:activeInstaller.$branch[2]}}}:runtime;
 const ports={},extensions=Object.entries(declared).filter(([id])=>id.startsWith('extension:'));
 for(const prop of ['guestExports','spanTable','fieldTraversal','adapterPlan','expressionPlan',...(publication?['mediaColumns','renderRoles']:[]),...(workspace?['verificationSubjects']:[]),...(auditProfile?['auditClauses']:[]),...(planProfile?['planPolicy']:[])])if(Object.hasOwn(runtime,prop)){
   const {binding,definition,property,slot}=projection(runtime[prop],projectionRuntime);
   assert.equal(property,prop);
   assert.deepEqual(rules[binding.service],definition);
   assert.deepEqual(kernel.functions[slot],binding);
   const {type,derive,...port}=binding;
   ports[slot]=port;
 }
 for(const [key,row] of Object.entries(declared)){
   if(key.startsWith('compiler:')){
     const {signature,occurrence,count,symbol,verifiedSignature,...definition}=row;
     if(definition.observers?.advance){
       assert.deepEqual(definition.observers,{advance:{target:'workspace_transition',signature:'ii',result:'integer'}});
       assert.ok(['compiler.runMachine','compiler.testMachines'].includes(definition.service));
       const slots=kernel.functions.flatMap((fn,i)=>fn.derive==='builtInPrisms.uml'?[i+kernel.imports.length]:[]);
       assert.equal(slots.length,1);
       assert.deepEqual(kernel.exports.filter(x=>x[0]==='workspace_transition'),[['workspace_transition',0,slots[0]]]);
       definition.observers={advance:{...definition.observers.advance,target:slots[0]}};
     }
     if(verifiedSignature)assert.match(verifiedSignature,/^[a-f0-9]{64}$/);
     assert.equal(key,'compiler:'+definition.service);
     const text=canonicalDocument(rules[definition.service]);
     assert.ok(definition.layouts.includes(catalogLayout(Buffer.from(blake3(Buffer.from(text))).toString('hex'))));
     const entries={'compiler.start':'$workspace_init','compiler.continue':'$workspace_step','compiler.finish':'6kernel8response'};
     if(Object.hasOwn(entries,definition.service)){
       const offset=templateEnd+5*1048576+65536+8388608;
       assert.deepEqual(definition.changes,{compileId:['handle','id'],compileArgs:['handle','args'],compileIndex:['flag','index'],compileRecord:['handle','record']});
       definition.changes={compileId:['handle',offset],compileArgs:['handle',offset+4],compileIndex:['flag',offset+8],compileRecord:['handle',offset+12]};
       if(definition.service==='compiler.start'){
         assert.deepEqual(definition.observers,{record:{target:'5draft9requested',signature:'v',result:'outcome'}});
         const slots=kernel.functions.flatMap((f,i)=>f.service==='compiler.recordRequest'?[i+kernel.imports.length]:[]);
         assert.equal(slots.length,1);definition.observers={record:{target:slots[0],signature:'v',result:'outcome'}};
       }
       if(definition.service==='compiler.continue'){
         assert.ok(!definition.observers);
         assert.ok(definition.dependencies.includes('compiler.generate'));
       }
     }
     const records={...entries,'compiler.recordId':'5draft9record_id','compiler.recordRequest':'5draft9requested',
       'compiler.recordBatch':'5draft8is_index','compiler.recordIndex':'5draft6narrow','compiler.recordReply':'5draft7accepts'};
     if(Object.hasOwn(records,definition.service)) assert.equal(symbol,records[definition.service]);
     else if(symbol)assert.match(symbol,/^(9workspace|6kernel|8assemble|8Compiler|6Writer)[0-9A-Za-z_]+$/);
     else{
       assert.match(signature,/^[a-f0-9]{64}$/);
       assert.ok(Number.isInteger(occurrence)&&occurrence>=0&&occurrence<count);
     }
     if(definition.action==='textResult'){
       const start=templateEnd;
       const large=definition.service==='compiler.workspaceText';
       assert.equal(definition.capacity,large?8388608:1048576);
       // The workspace text area now precedes all four request slots
       // shared by the exported entry points.
       const boundary=start+5*1048576+65536;
       for(const [name,operation] of [['edge_init','store'],['edge_step','load']]){
         const entries=kernel.exports.filter(e=>e[0]===name&&e[1]===0);
         assert.equal(entries.length,1);
         const fn=kernel.functions[entries[0][2]-kernel.imports.length];
         assert.equal(fn.service,operation==='store'?'compiler.start':'compiler.continue');
         assert.deepEqual(fn.changes.compileId,['handle',boundary+8388608]);
         assert.deepEqual(fn.changes.compileArgs,['handle',boundary+8388612]);
       }
       definition.buffer=large?boundary:start;
     }
     const slot=kernel.functions.findIndex(f=>f.service===definition.service);
     assert.ok(slot>=434&&slot<kernel.functions.length-extensions.length&&!ports[slot]);
     ports[slot]=definition;
   }else if(!key.startsWith('extension:'))ports[key]=generationLinks(kernel,row,false,false,writer==='evaluator-trial');
 }
 for(const [i,[key,definition]] of extensions.entries()){
   assert.equal(key,'extension:'+definition.service);
   const slot=kernel.functions.length-extensions.length+i;
   assert.equal(ports[slot],undefined);ports[slot]=generationLinks(kernel,definition,documents,isCore(writer),writer==='evaluator-trial');
 }
 if(writer)for(const {slot,type,port,definition} of writerPorts(rules['compiler.intrinsicCatalog'],rules,writer)){
   assert.equal(ports[slot],undefined);
   assert.deepEqual(rules[port.service],definition);
   assert.deepEqual(kernel.functions[slot],{type,derive:'projection',...port});
   ports[slot]=port;
 }
 if(isCore(writer))for(const describe of writer==='evaluator-trial'?[corePort,evaluatorPort]:[corePort]){
   const {slot,type,port}=describe(kernel,rules);
   assert.equal(ports[slot],undefined);
   assert.deepEqual(kernel.functions[slot],{type,derive:'projection',...port});
   ports[slot]=port;
 }
 const methods=kernel.functions.map((f,i)=>[i,f]).filter(([,f])=>f.derive==='projection');
 assert.deepEqual(methods.map(x=>String(x[0])),Object.keys(ports));
 assert.deepEqual(Object.keys(rules).sort(),methods.map(([,f])=>f.service).sort());
 for(const [slot,f] of methods){
   const {seed,...definition}=ports[slot];
   const {type,derive,...actual}=f;
   assert.deepEqual(actual,definition);
   if(['compiler.installProjection','compiler.emitLiteral','compiler.emitSpan','compiler.guestProgram','compiler.guestOperator','compiler.guestModule','compiler.guestBytes','compiler.mediaProgram','compiler.sample','compiler.mediaBlock','compiler.pngProgram','compiler.midiProgram','compiler.waveProgram','compiler.markupProgram','compiler.formProgram','compiler.archiveProgram','compiler.archiveRecord','compiler.treeProgram','compiler.emitProgram','compiler.programStep','compiler.grammar','compiler.language','compiler.words','compiler.actionInstruction','compiler.emitAction','compiler.actionSelection','compiler.actionPolicy','compiler.actionConstraints','compiler.lexicon','compiler.spanPrograms','compiler.bytePredicate','compiler.byteClasses','compiler.vocabulary','compiler.portableTables','compiler.planeInstruction','compiler.planeDocument','compiler.planeProgram','compiler.planeFields','compiler.compileService','compiler.servicePrograms','compiler.replay','compiler.editOne','compiler.instructions','compiler.vectorClosure','compiler.vectorPredicate','compiler.vectorPrograms','compiler.machineProgram','compiler.part','compiler.generate','compiler.configure','compiler.lower','compiler.inspect','compiler.publish','syntax.workspaceTitle',"compiler.byteSequence","compiler.driverModule","key.namespaceCommit", "key.namespaceCiphertext", "key.draftInbox", "key.admissionController", "key.accountHandle", "key.accountKey", "key.sealedDraft", "syntax.domain","response.dispatch", "response.bundlePart", "response.assembly", "response.scope", "response.edit", "response.cache", "response.drafts", "response.readDrafts", "response.listEntry", "response.open", "response.ack", "response.anchored", "response.delta", "response.handoff", "response.profile", "response.accounts", "response.agents", "response.identity", "response.account","response.token", "response.bearer", "response.google", "response.grant", "response.json", "response.revision", "response.owner", "response.list", "response.candidate", "response.links", "response.history", "response.commit", "response.receipt", "response.enroll","response.rules", "response.catalog", "response.context", "response.documents", "response.plane", "response.snapshot", "response.artifact", "response.runtime", "response.surface", "response.media", "response.preview", "response.flow", "response.causal",'admission.failure','admission.proof','admission.anchor','admission.anchors',"ingress.request" , "ingress.client", "ingress.authorize", "ingress.exchange", "ingress.bearer", "ingress.mcp", "ingress.graph",'namespace.prepare','namespace.visible','namespace.history','namespace.resolve','namespace.resume','draft.open',"ledger.resume" , "ledger.bootstrap", "ledger.identity", "ledger.index", "ledger.entries", "ledger.integrate", "ledger.replay", "ledger.candidate", "ledger.prepare", "ledger.signature", "ledger.receipt", "ledger.delivery", "ledger.chunkIndex", "ledger.chunkEntries", "ledger.assemble", "ledger.staged", "ledger.counter", "ledger.artifact", "ledger.head", "ledger.tags", "ledger.closure", "ledger.coverage", "ledger.admit", "ledger.review", "ledger.publish", "ledger.submit",'gateway.welcome','gateway.discovery','gateway.graph','gateway.request','codec.release','release.markup','release.script','release.artifact','release.manifest','release.snapshot','release.bundle','ledger.snapshot','ledger.advance','ledger.proposal','ledger.workspace','ledger.route','release.evaluate','release.agentProof','release.chunk','release.submit','codec.chunkLength','workspace.restore','workspace.catalog','workspace.visible','workspace.agent','workspace.query','workspace.fields','workspace.inventory','workspace.read','access.effectiveRank','workspace.apply','release.prepareDelta','admission.readVerdict','release.prepare','admission.resume','admission.annotate','codec.unpack','stage.head','stage.document','admission.stage','graph.project','graph.operation','syntax.asciiLetters','admission.match','admission.payload','syntax.clientHost','syntax.numericLabel','syntax.clientUri','oauth.clientUrl','draft.seal','draft.write','protocol.replay','standards.audit','standards.report','graphql.accountWrite','graphql.enrollment','graphql.account','graphql.publish','graphql.commit','graphql.drafts','graphql.resources','graphql.dispatch','graphql.catalog','graphql.release','graphql.flow','graphql.media','graphql.runtime','draft.document','draft.artifact','mcp.draft','mcp.compiler','capability.prepare','flow.inspect','flow.request','mcp.dispatch','mcp.execute','mcp.initialize','mcp.access','edge.response','admission.markup','admission.delta','delta.operation','delta.target','delta.patterns','delta.graph','agent.revisionAccess','agent.permit','syntax.revisionUuid','syntax.executable','admission.jsonClosure','mcp.compatibility','codec.frameLength','codec.frameChecksum','emission.stage','admission.rule','edge.resume','edge.authorize','edge.discovery','resource.resolve','release.fault','release.review','release.acknowledge','oauth.permits','oauth.validScope','oauth.session','oauth.assessClient','syntax.oauthPort','syntax.pkceVerifier','oauth.authorize','oauth.exchange','oauth.checkClient','release.checkArtifacts','release.readCandidate','release.candidateProof','release.proofEffect','release.artifactVerdict','delegation.verify','syntax.handleCharacters','account.links','account.handle','capability.allowsUri','capability.covers','capability.verify','draft.entry','draft.anchor','draft.write'].includes(f.service)){
     const text=canonicalDocument(rules[f.service]);
     assert.deepEqual(definition.layouts,[Buffer.from(blake3(Buffer.from(text))).toString('hex')]);
   }
   const [params,results]=kernel.types[type];
   assert.equal(params.length,f.kinds.replace(/[sS]/g,'xx').length);
   assert.equal(results.length,writer&&['componentSection','assembleImage','expandPlan'].includes(f.action)?0:writer&&assemblySlots.includes(slot)?Number(slot===529||slot===594):Number(!['append','appendItems','result','publishItem','textResult','lookup','cursorLookup','appendTo','assign','extend','extendWhen','audit','pair','variants','classify','diagnose','apply','mergeBy','frame','indexedFrame'].includes(f.action)));
   assert.equal(rules[f.service].action,f.action);
   if(f.service==='edge.discovery'){
     const dest=f.destinations.json;
     assert.deepEqual(dest,{target:kernel.imports.length+kernel.functions.findIndex(row=>row.service==='http.json'),signature:'ivs00',result:'value'});
   }
   refs.set(f.service,{id:kernel.imports.length+slot,arity:params.length,action:f.action,kinds:f.kinds});
 }
 const index=Object.fromEntries(models['/mcp-snapshot.json'].prismSummaries.map(row=>[row.prism,row]));
 const inputs={identityKeys:source.graph.identityKeys,identityIssuer:runtime.issuer,prismIndex:index,flowControl:models['/artifacts/flow-control-model.json'],...models['/artifacts/oauth-protocol-model.json'],parentRevision:source.parentRevision,specVersion:version,kernelVersion:models['/artifacts/edge-kernel-manifest.json'].admissionKernelVersion};
 for(const name of ['operationVocabulary','mandatoryFacets']){
   const entries=models['/mcp-manifest.json'].graphqlSchema[name];
   assert.ok(Array.isArray(entries)&&entries.length);inputs[name]=entries;
 }
 inputs.closureGates=models['/artifacts/agent-operating-context.json'].closureGates;
 const standards=models['/artifacts/standards-catalog.json'].standards;
 inputs.standardIds=standards.map(row=>row.id);
 assert.equal(new Set(inputs.standardIds).size,standards.length);
 inputs.validatorBindings=Object.fromEntries(standards.map(({id,validatorPackage,validatorKind,validatorIntegrity})=>[id,
   {validatorPackage,validatorKind,...(validatorKind==='w3c-wasm-portable-no-sign-ext'?{}:{validatorIntegrity})}]));
 const entries=Object.values(index);
 const def={...models['/artifacts/agent-operating-context.json'],prismCount:entries.length,allPrismsInSpec:entries.every(r=>r.inSpec===true),machineJourneys:models['/mcp-manifest.json'].machineJourneys,workspaceGraph:source.graph,specVersion:version,admissionKernelVersion:inputs.kernelVersion};
 assert.equal(def.layers.agentProfile,'anonymous');
 delete def.kappa;
 const {profileSources,fallback}=runtime.agentContext;
 assert.equal(fallback,'anonymous');
 const sources={sovereign:[1462216,1462212],federated:[1462236,1462352],certificate:[0,691348]};
 assert.deepEqual(profileSources.toSorted(),Object.keys(sources).sort());
 const {fields,identity,namespace,collection}=runtime.resources;
 assert.deepEqual(fields,['prism','version','title','uri','operator','standards','intentContract']);
 assert.equal(collection,'builtInPrisms');
 assert.equal(namespace,'uor://prism/prisms/');
 assert.equal(identity.contract,'uor://prism/prisms/user');
 assert.equal(identity.projection,'uor://uor/prisms/namespace-identity');
 assert.equal(identity.decision,'adr-0021-cross-os-user-interoperability');
 const cases=models['/artifacts/console-ui-model.json'][collection].map(spec=>{
   assert.ok(spec.builtIn&&spec.uri.startsWith(namespace)&&spec.operator===spec.uri+'/operator');
   const doc={type:'prism.contract.v1',...Object.fromEntries(fields.map(k=>[k,spec[k]]))};
   if(spec.uri===identity.contract)doc.identity=identity;
   const canonical=JSON.stringify(doc,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
   doc.kappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical))).toString('hex');
   return doc;
 });
 inputs.publicContracts=cases;
 if(factor?.standardsCoverage)inputs.standardsCoverage=source.graph.authoring.verification.verification;
 if(factor?.resultModel){
   const {namedBuild,namedObservation}=factor.receiptEditor?editedGuards(source.graph.authoring):sharedGuards();
   inputs.testnetResultGuards={namedBuild,namedObservation};
 }
 if(factor?.lifecycleModel)inputs.testnetLedger=ledgerBinding(source.graph.authoring.testnetLifecycle);
 inputs.profileSources=profileSources;
 inputs.operatingContext=def;
 if(factor?.parts){
   const {workspaceGraph,...profile}=def;
   const {authoring,...shape}=workspaceGraph;
   Object.assign(inputs,{operatingContext:profile,workspaceShape:shape,workspaceAuthoring:authoring});
 }
 let address=65536*kernel.pages;const documentBuffer=address+10*65536;kernel.pages+=26;
 const pool=new Map();
 const constant=s=>{
   if(!pool.has(s)){
     const data=Buffer.from(s).toString('latin1');
     assert.ok(data.length<=65536&&address+data.length<=documentBuffer);
     kernel.data.push([address,data]);
     pool.set(s,'i32.const '+address+' i32.const '+data.length+' call 15');
     address+=data.length;
   }
   return pool.get(s);
 };
 for(const [slot,f] of methods){
   const {inputs:names,output,action}=(installed??rules)[f.service];
   const locals=[],wat=[];
   let next=0;
   assert.equal(new Set(names).size,names.length);
   assert.equal(names.length,f.kinds.length);
   const bindings=new Map(names.map((name,j)=>{
     const type=f.kinds[j],pos=next;
     next+=/[sS]/.test(type)?2:1;
     const suffix={d:'i32.load',v:'',b:'call 24',i:'call 28',t:'call 45',s:'local.get '+(pos+1)+' call 15',S:'local.get '+(pos+1)+' call 15 i32.const 0 local.get '+(pos+1)+' select'};
     return [name,'local.get '+pos+' '+suffix[type]];
   }));
   const temp=()=>{locals.push('i32');return next++};
   const push=(...items)=>wat.push(...items);
   const observe=observations({emit,push,temp,bindings,fields,constant,f,documentBuffer});
   // verifyMeasures has already reconstructed these exact definitions and slots.
   const calculation=factor?.measures?.[slot-809];
   const measureReduction=calculation&&['measure.dependencies','measure.arguments'].includes(calculation.control)
     &&f.service==='compiler.measure.'+calculation.value.split(' ')[0]?rules[f.service].output.$reduce:undefined;
   const {scan,audit}=contracts({reviewed:reviewedRule(f,factor?.studioImage),browserGuards:factor?.browserGuards,resultModel:factor?.resultModel,rebind:factor?.rebind,sealed:['protocol','sealed'].includes(factor?.statementChecks),relations:factor?.relations,manifest:factor?.manifest,measureReduction,push,constant,bindings,emit,temp,self:slot+kernel.imports.length,service:f.service,sink:f.sink??1});
   function fields(object){
     for(const [key,value] of Object.entries(object)){
       assert.ok(!key.startsWith('$')&&!['constructor','prototype','__proto__'].includes(key));
       if(value?.$optional!==undefined){
          const obj=temp(),v=temp();push('local.set',obj);
          emit(value.$optional);
          push('local.tee',v,'if local.get',obj,constant(key),'local.get',v,'call 10 drop end local.get',obj);
       }else{push(constant(key));emit(value);push('call 10')}
     }
   }
   function emit(node){
     if(typeof node==='string')return push(constant(node));
     if(typeof node==='number'||typeof node==='boolean')return push('i32.const',Number(node),'call',typeof node==='boolean'?24:28);
     if(Array.isArray(node)){push('call 14');for(const v of node){emit(v);push('call 18')}return}
     const [op]=Object.keys(node);
     if(!op?.startsWith('$')){push('call 4');fields(node);return}
     assert.equal(Object.keys(node).length,1);
     const x=node[op];
     switch(op){
       case '$encodeBytes':case '$decodeText':{
         assert.ok(f.service==='artifact.range'||(op==='$encodeBytes'&&['compiler.mediaBlock','compiler.guestBytes'].includes(f.service)));emit(x);
         if(op==='$decodeText')push('i32.const 0 i32.const 1 call 19');
         else{
           const data=temp();
           push('local.tee',data,'call 13 i32.const 6 i32.eq if local.get',data,'i32.const 0 call 22 local.set',data,
                'else i32.const 0 local.set',data,'end local.get',data);
         }
         break;
       }
       case '$byteRange':{
         assert.equal(f.service,'artifact.range');assert.equal(x.length,3);
         const data=temp(),start=temp(),size=temp(),end=temp(),result=temp();
         emit(x[0]);push('local.set',data);emit(x[1]);push('call 12 local.set',start);emit(x[2]);push('call 12 local.set',size);
         push('i32.const 0 local.set',result,'block local.get',data,'call 13 i32.const 6 i32.ne br_if 0',
             'local.get',start,'local.get',data,'call 1 i32.gt_u br_if 0 local.get',size,'i32.const 0 i32.lt_s br_if 0',
             'local.get',data,'local.get',start,'local.get',start,'local.get',size,'i32.add local.tee',end,
             'local.get',data,'call 1 local.get',end,'local.get',data,'call 1 i32.lt_u select call 2 local.set',result,'end local.get',result);
         break;
       }
       case '$blocks':{
         const utf=f.service==='compiler.handoff';
         if(utf){assert.ok(f.layouts);assert.equal(x.length,3);assert.equal(x[2],'utf8');}
         else{assert.ok(['compiler.part','compiler.chunks','emission.stage'].includes(f.service));assert.equal(x.length,2);}
         const bytes=temp(),width=temp(),offset=temp(),list=temp(),part=temp();
         emit(x[0]);push('local.set',bytes);emit(x[1]);push('call 12 local.set',width);
         push('i32.const 0 local.set',offset,'call 14 local.set',list,'block',
           'local.get',bytes,'call 13 i32.const 6 i32.ne br_if 0',
           'local.get',bytes,'call 1 i32.const 8388608 i32.gt_u br_if 0',
           'local.get',width,'i32.const 1024 i32.lt_s br_if 0',
           'local.get',width,'i32.const 60000 i32.gt_s br_if 0 loop',
           'local.get',bytes,'local.get',offset,'local.get',offset,'local.get',width,
           'i32.add');
         if(utf){
           const cursor=temp();
           push('local.set',cursor,'block loop local.get',cursor,'local.get',bytes,'call 1 i32.ge_u br_if 1',
             'local.get',cursor,'local.get',offset,'i32.le_u br_if 1',
             'local.get',bytes,'local.get',cursor,'local.get',cursor,'i32.const 1 i32.add call 2',
             'i32.const',documentBuffer,'i32.const 1 call 9 i32.const 1 i32.ne if call 14 local.set',list,'br 4 end',
             'i32.const',documentBuffer,'i32.load8_u i32.const 192 i32.and i32.const 128 i32.ne br_if 1',
             'local.get',cursor,'i32.const 1 i32.sub local.set',cursor,'br 0 end end local.get',cursor);
         }
         push('call 2 local.tee',part,'call 13 i32.const 6 i32.ne if call 14 local.set',list,'br 2 end',
           'local.get',list,'call 4',constant('offset'),'local.get',offset,'call 28 call 10',
           constant('data'),'local.get',part,'call 10 call 18 drop',
           'local.get',offset);
         if(utf)push('local.get',part,'call 1 i32.eqz if call 14 local.set',list,'br 2 end local.get',part,'call 1');
         else push('local.get',width);
         push('i32.add local.tee',offset,'local.get',bytes,
           'call 1 i32.lt_s br_if 0 end end local.get',list);
         break;
       }
       case '$reduce':case '$total':case '$flatMap':case '$indexBy':case '$latest':case '$maximum':case '$closure':case '$map':case '$grow':case '$filter':case '$some':case '$every':case '$count':case '$find':scan(op.slice(1),x);break;
       case '$filterSpan':{
         assert.ok(f.layouts&&f.kinds==='s');
         assert.equal(x.field,'source');
         const names=x.states.map(row=>row.name);
         assert.equal(new Set(names).size,names.length);assert.ok(names.length&&names.length<=16);
         const emitCode=({next,emit})=>{
           const ix=names.indexOf(next),code=['skip','copy','lower','space','equals'].indexOf(emit);
           assert.ok(ix>=0&&code>=0);
           return String.fromCharCode(8*ix+code);
         };
         const transitions=x.states.map(({otherwise,rules})=>{
            const table=Array(128).fill(emitCode(otherwise));
            assert.ok(rules.length<=24);
            for(const r of rules)for(const c of r.chars){assert.ok(c.charCodeAt(0)<127);table[c.charCodeAt(0)]=emitCode(r)}
            return table.join('');
         }).join('');
         const [base,i,state,n,b,emission]=Array.from({length:6},()=>temp());
         const dst=documentBuffer+262144;
         const read=k=>'local.get '+k,set=k=>'local.set '+k;
         push(constant(transitions).replace(/ call 15$/,''),'drop',set(base),'local.get 1 i32.const 262144 i32.gt_u if i32.const 0 return end');
         for(const k of [i,state,n])push('i32.const 0',set(k));
         push('block loop',read(i),'local.get 1 i32.ge_u br_if 1 local.get 0',read(i),'i32.add i32.load8_u',set(b),
           read(base),read(state),'i32.const 7 i32.shl i32.add',read(b),'i32.const 127',read(b),'i32.const 127 i32.lt_u select i32.add i32.load8_u local.tee',emission,
           'i32.const 3 i32.shr_u',set(state),read(emission),'i32.const 7 i32.and local.tee',emission,'if',read(emission),'i32.const 2 i32.eq if',
           read(b),'i32.const 65 i32.sub i32.const 26 i32.lt_u if',read(b),'i32.const 32 i32.add',set(b),'end end');
         for(const [mode,c]of [[3,32],[4,61]])push(read(emission),'i32.const',mode,'i32.eq if i32.const',c,set(b),'end');
         push(read(n),read(b),'i32.store8 offset='+dst,read(n),'i32.const 1 i32.add',set(n),'end',read(i),'i32.const 1 i32.add',set(i),'br 0 end end',
           'i32.const',dst,read(n),'call 15');
         break;
       }
       case '$sections':{
         assert.ok(['admission.markup','release.markup'].includes(f.service));assert.ok(f.layouts);
         const {field,open,close,assignment,select,ignore,delimiters,quotes}=x;
         assert.deepEqual(x,{field,open,close,assignment,select,ignore,delimiters,quotes});
         const ref=bindings.get(field).match(/^local.get (\d+) local.get (\d+) call 15$/);
         assert.ok(ref);
         const base=Number(ref[1]),size=Number(ref[2]);
         assert.ok(select.length&&select.length<=16&&ignore.length<=8&&ignore.every(pair=>pair.length===2));
         assert.ok(delimiters.length&&delimiters.length<=8&&quotes.length&&quotes.length<=4);
         assert.ok([open,close,assignment,...quotes,...delimiters].every(b=>Number.isInteger(b)&&b>0&&b<=127));
         const list=temp(),pos=temp(),active=temp(),begin=temp(),matched=temp(),b=temp(),q=temp(),names=temp(),state=temp(),start=temp(),stop=temp();
         const get=i=>'local.get '+i,set=i=>'local.set '+i,c=i=>'i32.const '+i;
         const advance=[get(pos),'i32.const 1 i32.add',set(pos)];
         const member=values=>values.flatMap((v,i)=>[get(b),c(v),'i32.eq',...(i?['i32.or']:[])]);
         push('call 14',set(list),c(0),set(pos),c(0),set(active),'block loop',get(pos),get(size),'i32.ge_u br_if 1',
           get(base),get(pos),'i32.add',get(size),get(pos),'i32.sub',c(open),'call 109',get(pos),'i32.add',set(pos),
           get(pos),get(size),'i32.ge_u br_if 1',get(base),get(pos),'i32.add',set(begin),c(0),set(matched),'block');
         const excluded=ignore.flat();
         for(const [i,word] of excluded.concat(select).entries()){
           assert.match(word,/^[\x01-\x7f]{2,64}$/);assert.equal(word.charCodeAt(0),open);
           const skip=i<excluded.length;
           push(get(size),get(pos),'i32.sub',c(word.length),skip?'i32.ge_u':'i32.gt_u','if',get(begin),c(word.length),
             constant(word).replace(/ call 15$/,''),'i32.const 1 call 73 if');
           if(skip)push(get(active),c(1<<Math.floor(i/2)),i%2?'i32.const -1 i32.xor i32.and':'i32.or',set(active));
           else push(get(begin),'i32.load8_u offset='+word.length,set(b),...member(delimiters),get(active),'i32.eqz i32.and',set(matched));
           push('br 2 end end');
         }
         const is=n=>[get(state),c(n),'i32.eq'];
         const move=n=>[c(n),set(state)];
         const stopKey=[...is(1),'if',get(pos),set(stop),...move(2),'end'];
         push('end',get(matched),'if call 14',set(names),...move(0),c(0),set(q),...advance,'block loop',get(pos),get(size),'i32.ge_u br_if 1',
           get(base),get(pos),'i32.add i32.load8_u',set(b),get(q),'if',get(b),get(q),'i32.eq if',c(0),set(q),'end else',
           get(b),c(close),'i32.eq br_if 2',...member(delimiters),'if',...stopKey,...is(4),'if',...move(0),'end else',
           ...is(3),'if',get(names),get(base),get(start),'i32.add',get(stop),get(start),'i32.sub call 15 call 18 drop',...move(4),
           'else',get(b),c(assignment),'i32.eq if',...stopKey,...is(2),'if',...move(3),'end else',
           get(state),'i32.eqz',...is(2),'i32.or if',get(pos),set(start),...move(1),'end end end end',
           ...member(quotes),'if',get(b),set(q),...move(4),'end end',...advance,
           'br 0 end end',get(list),get(names),'call 18 drop end',
           ...advance,'br 0 end end',get(list));break;
       }
       case '$mask':{
         const operations={add:'i32.or',remove:'i32.const -1 i32.xor i32.and',intersect:'i32.and'};
         assert.ok(Object.hasOwn(operations,x[0])&&x.length===3);
         emit(x[1]);push('call 12');emit(x[2]);push('call 12',operations[x[0]],'call 28');break;
       }
       case '$reachable':{
         assert.equal(f.service,'delta.graph');assert.equal(x.length,4);assert.ok(f.layouts);
         assert.deepEqual(kernel.exports.filter(e=>e[0]==='evaluate_completeness_simd'),[['evaluate_completeness_simd',0,138]]);
         const masks=temp(),edges=temp(),roots=temp(),required=temp(),n=temp(),i=temp(),root=temp(),ok=temp(),missing=temp();
         const get=k=>'local.get '+k;
         [masks,edges,roots,required].forEach((k,j)=>{emit(x[j]);push('local.set',k)});
         push(get(masks),'call 1 local.tee',n,'i32.const 31 i32.gt_u if i32.const 0 return end i32.const 0 local.set',root,'i32.const 0 local.set',i,'loop');
         for(const [base,list] of [[8192,masks],[9216,edges]]){
           push(get(i),'i32.const 2 i32.shl',get(list),get(i),'call 20 call 12');
           if(list===masks)push(get(required),'call 12',get(i),get(n),'i32.lt_u select');
           push('i32.store offset='+base);
         }
         push(get(roots),get(i),'call 20 call 12 if i32.const 1',get(i),'i32.shl',get(root),'i32.or local.set',root,'end',
           get(i),'i32.const 1 i32.add local.tee',i,'i32.const 32 i32.lt_u br_if 0 end',
           get(n),'i32.const 8192',get(required),'call 12',get(root),'i32.const 9216 i32.const 10244 call 138 local.set',ok,
           'call 14 local.set',missing,'i32.const 0 local.set',i,'block loop',get(i),get(n),'i32.ge_u br_if 1',get(missing),
           get(i),'i32.const 2 i32.shl i32.load offset=10244 call 28 call 18 drop',get(i),'i32.const 1 i32.add local.set',i,
           'br 0 end end call 4',constant('complete'),get(ok),'call 24 call 10',constant('reachable'),
           'i32.const 0 i32.load offset=10240 call 28 call 10',constant('missing'),get(missing),'call 10');
         break;
       }
       case '$bitSet':{
         assert.equal(x.length,2);
         const index=temp();
         emit(x[0]);push('call 12');emit(x[1]);push('call 12 local.tee',index,'i32.shr_u i32.const 1 i32.and local.get',index,'i32.const 32 i32.lt_u i32.and call 24');
         break;
       }
       case '$keys':case '$integer':case '$length':case '$present':
         emit(x);push({$keys:'call 23',$integer:'call 12 call 28',$length:'call 1 call 28',$present:'call 13 i32.eqz i32.eqz call 24'}[op]);break;
       case '$atLeast':case '$greater':
         assert.equal(x.length,2);for(const y of x){emit(y);push('call 12')}
         push(op==='$atLeast'?'i32.ge_s':'i32.gt_s','call 24');break;
       case '$suffix':assert.ok(['resource.resolve','oauth.exchange'].includes(f.service));assert.equal(x.length,2);emit(x[0]);emit(x[1]);push('call 12 i32.const 2147483647 call 2');break;
       case '$split':assert.equal(x.length,3);emit(x[0]);emit(x[1]);push('i32.const',x[2]==='last'?-1:x[2],'call 11');break;
       case '$validDigest':{
         const scratch=['admission.sourceMarker','emission.matchChunk'].includes(f.service)?documentBuffer:1265552;
         assert.ok(['sha256','hex64','blake3'].includes(x[0]));
         if(x[0]!=='sha256')push('i32.const',scratch);
         emit(x[1]);push('i32.const',scratch,'i32.const 98304 call 0 call',{sha256:276,blake3:275,hex64:242}[x[0]],'call 24');break;}
       case '$groups':{
         assert.equal(x.length,2);assert.ok(Number.isInteger(x[1])&&x[1]>=1&&x[1]<=1024);
         const rows=temp(),index=temp(),group=temp(),result=temp();
         emit(x[0]);push('local.set',rows,'call 14 local.set',result,'i32.const 0 local.set',index);
         push('block local.get',rows,'call 13 i32.const 4 i32.ne br_if 0 loop local.get',index,'local.get',rows,
           'call 1 i32.ge_u br_if 1 local.get',index,'i32.const',x[1],'i32.rem_u i32.eqz if local.get',result,
           'call 14 local.tee',group,'call 18 drop end local.get',group,'local.get',rows,'local.get',index,'call 20 call 18 drop',
           'local.get',index,'i32.const 1 i32.add local.set',index,'br 0 end end local.get',result);
         break;
       }
       case '$model':{
         if(x==='standardsCoverage')assert.equal(f.service,'standards.report');
         if(x==='testnetResultGuards')assert.equal(f.service,'agent.workspace');
         const value=x==='workspaceCounts'&&f.service==='workspace.inventory'?{machineJourneysCount:models['/mcp-manifest.json'].machineJourneys.length,rankCount:models['/artifacts/uorc-rule-table-v1.json'].ranks.length}:x==='mcpInitialize'&&f.service==='mcp.initialize'?models['/mcp-manifest.json'].initialize:x==='appExports'&&f.service==='app.compile'?guestExports(rules):inputs[x];assert.ok(value);
         if(x==='closureGates')push('i32.const',value,'call 28');
         else if(typeof value==='string')push(constant(value));else push(constant(JSON.stringify(value)),'call 6');
         break;
       }
       case '$termOffset':{
         const terms=runtime.lexicon.terms,i=terms.indexOf(x);
         assert.ok(i>=0);
         const widths=registryWidths;
         push('i32.const',widths.slice(0,i).reduce((total,width)=>total+width+1,0),'call 28');break;
       }
       case '$namedResult':case '$graphField':{
         const which=op==='$namedResult'?'responseName':'graphField';
         assert.ok(f.context.includes(which));
         const result=temp(),name=temp();
         push('call 4 local.set',result,'block i32.const 0 i32.load offset='+context[which],'local.tee',name,
              'call 13 i32.const 3 i32.ne br_if 0 local.get',name,'call 1 i32.eqz br_if 0');
         for(const k of ['__proto__','constructor','prototype'])push('local.get',name,constant(k),'call 5 br_if 0');
         push('local.get',result,'local.get',name);emit(x);push('call 10 drop end local.get',result);break;
       }
       case '$context':
         if(['compileArgs','compileId','compileRecord','compileIndex'].includes(x)){
           assert.ok(f.context.includes(x));const [kind,address]=f.changes[x];
           push('i32.const 0',kind==='flag'?'i32.load8_u offset='+address+' call 24':'i32.load offset='+address);
           break;
         }
         if(x==='admissionRoute'){assert.ok(f.context.includes(x));push('i32.const 0 i32.load offset=1462468 call 28');break}
         if(x==='relayDirect'){assert.ok(f.context.includes(x));push('i32.const 0 i32.load offset=1462516 i32.eqz i32.eqz call 24');break}
         if(x==='metadataKind'){assert.ok(f.context.includes(x));push('i32.const 0 i32.load offset=1462424 call 28');break}
         if(x==='savedGraph'){assert.ok(f.context.includes(x));push('i32.const 0 i32.load offset=1462420 i32.eqz i32.eqz call 24');break}
         if(x==='directMode'){assert.ok(f.context.includes(x));push('i32.const 0 i32.load offset=1462320 i32.eqz i32.eqz call 24');break}
         if(x==='proposalRead'){assert.ok(f.context.includes(x));push('i32.const 0 i32.load offset=691372 i32.eqz i32.eqz call 24');break}
         if(x==="namespaceOperation"){assert.ok(f.context.includes(x));push("i32.const 0 i32.load offset=1462196 call 28");break;}
         if(x==="expectedArtifacts"){assert.ok(f.context.includes(x));push("i32.const 0 i32.load offset=1462432 call 28");break;}
         if(x==="edge.mask"){assert.ok(f.context.includes(x));push("i32.const 0 i32.load offset=1462396 call 28");break;}
         if(x==="edge.accountAction"){assert.ok(f.context.includes(x));push("i32.const 0 i32.load offset=1462228 call 28");break;}
         if(x==="edge.savedTransport"){assert.ok(f.context.includes(x));push("i32.const 0 i32.load offset=1462420 call 28");break;}
         if(x==="edge.accountProof"){assert.ok(f.context.includes(x));push("i32.const 0 i32.load offset=1462248 call 28");break;}
         if(x==="edge.chunk"){assert.ok(f.context.includes(x));push("i32.const 0 i32.load offset=1134476 call 28");break;}
         if(x==="edge.direct"){assert.ok(f.context.includes(x));push("i32.const 0 i32.load offset=1462320 call 28");break;}
         if(x==="edge.phase"){assert.ok(f.context.includes(x));push("i32.const 0 i32.load offset=1462436 call 28");break;}
         if(x==="ledgerPhase"){assert.ok(f.context.includes(x));push("i32.const 0 i32.load8_u offset=691324 call 28");break;}
         if(x==="operationCode"){assert.ok(f.context.includes(x));push("i32.const 0 i32.load8_u offset=691325 call 28");break;}
         if(Object.hasOwn(bits,x)){assert.ok(f.context.includes(x));push('i32.const 0 i32.load8_u offset='+bits[x],'i32.const 1 i32.and call 24');break}
         if(x==='omitAuthorization'){assert.ok(f.context.includes(x));push('i32.const 0 i32.load8_u offset=1462216 call 24');break}
         if(x==='verifiedCapability'){
           assert.ok(f.context.includes(x));push('i32.const 0 i32.load offset=1462496 i32.const 0 i32.const 0 i32.load8_u offset=1462288 select');break;
         }
         if(x==='clock'&&['response.edit','response.delta','response.profile'].includes(f.service)){assert.ok(f.context.includes(x));push('call 30 call 28');break;}
         if(x==='clock'&&['graphql.drafts','graphql.commit'].includes(f.service)){
           assert.ok(f.context.includes('clock'));push('call 30 call 28');break;
         }
         if(x==='clock'&&['draft.artifact','draft.document','mcp.draft'].includes(f.service)){
           assert.deepEqual(f.context.toSorted(),['clock','lookupKey','lookupUri']);push('call 30 call 28');break;
         }
         const mcpBrowser=factor?.studioImage==='07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416'||factor?.studioImage==='f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90';
         if(x==='clock'&&f.service==='oauth.exchange'){assert.deepEqual(f.context,mcpBrowser?['clock','refreshGrant','incoming']:['clock','refreshGrant']);push('call 30 call 28');break}
         if(x==='clock'){assert.deepEqual(f.context,f.service==='ingress.bearer'?(mcpBrowser?['clock','incoming']:['clock']):f.service==='ledger.replay'?['unverified','clock','workspaceDigest']:f.service==='capability.prepare'?['lookupUri','clock']:f.service==='capability.verify'?['clock','verifiedOidc','publisherUri','lookupUri']:['clock']);push('call 30 call 28');break}
         assert.ok(f.context.includes(x)&&Object.hasOwn(context,x));push('i32.const 0 i32.load offset='+context[x]);break;
       case '$input':assert.ok(bindings.has(x));push(bindings.get(x));break;
       case '$absent':assert.equal(x,true);push('i32.const 0');break;
       case '$branch':{
         assert.equal(x.length,3);const result=temp();
         emit(x[0]);push('call 12 if');emit(x[1]);push('local.set',result,'else');emit(x[2]);
         push('local.set',result,'end local.get',result);break;
       }
       case '$planFrame':{
         assert.equal(planProfile,true);assert.equal(f.service,'compiler.plan');assert.ok(f.layouts);assert.deepEqual(x,[]);
         push('call 4');
         for(const [key,offset] of Object.entries({widths:0,source:4,symbols:24,function:28,ports:36,locals:44,params:48,cells:60,traversal:92})){
           push(constant(key),'local.get 1 i32.load offset='+offset);
           if(key==='params')push('call 28');
           push('call 10');
         }
         break;
       }
       case '$auditFrame':{
         assert.equal(auditProfile,true);assert.equal(f.service,'compiler.auditRules');assert.ok(f.layouts);assert.deepEqual(x,[]);
         push('call 4');
         for(const [key,offset] of Object.entries({function:28,ports:36,forms:64,each:96}))
           push(constant(key),'local.get 1 i32.load offset='+offset,'call 10');
         for(const [key,offset] of Object.entries({slot:32,params:48,sink:56}))
           push(constant(key),'local.get 1 i32.load offset='+offset,'call 28 call 10');
         push(constant('next'),'local.get 1 i32.load offset=48 local.get 1 i32.load offset=44 call 1 i32.add call 28 call 10');
         break;
       }
       case '$subjectFrame':{
         assert.equal(workspace,true);assert.equal(f.service,'compiler.resolveSubjects');assert.ok(f.layouts);assert.deepEqual(x,[]);
         push('call 4',constant('function'),'local.get 1 i32.load offset=28 call 10',constant('source'),'local.get 1 i32.load offset=4 call 10');
         break;
       }
       case '$expressionFrame':{
         assert.equal(f.service,'compiler.expression');assert.ok(f.layouts);assert.deepEqual(x,[]);
         const counter=temp();
         push('local.get 1 local.get 1 i32.load offset=52 i32.const 1 i32.add local.tee',counter,'i32.store offset=52 call 4');
         for(const [key,offset] of [['function',28],['forms',64],['links',100]])
           push(constant(key),'local.get 1 i32.load offset='+offset,'call 10');
         push(constant('nodes'),'local.get',counter,'call 28 call 10');break;
       }
       case '$loweringFrame':{
         assert.ok(f.layouts&&['compiler.emitFields','compiler.adapterPlan'].includes(f.service));
         assert.deepEqual(x,[]);
         push('call 4');
         for(const [name,offset] of Object.entries({function:28,ports:36,forms:64,inputs:80,results:84,required:88}))
           push(constant(name),'local.get 1 i32.load offset='+offset,'call 10');
         break;
       }
       case '$literalFrame':case '$advanceFrame':{
         assert.ok(f.layouts&&['compiler.emitLiteral','compiler.emitSpan'].includes(f.service));
         assert.equal(f.kinds,'ppv');
         const base='local.get 1 i32.load offset=20 i32.const 655360 i32.sub';
         if(op==='$advanceFrame'){
           assert.deepEqual(x,{$get:[{$input:'pool'},'used']});
           push('local.get 1',base);emit(x);push('call 12 i32.add i32.store offset=16 i32.const 0');
         }else{
           assert.equal(x,true);
           const pool=temp();
           push('call 4 local.set',pool);
           for(const [name,offset] of [['data',8],['literals',12],['code',40],['pages',null],['used',16]]){
             push('local.get',pool,constant(name));
             if(name==='pages')push(base,'i32.const 16 i32.shr_u call 28');
             else{
               push('local.get 1 i32.load offset='+offset);
               if(name==='used')push(base,'i32.sub call 28');
             }
             push('call 10 drop');
           }
           push('local.get',pool);
         }
         break;
       }
       case '$pageStart':{
         assert.equal(f.service,'compiler.planeInstruction');assert.ok(f.layouts);
         emit(x);push('call 12 i32.const 16 i32.shl call 28');break;
       }
       case '$byteCharacters':{
         assert.equal(f.service,'compiler.planeInstruction');assert.ok(f.layouts);
         const n=temp(),i=temp(),j=temp(),b=temp(),src=documentBuffer,dst=src+65536;
         emit(x);push('i32.const',src,'i32.const 65537 call 0 local.set',n,'local.get',n,
           'i32.const 65536 i32.gt_u if i32.const 0 return end',
           'i32.const 0 local.set',i,'i32.const 0 local.set',j,'block loop local.get',i,
           'local.get',n,'i32.ge_u br_if 1 i32.const',src,'local.get',i,'i32.add i32.load8_u local.set',b,
           'local.get',b,'i32.const 128 i32.ge_u if i32.const',dst,'local.get',j,'i32.add i32.const 192 local.get',b,
           'i32.const 6 i32.shr_u i32.or i32.store8 local.get',j,'i32.const 1 i32.add local.set',j,
           'i32.const 128 local.get',b,'i32.const 63 i32.and i32.or local.set',b,'end',
           'i32.const',dst,'local.get',j,'i32.add local.get',b,'i32.store8 local.get',j,'i32.const 1 i32.add local.set',j,
           'local.get',i,'i32.const 1 i32.add local.set',i,'br 0 end end i32.const',dst,'local.get',j,'call 15');break;
       }
       case '$octet':{
         assert.ok(['codec.frameLength','codec.chunkLength','compiler.mediaBlock','compiler.guestBytes'].includes(f.service));
         assert.ok(f.layouts);
         const n=temp();
         emit(x);push('call 12 local.tee',n,'i32.const 255 i32.gt_u if i32.const 0 return end',
           'i32.const',documentBuffer,'local.get',n,'i32.store8 i32.const',documentBuffer,'i32.const 1 call 21');break;
       }
       case '$remainder':case '$quotient':
         assert.equal(x.length,2);assert.ok(Number.isInteger(x[1])&&x[1]>0&&x[1]<=2147483647);
         emit(x[0]);push('call 12 i32.const',x[1],op==='$quotient'?'i32.div_s call 28':'i32.rem_s call 28');break;
       case '$refresh':{
         const [callee,record,...args]=x;
         const ref=refs.get(callee);
         assert.ok(f.dependencies.includes(callee));
         assert.ok(['flow.checkpoint','http.sessionHeaders'].includes(callee));assert.equal(ref.action,'extend');assert.equal(x.length,ref.arity+1);
         const id=temp();emit(record);push('call 25 local.tee',id);args.forEach(emit);
         push('call',ref.id,'local.get',id);break;
       }
       case '$project':{
         const [callee,...args]=x;
         assert.ok(f.dependencies.includes(callee));
         const ref=refs.get(callee);assert.equal(ref.arity,args.length);
         assert.match(ref.kinds,/^v*$/);assert.ok(['return','respond','test','recognize','integer'].includes(ref.action));
         args.forEach(emit);push('call',ref.id);if(['test','recognize'].includes(ref.action))push('call 24');if(ref.action==='integer')push('call 28');break;
       }
       case '$equal':case '$contains':case '$prefix':case '$path':case '$get':case '$join':{
         const code={$join:3,$get:17,$path:29,$equal:5,$prefix:26,$contains:16}[op];
         emit(x[0]);for(const next of x.slice(1)){emit(next);push('call',code)}
         if(code===5||code===26||code===16)push('call 24');break;
       }
       case '$data':{
         assert.ok(f.layouts?.length&&x&&typeof x==='object'&&!Array.isArray(x));
         const bytes=canonicalDocument(x);
         push(constant(bytes),'call 6');break;
       }
       case '$parseJson':assert.ok(['compiler.generate','admission.readVerdict','stage.document','protocol.replay','standards.audit','standards.report','graphql.publish','graphql.accountWrite','draft.artifact','mcp.dispatch','mcp.execute','edge.response','compiler.recordIndex','compiler.recordReply','compiler.workspaceCall','compiler.editDecision','edge.resume','edge.discovery','graphql.releasePage','release.nextMinor','release.candidateProof','ledger.observations','identity.anonymous','request.route'].includes(f.service));emit(x);push('call 6');break;
       case '$tokens':{
         const {input,members,mode,fold,contains}=x;
         assert.deepEqual(x,{input,members,mode,fold,contains});
         assert.ok(mode==='word'||mode==='bounded'||mode==='leading'||mode==='substring');
         assert.equal(typeof fold,'boolean');assert.equal(typeof contains,'string');
         assert.ok(/^[\x00-\x7f]{0,128}$/.test(contains)&&!(mode!=='word'&&mode!=='bounded'&&contains));
         const value=temp(),terms=temp(),length=temp(),width=temp(),cursor=temp(),found=temp();
         const get=i=>'local.get '+i,c=n=>'i32.const '+n;
         emit(input);push('local.set',value);emit(members);push('local.set',terms);
         for(const [id,ptr,cap,n] of [[value,166992,262144,length],[terms,84048,512,width]]){
           push(get(id),c(ptr),c(cap),'call 0 local.tee',n,c(cap),'i32.gt_u if',c(cap),'local.set',n,'end');
         }
         if(mode==='bounded'){
           assert.equal(f.service,'admission.match');assert.equal(fold,true);
           assert.equal(contains,'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_$');
           const end=temp(),at=c(documentBuffer),set=i=>'local.set '+i;
           const stop=constant(contains).replace(/ call 15$/,'');
           push(c(0),set(found),c(0),set(cursor),'block loop',get(cursor),get(length),'i32.ge_u br_if 1',
              at,get(cursor),c(166992),'i32.add',get(length),get(cursor),'i32.sub',c(84048),get(width),
              'call 304',at,'i32.load i32.eqz br_if 1',get(cursor),at,'i32.load offset=4 i32.add',set(cursor),
              get(cursor),get(width),'i32.add',set(end),'block',get(cursor),'if',get(cursor),'i32.load8_u offset=166991',
              stop,'call 326 br_if 1 end',get(end),get(length),'i32.lt_u if',get(end),'i32.load8_u offset=166992',
              stop,'call 326 br_if 1 end',c(1),set(found),'br 2 end',get(cursor),c(1),'i32.add',set(cursor),
              'br 0 end end',get(found),'call 24');
           break;
         }
         if(mode==='substring'){push(c(166992),get(length),c(84048),get(width),c(+fold),'call 39 call 24');break}
         push(c(0),'local.set',found,'block');
         const frame=c(documentBuffer),body=c(166992);
         if(contains)push(frame,body,get(length),constant(contains).replace(/ call 15$/,''),c(+fold),'call 40',
           frame,'i32.load local.tee',found,'br_if 0');
         push(frame,c(0),'i32.store');
         if(mode==='leading'){
           push(c(0),'local.set',cursor,'block loop',get(cursor),get(length),'i32.ge_u br_if 2',
             get(cursor),'i32.load8_u offset=166992 call 71 br_if 1',get(cursor),c(1),'i32.add local.set',cursor,'br 0 end end',
             get(cursor),'i32.eqz br_if 0',frame,get(cursor),'i32.store',body,get(length),frame,'call 110',
             frame,'i32.load',get(length),'i32.ge_u br_if 0');
         }else push('loop',body,get(length),frame,'call 42 local.tee',cursor,c(-1),'i32.eq br_if 1');
         push(c(84048),get(width),body,get(cursor));
         if(mode==='word')push('i32.add',frame,'i32.load',get(cursor),'i32.sub');
         push(c(+fold),'call 43',mode==='leading'?'local.set':'local.tee',found);
         if(mode==='word')push('i32.eqz br_if 0 end');
         push('end',get(found),'call 24');break;
       }
       case '$item':assert.equal(x.length,2);emit(x[0]);emit(x[1]);push('call 12 call 20');break;
       case '$update':{
         assert.ok(f.layouts);
         if(workspace&&f.service==='compiler.resolveSubjects'){
           assert.equal(x[0],'put');assert.deepEqual(x[2],{$get:[{$input:'layout'},'items']});
         }else if(publication&&f.service==='compiler.publishMedia'){
           assert.ok(['put','remove'].includes(x[0]));
         }else if(documents&&['compiler.discoveryDocuments','compiler.manifestDocuments','compiler.assetDocuments'].includes(f.service)){
           assert.ok(['put','remove','append'].includes(x[0]));
         }else if(factor?.decisions&&f.service==='compiler.installProjection'&&x[2]==='cases'){
           assert.deepEqual(x,['put',{$get:[{$input:'calculation'},'drawer']},'cases',{$get:[{$input:'calculation'},'cases']}]);
         }else if(factor?.rebind&&f.service==='compiler.installProjection'&&revisionMutation(x)){
           // The reviewed branch can replace only the bound port, catalog or menu.
         }else if(factor&&f.service==='compiler.installProjection'&&((factor.measures&&measureMutation(x))||factorMutation(x))){
           // Exact installer, target and effect checks in factor.mjs.
         }else if(readEdits&&f.service==='compiler.installProjection'&&readMutation(factor?.rebind?expandAssetLookup(x):x)){
           // Checked against the independently pinned reader installer above.
         }else if(f.service==='compiler.installProjection'){
           assert.ok(['put','replaceIndex'].includes(x[0]));
           if(x[0]==='put'&&!['$flatMap','guestExports','library'].includes(x[2]))
             assert.deepEqual(x[2],{$get:[{$input:'contract'},x[3]?.columns?'property':'name']});
           if(x[0]==='replaceIndex'){
             assert.deepEqual(x[1],{$get:[{$get:[{$input:'library'},'kernel']},'functions']});
             assert.deepEqual(x[2],{$get:[{$input:'contract'},'slot']});
             assert.deepEqual(x[3],{$input:'binding'});
           }
         }else if(factor?.machineAuthoring&&f.service==='compiler.editOne'&&x[0]==='append'&&x[1]?.$get?.[0]?.$input==='transitionPlan'){
           const field=x[1].$get[1];assert.ok(['states','edges'].includes(field));
           assert.deepEqual(x,['append',{$get:[{$input:'transitionPlan'},field]},field==='states'?
             (factor.editorCases?{$input:'caseValue'}:{$get:[{$input:'edit'},'value']}):{$get:[{$input:'transitionPlan'},'edge']}]);
         }else if(factor?.operatorAuthoring&&f.service==='compiler.editOne'&&x[0]==='append'&&!x[2]?.element){
           if(x[2]?.$input==='option')assert.deepEqual(x,[ 'append',{$get:[{$input:'menu'},'children']},{$input:'option'}]);
           else assert.deepEqual(x,['append',{$get:[{$input:'registration'},'enums']},factor.editorCases?{$input:'caseValue'}:{$get:[{$input:'edit'},'value']}]);
         }else if(factor?.pages&&f.service==='compiler.editOne'&&x[0]==='append'){
           assert.ok(['section','option'].includes(x[2].element));
           const anchor=x[2].element==='section'?'main':'menu';
           assert.deepEqual(x[1],{$get:[{$input:anchor},'children']});
         }else if(f.service==='compiler.editOne'){
           assert.ok(['put','replaceIndex'].includes(x[0]));
         }else if(['compiler.spanPrograms','compiler.vocabulary','compiler.bytePredicate','compiler.portableTables'].includes(f.service)){
           if(x[0]==='append')assert.deepEqual(x[1],{$get:[{$input:'kernel'},'data']});
           else{assert.equal(x[0],'put');assert.ok(['locals','body'].includes(x[2]))}
         }else if(f.service==='compiler.guestOperator'){
           assert.equal(x[0],'put');assert.equal(x[2],'next');
         }else if(f.service==='compiler.sample'){
           assert.equal(x[0],'put');assert.ok(['nodes','extra'].includes(x[2]));
         }else if(f.service==='compiler.programStep'){
           if(x[0]==='put')assert.equal(x[2],'ports');
           else{assert.equal(x[0],'append');assert.deepEqual(x[1],{$get:[{$input:'compiler'},'code']})}
         }else if(f.service==='compiler.grammar'){
           assert.equal(x[0],'put');assert.equal(x[2],'used');
         }else if(['compiler.guestProgram','compiler.mediaProgram','compiler.emitProgram','compiler.words','compiler.emitAction'].includes(f.service)){
           assert.equal(x[0],'append');assert.deepEqual(x[1],{$get:[{$input:'compiler'},'locals']});assert.equal(x[2],'i32');
         }else if(f.service==='compiler.planeInstruction'){
           const ctx={$input:'compiler'},field=k=>({$get:[ctx,k]});
           if(x[0]==='append')assert.ok(['code','data'].some(k=>JSON.stringify(x[1])===JSON.stringify(field(k))));
           else{
             assert.equal(x[0],'put');
             if(x[2]==='used')assert.deepEqual(x[1],ctx);
             else{assert.deepEqual(x[1],field('literals'));assert.deepEqual(x[2],{$input:'key'});}
           }
         }else if(f.service==='compiler.actionInstruction'){
           assert.equal(x[0],'append');
         }else if(f.service!=='workspace.apply'){
           assert.ok(['compiler.lexicon','compiler.planeProgram','compiler.compileService','compiler.servicePrograms','compiler.configure','compiler.lower','compiler.inspect','compiler.publish','compiler.machineProgram','compiler.vectorPrograms','compiler.part'].includes(f.service));
           assert.equal(x[0],'put');assert.equal(typeof x[2],'string');
         }
         const [verb,target,key,item]=x;
         if(verb==='replaceIndex'){
           assert.ok(['compiler.installProjection','compiler.editOne'].includes(f.service));
           assert.equal(x.length,4);
           emit(target);
           const slot=temp(),position=temp();
           push('local.set',slot,'block local.get',slot,'call 13 i32.const 4 i32.ne br_if 0 local.get',slot);
           emit(key);
           push('call 12 local.tee',position,'local.get',slot,'call 1 i32.ge_u br_if 0 local.get',position,'call 28 i32.const 0 call 7');
           emit(item);push('call 10 drop end local.get',slot);break;
         }
         assert.ok(['put','remove','append','upsert'].includes(verb));
         const array=['append','upsert'].includes(verb);
         assert.equal(x.length,['append','remove'].includes(verb)?3:4);
         emit(target);
         const slot=temp();
         push('local.set',slot,'block local.get',slot,'call 13 i32.const',array?4:5,'i32.ne br_if 0 local.get',slot);
         if(array){
           emit(key);
           if(verb==='append')push('call 18 drop');
           else{
             assert.deepEqual(Object.keys(key),['$termOffset']);assert.ok(['prism','uri','id'].includes(key.$termOffset));
             push('call 12');emit(item);push('call',refs.get('workspace.upsert').id);
           }
         }else{
           const property=temp();
           emit(key);push('local.tee',property,'call 13 i32.const 3 i32.ne br_if 0');
           for(const name of ['','__proto__','prototype','constructor'])push('local.get',property,constant(name),'call 5 br_if 0');
           push('local.get',property);
           if(verb==='remove')push('call 27 drop');
           else{emit(item);push('call 10 drop')}
         }
         push('end local.get',slot);break;
       }
       case '$unpack':{
         assert.ok(['codec.unpack','codec.release'].includes(f.service));
         unpack(x,{kernel,emit,push,constant,temp,documentBuffer,release:f.service==='codec.release'});break;
       }
       case '$counterBytes':{
         assert.ok(['draft.seal','draft.open'].includes(f.service));
         assert.deepEqual(x,{payload:{$input:'plain'},prefix:{$utf8:{$join:['uor-draft-ctr:v1:',{$input:'key'},':',{$input:'nonce'},':']}},
           counter:'decimal',initial:0,block:'digestBytes',combine:'xor',blockBytes:32});
         const span=name=>{
           const id=kernel.functions.findIndex(row=>row.derive==='span'&&row.name===name);
           assert.ok(id>=0);return id+kernel.imports.length;
         };
         const data=temp(),header=temp(),count=temp(),length=temp(),i=temp(),out=temp();
         const base=documentBuffer,seed=base+72*1024,end=seed+320,pad=end+4;
         emit(x.payload);push('local.set',data);emit(x.prefix);
         push('local.set',header,'i32.const 0 local.set',out,'i32.const 0 local.set',i,'block');
         for(const [h,n,max] of [[data,count,73644],[header,length,280]]){
           push('local.get',h,'call 13 i32.const 6 i32.ne br_if 0 local.get',h,'call 1 local.set',n,
              'local.get',n,'i32.const',max,'i32.gt_u br_if 0');
         }
         for(const [h,n,p] of [[header,length,seed],[data,count,base]]){
           push('local.get',h,'i32.const',p,'local.get',n,'call 9 local.get',n,'i32.ne br_if 0');
         }
         push('block loop local.get',i,'local.get',count,'i32.ge_u br_if 1 local.get',i,
              'i32.const 31 i32.and i32.eqz if i32.const',end,'local.get',length,'i32.store',
              'local.get',i,'i32.const 5 i32.shr_u i32.const',seed,'i32.const 320 i32.const',end,'call',span('writeDecimal'),
              'i32.const',pad,'i32.const',seed,'i32.const',end,'i32.load call',span(x.block),'end',
              'local.get',i,'local.get',i,'i32.load8_u offset='+base,'local.get',i,
              'i32.const 31 i32.and i32.load8_u offset='+pad,'i32.xor i32.store8 offset='+base,
              'local.get',i,'i32.const 1 i32.add local.set',i,'br 0 end end i32.const',base,
              'local.get',count,'call 21 local.set',out,'end i32.const',base,'i32.const 0 i32.const',pad+32-base,'memory.fill local.get',out);
         break;
       }
       case '$sha256Bytes':{
         assert.ok(['text.digest','app.compile'].includes(f.service));
         const source=temp(),hash=temp(),output=documentBuffer+98304;
         push('i32.const 0 local.set',hash);emit(x);
         push('local.set',source,'block local.get',source,'call 13 i32.const 6 i32.ne br_if 0 local.get',source,'call 1 i32.const 98304 i32.gt_u br_if 0',
           'i32.const',output,'i32.const',documentBuffer,'local.get',source,'i32.const',documentBuffer,'i32.const 98304 call 9 call 224 i32.const',output,'i32.const 64 call 15 local.set',hash,'end local.get',hash);
         break;
       }
       case '$last':{
         const rows=temp();emit(x);push('local.tee',rows,'local.get',rows,'call 1 i32.const 1 i32.sub call 20');break;
       }
       case '$url64':emit(x);push('i32.const 1 call 22');break;
       case '$base64Text':emit(x);push('i32.const 0 i32.const 1 call 19');break;
       case '$canvas':case '$mediaScript':case '$implode':
         renderField({push,temp,constant,emit,f,models,documentBuffer,driver:refs.get('compiler.driverModule').id},op,x);break;
       case '$encode64':assert.ok(['compiler.publishMedia','compiler.part','compiler.publish','draft.open','namespace.prepare','release.prepare','admission.stage','draft.seal','draft.artifact','mcp.compiler','emission.stage','compiler.handoff','draft.entry','statement.signingBytes','account.statement','kernel.statement','statement.envelope','ledger.intoto','release.envelopeHashes','ledger.statement','app.compile','media.render'].includes(f.service));emit(x);push('i32.const 0 call 22');break;
       case '$json':case '$canonical':emit(x);push('i32.const',Number(op==='$canonical'),'call 7');break;
       case '$blake3':case '$sha256':case '$byteLengthText':
         emit(x);push({$blake3:'call 8',$sha256:'call 259',$byteLengthText:'call 253 call 1 call 87'}[op]);break;
       case '$not':emit(x);push('call 12 i32.eqz call 24');break;
       case '$all':case '$any':
         assert.ok(x.length>=2);
         x.forEach((v,i)=>{emit(v);push('call 12');if(i)push(op==='$any'?'i32.or':'i32.and')});
         push('call 24');break;
       case '$utf8':push('i32.const 0 i32.const 0 call 21');emit(x);push('call 3');break;
       case '$type':push(constant(JSON.stringify(['absent','boolean','integer','text','array','object','binary'])),'call 6');emit(x);push('call 13 call 20');break;
       case '$size':{
          const v=temp();emit(x);push('local.tee',v,'call 23 local.get',v,'local.get',v,'call 13 i32.const 5 i32.eq select call 1 call 28');break;
       }
       case '$trimTrailingSlash':{
          const v=temp(),n=temp(),last=temp();
          emit(x);
          push('local.tee',v,'call 1 local.tee',n,'i32.const 1 i32.sub local.set',last,
            'local.get',v,'i32.const 0 local.get',last,'call 2 local.get',v,'local.get',n,'i32.const 1 i32.gt_s',
            'local.get',v,'local.get',last,'local.get',n,'call 2',constant('/'),'call 5 i32.and select');
          break;
       }
       case '$choose':emit(x[1]);emit(x[2]);emit(x[0]);push('call 12 select');break;
       case '$firstText':case '$first':
         emit(x[0]);for(const value of x.slice(1)){
           const s=temp();push('local.tee',s);emit(value);push('local.get',s);
           if(op==='$firstText')push('call 13 i32.const 3 i32.eq local.get',s,'call 1 i32.const 0 i32.gt_s i32.and');
           push('select');
         }
         break;
       default:observe(op,x);
     }
   }
   const reset=rules[f.service].reset;
   assert.deepEqual(reset,f.reset);
   if(reset){
     assert.equal(action,'extend');
     assert.deepEqual(reset,['checkpointKappa','emissionReceipt','cloudEvent']);
     assert.deepEqual(Object.keys(output),reset.slice(0,2));
     for(const field of reset)push('local.get 0',constant(field),'call 27 drop');
   }
   if(action==='respond')push('i32.const 0 i32.const 0 i32.store offset=1462436');
   if(action==='awaitWorkspace')push('i32.const 0 i32.const 2 i32.store8 offset=691324');
   if(action==='awaitDigest')push('i32.const 0 i32.const 4 i32.store8 offset=691324');
   if(writer&&(action==='expandPlan'||action==='assembleImage'||action==='componentSection'||assemblySlots.includes(slot)&&action!=='return')){
     renderWriter(rules['compiler.intrinsicCatalog'].actions.actions[action],{push,temp,constant,emit,output,documentBuffer});
     kernel.functions[slot]={type:f.type,locals,body:wat.join(' ')};continue;
   }else if(action==='awaitEffect'){
     assert.deepEqual(f.resume,{'account.lookup':{mode:61,inputs:{operation:1462228,resume:1462248}},'identity.lookup':{mode:44,inputs:{}},'namespace.lookup':{mode:52,inputs:{operation:1462196,namespace:1462200,subject:1462476,resume:1462188},clear:1462192}}[f.service]);
     for(const [name,offset]of Object.entries(f.resume.inputs)){
       const i=names.indexOf(name);
       assert.ok(['i','v'].includes(f.kinds[i]));
       push('i32.const 0 local.get',i,'i32.store offset='+offset);
     }
     if(f.resume.clear)push('i32.const 0 i32.const 0 i32.store offset='+f.resume.clear);
     push('i32.const 0 i32.const',f.resume.mode,'i32.store offset=1462436');
   }
   if(f.writable){
     const target=action==='reviseRows'?output.set:output.$let.at(-1).$when[1];
     assert.deepEqual(Object.keys(target).sort(),f.writable.toSorted());
   }
   if(action==='route'){
     assert.equal(f.service,'request.route');assert.equal(f.kinds,'v');
     const packet=temp(),route=temp(),request=temp();
     const reset=Object.values(f.scratch);
     assert.deepEqual(reset,Array.from({length:26},(_,i)=>691280+4*i).filter(offset=>![691288,691312,691324,691328].includes(offset)));
     for(const offset of reset)push('i32.const 0 i32.const 0 i32.store offset='+offset);
     push('i32.const 0 i32.const 0 i32.store8 offset=691312 i32.const 0 i32.const 0 i32.store16 offset=691324 i32.const 0 local.get 0 i32.store offset=691328');
     emit(output);push('local.tee',packet,constant('route'),'call 17 local.set',route);
     assert.deepEqual(f.steps,{discovery:{boot:1},snapshot:{operation:1},events:{operation:30},asset:{boot:16}});
     for(const [label,targets]of Object.entries(f.steps)){
       push('local.get',route,constant(label),'call 5 if');
       for(const [name,code] of Object.entries(targets))push('i32.const 0 i32.const',code,'i32.store8 offset='+(name==='boot'?691324:691325));
       push('end');
     }
     for(const [label,addr] of Object.entries({session:691304,metadata:691320,message:691332})){
       push('i32.const 0 local.get',packet,constant(label),'call 17');
       if(label==='message')push('local.tee',request);
       push('i32.store offset='+addr);
     }
     push('i32.const 0 local.get',request,constant('id'),'call 17 i32.store offset=691360 local.get',packet,constant('effect'),'call 17');
   }else if(action==='forward'){
     const admission=f.service==='admission.relay';
     if(admission){
       assert.equal(f.kinds,'vvvb');assert.deepEqual(f.resume,{mode:64,inputs:[1462468,1462492,1462224,1462316]});
       f.resume.inputs.forEach((addr,i)=>push('i32.const 0 local.get',i,(i===3?'i32.store8':'i32.store')+' offset='+addr));
       push('i32.const 0 i32.const 64 i32.store offset=1462436');
     }else{
       assert.equal(f.service,'graphql.relay');assert.equal(f.kinds,'vvb');assert.deepEqual(f.resume,{direct:40,through:10});
       push('i32.const 0 i32.const 40 i32.const 10 local.get 2 select i32.store offset=1462436 i32.const 0 local.get 2 i32.eqz i32.eqz i32.store offset=1462320');
     }
     emit(output);push('call',refs.get('request.route').id,admission?'call 356 call 357':'call 405');
   }else if(action==='mergeRows'){
     assert.equal(f.kinds,'vvv');
     assert.deepEqual(Object.keys(output).sort(),['as','owner','select','source','target','where']);
     const target=temp(),rows=temp(),list=temp(),owner=temp(),pos=temp(),candidate=temp(),changed=temp();
     push('block');emit(output.target);push('local.tee',target,'call 13 i32.const 5 i32.ne br_if 0');
     emit(output.source);push('call 25 local.tee',rows,'call 13 i32.const 4 i32.ne br_if 0 local.get',target,
       constant(f.list),'call 17 local.tee',list,'call 13 i32.const 4 i32.ne if local.get',target,constant(f.list),'call 14 local.tee',list,'call 10 drop end');
     emit(output.owner);push('local.tee',owner,'if local.get',target,constant(f.label),'local.get',owner,'call 10 drop end');
     assert.ok(!bindings.has('current'));bindings.set('current','local.get '+list);
     assert.ok(!bindings.has(output.as));bindings.set(output.as,'local.get '+candidate);
     push('block loop local.get',pos,'local.get',rows,'call 1 i32.ge_u br_if 1 local.get',rows,'local.get',pos,'call 20 local.set',candidate);
     emit(output.where);push('call 12 if local.get',list);emit(output.select);
     push('call 18 drop i32.const 1 local.set',changed,'end local.get',pos,'i32.const 1 i32.add local.set',pos,'br 0 end end',
       'local.get',target,constant(f.count),'local.get',list,'call 1 call 28 call 10 drop end local.get',changed);
   }else if(action==='indexedFrame'){
     assert.equal(f.kinds,'pv');assert.deepEqual(output,{rows:output.rows,by:'logIndex',ties:'last',fields:['predicate','uuid']});
     const items=temp(),pos=temp(),row=temp();
     emit(output.rows);
     push('local.set',items,'local.get 0 i64.const 0 i64.store local.get 0 i64.const -1 i64.store offset=8 block local.get',items,
       'call 13 i32.const 4 i32.ne br_if 0 loop local.get',pos,'local.get',items,'call 1 i32.ge_u br_if 1 local.get',items,'local.get',pos,
       'call 20 local.tee',row,'if local.get',row,constant(output.by),'call 17 call 218 local.get 0 i64.load offset=8 i64.ge_s if');
     output.fields.forEach((field,i)=>push('local.get 0 local.get',row,constant(field),'call 17 i32.store offset='+i*4));
     push('local.get 0 local.get',row,constant(output.by),'call 17 call 218 i64.store offset=8 end end local.get',pos,'i32.const 1 i32.add local.set',pos,'br 0 end end');
   }else if(action==='checkpoint'){
     const artifact=f.service==='artifact.resolve';
     if(artifact)push('i32.const 0 local.get 1 i32.store8 offset=691312 i32.const 0 local.get 0 i32.store offset=691300');
     else assert.ok(f.context.includes('releaseState'));
     const call=temp(),data=temp(),nextStep=temp();emit(output);
     push('local.tee',call,constant('state'),'call 17 local.set',data,'local.get',call,constant('resume'),'call 17 local.set',nextStep);
     for(const [label,{mode,writable}] of Object.entries(f.steps)){
       push('local.get',nextStep,constant(label),'call 5 if');
       for(const field of writable){
         if(artifact){assert.equal(field,'chunks');push('i32.const 0')}
         else push('i32.const 0 i32.load offset=691376',constant(field));
         push('local.get',data,constant(field),'call 17',artifact?'i32.store offset=691308':'call 10 drop');
       }
       push('i32.const 0 i32.const',mode,'i32.store8 offset=691324 end');
     }
     push('local.get',call,constant('effect'),'call 17');
   }else if(action==='reviseRows'){
     assert.equal(f.kinds,'v');
     assert.deepEqual(Object.keys(output).sort(),['as','bind','select','set','where']);
     const pos=temp(),row=temp(),winner=temp(),updated=temp();
     push('block local.get 0 call 13 i32.const 4 i32.ne br_if 0 loop local.get',pos,'local.get 0 call 1 i32.ge_u br_if 1 local.get 0 local.get',pos,'call 20 local.set',row);
     assert.ok(!bindings.has(output.as));bindings.set(output.as,'local.get '+row);
     emit(output.where);push('call 12 if');emit(output.select);
     push('local.tee',winner,'if local.get',row);
     assert.ok(!bindings.has(output.bind));bindings.set(output.bind,'local.get '+winner);
     fields(output.set);
     push('drop i32.const 1 local.set',updated,'end end local.get',pos,'i32.const 1 i32.add local.set',pos,'br 0 end end local.get',updated);
   }else if(action==='extendWhen'){
     assert.equal(f.kinds,'v');
     const record=temp(),keys=temp(),pos=temp(),field=temp();
     emit(output);
     push('local.tee',record,'call 23 local.set',keys,'block loop local.get',pos,'local.get',keys,'call 1 i32.ge_u br_if 1 local.get 0 local.get',keys,
       'local.get',pos,'call 20 local.tee',field,'local.get',record,'local.get',field,'call 17 call 10 drop local.get',pos,'i32.const 1 i32.add local.set',pos,'br 0 end end');
   }else if(action==='awaitDelegation'){
     assert.equal(f.service,'delegation.verify');assert.deepEqual(f.resume,{phase:3});
     assert.deepEqual(Object.keys(output).sort(),['as','dispatch','select','state']);
     const entry=temp();
     push('i32.const 0 i32.load offset=691316 i32.eqz if call 180 return end');
     emit(output.select);push('local.tee',entry,'i32.eqz if i32.const 10276 call',refs.get('rpc.unauthenticated').id,'return end');
     assert.ok(!bindings.has(output.as));bindings.set(output.as,'local.get '+entry);
     push('i32.const 0');emit(output.state);
     push('i32.store offset=691376 i32.const 0 i32.const',f.resume.phase,'i32.store8 offset=691324');
     emit(output.dispatch);
   }else if(action==='awaitExchange'){
     assert.equal(f.service,'oauth.exchange');assert.deepEqual(f.resume,{mode:8});
     assert.equal(output.bind.length,7);assert.equal(output.guards.length,7);
     for(const [name,input] of output.bind){
       const local=temp();
       emit(input);push('local.set',local);
       assert.ok(!bindings.has(name));bindings.set(name,'local.get '+local);
     }
     for(const {require,deny} of output.guards){
       emit(require);
       push('call 12 i32.eqz if i32.const 0 i32.const 0 i32.store offset=1462436');
       emit(deny);push('return end');
     }
     const offsets={payload:1462336,claims:1462232,signature:1462264,verifier:1462296};
     for(const [key,at] of Object.entries(offsets)){
       push('i32.const 0');emit(output.state[key]);push('i32.store offset='+at);
     }
     push('i32.const 0 i32.const',f.resume.mode,'i32.store offset=1462436');
     emit(output.dispatch);
   }else if(action==='awaitGrant'){
     assert.equal(f.service,'capability.verify');assert.deepEqual(f.resume,{mode:24});
     assert.equal(output.bind.length,3);assert.equal(output.guards.length,11);
     for(const [name,input] of output.bind){
       const local=temp();
       emit(input);push('local.set',local);
       assert.ok(!bindings.has(name));bindings.set(name,'local.get '+local);
     }
     for(const {require,deny} of output.guards){
       emit(require);
       push('call 12 i32.eqz if',constant(deny).replace(/ call 15$/,''),'call',refs.get('rpc.privacyDenied').id,'return end');
     }
     push('i32.const 0');emit(output.claims);
     push('i32.store offset=1462496 i32.const 0 i32.const',f.resume.mode,'i32.store offset=1462436');
     emit(output.dispatch);
   }else if(action==='awaitDraft'){
     assert.equal(f.service,'draft.write');assert.deepEqual(f.resume,{mode:43});
     assert.deepEqual(Object.keys(output).sort(),['as','dispatch','refuse','select']);
     const entry=temp();
     push('local.get 2 i32.eqz if local.get 1 call',refs.get('namespace.defaults').id,'end');
     emit(output.select);push('local.tee',entry,'i32.eqz if');
     emit(output.refuse);push('call',refs.get('gateway.error').id,'return end');
     assert.ok(!bindings.has(output.as));bindings.set(output.as,'local.get '+entry);
     push('i32.const 0 local.get 0 i32.store offset=1462384 i32.const 0 local.get 1 i32.store offset=1462364',
      'i32.const 0 i32.const',f.resume.mode,'i32.store offset=1462436');
     emit(output.dispatch);
   }else if(action==='awaitProof'){
     const links=f.service==='account.checkLinks';
     assert.ok(links||f.service==='account.authenticate');
     assert.deepEqual(f.resume,{mode:links?66:61});
     assert.deepEqual(Object.keys(output).sort(),['as','dispatch','select']);
     const choice=temp();
     emit(output.select);push('local.set',choice,'local.get',choice);
     assert.ok(!bindings.has(output.as));bindings.set(output.as,'local.get '+choice);
     if(links){
       push('call 13 i32.const 4 i32.ne if local.get',choice,'call',refs.get('gateway.error').id,'return end',
          'local.get',choice,'call 1 i32.eqz if call',refs.get('account.publish').id,'return end',
          'local.get',choice,'call 1 i32.const 3 i32.gt_u if i32.const 0 return end',
          'i32.const 0 local.get',choice,'i32.store offset=1462292');
     }else push('i32.eqz if i32.const 0 return end i32.const 0 local.get 1 i32.store offset=1462248',
        'i32.const 0 i32.const 5 i32.store offset=1462228 i32.const 0 local.get',choice,'i32.store offset=1462164');
     push('i32.const 0 i32.const',f.resume.mode,'i32.store offset=1462436');
     emit(output.dispatch);
   }else if(action==='dispatchWhen'){
     assert.equal(f.service,'account.publish');assert.deepEqual(f.resume,{mode:60});
     const entry=temp(),reply=temp();
     emit(output.select);push('local.tee',entry,'if');
     assert.ok(!bindings.has(output.as));bindings.set(output.as,'local.get '+entry);
     emit(output.dispatch);push('local.set',reply,'i32.const 0 i32.const 60 i32.store offset=1462436 else');
     emit(output.refuse);push('call 263 local.set',reply,'end local.get',reply);
   }else if(action==='frame'){
     assert.deepEqual(f.slots,['document','payloadBase64','paeBase64']);assert.equal(f.kinds[0],'p');
     const record=temp();
     emit(output);push('local.set',record);
     f.slots.forEach((name,i)=>push('local.get 0 local.get',record,constant(name),'call 17 i32.store offset='+4*i));
   }else if(action==='routeReply'){
     emit(output);
     push('i32.const 0 i32.load offset=1462320 if i32.const 0 i32.const 0 i32.store offset=1462436 end');
     for(const at of [1462348,1462388,1462320])push('i32.const 0 i32.const 0 i32.store'+(at===1462348?'8':'')+' offset='+at);
   }else if(action==='cachePolicy'){
     assert.deepEqual(output.replace,{op:'cache_del'});assert.equal(Object.keys(output).length,2);
     emit(output.when);push('call 12 if i32.const 0 i32.const 1 i32.store8 offset=1462393 local.get 0');
     fields(output.replace);push('drop end local.get 0');
   }else if(action==='resumeCache'){
     emit(output);push('i32.const 0 i32.const 0 i32.store8 offset=1462393 call',kernel.imports.length+178);
   }else if(action==='advanceReview'){
     const begin=f.service==='release.review';
     assert.ok(begin||f.service==='release.acknowledge');
     assert.deepEqual(f.resume,begin?{phase:22}:{phase:21,relay:15});
     const command=temp(),state=temp();
     emit(output);push('local.tee',command,constant('state'),'call 17 local.tee',state,
       'if i32.const 0 local.get',state,'i32.store offset=691376');
     if(!begin){
       const effect=temp();
       push('local.get',command,constant('dispatch'),'call 17 local.tee',effect,
         'if i32.const 0 i32.const',f.resume.relay,'i32.store8 offset=691324 local.get',effect,'return end');
     }
     for(const key of ['promotion','candidate','parent','resume']){
       push('local.get',command,constant(key),'call 17');
       if(['promotion','resume'].includes(key))push('call 12');
     }
     push('call',refs.get('release.attest').id,'return end local.get',command);
   }else if(action==='awaitRelease'){
     assert.equal(output.$let.length,2);assert.deepEqual(output.$let[1].resume,{$input:'next'});
     assert.equal(output.$let[1].effect.$project[0],'text.sha256');
     const command=temp();emit(output);push('local.set',command);
     for(const key of ['cand','pred','isPromo'])push('i32.const 0 i32.load offset=691376',constant(key),
       'local.get',command,constant('state'),'call 17',constant(key),'call 17 call 10 drop');
     push('i32.const 0 local.get',command,constant('resume'),'call 17 call 12 i32.store8 offset=691324',
       'local.get',command,constant('effect'),'call 17');
   }else if(action==='apply'){
     assert.equal(f.kinds,'vv');assert.equal(f.service,'workspace.apply');assert.ok(f.layouts);
     emit(output);push('drop');
   }else if(action==='mergeBy'){
     assert.deepEqual(output,{into:names[0],match:names[1],update:names[2]});assert.equal(f.kinds,'vtv');
     const key=temp(),value=temp(),index=temp(),target=temp(),keys=temp(),field=temp();
     const increment='local.get '+index+' i32.const 1 i32.add local.set '+index;
     push('local.get 2 local.get 1 call 45 local.tee',key,'call 17 local.set',value,'block local.get',value,
       'i32.eqz br_if 0 loop local.get',index,'local.get 0 call 1 i32.ge_s br_if 1 local.get 0 local.get',index,
       'call 20 local.tee',target,'local.get',key,'call 17 local.get',value,'call 5 if local.get 2 call 23 local.set',keys,
       'i32.const 0 local.set',index,'block loop local.get',index,'local.get',keys,'call 1 i32.ge_s br_if 1 local.get',target,
       'local.get',keys,'local.get',index,'call 20 local.tee',field,'local.get 2 local.get',field,'call 17 call 10 drop',
       increment,'br 0 end end return end',increment,'br 0 end end local.get 0 local.get 2 call 18 drop');
   }else if(action==='batch'){
     emit(verificationBatch(f,output,source));
   }else if(f.service==='syntax.executable'){
     assert.equal(f.kinds,'s');assert.equal(action,'test');
     const start=temp(),end=temp(),next=temp(),frame=documentBuffer+262144;
     const literal=text=>constant(text).replace(/ call 15$/,'');
     const one='if i32.const 1 return end',zero='i32.const 0 return',input='local.get 0 local.get 1';
     push(input,literal(output.exact),'i32.const 0 call 73',one,'block');
     for(const b of Buffer.from(output.delimiters))
       push(input,'i32.const',b,'call 109 local.get 1 i32.ne br_if 0');
     push(zero,'end',input,literal(output.contains),'i32.const',+output.ignoreCaseInContains,'call 39',one,
       'i32.const',frame,'i32.const 0 i32.store block loop',input,'i32.const',frame,'call 42 local.tee',start,
       'i32.const -1 i32.eq br_if 1 i32.const',frame,'i32.load local.set',end);
     for(const {tokens,after,boundary,nextWordOr} of output.words){
       const size=Buffer.byteLength(after);
       push('block',literal(tokens),'local.get 0 local.get',start,'i32.add local.get',end,'local.get',start,'i32.sub i32.const 0 call 43 i32.eqz br_if 0');
       if(size)push('local.get 1 local.get',end,'i32.sub i32.const',size,'i32.lt_u br_if 0 local.get 0 local.get',end,'i32.add i32.const',size,
           literal(after),'i32.const 0 call 73 i32.eqz br_if 0');
       if(boundary||nextWordOr){
         push('local.get',end,'i32.const',size,'i32.add local.tee',next,'local.get 1 i32.eq',boundary?one:'br_if 0',
           'local.get 0 local.get',next,'i32.add i32.load8_u local.tee',next,'call 118');
         for(const ch of Buffer.from(nextWordOr??''))push('local.get',next,'i32.const',ch,'i32.eq i32.or');
         if(nextWordOr)push('i32.eqz');
         push('br_if 0');
       }
       push('i32.const 1 return end');
     }
     push('br 0 end end i32.const 0');
   }else if(['recognize','tagged'].includes(action)){
     language(output,f,rules,{push,temp,constant,allocate:bytes=>{const at=address;address+=bytes;return at}});
   }else if(action==='variants'){
     assert.deepEqual(Object.keys(output).sort(),Object.keys(f.selectors).sort());
     for(const [id,code] of Object.entries(f.selectors)){
       push('local.get',names.length-1,'i32.const',code,'i32.eq if local.get 0');
       fields(output[id]);push('drop return end');
     }
   }else if(action==='diagnose'){
     const {code,messages,useDecisionCode,codes}=runtime.diagnostics[f.diagnostics];
     assert.ok(typeof code==='string'&&code&&Object.keys(messages).length>0&&Object.keys(messages).length<=(f.service==='admission.stage'?96:64));
     const selected=temp(),result=f.collect?temp():null;emit(output);
     if(f.collect)push('local.tee',result,constant('decision'),'call 17');
     push('local.tee',selected,constant('accepted'),'call 5 if local.get 0 i32.const 0 i32.store');
     if(f.collect)push('local.get 0 local.get',result,constant('items'),'call 17 i32.store offset=4');
     push('return end');
     const record=(message,kind=code)=>{
       assert.ok(typeof message==='string'&&message);
       for(const [offset,value]of f.messageOnly?[[0,message]]:[[0,kind],[8,message]]){
         const n=temp();
         push('local.get 0 local.get 0',constant(value).replace(/ call 15$/,''),'local.set',n,
           'i32.store offset='+offset,'local.get',n,'i32.store offset='+(offset+4));
       }
     };
     for(const [id,message]of Object.entries(messages)){
       assert.ok(id&&id!=='accepted');push('local.get',selected,constant(id),'call 5 if');
       record(message,codes?.[id]??(useDecisionCode?id:code));push('return end');
     }
     record('Unknown diagnostic decision');
   }else if(action==='classify'){
     assert.ok([1,4].includes(f.width));
     const match=temp(),store=f.width===1?'i32.store8':'i32.store';
     emit(output);push('local.set',match);
     for(const [key,value] of Object.entries(f.routes)){
       push('local.get',match,constant(key),'call 5 if local.get 0 i32.const',value,store,
        'local.get 0 local.get',match,'i32.store offset=4 return end');
     }
     push('local.get 0 i32.const 0 i32.store offset=4 local.get 0 i32.const',f.width===1?0:-1,store);
   }else if(f.formFields){parameters({push,temp,documentBuffer},output);
   }else if(f.archive){
     archive({push,temp,constant,emit,documentBuffer},output);
   }else if(f.encoding){
     encodeMedia({f,push,temp,constant,documentBuffer,emit,output});
   }else if(f.form){
     guest({push,temp,constant,documentBuffer,rules,f,output});
   }else if(f.traversal){
     const project=f.traversal==='project',diagnostic=f.traversal==='diagnostic',target=refs.get(f.service).id;
     const keys=temp(),index=temp(),field=temp(),result=temp();
     if(project){
       assert.equal(f.kinds,'vv');
       assert.deepEqual(output,{arrays:'map',objects:'project',keys:'selection',emptySelection:'preserve',include:output.include,scalar:output.scalar});
       push('local.get 1 call 13 i32.const 5 i32.ne if local.get 0 return end local.get 1 call 23 local.tee',keys,
         'call 1 i32.eqz if local.get 0 return end');
     }else{
       assert.ok(diagnostic||f.traversal==='match');assert.equal(f.kinds,'v');
       assert.deepEqual(output,{arrays:diagnostic?'first':'some',objects:diagnostic?'first':'some',keys:'node',matchKey:output.matchKey,matchValue:output.matchValue});
     }
     for(const type of [4,5]){
       const object=type===5,source=object?keys:0;
       push('local.get 0 call 13 i32.const',type,'i32.eq if');
       if(object&&!project)push('local.get 0 call 23 local.set',keys);
       if(project)push('call',object?4:14,'local.set',result);
       push('block loop local.get',index,'local.get',source,'call 1 i32.ge_u br_if 1 local.get',source,'local.get',index,'call 20 local.set',field);
       if(object){
         assert.ok(!bindings.has('key'));
         bindings.set('key','local.get '+field);
         if(project){
           for(const k of ['__proto__','prototype','constructor'])push('local.get',field,constant(k),'call 5 i32.eqz');
           push('i32.and i32.and if');emit(output.include);push('call 12 if');
         }else{
           emit(output.matchKey);if(diagnostic)push('local.tee',result,'if local.get',result,'return end');else push('call 12 if i32.const 1 return end');
         }
         bindings.delete('key');
       }
       if(project){
         push('local.get',result);
         if(object)push('local.get',field);
       }
       if(object)push('local.get 0 local.get',field,'call 17');
       else push('local.get',field);
       if(project){
         push('local.get 1');
         if(object)push('local.get',field,'call 17');
       }
       push('call',target,diagnostic?'local.tee '+result+' if local.get '+result+' return end':!project?'if i32.const 1 return end':object?'call 10 drop end end':'call 18 drop',
         'local.get',index,'i32.const 1 i32.add local.set',index,'br 0 end end',project?'local.get '+result:'i32.const 0','return end');
     }
     if(project)emit(output.scalar);
     else{emit(output.matchValue);if(!diagnostic)push('call 12')}
   }else if(action==='ensure'){
     const result=temp();
     if(f.field){
       assert.equal(f.service,'facets.defaults');assert.equal(f.field,'facets');assert.equal(f.kinds,'vvv');
       push('local.get 0',constant(f.field));
     }else push('local.get 0 local.get 1 call 45');
     emit(output);
     push('local.tee',result,'call 10 drop local.get',result);
   }else if(action==='pair'){
     const pair=temp();emit(output);
     push('local.set',pair,'local.get 0 local.get',pair,constant('authority'),'call 17 i32.store local.get 0 local.get',pair,constant('mixed'),'call 17 call 12 i32.store8 offset=4');
   }else if(action==='assess'){
     const index=temp();push('local.get 1 call 1 local.set',index);
     bindings.set('initialCount','local.get '+index+' call 28');
     audit(output.rules);emit(output.result);
   }else if(['audit','check'].includes(action)){
     if(action==='check')push('local.get 1 call 1');
     audit(output);
     if(action==='check')push('local.get 1 call 1 i32.eq');
   }else if(['lookup','cursorLookup','quantify','insert','textResult','result','publishItem','appendTo'].includes(action)){
     resultProjection(f,output,{bindings,temp,push,emit,constant});
   }else if(action==='appendItems'){
     assert.ok(Array.isArray(output)&&output.length>=1&&output.length<=8);
     for(const item of output){push('local.get 0');emit(item);push('call 18 drop')}
   }else if(action==='allocate'){
     assert.deepEqual(Object.keys(output).sort(),['append','index']);
     assert.equal(output.append,'i32');
     emit(output.index);push('call 12 local.get 0');emit(output.append);push('call 18 drop');
   }else if(action==='stamp'){
     assert.deepEqual(Object.keys(output).sort(),['field','value']);assert.deepEqual(output.field,{$input:'field'});
     const key=temp(),result=temp();
     push('local.get 0');emit(output.field);
     push('local.tee',key,'call 27 drop local.get 0 local.get',key);
     emit(output.value);push('local.tee',result,'call 10 drop local.get',result);
   }else if(action==='supply'){
     assert.equal(f.field,'prisms');
     assert.deepEqual(Object.keys(output).sort(),['value','when']);
     const changed=temp();
     emit(output.when);push('call 12 if local.get 0',constant(f.field));
     emit(output.value);push('call 10 drop i32.const 1 local.set',changed,'end local.get',changed);
   }else if(['assign','extend','append'].includes(action)){
     push('local.get 0');
     if(action==='extend')fields(output);
     if(action==='assign'){output.forEach(emit);push('call 10')}
     if(action==='append'){emit(output);push('call 18')}
     push('drop');
   }else if(action==='resolve'){
     assert.equal(f.service,'resource.resolve');
     emit(output);const outcome=temp();
     push('local.tee',outcome,constant('denied'),'call 17 call 12 if i32.const -1 return end local.get',outcome,constant('value'),'call 17');
   }else{emit(output);if(action==='test'||action==='integer')push('call 12')}
   kernel.functions[slot]={type:f.type,locals,body:wat.join(' ')};
 }
 synthesize(kernel,source,def,constant,factor?.relations,factor?.parts);
 assert.ok(address<=documentBuffer);
 return methods.length;
}

export function lexicon(kernel,source){
 const index=JSON.parse(fs.readFileSync(new URL('../bootstrap/lexicon.json',import.meta.url)));
 const {classes,sets,fold}=source.runtime.lexicon;
 const chars=new Map(),groups=new Map();
 for(const {id,characters} of classes){
   assert.ok(!groups.has(id)&&characters.length);
   groups.set(id,characters);
   for(const c of characters){
      assert.ok(c.charCodeAt(0)<128&&!chars.has(c));chars.set(c,id);
   }
 }
 const ids=classes.map(c=>c.id);
 assert.ok(ids.length<=8);
 const from=groups.get(fold.from),to=groups.get(fold.to);
 assert.equal(from.length,to.length);
 let address=65536*kernel.pages++;
 const {widths}=JSON.parse(fs.readFileSync(new URL('../bootstrap/terms.json',import.meta.url)));
 const {terms}=source.runtime.lexicon;
 assert.equal(terms.length,widths.length);
 assert.deepEqual(kernel.functions[14],{type:1,derive:'vocabulary',widths});
 const encoded=terms.map((value,i)=>{
   assert.equal(typeof value,'string');
   assert.equal(Buffer.byteLength(value),value.length);
   assert.ok(widths[i]<=255&&widths[i]>=value.length);
   return String.fromCharCode(value.length)+value.padEnd(widths[i],'\0');
 }).join('');
 assert.equal(encoded.length,16175);assert.equal(kernel.data[0][0],65536+encoded.length);
 kernel.data.push([65536,encoded]);
 kernel.functions[14]={type:1,locals:[],body:'local.get 0 i32.const '+encoded.length+' i32.ge_u if i32.const 0 return end local.get 0 i32.const 65537 i32.add local.get 0 i32.load8_u offset=65536 call 15'};
 const slots=Object.keys(index);
 assert.deepEqual(kernel.functions.flatMap((f,i)=>f.derive==='lexicon'?[String(i)]:[]),slots);
 for(const slot of slots){
   const {relation}=index[slot];
   assert.deepEqual(kernel.functions[slot],{derive:'lexicon',relation,type:1});
   const table=Array.from({length:256},(_,code)=>{
     const c=String.fromCharCode(code),id=chars.get(c);
     if(relation==='class')return id?2**ids.indexOf(id):0;
     if(relation==='fold')return from.includes(c)?to.charCodeAt(from.indexOf(c)):code;
     return Number(sets[relation].includes(id));
   });
   kernel.data.push([address,String.fromCharCode(...table)]);
   kernel.functions[slot]={type:1,locals:[],body:'local.get 0 i32.const 255 i32.and i32.load8_u offset='+address};
   address+=256;
 }
 return slots.length;
}
