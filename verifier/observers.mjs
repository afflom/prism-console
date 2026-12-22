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
   const frame=['diagnostic','pair','payload','presence'].includes(result),array=['issues','checkedIssues'].includes(result);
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
     if(result==='presence')push('local.get',output,'i32.load call 24');
     else if(result==='pair')push('call 4',constant('authority'),'local.get',output,'i32.load call 10',constant('mixed'),'local.get',output,'i32.load8_u offset=4 call 24 call 10');
     else if(result==='payload')push('local.get',output,'i32.load offset=52');
     else push('local.get',output,'i32.load local.get',output,'i32.load offset=4 i32.const 0 local.get',output,'i32.load select call 15');
     push('local.get',output,'i32.const 64 i32.add global.set 1');
   }else if(array){if(result==='checkedIssues')push('drop');push('local.get',output)}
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
           assert.ok(['word','flag','handle','number'].includes(type));
           push('i32.const 0');emit(value);
           if(type==='number')push('call 12');else if(type!=='handle')push('call 12 i32.eqz i32.eqz');
           push((type==='flag'?'i32.store8':'i32.store')+' offset='+addr);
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
