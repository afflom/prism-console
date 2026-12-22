import {components} from './component-rules.mjs';
const component=process.argv.includes('--components');
// Generate sealed action plans for the assembler's readers and type writer.
// All parameters are internal. No workspace edit may supply a plan or address.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/values-child.json');
assert.equal(sha(raw),'34171b671ec23bb95fe2a353a8ff1d7531bf0c768728675e72bc62f855414fa8');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const [source,lib]=[sourcePath,library].map(n=>JSON.parse(base.assets[n].bodyText));
const k=lib.kernel,rules=source.runtime.services,catalog=rules['compiler.intrinsicCatalog'];
const digest=v=>host.blake3Hex(Buffer.from(canonical(v)));
const p=n=>['parameter',n],r=x=>['read',x],set=(x,a)=>['bind',x,a],seq=(...a)=>['sequence',...a],
 guard=(...x)=>['guard',...x],stop=x=>['result',x??['unit']],loop=(...a)=>['scope',['cycle',...a,['repeat']]],
 exit=x=>['leaveIf',x,1],add=(a,b)=>['sum',a,b],sub=(a,b)=>['difference',a,b],inc=x=>set(x,add(r(x),1)),
 eq=(a,b)=>['equal',a,b],lt=(a,b)=>['before',a,b],gt=(a,b)=>['after',a,b],ge=(a,b)=>['atEnd',a,b],
 and=(a,b)=>['intersection',a,b],or=(a,b)=>['union',a,b],sh=(x,n)=>['shiftLeft',x,n],
 load=(ptr,i)=>['wordAt',i,ptr],byte=(ptr,i)=>['byteAt',i,ptr],write=(ptr,i,x)=>['storeAt',i,ptr,x],
 flag=(ptr,i,x)=>['storeByte',i,ptr,x],part=(x,i)=>['octet',add(x,i)],nil=x=>['empty',x];
const dest=p(0),src=p(1),length=p(2),pos=r('pos'),start=r('start'),value=r('value'),end=r('end');
const pair=(a,b)=>seq(write(dest,0,a),write(dest,4,b));
const reject=key=>seq(['outputSpan',key],set('size',['unit']),set('reason',['unit']),pair(r('reason'),r('size')),stop());
function install(slot,name,kinds,inputs,output,locals,body){
 const service='compiler.'+name,action=name;
 assert.ok(!rules[service]&&!catalog.actions.actions[action]&&k.functions[slot].body);
 const definition={action,inputs:inputs.split(' '),output};
 rules[service]=definition;
 catalog.actions.actions[action]={service,kinds,sealed:true,exact:output,locals:locals.split(' '),body};
 k.functions[slot]={type:k.functions[slot].type,derive:'projection',service,kinds,action,context:[],dependencies:[],layouts:[digest(definition)]};
 console.log(slot,service,digest(definition));
}
install(495,'findOctet','pipi','destination octet bytes length',{match:'first',width:8},'pos target',seq(
 set('target',and(src,255)),loop(exit(ge(pos,p(3))),exit(eq(part(p(2),pos),r('target'))),inc('pos')),pair(lt(pos,p(3)),pos)));
if(!component)install(529,'nextPair','p','cursor',{header:8,stride:2,tag:1},'pos record',seq(
 set('pos',load(dest,0)),guard(ge(pos,load(dest,4)),stop(0)),write(dest,0,add(pos,1)),
 set('record',add(dest,sh(pos,1))),or(1,or(sh(byte(r('record'),8),8),sh(byte(r('record'),9),16)))));
function operand(hex){
 const digit=r('digit'),c=r('char');
 const fail=code=>hex?seq(flag(dest,1,code),flag(dest,0,1),stop()):reject('invalid');
 const max=hex?268435455:429496729;
 const bad=hex?gt(value,max):or(gt(value,max),and(eq(value,max),gt(digit,5)));
 const decode=hex?['chooseValue',add(and(sub(c,65),-33),10),sub(c,48),gt(c,57)]:sub(c,48);
 return seq(...(hex?[]:[guard(nil(src),reject('missing'))]),guard(nil(length),fail(0)),
   set('pos',eq(['octet',src],43)),guard(eq(pos,length),fail(1)),
   loop(exit(ge(pos,length)),set('char',part(src,pos)),set('digit',decode),
    guard(ge(digit,hex?16:10),fail(1)),guard(bad,fail(2)),
    set('value',add(hex?sh(value,4):add(sh(value,3),sh(value,1)),digit)),inc('pos')),
   hex?seq(write(dest,4,value),flag(dest,0,0)):pair(0,value));
}
install(533,'countOperand','ppi','destination bytes length',{base:10,bits:32,leadingPlus:true,missing:'MISSING_OPERAND',invalid:'BAD_OPERAND'},
 'pos char digit value size reason',operand(false));
install(535,'hexOperand','ppi','destination bytes length',{base:16,bits:32,leadingPlus:true,case:'either',empty:0,invalid:1,overflow:2},
 'pos char digit value',operand(true));
// Split a validated byte slice using its one-to-four-byte delimiter. The
// completed flag and final empty field distinguish split from split_terminator.
const width=r('width'),offset=r('offset'),data=r('data');
install(532,'nextField','pp','destination cursor',{delimiterLimit:4,emptyTail:'specified'},'data pos end start width offset',seq(
 guard(byte(src,37),seq(write(dest,0,0),stop())),set('data',load(src,4)),set('pos',load(src,12)),set('end',load(src,16)),
 set('start',load(src,28)),set('width',byte(src,24)),
 guard(and(and(lt(0,width),lt(width,5)),['within',end,load(src,8)]),loop(
   exit(ge(pos,end)),inc('pos'),['repeatIf',lt(pos,width)],
   set('offset',0),loop(exit(ge(offset,width)),exit(['distinct',part(add(data,sub(pos,width)),offset),part(add(src,20),offset)]),inc('offset')),
   guard(eq(offset,width),seq(write(src,12,pos),write(src,28,pos),pair(add(data,start),sub(sub(pos,width),start)),stop())))),
 write(src,12,pos),flag(src,37,1),set('end',load(src,32)),
 guard(or(byte(src,36),['distinct',start,end]),pair(add(data,start),sub(end,start)),write(dest,0,0))));
// Write groups of equal local types. Signatures always use single types.
const sink=src,types=p(2),count=r('count'),groups=r('groups'),token=r('token'),cursor=r('cursor');
const append=v=>seq(set('cursor',load(sink,8)),guard(ge(cursor,load(sink,4)),reject('full')),
 ['writeByte',add(load(sink,0),cursor),v],write(sink,8,add(cursor,1)));
const tags={i32:127,i64:126,v128:123};
let tag=reject('unknown');
for(const [name,v] of Object.entries(tags).reverse())tag=guard(['val_eq',token,['literal',name]],set('value',v),tag);
install(531,'writeTypes','ppvi','destination writer types grouped',
 {tags,maximum:127,encoding:'uleb128',invalid:'BAD_TYPES',full:'OUTPUT_LIMIT',unknown:'BAD_VALUE_TYPE',limit:'TOO_MANY_TYPE_GROUPS'},
 'end start cursor groups pos token next count value size reason',seq(
 guard(['distinct',['json_type',types],4],reject('invalid')),set('end',['val_len',types]),set('start',load(sink,8)),append(0),
 loop(exit(ge(pos,end)),set('token',['json_at',types,pos]),set('next',add(pos,1)),
   guard(p(3),seq(loop(exit(ge(r('next'),end)),exit(nil(['val_eq',['json_at',types,r('next')],token])),inc('next')),
     set('count',sub(r('next'),pos)),loop(exit(lt(count,128)),append(or(count,128)),set('count',['shiftRight',count,7])),append(count))),
   tag,append(value),inc('groups'),set('pos',r('next'))),
 guard(gt(groups,127),reject('limit')),['writeByte',add(load(sink,0),start),groups],write(dest,0,0)));
// The scanner returns the end of the valid prefix and the number of
// malformed octets, or an absent length for an incomplete final sequence.
const lead=r('lead'),span=r('span'),step=r('step'),next=r('next');
const invalid=n=>seq(pair(1,pos),write(dest,8,n===0?0:or(sh(n,8),1)),stop());
const boundary=(code,op,cut)=>and(eq(lead,code),op(next,cut));
install(501,'validateText','ppi','destination bytes length',
 {encoding:'utf8',reject:['overlong','surrogate','outOfRange'],partial:'prefix'},
 'pos lead span step next',seq(
 loop(exit(ge(pos,length)),set('lead',part(src,pos)),
   guard(lt(lead,128),inc('pos'),seq(
    guard(or(lt(lead,194),gt(lead,244)),invalid(1)),
    set('span',add(2,add(ge(lead,224),ge(lead,240)))),set('step',1),
    loop(exit(ge(step,span)),guard(ge(add(pos,step),length),invalid(0)),
      set('next',part(src,add(pos,step))),
      guard(or(lt(next,128),gt(next,191)),invalid(step)),
      guard(and(eq(step,1),or(or(boundary(224,lt,160),boundary(237,ge,160)),
        or(boundary(240,lt,144),boundary(244,ge,144)))),invalid(1)),inc('step')),
    set('pos',add(pos,span))))),
 pair(0,src),write(dest,8,length)));
// No other call site uses the old wide multiplication helper. A checked
// decimal step needs only the carry out of the low word and a high word.
assert.deepEqual(k.functions.flatMap((f,i)=>/(^|\n)call 625(\n|$)/.test(f.body)?[i]:[]),[534]);
assert.equal(k.functions[594].type,18);
assert.ok(!k.exports.some(([,kind,id])=>kind===0&&id===625));
const ten=x=>add(sh(x,3),sh(x,1)),upper=x=>['shiftRight',x,16];
install(594,'decimalHigh','iii','high low digit',{base:10,limbBits:16},'carry',seq(
 set('carry',upper(add(ten(and(src,65535)),p(2)))),add(ten(dest),upper(add(ten(upper(src)),r('carry'))))));
k.functions[594].type=0;
const high=r('high'),low=r('low'),negative=r('negative'),digit=r('digit');
const error=code=>seq(flag(dest,1,code),flag(dest,0,1),stop());
const threshold=-858993460;
const maximum=and(eq(high,214748364),eq(low,threshold));
const tooLarge=or(gt(high,214748364),and(eq(high,214748364),gt(low,threshold)));
install(534,'signedOperand','ppi','destination bytes length',
 {base:10,bits:64,leadingPlus:true,empty:0,invalid:1,overflow:2,underflow:3},
 'pos negative digit low high',seq(
 guard(nil(length),error(0)),set('negative',eq(['octet',src],45)),
 set('pos',or(negative,eq(['octet',src],43))),guard(eq(pos,length),error(1)),
 loop(exit(ge(pos,length)),set('digit',sub(part(src,pos),48)),guard(gt(digit,9),error(1)),
   guard(or(tooLarge,and(maximum,gt(digit,add(7,negative)))),error(add(2,negative))),
   set('high',['actionCall','compiler.decimalHigh',high,low,digit]),set('low',add(ten(low),digit)),inc('pos')),
 guard(negative,seq(set('high',sub(sub(0,high),['distinct',low,0])),set('low',sub(0,low)))),
 write(dest,8,low),write(dest,12,high),flag(dest,0,0)));
if(component)components(k,rules,catalog,digest);
k.functions[496].layouts=[digest(catalog)];
console.log('Catalog',digest(catalog));
source.library='blake3:'+host.blake3Hex(pack(lib));
if(process.argv.includes('--inspect'))process.exit(0);
const compile=async(doc,assets)=>{
 const send=await boot(host,Buffer.from(doc.wasmBase64,'base64'),assets);
 const reply=await send({action:'rebuild_workspace',context:{view:'bundle'}});
 if(reply.isError)throw Error(JSON.stringify(reply.structuredContent).slice(0,250));
 const {bundle,releaseReady}=reply.structuredContent;
 assert.equal(releaseReady,false);
 return bundle;
};
const child=await compile(base,new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]));
console.log('Assembled',sha(pack(child)),child.manifest.sha256);
const d=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
const copy=await compile(child,d.assets);
assert.equal(sha(pack(copy)),sha(pack(child)));
console.log('Cold rebuild matched');
writeFileSync(component?'build/components-child.json':'build/writer-child.json',pack(child));
