import {createHash} from 'node:crypto';
import {crc32} from 'node:zlib';
import assert from 'node:assert/strict';
// Compare observations with byte, string and search semantics independently
// of either WASM assembly and of the previous kernel's execution.
export function reviewSpans(report,inspection,baseline){
 assert.equal(inspection.built.spanRules,79);
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.equal(report.baseline,baseline);
 const digests=[];
 for(const n of [0,1,2,3,4,7,8,31,32,33,54,55,56,57,62,63,64,65,119,120,127,128,129,255,256,257,1025]){
    const data=Buffer.alloc(n);
    for(let j=0;j<n;j++)data[j]=(n+j*73)&255;
    const hex=createHash('sha256').update(data).digest('hex');
    digests.push(hex,hex);
 }
 const rows=Array.from({length:256},(_,n)=>{
   const c=String.fromCharCode(n),allowed=Number(/[a-z0-9.-]/.test(c));
   return [Number(/[a-z0-9]/.test(c)),allowed,allowed,1+Number('\t\r\n '.includes(c)),
    Number(!/[A-Z]/.test(c)),1,[97,110,n].indexOf(n),1,1];
 });
 const samples=['','a','-x','x.y-z','a_b','9','A','aB','app/operator','/operator','/Operator','uor://x/operator','ABcdÉΔ','Q'.repeat(511)+'☕']
  .map(s=>[Number(/^[a-z0-9][a-z0-9.-]*$/.test(s)),Number(s.startsWith('app')),Number(s.endsWith('/operator')),
   Buffer.from(s.replace(/[A-Z]/g,ch=>ch.toLowerCase())).subarray(0,512).toString()]);
 const readers={search:[],choices:[],tokens:[],text:[],bytes:[0,5,262144,262144]};
 for(const [source,needle]of [['',''],['a','ab'],['aBa','ba'],['aba','ab'],['aba',''],['αXα','X'],['a'.repeat(160)+'end','end'],['x|z','|'],['a','b']]){
   const left=Buffer.from(source),right=Buffer.from(needle);
   const k=left.indexOf(right),insensitive=Buffer.from(source.toLowerCase()).indexOf(Buffer.from(needle.toLowerCase()));
   let difference=0;
   for(let i=0;!difference&&i<Math.min(left.length,right.length);i++)difference=left[i]-right[i];
   readers.search.push([needle?k:-1,k,insensitive,difference]);
 }
 for(const [options,input]of [['',''],['|','|'],['aa|bb','BB'],['|abc|def|','zabcdef'],['aa||xyz','xyz'],['x|a','b'],['a|b',''],['b|a|d','A']]){
   const pair=[];
   for(const s of [x=>x,x=>x.toLowerCase()]){
     const words=options.split('|').filter(Boolean).map(s);
     pair.push(+words.some(item=>s(input).includes(item)),+words.includes(s(input)));
   }
   readers.choices.push(pair);
 }
 for(const [value,start]of [['',0],[' token',0],['foo,bar',2],['foo,bar',3],['foo,bar',4],['F9_z ',0],['a==x',0],['x=y',2],['# hidden\n  az',0],['\t, #x\n  #eof',0],['abc>ef',0],['a/by',0],['-Δ',0],['x',1]]){
   const bytes=Buffer.from(value).toString('latin1'),tail=bytes.slice(start);
   const skip=tail.match(/^(?:[\t\n\r ,]|#[^\n]*(?:\n|$))*/)[0].length;
   const next=Array.from(bytes.matchAll(/[a-zA-Z0-9_]+/g)).find(m=>m.index>=start);
   const token=tail.match(/^[a-zA-Z0-9_]+/)?.[0]??null;
   const row=[start+skip,next?.index??-1,next?next.index+next[0].length:bytes.length,token,start+(token?.length??0)];
   for(const stops of [/[\t\n\r >\/]/,/[\t\n\r >\/=]/]){
     const n=tail.split(stops)[0].length;row.push(start,n,start+n);
   }
   readers.tokens.push(row);
 }
 for(const [s,n]of [[null,2],['',0],['Δ',1],['Δ',2],['abcd',3],['0',1]]){
   const part=Buffer.from(s??'').subarray(0,n);
   readers.text.push([s!==null,part.length,...part]);
 }
 const faults=['boundsFailure','sliceFailure','argumentFailure','abort','compilerBounds','compilerSlice','compilerText','compilerFormat','compilerMissing','compilerPanic','compilerBoundary'];
 assert.equal(report.results.length,3);
 const digits=['','','0','0','','123','32108','123','319','9'.repeat(32),'1','','112'];
 const order=digits.map(a=>digits.map(b=>a===b?0:a.length===b.length?(a<b?-1:1):Math.sign(a.length-b.length)));
 const leb=(n,signed=false)=>{
   const out=[];
   let v=signed?n:n>>>0;
   while(v<(signed?-64:0)||v>=(signed?64:128)){
     out.push((v&127)+128);v=Math.floor(v/128);
   }
   return [...out,v&127];
 };
 const lengths=[-2147483648,-8193,-8192,-65,-64,-1,0,1,63,64,127,128,8191,8192,16383,16384,2147483647].map(n=>[n,leb(n),leb(n,true)]);
 const sections=[0,1,127,128,255].map(n=>[10,...leb(n),...Array(n).fill(37)]);
 const truncated=n=>['UORC truncated varint',21,n],overflow=['UORC varint overflow',20,5];
 const ok=(v,n)=>[[1,v,n],['ok',v,n]];
 const reads=[[[0,0,0],truncated(0)],ok(0,1),ok(127,1),[[0,0,1],truncated(1)],ok(128,2),
   ok(32769,3),ok(4294967295,5),[[0,0,5],overflow],[[1,0,6],overflow],[[0,4294967295,6],overflow]];
 const limits=[2049,128,234,32777,10,123,98304,2];
 const codec={digits,order,folded:[1,1,0,1,0,0],lengths,sections,reads,limits};
 const inputs=[null,'','0.0.0','v0.0.1','1.02.3','1.2.0','v1.2.1','1.2.30','1.3.1','2.2.3','1.2.3-rc','1.2.3.4','1.2.999999999','1.2.1000000000','V1.2.3','1.2.'];
 const parts=inputs.map(text=>{
   const fields=String(text).replace(/^v/,'').split('.');
   return fields.length===3&&fields.every(x=>/^(0|[1-9][0-9]{0,8})$/.test(x))?fields.map(Number):[-1,-1,-1];
 });
 const releases=parts.map(([major,minor,patch])=>[[major,minor,patch],parts.map(([a,b,p])=>Number(major>=0&&a===major&&b===minor&&p>patch))]);
 const queryCases={groups:[0,0,2,7,5,8,5,4,15],variables:[]};
 for(const [alias,literal] of [[null,null],['x',null],['x',null],[null,null],['x',null],[null,'Δ'],[null,'plain'],
   [null,null],[null,null],['var2',null],['a_b',null]]){
   for(const vars of [{},{},{id:'direct',x:'alias'},{x:'alias',var2:'other',a_b:'nested'}]){
     const mapped=vars[alias],input=mapped??vars.id??null;
     queryCases.variables.push([vars.id??mapped??null,input,input??literal]);
   }
 }
 const probes={paths:[],operators:[],suffix:[],counters:[],octets:[],substitutions:[],indexes:[]};
 const label=s=>/^[a-z0-9][a-z0-9.-]*$/.test(s);
 const valid=(uri,categories)=>{
   if(!uri?.startsWith('uor://'))return false;
   const [host,...parts]=uri.slice(6).split('/');
   if(host==='*')return !parts.length;
   if(!label(host))return false;
   if(!parts.length)return true;
   if(parts[0]==='*')return parts.length===1;
   return categories.includes(parts[0])&&parts.slice(1).every(label);
 };
 const standard=['prisms','patterns','standards','adrs','identities','agents','organizations','artifacts','resources','containers'];
 for(const uri of [null,'','uor:/x','uor://','UOR://x','uor://*','uor://*/a','uor://a','uor://-a','uor://a/',
   'uor://a/*','uor://a/prisms','uor://a/prisms/','uor://a/prisms/a.1','uor://a/prisms/a/b','uor://a/prisms/A',
   'uor://a/prisms//b','uor://a/private/a','uor://a/standards/0','uor://a/identities/x/','uor://a/prisms/x/*','uor://a/Δ']){
    probes.paths.push([standard,['private'],['prisms','standards']].map(v=>+valid(uri,v)));
 }
 for(const root of ['uor','prism','uor.foundation','other','UOR'])for(const name of ['','test','prisms/test','foo.bar','a_b','-a','A','prisms/','0','a/b']){
   probes.operators.push(+(['uor','prism','uor.foundation'].includes(root)&&/^(prisms\/)?[a-z0-9-]+$/.test(name)));
 }
 for(const s of [null,'','abc','xyabc','x'.repeat(255)+'xyz','Δabc'])for(const ending of ['','abc','x','xyz','bc']){
   probes.suffix.push(+(s!==null&&Buffer.from(s).subarray(0,256).toString().endsWith(ending)));
 }
 for(const value of [null,0,1,'',false,{},[12,34],-1.25,'0010','Δ19.3#7','18446744073709551614','18446744073709551615',
   '18446744073709551616','18446744073709551620','9'.repeat(128)]){
   const max=(1n<<64n)-1n,n=BigInt(JSON.stringify(value).replace(/\D/g,'')||'0');
   probes.counters.push(String(n>max?max:n));
 }
 for(const text of ['0.0.0.0','127.0.0.1','192.168.1.200','255.255.255.255','255.256.1.2','001.02.3.4','1..2.3','1.2.3.','1.2.3','1.2.3.4.5','..','1.-2.3.0','1.2.3.x','1.2.3.']){
   const parts=text.split('.');
   probes.octets.push(parts.length===4&&parts.every(s=>/^\d+$/.test(s)&&Number(s)<=255)?parts.map(Number):null);
 }
 for(const [source,part,replace]of [['x','y','a'],['','a','x'],['aba','a',''],['aaa','aa','b'],['abcXYZxyz','xyz','1234'],['ΔΔ','Δ','å'],['aab','aab','abc'],['xy','xyz','0']]){
   probes.substitutions.push(source.replaceAll(part,replace));
   const fold=text=>Buffer.from(text.replace(/[A-Z]/g,c=>c.toLowerCase()));
   probes.indexes.push(fold(source).indexOf(fold(part)));
 }
 for(const [i,engine] of ['archive','native','portable'].entries()){
   const scans=[];
   for(let length=0;length<=64;length++)for(const value of [0,6,10,11,255]){
     const found=value<11&&value<length;
     scans.push([found?value:length,!i&&!length?null:Number(found)]);
   }
   const authorities=i?[null,null,null,null,null,0,0,0,0,0,14,0,0,null,null,1200].map(x=>[Number(x!==null),x??0]):[];
   const conversion={
     unsigned:[0,1,9,10,123,1024,2147483647,2147483648,4294967295].map(n=>'##'+n),
     escaped:['a b','+ &','\0',' =','%','%f','%XY','%aX','%X2','%20','雪','雪','a\0 b'].flatMap(text=>[1,2,12].map(size=>Buffer.from(text).subarray(0,size).toString('hex'))),
     hex:[1,2,17,32,64,80].map(size=>Buffer.from(Array.from({length:size},(_,j)=>j*13+11)).toString('hex')),
     crc:i?[0,1,2,9,64,255,1024].map(size=>crc32(Buffer.from(Array.from({length:size},(_,j)=>j*17+3)))):[]
   };
   const binary=i?{accepted:Array(22).fill(1),denied:Array(14).fill(0),invalid:Array(62).fill(0),restricted:[1,0,0,0,0,0]}:null;
   const token=text=>createHash('sha256').update(text).digest('base64url');
   const identity={owners:[null,null,null,null,null,null,'helper','alice','tést','team','a','a'.repeat(32),null,'name',i?null:'alic'],
     tokens:[null,null,token('id'),token('another'),null,null,null,null,null,null]};
   const response=[['workspace',['address']]],parseError=-32002;
   const parts=['A','雪','','B','🌿','D','E'];
   const octets=Array.from({length:256},(_,n)=>n);
   const compiler=i?{
     writes:writerObservations(),
     ascii:[...octets.map(n=>Number(n<128)),1,1,1,1,1,1],
     compare:[...octets.map(n=>n===128?127:n-128),0,0,0,0,0,0],
     join:Array.from({length:8},(_,a)=>Array.from({length:8-a},(_,d)=>parts.slice(a,a+d).join(''))).flat(),
     invalid:[[1,0],[0,8],[-1,1],[2,-1]]
   }:null;
   const selection={
     fields:[null,{a:true},{thing:{id:true}},{foo:true,bar:true},{a:{b:true,c:true},d:true,e:{f:true}},{__typename:true},{x:{y:true}},{a:true,test:true,c:true}],
     limits:[-1,10,20,0,-1,123456789,42,-1,12,...(i?[3,4,6,8,7]:[-1,20,2,2,-1])],
     refusals:i?Array(11).fill(-1):[],
     responses:i?[response,response,parseError,parseError,parseError,[['listReleaseProposals',[]]],
       [['workspace',['version']],['releaseProposals',[]]],[['workspace',['address','revision']]],parseError,parseError,parseError]:[]
   };
   assert.deepEqual(report.results[i],{engine,digests,compiler,selection,identity,binary,conversion,probes,boundaries:i?[-1,"abc",0,0,98304,1]:[],queryCases,releases,codec,rows,samples,scans,authorities,list:['Δ','next',''],faults:i?faults:[],readers});
 }
 assert.deepEqual(report.rejected,["INVALID_PATH_LIST","EMPTY_IDENTIFIER_CLASSES","INVALID_SPAN_CAPACITY","INVALID_OCTET_SEPARATOR","INVALID_SPAN_RULE","INVALID_SPAN_CAPACITY","INVALID_SPAN_RULE",'AMBIGUOUS_GROUP','INVALID_ALIAS_LIMIT','INVALID_QUERY_READER','INVALID_QUERY_READER','INVALID_QUERY_READER','INVALID_VERSION_COMPONENT','INVALID_VERSION_COMPONENT','INVALID_VERSION_COMPONENT','INVALID_SPAN_RULE','ORDINAL_LIMIT','INVALID_SPAN_RULE','INVALID_SPAN_RULE','INVALID_LENGTH_READER','INVALID_LENGTH_READER',
  'INVALID_LENGTH_WRITER','INVALID_SECTION_LAYOUT','INVALID_LENGTH_WRITER','INCOMPLETE_SPANS','INVALID_SPAN_RULE','INVALID_SPAN_SUFFIX','INVALID_SPAN_CAPACITY',
  'INVALID_SPAN_CAPACITY','DUPLICATE_BYTE_CLASS','EMPTY_IDENTIFIER_CLASSES','INVALID_SPAN_RULE','INVALID_SPAN_RULE','INVALID_SPAN_RULE',
  'INVALID_AUTHORITY_PREFIX','INVALID_PUBLIC_AUTHORITY','INVALID_PUBLIC_AUTHORITY','DUPLICATE_BYTE_CLASS','EMPTY_IDENTIFIER_CLASSES',
  'AMBIGUOUS_TRIVIA','INVALID_SPAN_BYTE','INVALID_SEARCH_POLICY','INVALID_ALTERNATIVES','INVALID_TOKEN_RULE',
  'DUPLICATE_BYTE_CLASS','INVALID_MARKUP_STOP','INVALID_SPAN_CAPACITY','INVALID_SPAN_RULE','INVALID_SPAN_RULE','INVALID_SPAN_CAPACITY','INVALID_FORM_ALPHABET',
  'INVALID_PORTABLE_PROFILE','INVALID_PORTABLE_PROFILE','INVALID_PORTABLE_PROFILE','INVALID_PORTABLE_EXTENSION','INVALID_PORTABLE_EXTENSION',
  'INVALID_PORTABLE_PROFILE','INVALID_PORTABLE_PROFILE','INVALID_PORTABLE_PROFILE',
  'INVALID_OWNER_HANDLE','INVALID_OWNER_HANDLE','INVALID_OWNER_HANDLE','INVALID_SPAN_RULE',
  'INVALID_QUERY_SELECTION','INVALID_SPAN_RULE','INVALID_SELECTION_FIELDS','INVALID_SELECTION_FIELDS','INVALID_SPAN_RULE','INVALID_PAGE_LIMIT','INVALID_SPAN_RULE',...Array(3).fill("INVALID_SPAN_RULE"),...Array(7).fill("INVALID_WRITER_RULE"),...Array(3).fill("INVALID_DIGEST_SPEC"),...Array(3).fill("INVALID_SPAN_RULE")]);
 return {digestCases:digests.length,compilerCases:Object.values(report.results[1].compiler).reduce((n,x)=>n+x.length,0),selectionCases:Object.values(report.results[1].selection).reduce((n,rows)=>n+rows.length,0),identityCases:report.results[1].identity.owners.length+report.results[1].identity.tokens.length,binaryCases:Object.values(report.results[1].binary).reduce((n,v)=>n+v.length,0),conversionCases:Object.values(report.results[1].conversion).reduce((n,rows)=>n+rows.length,0),pathCases:probes.paths.length*3+probes.operators.length,scalarCases:Object.entries(probes).filter(([k])=>!["operators","paths"].includes(k)).reduce((n,[,xs])=>n+xs.length,0),queryCases:queryCases.groups.length+3*queryCases.variables.length,versionCases:parts.length*(1+parts.length),codecCases:digits.length+digits.length**2+6+lengths.length+sections.length+reads.length+3,readerCases:Object.values(readers).reduce((total,rows)=>total+rows.length,0),bytes:rows.length,strings:samples.length,searches:report.results[1].scans.length,rejected:report.rejected.length};
}
function writerObservations(){
 const leb=(value,signed=false)=>{
   let n=BigInt(value);
   const bytes=[];
   do{
     const octet=Number(n&127n);
     n>>=7n;
     const complete=signed?n===(octet<64?0n:-1n):n===0n;
     bytes.push(octet+(complete?0:128));
     if(complete)return bytes;
   }while(true);
 };
 const result=(bytes,value=null,pos=bytes.length)=>[value,pos,Buffer.from(bytes).toString('hex')];
 const limit='OUTPUT_LIMIT',fault='COMPONENT_LIMIT',invalid='BAD_WASM_NAME';
 return [
   ...[0,1,127,128,255,16383,16384,2097151,2097152,268435456,4294967295].map(n=>result(leb(n))),
   ...[0,1,-1,-64,63,64,-65,127,-128,8191,-8192,-8193,2147483647,-2147483648,9223372036854775807n,-9223372036854775808n].map(n=>result(leb(n,true))),
   ...[-1,0,64,-65].map(n=>result([65,...leb(n,true),71,4,64,65,1,15,11])),
   ...['','uor','雪🌱','a'.repeat(127),'Z'.repeat(256)].map(text=>result([...leb(Buffer.byteLength(text)),...Buffer.from(text)])),
   result([],invalid),result([],invalid),
   result([238,10,0,0,0,0,0,128,1],2),result([10,3,1,2,3]),result([0]),
   result([128,1,...Array(128).fill(3)]),
   result([17,0,255,128]),result([17],fault),result([],fault),result([],limit),result([191],limit),result([3,97,98],limit),
   result([],limit),result([7,0,0,0,0,0],limit),result([0,0,0],limit),result([0,0,0,165,165,165],limit,7),result([65,1],fault)
 ];
}
