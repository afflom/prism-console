import {providers} from './linked.mjs';
import {helpers} from './plan.mjs';
import {documentObservation} from './asset-ports.mjs';
import {generationOutcome} from './generation.mjs';
// Reference lowering for named input observations. Target numbers belong to
// the reviewed ABI in bootstrap/ports.json, never to editable source values.
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
const digest=value=>'blake3:'+Buffer.from(blake3(Buffer.from(JSON.stringify(value,(_,v)=>
  v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)))).toString('hex');
export function observations({emit,push,temp,bindings,fields,constant,f,documentBuffer}){
 function observe([name,...args],table=f.observers){
   assert.ok(table&&Object.hasOwn(table,name));
   const {signature,target,result}=table[name];
   assert.equal(args.length,signature.replace(/[01a]/g,'').length);
   if(result==='compileBatch'){
     assert.equal(f.service,'compiler.resolveSubjects');assert.deepEqual([name,target,signature],['compile',473,'v']);
     push('local.get 0 local.get 1');emit(args[0]);
     push('i32.const 0 call 473 local.get 0 i32.load if return end i32.const 1 call 24');
     return;
   }
   if(result==='checkedParts'){
     if(f.service==='compiler.modelInput')assert.deepEqual([target,signature],[providers[name],'v']);
     else if(f.service==='compiler.plan')assert.deepEqual([target,signature],helpers[name]);
     else{
       assert.equal(f.service,'compiler.renderTarget');
       assert.deepEqual([target,signature],{cache:[570,'vv'],controller:[621,'vvv'],edge:[620,'vv'],view:[619,'vvv']}[name]);
     }
     push('local.get 0');
     for(const arg of args)emit(arg);
     push('call',target,'local.get 0 i32.load if return end local.get 0 i32.load offset=4');
     return;
   }
   if(result==='visitOperand'){
     assert.ok(['compiler.expression','compiler.auditRules'].includes(f.service));
     if(f.service==='compiler.auditRules')assert.equal(name,'plan');
     assert.deepEqual([signature,target],{fields:['v',477],adapter:['vv',478],plan:['vv',479]}[name]);
     push('local.get 0 local.get 1');
     for(const arg of args)emit(arg);
     push('local.get 3 call',target,'local.get 0 i32.load if return end i32.const 1 call 24');return;
   }
   if(result==='applyPlan'){
     assert.equal(f.service,'compiler.plan');assert.deepEqual([name,signature,target],['apply','v',486]);
     const visit=temp(),scope=temp();
     emit(args[0]);push('local.set',visit,'global.get 1 i32.const 16 i32.sub local.tee',scope,'global.set 1');
     for(const [index,field] of ['argument','bindings','variables','depth'].entries()){
       push('local.get',scope,'local.get',visit,constant(field),'call 17');
       if(field==='depth')push('call 12');
       push('i32.store offset='+index*4);
     }
     push('local.get 0 local.get 1 local.get',visit,constant('body'),'call 17 local.get',scope,'call 486',
       'local.get',scope,'i32.const 16 i32.add global.set 1 local.get 0 i32.load if return end i32.const 1 call 24');
     return;
   }
   if(result==='visitPlan'){
     assert.ok(['compiler.expression','compiler.emitFields','compiler.adapterPlan','compiler.auditRules'].includes(f.service));
     assert.deepEqual([name,signature,target],['visit','v',486]);
     const visit=temp(),scope=temp(),depth=f.kinds.length-1;
     emit(args[0]);push('local.set',visit,'global.get 1 i32.const 16 i32.sub local.tee',scope,'global.set 1');
     for(const [offset,key] of [[0,'argument'],[4,'bindings']])
       push('local.get',scope,'local.get',visit,constant(key),'call 17 i32.store offset='+offset);
     push('local.get',scope,'call 4 i32.store offset=8 local.get',scope,'local.get',depth,'i32.store offset=12');
     push('local.get 0 local.get 1 local.get',visit,constant('body'),'call 17 local.get',scope,'call 486',
       'local.get',scope,'i32.const 16 i32.add global.set 1 local.get 0 i32.load if return end i32.const 1 call 24');
     return;
   }
   if(result==='emission'){
     const cases={'compiler.programStep':{expression:['v0',473],content:['v1',473]},'compiler.emitAction':{expand:['vX',486]}};
     assert.deepEqual([signature,target],cases[f.service]?.[name]);
     const frame=temp(),error=temp();
     const field=k=>push('local.get 0',constant(k),'call 17');
     const base=()=>{field('pages');push('call 12 i32.const 16 i32.shl')};
     push('global.get 1 i32.const 144 i32.sub local.tee',frame,'global.set 1');
     const order='widths source data literals cursor limit symbols function slot ports code locals params nodes sink cells forms actions state targets inputs results required traversal each links'.split(' ');
     for(const [i,key]of order.entries()){
       push('local.get',frame);
       if(key==='cursor'){base();field('used');push('call 12 i32.add')}
       else if(key==='limit'){base();push('i32.const 655360 i32.add')}
       else if(key==='nodes')push('i32.const 0');
       else{field(key);if(['slot','params','sink'].includes(key))push('call 12')}
       push('i32.store offset='+(16+i*4));
     }
     push('local.get',frame,'local.get',frame,'i32.const 16 i32.add');
     for(const [i,tag]of [...signature].entries()){
       if(tag==='0'||tag==='1'){push('i32.const',tag);continue}
       const x=args[i];
       if(signature[i]!=='X'){emit(x);continue}
       const scope=temp();emit(x);push('local.set',scope);
       for(const [index,key]of ['argument','bindings','variables'].entries())
         push('local.get',frame,'local.get',scope,constant(key),'call 17 i32.store offset='+(120+4*index));
       push('local.get',frame,'i32.const 0 i32.store offset=132 local.get',frame,'i32.const 120 i32.add');
     }
     push('call',target,'local.get',frame,'i32.load if local.get',frame,'i32.load local.get',frame,'i32.load offset=4 call 15 local.set',error,
       'else local.get 0',constant('used'),'local.get',frame,'i32.load offset=32');
     base();
     push('i32.sub call 28 call 10 drop i32.const 0 local.set',error,'end local.get',frame,'i32.const 144 i32.add global.set 1 local.get',error);
     return;
   }
   const frame=['outcome','route','finding','diagnostic','pair','payload','presence'].includes(result),array=['issues','checkedIssues'].includes(result);
   const replay=result==='replay',output=frame||array||replay?temp():null;
   if(replay)push('global.get 3 i32.eqz if i32.const 1 global.set 3');
   if(frame){
     push('global.get 1 i32.const 64 i32.sub local.tee',output,'global.set 1');
     if(result!=='payload')push('local.get',output);
   }
   for(const tag of signature){
     if(tag==='0'||tag==='1'){push('i32.const',tag);continue}
     if(tag==='a'){
       assert.equal(result,'payload');
       const errors=temp();push('call 14 local.tee',errors,'local.get',output,'local.get',errors,'i32.store offset=52');
       continue;
     }
     const x=args.shift();
     if(tag==='K'){
       assert.deepEqual(Object.keys(x),['$input']);
       const port=bindings.get(x.$input);
       assert.match(port,/^local[.]get [0-9]+ local[.]get [0-9]+ call 15$/);
       push(port.slice(0,-8));
     }else if(tag==='S'){
       assert.equal(result,'payload');push('local.get',output);emit(x);
       const size=temp();
       push('local.get',output,'i32.const 48 call 0 local.tee',size,'i32.const 48 local.get',size,'i32.const 48 i32.lt_u select');
     }else if(tag==='R'){
       assert.equal(f.service,'mcp.compatibility');assert.ok(f.layouts);
       assert.equal(signature,'vRR');assert.equal(target,371);
       const address=documentBuffer+(args.length===0?256:0),size=temp();
       push('i32.const',address);emit(x);
       push('i32.const',address,'i32.const 256 call 0 local.tee',size,
         'i32.const 256 i32.ge_u if local.get 0 return end local.get',size);
     }else if(tag==='s'){
       assert.equal(typeof x,'string');push(constant(x).replace(/ call 15$/,''));
     }else if(tag==='T'){
       push('i32.const',documentBuffer);emit(x);const bytes=temp();
       push('local.tee',bytes,'call 1 i32.const 1048576 i32.le_u if local.get',bytes,'i32.const',documentBuffer,
          'i32.const 1048576 call 9 local.set',bytes,'else i32.const 0 local.set',bytes,'end local.get',bytes);
     }else if(tag==='B'){
       push('i32.const 1265552');emit(x);push('i32.const 1265552 i32.const 98304 call 9');
     }else{
       assert.ok(['v','i'].includes(tag));emit(x);if(tag==='i')push('call 12');
     }
   }
   if(array)push('call 14 local.tee',output);
   push('call',target);
   if(replay)push('local.set',output,'i32.const 0 global.set 3 else i32.const 0 local.set',output,'end local.get',output);
   else if(frame){
     if(result==='outcome'){
       if(f.service==='compiler.emitFields')assert.deepEqual([name,signature,target],['decode','v',485]);
       else if(f.service==='compiler.start')assert.deepEqual([name,signature],['record','v']);
       else assert.ok(generationOutcome(f.service,name,signature)||documentObservation(f.service,name,signature,target));
       const value=temp();
       push('local.get',output,'i32.load if call 4',constant('error'),'local.get',output,'i32.load local.get',output,
        'i32.load offset=4 call 15 call 10 local.set',value,'else call 4',constant('value'),'local.get',output,
        'i32.load offset=4 call 10 local.set',value,'end local.get',value);
     }else if(result==='route'){
       assert.deepEqual([target,signature],{'gateway.graph':[98,'v'],'gateway.request':[99,'vi1']}[f.service]);
       push('call 4',constant('code'),'local.get',output,target===98?'i32.load8_u':'i32.load','call 28 call 10',constant('name'),'local.get',output,'i32.load offset=4 call 10');
     }
     else if(result==='presence')push('local.get',output,'i32.load call 24');
     else if(result==='finding'){
       if(f.service==='admission.stage'){
         assert.deepEqual([target,signature],{seal:[346,'vvvvv'],script:[255,'Tv'],markup:[294,'Tv'],role:[364,'vT0']}[name]);
       }else if(['admission.anchor','admission.proof'].includes(f.service)){
         assert.deepEqual([name,target,signature],['stage',384,'vv']);
       }else if(f.service==='response.bundlePart'){
         assert.deepEqual([target,signature],{role:[409,'vv'],audit:[384,'vv']}[name]);
       }else if(f.service==='draft.artifact'){
         assert.equal(signature,'T0');assert.ok([255,294].includes(target));
       }else{
         assert.ok(['graphql.accountWrite','graphql.enrollment'].includes(f.service));
         assert.equal(name,'validation');assert.equal(signature,'v');assert.equal(target,420);
       }
       const value=temp();
       push('i32.const 0 local.set',value,'local.get',output,'i32.load if call 4',constant('code'),
         'local.get',output,'i32.load local.get',output,'i32.load offset=4 call 15 call 10',constant('error'),
         'local.get',output,'i32.load offset=8 local.get',output,'i32.load offset=12 call 15 call 10 local.set',value,'end local.get',value);
     }
     else if(result==='pair')push('call 4',constant('authority'),'local.get',output,'i32.load call 10',constant('mixed'),'local.get',output,'i32.load8_u offset=4 call 24 call 10');
     else if(result==='payload')push('local.get',output,'i32.load offset=52');
     else push('local.get',output,'i32.load local.get',output,'i32.load offset=4 i32.const 0 local.get',output,'i32.load select call 15');
     push('local.get',output,'i32.const 64 i32.add global.set 1');
   }else if(array){if(result==='checkedIssues')push('drop');push('local.get',output)}
   else if(result==='effect'){
     assert.ok(['ledger.advance','ledger.workspace'].includes(f.service));
     assert.equal(target,192);assert.equal(signature,'vv');push('i32.const 0');
   }else if(result==='digest'){
     assert.equal(f.service,'release.chunk');assert.equal(target,8);assert.equal(signature,'v');
     const offset=temp(),digit=temp();
     push('i32.const',documentBuffer,'i32.const 64 call 0 i32.const 64 i32.ne if i32.const 0 return end i32.const 0 local.set',offset,
      'loop local.get',offset,'i32.const 1 i32.shr_u');
     for(const x of [0,1]){
       push('local.get',offset,'i32.load8_u offset='+(documentBuffer+x),'local.tee',digit,'i32.const 87 i32.const 48 local.get',digit,'i32.const 97 i32.ge_u select i32.sub');
       if(!x)push('i32.const 4 i32.shl');
     }
     push('i32.or i32.store8 offset='+documentBuffer,'local.get',offset,'i32.const 2 i32.add local.tee',offset,
       'i32.const 64 i32.lt_u br_if 0 end i32.const',documentBuffer,'i32.const 32 call 21');
   }else if(result==='resolution'){
      const raw=temp();
      push('local.set',raw,'call 4',constant('denied'),'local.get',raw,'i32.const -1 i32.eq call 24 call 10',constant('value'),
       'i32.const 0 local.get',raw,'local.get',raw,'i32.const -1 i32.eq select call 10');
   }
   else if(result==='integer')push('call 28');
   else if(result==='boolean')push('call 24');
   else assert.equal(result,'value');
 }
 function lower(op,x){
   switch(op){
     case '$observe':observe(x);break;
     case '$send':assert.ok(f.destinations&&f.layouts);observe(x,f.destinations);break;
     case '$transition':{
       assert.ok(f.layouts&&f.changes&&Array.isArray(x));assert.equal(x.length,2);
       for(const [name,value] of Object.entries(x[0])){
         assert.ok(Object.hasOwn(f.changes,name));
         const entry=f.changes[name];
         if(name==='mode'){
           assert.ok(Object.hasOwn(entry,value)&&Number.isInteger(entry[value]));
           push('i32.const 0 i32.const',entry[value],'i32.store offset=1462436');
         }else if(entry[0]==='body'){
           push('local.get 0',constant('bodyText'));emit(value);push('call 10 drop');
         }else{
           const [type,addr]=entry;
           assert.ok(['word','flag','handle','number','byte'].includes(type));
           push('i32.const 0');emit(value);
           if(type==='number'||type==='byte')push('call 12');else if(type!=='handle')push('call 12 i32.eqz i32.eqz');
           push((type==='flag'||type==='byte'?'i32.store8':'i32.store')+' offset='+addr);
         }
       }
       emit(x[1]);break;
     }
     case '$cases':{
       assert.equal(f.service,'testnet.inventory');assert.ok(x.length>0&&x.length<=256);
       push('call 14');
       for(const [index,row] of x.entries()){
         assert.equal(row.id,'D-'+(index+1));assert.ok(row.label);
         assert.deepEqual(Object.keys(row).sort(),['expect','id','label']);
         push('call 4',constant('id'),constant(row.id),'call 10',constant('caseKappa'),constant(digest(row)),'call 10',constant('caught'));
         emit(row.expect);push('i32.const 1 call 24 call 5 call 24 call 10 call 18');
       }
       break;
     }
     case '$let':{
       assert.ok(x.length>=2&&x.length<=33);
       const entries=x.slice(0,-1);
       for(const [name,expr]of entries){
         assert.ok(!bindings.has(name));
         const index=temp();emit(expr);push('local.set',index);
         bindings.set(name,'local.get '+index);
       }
       emit(x.at(-1));entries.forEach(([name])=>bindings.delete(name));break;
     }
     case '$when':{
       const selected=temp();push('i32.const 0 local.set',selected);
       emit(x[0]);push('call 12 if');emit(x[1]);push('local.set',selected,'end local.get',selected);break;
     }
     case '$base64Bytes':emit(x);push('i32.const 0 i32.const 0 call 19');break;
     case '$base64Json':emit(x);push('i32.const 0 i32.const 1 call 19 call 6');break;
     case '$base64urlBytes':emit(x);push('i32.const 1 i32.const 0 call 19');break;
     case '$base64urlJson':emit(x);push('i32.const 1 i32.const 1 call 19 call 6');break;
     case '$slice':
       assert.ok(Array.isArray(x)&&x.length===3&&x.slice(1).every(n=>Number.isInteger(n)&&(n|0)===n));
       emit(x[0]);push('i32.const',x[1],'i32.const',x[2],'call 2');break;
     case '$at':emit(x[0]);push('i32.const',x[1],'call 20');break;
     case '$sum':emit(x[0]);push('call 12');emit(x[1]);push('call 12 i32.add call 28');break;
     case '$with':emit(x[0]);push('call 25');fields(x[1]);break;
     case '$append':case '$without':emit(x[0]);push('call 25');emit(x[1]);push('call',op==='$append'?18:27);break;
     default:throw Error('Unrecognized service operator '+op);
   }
 }
 return lower;
}
