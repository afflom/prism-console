import {observeWriter} from "./writer.mjs";
import {observeBinary} from './binary.mjs';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const read=p=>fs.readFileSync(p),doc=p=>JSON.parse(read(p));
const sha=b=>createHash('sha256').update(b).digest('hex');
const bundle=doc('build/bundle.json'),bindings=doc('bootstrap/spans.json');
const functions=doc('build/runtime.json').kernel.functions;
for(const [id,{name}] of Object.entries(bindings))if(id.startsWith('compiler:')){
 const n=functions.findIndex(f=>f.derive==='span'&&f.name===name);
 assert.ok(n>=435&&!bindings[n]);bindings[n]={name};delete bindings[id];
}
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const old=read('work/merged.wasm'),bytes=read('build/kernel.wasm');
assert.equal(sha(old),'f196b0b56345c56fafa5a91c2ee1ac655b9e309e6469c281d224db4886a23f11');
const expose=b=>{
 const convert=(command,input)=>execFileSync('wasm-tools',[command,'-'],{input,maxBuffer:12<<20});
 const wat=convert('print',b).toString();
 const off=WebAssembly.Module.imports(new WebAssembly.Module(b)).length;
 const names=Object.entries(bindings).filter(([i])=>b!==old||i<434).map(([slot,f])=>'(export "test.'+f.name+'" (func '+(off+Number(slot))+'))');
 return convert('parse',wat.slice(0,wat.lastIndexOf(')'))+names.join('\n')+')');
};
const test=async(kernel,engine,restricted=false)=>{
 const h=host.createHostEnv(),compiled=engine==='portable'?{parsed:host.parseWasmPortable(kernel)}:await host.compileKernel(kernel);
 const instance=await host.instantiateKernel(compiled,h.imports);h.attach(instance);
 const e=instance.exports,fn=Object.fromEntries(Object.values(bindings).map(({name})=>[name,e['test.'+name]]));
 const mem=new Uint8Array(e.memory.buffer),words=new DataView(mem.buffer);
 const a=800000,b=802000,c=804000;
 if(restricted)return observeBinary(fn.portableModule,mem,old,bytes,true);
 const binary=engine==='archive'?null:observeBinary(fn.portableModule,mem,old,bytes);
 const digests=[];
 for(const n of [0,1,2,3,4,7,8,31,32,33,54,55,56,57,62,63,64,65,119,120,127,128,129,255,256,257,1025]){
    const input=Buffer.from(Array.from({length:n},(_,j)=>j*73+n));
    const expected=sha(input);
    mem.set(input,a+1);
    for(const [name,size,encoding] of [['digestHex',64,'utf8'],['digestBytes',32,'hex']]){
       mem.fill(173,c,c+size+2);
       fn[name](c+1,a+1,n);
       assert.equal(mem[c],173);
       assert.equal(mem[c+size+1],173);
       const actual=Buffer.from(mem.slice(c+1,c+1+size)).toString(encoding);
       assert.equal(actual,expected,engine+' '+name+' '+n);
       assert.deepEqual(Buffer.from(mem.slice(a+1,a+1+n)),input);
       digests.push(actual);
    }
 }
 const rows=[];
 for(let n=0;n<256;n++){
   mem.set([97,n],a);mem.set([97,110,n,0,0,0,0,0],b);
   const folded=n>=65&&n<=90?n+32:n;
   mem[c]=folded;
   words.setUint32(c+8,1,true);fn.skip(a,2,c+8);
   rows.push([fn.componentName(a+1,1),fn.componentName(a,2),fn.tail(a,1,2,198),words.getUint32(c+8,true),
     fn.equal(a+1,1,c,1,0),fn.equal(a+1,1,c,1,1),fn.locate(b,3,n),fn.contains(n,b,8),fn.includes(b,3,n)]);
 }
 const strings=['','a','-x','x.y-z','a_b','9','A','aB','app/operator','/operator','/Operator','uor://x/operator','ABcdÉΔ','Q'.repeat(511)+'☕'];
 const samples=[];
 for(const text of strings){
  const buf=Buffer.from(text),n=buf.length;
  mem.set(buf,a);mem.set(Buffer.from('app'),b);
  mem.fill(0,c,c+600);fn.copy(c,a,n);
  assert.deepEqual(mem.slice(c,c+n),mem.slice(a,a+n));
  samples.push([fn.componentName(a,n),fn.prefix(a,n,b,3),fn.operator(a,n),h.get(fn.caseFold(h.alloc(text)))]);
 }
 const scans=[];
 for(let n=0;n<65;n++){
   const x=Uint8Array.from({length:n},(_,i)=>i%11);
   mem.set(x,a);
   for(const byte of [0,6,10,11,255]){
     // The historical caller guards the helper with a nonempty-length check.
     const index=fn.locate(a,n,byte),has=engine==='archive'&&!n?null:fn.includes(a,n,byte);
     assert.equal(index,x.indexOf(byte)<0?n:x.indexOf(byte));
     if(has!==null)assert.equal(has,+x.includes(byte));
     if(n>=8)assert.equal(fn.contains(byte,a,n),has);
     scans.push([index,has]);
   }
 }
 for(const [i,v] of ['Δ','next',''].entries()){
  const text=Buffer.from(v);mem.set(text,b+i*16);
  words.setUint32(a+i*8,b+i*16,true);words.setUint32(a+i*8+4,text.length,true);
 }
 const list=h.get(fn.textList(a,3));
 const compiler=engine==='archive'?null:{ascii:[],compare:[],join:[],invalid:[]};
 if(compiler){
   compiler.writes=observeWriter(fn,h,mem,words);
   for(let n=0;n<256;n++){
     mem.set([0,65,n,127],a);mem.set([0,65,128,0],b);
     compiler.ascii.push(fn.asciiSpan(a,4));
     compiler.compare.push(fn.byteDifference(a,b,4));
   }
   for(const length of [0,1,3,4,16,513]){
     mem.fill(32,a,a+length);mem.fill(32,b,b+length);
     compiler.ascii.push(fn.asciiSpan(a,length));
     compiler.compare.push(fn.byteDifference(a,b,length));
   }
   const parts=['A','雪','','B','🌿','D','E'];
   const list=h.alloc(parts);
   for(let from=0;from<=parts.length;from++){
     for(let to=from;to<=parts.length;to++)compiler.join.push(h.get(fn.joinRange(list,from,to)));
   }
   for(const [lo,hi] of [[1,0],[0,8],[-1,1],[2,-1]]){
     assert.throws(()=>fn.joinRange(list,lo,hi),/unreachable/i);
     compiler.invalid.push([lo,hi]);
   }
 }
 const faults=[];
 // The archived failure target loops forever. Only exercise the generated traps.
 if(engine!=='archive'){
   assert.deepEqual(h.get(fn.textList(a,0)),[]);
   for(const name of ['boundsFailure','sliceFailure','argumentFailure','abort','compilerBounds','compilerSlice','compilerText','compilerFormat','compilerMissing','compilerPanic','compilerBoundary']){
     assert.throws(()=>fn[name](0,0,0,0),/unreachable/i);faults.push(name);
   }
 }
 const authorities=[];
 if(engine!=='archive'){
   for(const input of ['','uor:/','uor://','UoR://uor','uor://uor/folder','uor://uor.foundation2','uor://a','uor://a_','uor://test.a','uor://_',
    'uor://test/Δ UOR://X9','UOR://PRISM','uor://test-uor://other','uor://example-org','uor://...','x'.repeat(1200)+'uor://someone']){
     const data=Buffer.from(input);mem.set(data,a);mem.fill(255,c,c+8);fn.privateAuthority(c,a,data.length,0,0);
     authorities.push([words.getUint32(c,true),words.getUint32(c+4,true)]);
   }
 }
 const readers={};
 const put=(addr,text)=>{const bytes=Buffer.from(text);mem.set(bytes,addr);return bytes.length};
 const index=(start=0)=>{words.setUint32(c+8,start,true);return c+8};
 const cursor=()=>words.getUint32(c+8,true);
 const found=()=>words.getUint32(c,true)?words.getUint32(c+4,true):-1;
 readers.search=[];
 for(const [source,needle] of [['',''],['a','ab'],['aBa','ba'],['aba','ab'],['aba',''],['αXα','X'],['a'.repeat(160)+'end','end'],['x|z','|'],['a','b']]){
   const n=put(a,source),m=put(b,needle);
   fn.searchBytes(c,a,n,b,m);
   const binary=found();
   fn.searchText(c,a,n,b,m,0);const exact=found();
   fn.searchText(c,a,n,b,m,1);const folded=found();
   readers.search.push([binary,exact,folded,fn.difference(a,b,Math.min(n,m))]);
 }
 readers.choices=[];
 for(const [options,value]of [['',''],['|','|'],['aa|bb','BB'],['|abc|def|','zabcdef'],['aa||xyz','xyz'],['x|a','b'],['a|b',''],['b|a|d','A']]){
   const n=put(a,options),m=put(b,value);
   readers.choices.push([0,1].flatMap(fold=>[fn.containsAlternative(b,m,a,n,fold),fn.matchesAlternative(a,n,b,m,fold)]));
 }
 readers.tokens=[];
 for(const [text,start]of [['',0],[' token',0],['foo,bar',2],['foo,bar',3],['foo,bar',4],['F9_z ',0],['a==x',0],['x=y',2],['# hidden\n  az',0],['\t, #x\n  #eof',0],['abc>ef',0],['a/by',0],['-Δ',0],['x',1]]){
   const n=put(a,text);
   fn.skipTrivia(a,n,index(start));const skipTo=cursor();
   const next=fn.nextToken(a,n,index(start)),end=cursor();
   const token=h.get(fn.readToken(a,n,index(start)))??null;
   const row=[skipTo,next,end,token,cursor()];
   for(const attr of [0,1]){
     fn.markupField(c,a,n,index(start),attr);
     row.push(words.getUint32(c,true)-a,words.getUint32(c+4,true),cursor());
   }
   readers.tokens.push(row);
 }
 readers.text=[];
 for(const [value,limit]of [[null,2],['',0],['Δ',1],['Δ',2],['abcd',3],['0',1]]){
   fn.boundedText(c,value===null?0:h.alloc(value),a,limit);
   const p=words.getUint32(c,true),n=words.getUint32(c+4,true);
   readers.text.push([p===a,n,...mem.slice(p,p+n)]);
 }
 readers.bytes=[0,5,262144,262145].map(n=>fn.boundedBytes(h.alloc(new Uint8Array(n))));
 const codec={digits:[],order:[],folded:[],lengths:[],sections:[],reads:[],limits:[]};
 const word=address=>words.getUint32(address,true),storeWord=(address,n)=>words.setUint32(address,n,true);
 const scalars=[null,'','000','Δ0A0','x','123',-321.08,'1.2.3','x0000319','9'.repeat(65),'x'.repeat(511)+'12',{},[11,2]];
 const values=scalars.map(v=>v===null?0:h.alloc(v));
 for(const left of values){
   const n=fn.ordinal(left,b);
   codec.digits.push(Buffer.from(mem.subarray(b,b+n)).toString());
   codec.order.push(values.map(right=>fn.compareOrdinal(left,right)));
 }
 for(const [s,t] of [['',''],['a','A'],['A','ab'],['HELLo','HElLo'],['Δ','δ'],['a','b']]){
   const x=Buffer.from(s),y=Buffer.from(t);mem.set(x,a);mem.set(y,b);codec.folded.push(fn.equalAscii(a,x.length,b,y.length));
 }
 for(const n of [-2147483648,-8193,-8192,-65,-64,-1,0,1,63,64,127,128,8191,8192,16383,16384,2147483647]){
   storeWord(c,0);fn.writeFrameLength(n,c);
   const unsigned=[...mem.slice(1363856,1363856+word(c))];
   storeWord(c,0);fn.writeConstant(a,c,n);
   codec.lengths.push([n,unsigned,[...mem.slice(a,a+word(c))]]);
 }
 for(const n of [0,1,127,128,255]){
   mem.fill(37,a,a+n);storeWord(c,0);fn.writeSection(c,10,a,n);
   codec.sections.push([...mem.slice(1232784,1232784+word(c))]);
 }
 for(const seq of [[],[0],[127],[128],[128,1],[129,128,2],[255,255,255,255,15],[128,128,128,128,128],[128,128,128,128,128,0],[255,255,255,255,255,255,0]]){
   mem.set(seq,a);storeWord(c,0);fn.readSectionLength(b,a,seq.length,c);
   const section=[word(b),word(b+4),word(c)];
   storeWord(c,0);storeWord(c+4,seq.length);storeWord(c+8,c+4);storeWord(c+12,a);storeWord(c+16,seq.length);
   fn.readFrameLength(b,c+8,c);
   const frame=[word(b)?Buffer.from(mem.slice(word(b),word(b)+word(b+4))).toString():'ok',word(b+4),word(c)];
   codec.reads.push([section,frame]);
 }
 storeWord(c,2047);mem[a+2048]=234;fn.writeConstant(a,c,128);codec.limits.push(word(c),mem[a+2047],mem[a+2048]);
 storeWord(c,32767);mem[1232784+32768]=123;fn.writeSection(c,10,a,8);codec.limits.push(word(c),mem[1232784+32767],mem[1232784+32768]);
 storeWord(c,98303);fn.writeFrameLength(2,c);codec.limits.push(word(c),mem[1363856+98303]);
 const versions=[null,'','0.0.0','v0.0.1','1.02.3','1.2.0','v1.2.1','1.2.30','1.3.1','2.2.3','1.2.3-rc','1.2.3.4','1.2.999999999','1.2.1000000000','V1.2.3','1.2.'];
 const tokens=versions.map(x=>x===null?0:h.alloc(x));
 const releases=tokens.map(x=>{
   fn.releaseVersion(c,x);
   const parts=[0,4,8].map(offset=>words.getInt32(c+offset,true));
   return [parts,tokens.map(y=>fn.patchAdvance(x,y))];
 });
 const queryCases={groups:[],variables:[]};
 for(const text of ['','abc','()','(a(b)c)more','(")")!','("a\\"b")end','(open','((x)','(nested("(a)"))!']){
   const bytes=Buffer.from(text);mem.set(bytes,a);storeWord(c,0);fn.skipArguments(a,bytes.length,c);
   queryCases.groups.push(word(c));
 }
 const input=x=>x===null?0:h.alloc(x);
 mem.set(Buffer.from('id'),a);
 for(const query of ['','id:$x','id : $x','uid:$x','id:$absent,id:$x','id:"Δ"','id: "plain"','id: ""','id:"bad','id:$var2','id:$a_b']){
   for(const vars of [null,{}, {id:'direct',x:'alias'}, {x:'alias',var2:'other',a_b:'nested'}]){
     const q=input(query),v=input(vars);
     queryCases.variables.push([fn.queryBinding(q,v,a,2),fn.queryVariable(q,a,2,v),fn.queryText(q,a,2,v)].map(r=>r?h.get(r):null));
   }
 }
 const probes={paths:[],operators:[],suffix:[],counters:[],octets:[],substitutions:[],indexes:[]};
 for(const uri of [null,'','uor:/x','uor://','UOR://x','uor://*','uor://*/a','uor://a','uor://-a','uor://a/',
   'uor://a/*','uor://a/prisms','uor://a/prisms/','uor://a/prisms/a.1','uor://a/prisms/a/b','uor://a/prisms/A',
   'uor://a/prisms//b','uor://a/private/a','uor://a/standards/0','uor://a/identities/x/','uor://a/prisms/x/*','uor://a/Δ']){
   probes.paths.push([null,'|private|','|prisms|standards|'].map(v=>fn.resourcePath(input(uri),input(v))));
 }
 for(const authority of ['uor','prism','uor.foundation','other','UOR'])for(const path of ['','test','prisms/test','foo.bar','a_b','-a','A','prisms/','0','a/b']){
   probes.operators.push(fn.operatorPath(input('uor://'+authority+'/'+path+'/operator')));
 }
 for(const text of [null,'','abc','xyabc','x'.repeat(255)+'xyz','Δabc'])for(const suffix of ['','abc','x','xyz','bc']){
   probes.suffix.push(fn.textSuffix(input(text),a,put(a,suffix)));
 }
 for(const value of [null,0,1,'',false,{},[12,34],-1.25,'0010','Δ19.3#7','18446744073709551614','18446744073709551615',
  '18446744073709551616','18446744073709551620','9'.repeat(128)]){
   probes.counters.push(BigInt.asUintN(64,fn.unsignedCounter(input(value))).toString());
 }
 for(const text of ['0.0.0.0','127.0.0.1','192.168.1.200','255.255.255.255','255.256.1.2','001.02.3.4','1..2.3','1.2.3.4.','1.2.3','1.2.3.4.5','..','1.-2.3.0','1.2.3.x','1.2.3.']){
   fn.dottedOctets(c,a,put(a,text));
   probes.octets.push(mem[c]?Array.from(mem.subarray(c+1,c+5)):null);
 }
 for(const [source,part,replace]of [['x','y','a'],['','a','x'],['aba','a',''],['aaa','aa','b'],['abcXYZxyz','xyz','1234'],['ΔΔ','Δ','å'],['aab','aab','abc'],['xy','xyz','0']]){
   const n=put(a,part),u=put(b,replace);
   const result=fn.replaceText(input(source),a,n,b,u);
   probes.substitutions.push(result?h.get(result):null);
   fn.findAscii(c,a,put(a,source),b,put(b,part));
   probes.indexes.push(found());
 }
 const boundaries=[];
 if(engine!=='archive'){
   fn.findAscii(c,a,put(a,'abc'),b,0);boundaries.push(found());
   boundaries.push(h.get(fn.replaceText(input('abc'),a,0,b,put(b,'x'))));
   fn.dottedOctets(c,a,0);boundaries.push(mem[c]);
   boundaries.push(fn.resourcePath(input('uor://'+'a'.repeat(507)),0));
   const result=h.get(fn.replaceText(input('ab'.repeat(1000)),a,put(a,'ab'),b,put(b,'X'.repeat(100))));
   boundaries.push(result.length,Number(/^X+$/.test(result)));
 }
 const conversion={unsigned:[],escaped:[],hex:[],crc:[]};
 for(const n of [0,1,9,10,123,1024,2147483647,2147483648,4294967295]){
   mem.fill(35,b,b+18);words.setUint32(c,2,true);fn.writeDecimal(n,b,16,c);
   const end=words.getUint32(c,true);
   assert.equal(mem[b+end],35);
   conversion.unsigned.push(Buffer.from(mem.slice(b,b+end)).toString());
 }
 for(const text of ['a+b','%2B+%26','%00','%20%3D','%','%f','%XY','%aX','%X2','%25%32%30','%E9%9B%AA','雪','a%00+b']){
   const size=put(a,text);
   for(const capacity of [1,2,12]){
     mem.fill(253,b,b+18);
     const len=fn.formDecode(a,size,b,capacity);
     assert.equal(mem[b+len],253);
     conversion.escaped.push(Buffer.from(mem.slice(b,b+len)).toString('hex'));
   }
 }
 for(const size of [1,2,17,32,64,80]){
   const data=Buffer.from(Array.from({length:size},(_,j)=>j*13+11));
   mem.set(data,a);
   conversion.hex.push(h.get(fn.hexEncode(a,size)));
 }
 if(engine!=='archive'){
   for(const size of [0,1,2,9,64,255,1024]){
     const data=Buffer.from(Array.from({length:size},(_,j)=>j*17+3));
     mem.set(data,a);conversion.crc.push(fn.checksum(a,size)>>>0);
   }
   assert.equal(fn.formDecode(a,1,b,0),0);assert.equal(h.get(fn.hexEncode(a,0)),'');
   assert.equal(h.get(fn.hexEncode(a,81)),null);
   mem.fill(35,b,b+12);words.setUint32(c,3,true);
   assert.throws(()=>fn.writeDecimal(1234,b,6,c));assert.equal(words.getUint32(c,true),3);
   assert.ok(mem.slice(b,b+12).every(byte=>byte===35));
 }
 const identity={owners:[],tokens:[]};
 for(const text of [null,'','  ','@','uor://','@/x','UoR://@HeLPeR/agents/test',' Alice  ','Tést','@TEAM','UOR://@A','a'.repeat(32),'b'.repeat(33),'uor://name/'+'a'.repeat(53),' '.repeat(60)+'alice']){
   identity.owners.push(h.get(fn.ownerHandle(h.alloc(text))));
 }
 for(const text of [null,'',sha('id'),sha('another'),sha('id').toUpperCase(),sha('id').slice(1),'0'.repeat(64),'f'.repeat(64),sha('id')+'a','deadbeef'+sha('id').slice(8)]){
   identity.tokens.push(h.get(fn.digestToken(h.alloc(text))));
 }
 const selection={fields:[],limits:[],refusals:[],responses:[]};
 for(const query of ['', '{a}', 'query Q($id:ID!){key:thing(id:$id) { id } }','{foo # comment }\n bar}',
   '{a { b c } ... on Type { d e { f } }}','{__typename}','{x(s:"} {") {y}}','{a b: test (foo:2) c}']){
   selection.fields.push(h.get(fn.querySelection(h.alloc(query)))??null);
 }
 for(const query of ['', 'first:10',' (first: 20,after:"a")','first:0','first:-1','first: 12345678999','first:$size','first:','first: 00012','first : 3',
     'notfirst:20, first:4','x:"first:2", first:6','# first:2\nfirst:8','first:# note\n7']){
   selection.limits.push(fn.pageLimit(h.alloc(query),h.alloc(query.includes('$')?{size:42}:{})));
 }
 if(engine!=='archive'){
   for(const query of [' ', '{}','{a {}}','{a','{a:{b}}','{a ...Name}','{a @include(if:true)}','{a} extra','{1a}','{a { b '.repeat(8)+'x'+'} }'.repeat(8),'x'.repeat(262145)]){
     selection.refusals.push(fn.querySelection(h.alloc(query)));
   }
   const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
   const api=await boot(host,bytes,decoded.assets,engine==='portable');
   const {capturedPosts}=await import('./fixtures.mjs');
   for(const query of ['{workspace { address }}','{workspace {address}} # trailing comment','{workspace {address}', '{workspace {}}','{workspace @include(if:true) { address }}',
       '{listReleaseProposals(first: 1)}','{workspace {version} releaseProposals(first:2){status}}','{workspace { address ... on Workspace {revision} }}',
       '{workspace {address}} {workspace}','{workspace } bad','{workspace {1invalid}}']){
     try{
       const result=await api({query,variables:{}},'execute_graphql');
       const data=result.structuredContent.data;
       selection.responses.push(Object.entries(data).map(([k,v])=>[k,Object.keys(v)]));
     }catch(e){const failure=JSON.parse(e.message);assert.deepEqual(failure,{code:-32002,message:'Parse error'});selection.responses.push(failure.code)}
   }
   assert.equal(capturedPosts.length,0);
 }
 return {engine,digests,compiler,selection,identity,binary,conversion,probes,boundaries,queryCases,releases,codec,rows,samples,scans,list,faults,authorities,readers};
};
const active=expose(bytes);
const results=[await test(expose(old),'archive'),await test(active,'native'),await test(active,'portable')];
for(const field of ['rows','samples','scans','list','readers','codec','probes','releases','queryCases']){
 if(field==="scans")assert.deepEqual(results[0].scans.slice(5),results[1].scans.slice(5));
 else assert.deepEqual(results[0][field],results[1][field]);
 assert.deepEqual(results[2][field],results[1][field]);
}
assert.deepEqual(results[0].conversion,{...results[1].conversion,crc:[]});
assert.deepEqual(results[2].conversion,results[1].conversion);
// Lower the same model with a smaller host profile and verify both engines change.
const source=doc('build/source.json');
Object.assign(source.runtime.spans.portableModule,{extensions:[],maxNesting:1,maxLocals:4});
const assets=new Map([[sourcePath,{body:Buffer.from(JSON.stringify(source))}],['/artifacts/prism-runtime-library.json',{body:read('build/runtime.json')}]]);
const call=await boot(host,bytes,assets);
const child=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!child.isError,child.structuredContent.code);
const restricted=expose(Buffer.from(child.structuredContent.bundle.wasmBase64,'base64'));
for(const i of [1,2]){
 const row=results[i];
 row.binary.restricted=await test(restricted,row.engine,true);
 assert.deepEqual(row.binary.restricted,[1,0,0,0,0,0]);
}
console.log('Binary scan observations',Object.fromEntries(Object.entries(results[1].binary).map(([key,v])=>[key,v.length])));
const rejected=[];
for(const mutate of [
 x=>x.resourcePath.categories.push("prisms"),x=>x.operatorPath.characters=[],x=>x.unsignedCounter.capacity=98305,x=>x.dottedOctets.delimiter="9",x=>x.findAscii.empty="first",x=>x.textSuffix.capacity=0,x=>x.replaceText.overlap="loop",
 x=>x.skipArguments.open=")",x=>x.queryVariable.limit=0,x=>x.queryBinding.capacity=12,x=>x.queryText.first="direct",x=>x.queryBinding.prefix=":",x=>x.releaseVersion.maxDigits=10,x=>x.releaseVersion.prefix=".",x=>x.releaseVersion.delimiter="0",x=>x.patchAdvance.increase="minor",x=>x.ordinal.readLimit=513,x=>x.compareOrdinal.width=8,x=>x.equalAscii.fold='never',
 x=>x.readFrameLength.extent='slice',x=>x.readSectionLength.limit=8,x=>x.writeFrameLength.encoding='sleb',
 x=>x.writeSection.capacity++,x=>x.writeConstant.overflow='trap',x=>delete x.contains,x=>x.abort.onFailure='ignore',x=>x.operator.literal='operator',x=>x.caseFold.maxBytes=0,
 x=>x.caseFold.maxBytes=4097,x=>x.componentName.remaining.push('digit'),x=>x.componentName.remaining=[],
 x=>x.equal.comparison='javascript',x=>x.skip.script='unapproved',x=>x.locate.absent='zero',
 x=>x.privateAuthority.prefix='://',x=>x.privateAuthority.public.push('x/path'),x=>x.privateAuthority.public.push('test'),
 x=>x.privateAuthority.characters.push('lower'),x=>x.privateAuthority.characters=[],
 x=>x.skipTrivia.comment=',',x=>x.skipTrivia.through='',x=>x.searchText.fold='always',x=>x.matchesAlternative.test='other',
 x=>x.readToken.start='boundary',x=>x.nextToken.characters.push('upper'),x=>x.markupField.stops='',x=>x.boundedBytes.capacity=262145,
 x=>x.checksum.algorithm="unknown",x=>x.writeDecimal.radix=16,x=>x.hexEncode.maxBytes=999,x=>x.formDecode.escape="x",
 x=>x.portableModule.maxLocals=0,x=>x.portableModule.maxNesting=4097,x=>x.portableModule.numeric='any',
 x=>x.portableModule.extensions.push('memory64'),x=>x.portableModule.extensions.push('integerVectors'),
 x=>x.portableModule.reserved='ignore',x=>x.portableModule.version=2,x=>x.portableModule.profile='other',
 x=>x.ownerHandle.capacity=1,x=>x.ownerHandle.maximum=33,x=>x.ownerHandle.optional='#',x=>x.digestToken.output='base64',
 x=>x.querySelection.capacity=0,x=>x.querySelection.malformed='preserve',x=>x.selectionFields.maxDepth=13,
 x=>x.selectionFields.alias='}',x=>x.selectionFields.scalar=false,x=>x.pageLimit.digits=10,x=>x.pageLimit.name='second',
 x=>x.compilerMissing.onFailure='continue',x=>x.asciiSpan.maximum=255,x=>x.byteDifference.comparison='signed',
 x=>x.emitInteger.bits=32,x=>x.emitCount.format="sleb128",x=>x.emitBytes.overflow="ignore",x=>x.emitName.maximum=257,
 x=>x.emitSection.reserve=6,x=>x.emitSize.payload="copy",x=>x.expectInteger.onMismatch="ignore",
 x=>x.digestHex.encoding='base64',x=>x.digestBytes.algorithm='none',x=>x.digestBlock.wordOrder='littleEndian',
 x=>x.joinRange.operation='eval',x=>x.joinRange.partition='linear',x=>x.joinRange.empty=' '
]){
 const source=doc('build/source.json');mutate(source.runtime.spans);
 const assets=new Map([[sourcePath,{body:Buffer.from(JSON.stringify(source))}],['/artifacts/prism-runtime-library.json',{body:read('build/runtime.json')}]]);
 const call=await boot(host,bytes,assets);
 const result=await call({action:'rebuild_workspace',context:{view:'model'}});
 assert.equal(result.isError,true);
 rejected.push(result.structuredContent.code);
}
fs.writeFileSync('build/spans-report.json',JSON.stringify({bundleSha256:sha(read('build/bundle.json')),baseline:sha(old),results,rejected}));
console.log('Checked 256 bytes, 14 strings and 325 searches per engine. Five empty membership cases apply only to the generated engines. Twenty-two failure traps returned control and '+rejected.length+' invalid definitions were rejected. Checked 61 more conversions and checksums.');
