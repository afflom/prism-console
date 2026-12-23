import {digest} from './lowering.mjs';
// Independent lowering of bounded collection queries and admission contracts.
import assert from 'node:assert/strict';
export function contracts({reviewed=false,browserGuards=false,resultModel=false,rebind=false,sealed=false,relations=false,manifest=false,measureReduction,push,constant,bindings,emit,temp,self,service,sink=1}){
 const span=value=>constant(value).replace(/ call 15$/,'');
 function scan(kind,q){
   const {from,as,where,select}=q;
   const bounded=kind==='grow'&&Object.hasOwn(q,'limit');
   if(bounded){
     assert.equal(service,'admission.rule');assert.equal(q.rounds,64);
     assert.ok(['nodes','target'].includes(q.limit.$input));assert.ok(q.initial.length<=1);
   }
   const indexed=kind==='closure';
   if(indexed){kind='grow';assert.deepEqual(q.initial,[]);assert.ok(!bindings.has(as+'.known'))}
   else if(kind==='grow'&&!bounded)assert.equal(q.initial.length,1);
   assert.deepEqual(Object.keys(q).sort(),kind==='indexBy'?['as','from','key','select','where']:kind==='latest'?['after','as','by','from','select','where']:['as','from',...(['reduce','grow'].includes(kind)?['initial',...(bounded?['limit','rounds']:[]),'select','where']:kind==='each'?['rules']:['map','flatMap','find','maximum','total'].includes(kind)?['select','where']:['where'])]);
   assert.equal(typeof as,'string');assert.ok(as.length&&!bindings.has(as)&&!bindings.has(as+'.index'));
   if(['mcp.schemaContract','admission.jsonClosure'].includes(service)){
     assert.ok(as==='element'||as==='property');
     const node={$input:'node'};
     assert.deepEqual(from,as==='element'?node:{$keys:node});
   }
   const src=temp(),pos=temp(),row=temp(),result=temp();
   const known=indexed&&temp(),key=indexed&&temp();
   const grow=kind==='grow',pass=grow&&temp(),size=grow&&temp();
   const best=kind==='latest'&&temp();
   if(kind==='latest'){emit(q.after);push('local.set',best)}
   emit(from);push('local.set',src);
   if(grow){
     emit(q.initial);
     push('local.set',result,'i32.const 0 local.set',pass);
     if(indexed){push('call 4 local.set',known);bindings.set(as+'.known','local.get '+known)}
     push('loop local.get',result,'call 1 local.set',size);
     bindings.set(as+'.seen','local.get '+result);
   }
   push('i32.const 0 local.set',pos);
   if(kind==='reduce'){
     if(reviewed){
       // The digest of the whole rule is pinned in compact-image.mjs.
     }else if(measureReduction){
       assert.deepEqual(q,measureReduction);
       assert.equal(q.initial,0);
       assert.deepEqual(q.from,{$input:'ports'});
       assert.equal(q.as,'row');
     }else if(rebind&&service==='compiler.describeControl'){
       const pins={rowName:'483782b01f20657cfd2302c82f919da437afffce1d4b03bb2d7d42ad0e380719',
         operand:'87634d134b2ecbb24a782b766b3918a86d4c9ca21b74edec9535230e721823e1'};
       assert.equal(digest(q),pins[as]);
     }else if(relations&&service==='compiler.controller'&&as==='pair'){
       assert.equal(digest(q),'14b358dbecaeaf5396c165d2097ae8b782efa1193ce9052b10a49efeb2408b8f');
     }else if(browserGuards&&service==='compiler.controller'&&['guardId','guardTerm','segment'].includes(as)){
       const pins={guardId:['ef2435b1a79f26fc3078b7328c4f8fa8e72eb46f8f814bb23d3d71d6b686461c'],
         guardTerm:['d41baaeedc056abc13b2065ef232276df932ad0cf38f61f16fd3094822de8060'],
         segment:['5666b969b7be20a452277b61c1cc390cf386169d1b9a716e3fa4ddae991c4caa','174969f572081a02e6e5a339c6385cbda4efae867844e4eca2647913ba56291a']};
       assert.ok(pins[as].includes(digest(q)));
     }else if(resultModel&&service==='agent.workspace'&&as==='fieldName'){
       const slot=q.from.$item[1];assert.ok([1,2].includes(slot));
       assert.deepEqual(q,{from:{$item:[{$input:'guardRow'},slot]},initial:{$input:'facts'},as,where:true,
         select:{$get:[{$input:'fieldName.current'},{$input:'fieldName'}]}});
     }else if(manifest&&service==='compiler.controller'&&['guardId','guardTerm'].includes(as)){
       assert.equal(digest(q),as==='guardId'?'34c18e9cb5fa24e6528fcbd384d630212281e70392e18e7bcb0ad7f6432df3a9':'7102ea26cf2702f710d2b61fcb7fee444c550e1c2b0b077131d1e42913d8fbf4');
     }else if(sealed&&service==='compiler.controller'&&['member','scenario','condition'].includes(as)){
       // Only the reviewed release predicates may add collection loops.
       assert.ok(new Set([
         'fb9211761b98b3efc4454a8f0b7fa09658850a4a3e89b88a6c9aabb2a8861c48',
         '827efb80c3e9c05f21ab5539c0df7e675776a7556d42489326cd7a2139aec2d2',
         '5e0d3a9c2e617ef40e3ade2a303bdad935cc1521d40012b559d510a985a56960',
         '6d1ad9417ea852a3545440b23b1c572c2af5cf1456f6144ebd81600ba42af4b4',
         'd348f56912777f2b081a533957a2dee90c18aed63bcacb14c61e39df00cba60e',
         'e51de1de5229fe532c6adc0b7c6add86cadc8be9f00e0fe36ac92bd105f638ba'
       ]).has(digest(q)));
     }else if(manifest&&service==='compiler.controller'){
       assert.equal(as,'test');
       assert.equal(digest(q),'4a4eba7148a5a74359c0fb536e33e47c96b963d0c008f53dc8ebe77ceff7430c');
     }else if(manifest&&service==='compiler.handoff'){
       assert.equal(as,'fragment');
       assert.equal(digest(q),'b9e3d5f774fa3b1bb68e4ad5db02ff1dc7c3f911fe6b93ca2d666174c0012b82');
     }else if(service==='compiler.formEdit'){
       assert.equal(as,'segment');
       assert.deepEqual(from,{$input:'path'});
       assert.equal(where,true);
       assert.deepEqual(q.initial,{$get:[{$get:[{$input:'root'},'runtime','services']},{$input:'target'},'output']});
     }else if(service==='compiler.driverPredicate'&&as==='criterion'){
       assert.deepEqual(from,{$input:'operand'});
       assert.equal(where,true);
       assert.equal(q.initial,'true');
     }else if(service==='compiler.driverPredicate'){
       assert.deepEqual(from,{$get:[{$input:'operand'},'cases']});
       assert.equal(as,'caseRow');
       assert.deepEqual(q.initial,{$json:{$get:[{$input:'operand'},'fallback']}});
     }else assert.ok(['compiler.composeReceipt','compiler.previewReceipt','compiler.plan','compiler.auditRules','compiler.resolveSubjects','compiler.publishMedia','compiler.discoveryDocuments','compiler.manifestDocuments','compiler.assetDocuments','compiler.expression','compiler.emitFields','compiler.adapterPlan','compiler.spanTable','compiler.guestBytes','compiler.guestModule','compiler.guestProgram','compiler.mediaBlock','compiler.mediaProgram','compiler.pngProgram','compiler.formProgram','compiler.archiveProgram','compiler.emitProgram','compiler.language','compiler.grammar','compiler.actionConstraints','compiler.words','compiler.emitAction','compiler.lexicon','compiler.spanPrograms','compiler.planeProgram','compiler.servicePrograms','compiler.instructions','compiler.replay','compiler.vectorPrograms','response.agents','response.readDrafts','response.listEntry','response.open','response.drafts','response.account','response.history','response.enroll','namespace.history','ledger.replay','ledger.assemble','ledger.chunkIndex','ledger.tags','gateway.discovery','ledger.snapshot','workspace.catalog','workspace.apply','graph.project','delta.graph','admission.delta','mcp.compatibility','compiler.scalarTarget','compiler.driverModule','compiler.rangePlan','compiler.rangeLayout'].includes(service));
     assert.ok(!bindings.has(as+'.current'));
     emit(q.initial);push('local.set',result);
     bindings.set(as+'.current','local.get '+result);
   }else if(!grow)push(kind==='indexBy'?'call 4':['flatMap','map','filter'].includes(kind)?'call 14':'i32.const '+Number(kind==='every'),'local.set',result);
   push('block local.get',src,'call 13 i32.const 4 i32.ne br_if 0 loop local.get',pos,'local.get',src,'call 1 i32.ge_s br_if 1');
   push('local.get',src,'local.get',pos,'call 20 local.set',row);
   bindings.set(as,'local.get '+row);bindings.set(as+'.index','local.get '+pos+' call 28');
   if(kind==='each')audit(q.rules);
   else{
     emit(where);
     push('call 12',kind==='every'?'i32.eqz':'','if');
     switch(kind){
       case 'grow':
         push('local.get',result,'call 1');
         if(bounded){emit(q.limit);push('call 1')}else push('i32.const 128');
         push('i32.ge_s br_if 2 local.get',result);
         emit(select);
         if(indexed)push('local.tee',key,'local.get',known,constant('id:'),'local.get',key,'call 3 i32.const 1 call 24 call 10 drop');
         push('call 18');break;
       case 'indexBy':{
         const k=temp();push('block');emit(q.key);push('local.tee',k,'call 13 i32.const 3 i32.ne br_if 0');
         for(const name of ['','__proto__','prototype','constructor'])push('local.get',k,constant(name),'call 5 br_if 0');
         push('local.get',result,'local.get',k);emit(select);push('call 10 drop end local.get',result);break;
       }
       case 'flatMap':{
         const inner=temp(),offset=temp();
         emit(select);
         push('local.set',inner,'i32.const 0 local.set',offset,'block local.get',inner,'call 13 i32.const 4 i32.ne br_if 0 loop local.get',offset,
           'local.get',inner,'call 1 i32.ge_u br_if 1 local.get',result,'local.get',inner,'local.get',offset,'call 20 call 18 drop local.get',offset,
           'i32.const 1 i32.add local.set',offset,'br 0 end end local.get',result);break;
       }
       case 'map':push('local.get',result);emit(select);push('call 18');break;
       case 'filter':push('local.get',result,'local.get',row,'call 18');break;
       case 'reduce':case 'find':emit(select);break;
       case 'latest':{
         const rank=temp();
         emit(q.by);push('local.tee',rank,'call 218 local.get',best,'call 218 i64.gt_u if local.get',rank,'local.set',best);
         emit(select);push('local.set',result,'end local.get',result);break;
       }
       case 'maximum':{
         const value=temp();emit(select);
         push('call 12 local.tee',value,'local.get',result,'local.get',value,'local.get',result,'i32.gt_s select');
         break;
       }
       case 'total':assert.ok(['compiler.testMachines','graphql.catalog','standards.report'].includes(service));push('local.get',result);emit(select);push('call 12 i32.add');break;
       case 'count':push('local.get',result,'i32.const 1 i32.add');break;
       case 'every':case 'some':push('i32.const',Number(kind==='some'));break;
       default:throw Error('Unsupported query');
     }
     push('local.set',result,['reduce','filter','map','flatMap','indexBy','total','count','grow','maximum','latest'].includes(kind)?'':'br 2','end');
   }
   if(kind==='reduce')bindings.delete(as+'.current');
   bindings.delete(as);bindings.delete(as+'.index');
   push('local.get',pos,'i32.const 1 i32.add local.set',pos,'br 0 end end');
   if(grow){
     push('local.get',result,'call 1 local.get',size,'i32.gt_s local.get',pass,'i32.const 1 i32.add local.tee',pass,'i32.const',bounded?q.rounds:128,'i32.lt_s i32.and br_if 0 end');
     bindings.delete(as+'.seen');if(indexed)bindings.delete(as+'.known');
   }
   if(kind!=='each'){
     push('local.get',result);
     if(!['reduce','find','filter','map','flatMap','indexBy','grow','latest'].includes(kind))push('call',['total','count','maximum'].includes(kind)?28:24);
   }
 }
 function audit(rules){
   assert.ok(Array.isArray(rules)&&rules.length);
   for(const r of rules){
     if(r.emit!==undefined){
       assert.deepEqual(Object.keys(r),['emit']);
       push('local.get',sink);emit(r.emit);push('call 18 drop');
     }else if(r.require!==undefined){
       assert.deepEqual(Object.keys(r).sort(),['failure','require']);
       assert.deepEqual(Object.keys(r.failure).sort(),['code','message','prism']);
       emit(r.require);
       push('call 12 i32.eqz if local.get',sink,'call 4');
       for(const k of ['code','message','prism']){push(constant(k));emit(r.failure[k]);push('call 10')}
       push('call 18 drop end');
     }else if(r.when!==undefined){
       assert.deepEqual(Object.keys(r).sort(),['rules','when']);
       emit(r.when);push('call 12 if');audit(r.rules);push('end');
     }else{
       if(service==='admission.payload'&&r.descend){
         assert.equal(sink,2);
         if(r.descend==='element'){
           assert.deepEqual(Object.keys(r),['descend']);
           push(bindings.get('element'),'local.get 1 local.get 2 local.get 3 local.get 4 i32.const 0 local.get 6');
         }else{
           assert.equal(r.descend,'property');
           assert.deepEqual(Object.keys(r).sort(),['descend','strict']);
           push('local.get 0',bindings.get('property'),'call 17 local.get 1 local.get 2 local.get 3 local.get 4 i32.const 0 local.get 6');
           emit(r.strict);push('call 12 i32.and');
         }
         push('call',self);continue;
       }
       if(service==='admission.payload'&&r.schema){
         assert.deepEqual(Object.keys(r),['schema']);emit(r.schema);
         push('local.get 2 local.get 3 local.get 4 call 329');continue;
       }
       assert.equal(Object.keys(r).length,1);
       if(r.each)scan('each',r.each);
       else if(r.schema){
         assert.equal(service,'mcp.manifestContract');
         emit(r.schema);push('local.get 1',span('mcp-gmi'),'call 329');
       }else if(r.descend){
         assert.ok(['mcp.schemaContract','admission.jsonClosure'].includes(service));
         assert.ok(bindings.has(r.descend));
         if(r.descend==='property')push('local.get 0',bindings.get(r.descend),'call 17');
         else{assert.equal(r.descend,'element');push(bindings.get(r.descend))}
         push('local.get 1 local.get 2',service==='mcp.schemaContract'?'local.get 3':'','call',self);
       }else{
         assert.equal(service,'oauth.protocolContract');
         const frame=temp(),client=temp();
         emit(r.clientMetadata);
         push('local.set',client,'global.get 1 i32.const 16 i32.sub local.tee',frame,'global.set 1');
         push('local.get',frame,'local.get',client,'local.get',client,constant('client_id'),'call 17 i32.const 0 call 307');
         push('local.get',frame,'i32.load if local.get 1');
         for(const n of [0,4,8,12])push('local.get',frame,'i32.load offset='+n);
         push(span('access-control'),'call 318 end local.get',frame,'i32.const 16 i32.add global.set 1');
       }
     }
   }
 }
 return {scan,audit};
}
