import {digests} from './digest.mjs';
import {writers} from "./writer.mjs";
import {portable} from "./binary.mjs";
import assert from 'node:assert/strict';
import fs from 'node:fs';
// Independently resolve lexicon relations and ABI slots before constructing
// the expected instruction sequences. No WAT from the emitted functions is used.
export function spans(kernel,source) {
 const registry=p=>JSON.parse(fs.readFileSync(new URL('../bootstrap/'+p+'.json',import.meta.url)));
 const binding=registry('spans'),lex=registry('lexicon'),rules=source.runtime.spans;
 for(const [id,{name,type,symbol}] of Object.entries(binding)){
   if(!id.startsWith('compiler:'))continue;
   assert.equal(id,'compiler:'+name);
   assert.ok(symbol);
   const n=kernel.functions.findIndex(f=>f.derive==='span'&&f.name===name);
   assert.ok(n>=435&&!binding[n]);
   assert.equal(kernel.functions[n].type,type);
   binding[n]={name};
   delete binding[id];
 }
 const ids=source.runtime.lexicon.classes.map(c=>c.id);
 const names=Object.fromEntries([...Object.entries(binding),...Object.entries(lex)].map(([i,d])=>[d.name??d.relation,Number(i)+kernel.imports.length]));
 assert.deepEqual(Object.keys(rules).sort(),Object.values(binding).map(x=>x.name).sort());
 assert.deepEqual(kernel.functions.flatMap((f,i)=>f.derive==='span'?[String(i)]:[]),Object.keys(binding));
 const data=65536*(kernel.pages-1)+Object.keys(lex).length*256;
 const {literal}=rules.operator,{maxBytes}=rules.caseFold;
 assert.match(literal,/^\/[!-~]{0,127}$/);
 assert.ok(Number.isInteger(maxBytes)&&maxBytes>0&&maxBytes<=4096);
 const n=literal.length;
 const pathSegments=[],pathStart=kernel.data.length;
 kernel.data.push([data,literal]);
 const classes=rules.componentName.remaining;
 assert.deepEqual(rules.componentName,{initial:'lowerOrDigit',remaining:classes});
 assert.deepEqual(rules.tail,{every:'class',from:'cursor',requireNonempty:true});
 assert.deepEqual(rules.equal,{comparison:'bytes',caseInsensitive:'fold'});
 assert.deepEqual(rules.locate,{match:'byte',absent:'length'});
 assert.deepEqual(rules.skip,{while:'whitespace',cursor:'inOut'});
 assert.deepEqual(rules.prefix,{aligned:'start',comparison:'equal'});
 assert.deepEqual(rules.operator,{aligned:'end',comparison:'equal',literal});
 assert.deepEqual(rules.copy,{order:'forward',unit:'byte'});
 assert.deepEqual(rules.caseFold,{map:'fold',maxBytes});
 assert.deepEqual(rules.textList,{items:'utf8',layout:'addressLength'});
 assert.deepEqual(rules.abort,{onFailure:'trap'});
 assert.equal(new Set(classes).size,classes.length);
 assert.ok(classes.length&&classes.every(c=>ids.includes(c)));
 const mask=ids.reduce((bits,c,i)=>bits+(classes.includes(c)?2**i:0),0);
 const get=(...idx)=>idx.map(i=>'local.get '+i).join(' ');
 const next=i=>'local.get '+i+' i32.const 1 i32.add local.set '+i;
 const dec=i=>'local.get '+i+' i32.const 1 i32.sub local.set '+i;
 const fail='if i32.const 0 return end',loop='block loop',end='br 0 end end';
 const call=name=>'call '+names[name];
 const {prefix,characters,public:permitted}=rules.privateAuthority;
 assert.deepEqual(Object.keys(rules.privateAuthority).sort(),['characters','prefix','public']);
 assert.match(prefix,/^[a-z]{1,29}:\/\/$/);
 assert.equal(new Set(characters).size,characters.length);
 assert.ok(characters.length&&characters.every(c=>ids.includes(c)));
 assert.ok(permitted.length>0&&permitted.length<=64&&new Set(permitted).size===permitted.length);
 const tokenMask=characters.reduce((result,id)=>result|(1<<ids.indexOf(id)),0);
 const start=data+4224;
 kernel.data.push([start,prefix]);
 const matches=permitted.map((token,i)=>{
   assert.match(token,/^[a-zA-Z0-9._-]{1,64}$/);
   const address=start+32+i*64;
   kernel.data.push([address,token]);
   return [get(1,6),'i32.add',get(7,6),'i32.sub i32.const',address,'i32.const',token.length,'i32.const 0',call('equal'),'br_if 0'].join(' ');
 });
 const width=prefix.length;
 const privateAuthority=[3,loop,get(2,5),'i32.sub i32.const',width,'i32.lt_u br_if 1',get(1,5),'i32.add i32.const',width,
   'i32.const',start,'i32.const',width,'i32.const 1',call('equal'),'if',get(5),'i32.const',width,'i32.add local.set 6',get(6),'local.set 7',
   loop,get(7,2),'i32.ge_u br_if 1',get(1,7),'i32.add i32.load8_u',call('class'),'i32.const',tokenMask,
   'i32.and i32.eqz br_if 1',next(7),end,'block',get(7,6),'i32.eq br_if 0',...matches,
   get(0),'i32.const 1 i32.store',get(0,5),'i32.store offset=4 return end end',next(5),end,
   get(0),'i32.const 0 i32.store',get(0),'i32.const 0 i32.store offset=4'];
 const ascii=c=>{assert.equal(c.length,1);assert.ok(c.charCodeAt(0)<128);return 'i32.const '+c.charCodeAt(0)};
 const {separator,comment,through}=rules.skipTrivia;
 assert.deepEqual(rules.skipTrivia,{skip:'whitespace',separator,comment,through});
 assert.ok(separator!==comment&&comment!==through);
 assert.deepEqual(rules.boundedText,{encoding:'utf8',capacity:'argument',absent:'empty'});
 const capacity=rules.boundedBytes.capacity;
 assert.deepEqual(rules.boundedBytes,{encoding:'binary',capacity,overflow:'clip'});
 assert.ok(Number.isInteger(capacity)&&capacity>0&&capacity<=262144);
 assert.deepEqual(rules.difference,{order:'unsigned',difference:'firstMismatch'});
 const readers={
   boundedText:[1,'local.get 1 if',get(1,2,3),'call 0 local.set 4 local.get 4 i32.const 0 local.get 4 i32.const 0 i32.gt_s select local.set 4 else i32.const 1 local.set 2 end',
     get(0,2),'i32.store',get(0,4,3,4,3),'i32.lt_u select i32.store offset=4'],
   boundedBytes:[0,'local.get 0 i32.const 166992 i32.const',capacity,'call 9 local.set 0 local.get 0 i32.const 0 local.get 0 i32.const 0 i32.gt_s select local.set 0 local.get 0 i32.const',capacity,
     'local.get 0 i32.const',capacity,'i32.lt_u select'],
   difference:[2,loop,get(3,2),'i32.ge_u br_if 1',get(0,3),'i32.add i32.load8_u',get(1,3),'i32.add i32.load8_u i32.sub local.tee 4 br_if 1',next(3),end,get(4)],
   skipTrivia:[2,get(2),'i32.load local.set 3',loop,get(3,1),'i32.ge_u br_if 1',get(0,3),'i32.add i32.load8_u local.tee 4',ascii(comment),'i32.eq if',
     get(0,3),'i32.add',get(1,3),'i32.sub',ascii(through),call('locate'),'local.get 3 i32.add local.tee 3 local.get 1 i32.ge_u br_if 2 else',
     get(4),call('whitespace'),get(4),ascii(separator),'i32.eq i32.or i32.eqz br_if 2 end',next(3),end,get(2,3),'i32.store']
 };
 for(const text of [true,false]){
   const field=text?'searchText':'searchBytes';
   assert.deepEqual(rules[field],text?{comparison:'equal',fold:'argument',empty:'first'}:{comparison:'difference',fold:'none',empty:'absent'});
   readers[field]=[text?2:3,'local.get 0 i32.const 0 i32.store local.get 0 i32.const 0 i32.store offset=4 local.get 4 i32.eqz if',
     text?'local.get 0 i32.const 1 i32.store':'','return end',get(4,2),'i32.gt_u if return end',get(2,4),'i32.sub local.set 7 loop',get(1,6),'i32.add',
     ...text?[get(4,3,4,5),call('equal')]:[get(3,4),call('difference'),'i32.eqz'],
     'if local.get 0 i32.const 1 i32.store',get(0,6),'i32.store offset=4 return end local.get 6 i32.const 1 i32.add local.tee 6 local.get 7 i32.le_u br_if 0 end',get(0,7),'i32.store offset=4'];
   const alt=text?'containsAlternative':'matchesAlternative',base=text?2:0;
   const {delimiter}=rules[alt];
   assert.deepEqual(rules[alt],{delimiter,test:text?'searchText':'equal',empty:'skip'});
   readers[alt]=[3,loop,get(5,base+1),'i32.ge_u br_if 1',get(base,5),'i32.add local.set 6',get(6,base+1,5),'i32.sub',ascii(delimiter),call('locate'),'local.tee 7 if',
      ...text?['global.get 0 i32.const 16 i32.sub',get(0,1,6,7,4),call('searchText'),'global.get 0 i32.const 16 i32.sub i32.load']:[get(6,7,2,3,4),call('equal')],
      'if i32.const 1 return end end',get(5,7),'i32.add i32.const 1 i32.add local.set 5',end,'i32.const 0'];
   const token=text?'readToken':'nextToken';
   const symbols=rules[token].characters;
   assert.deepEqual(rules[token],{characters:symbols,start:text?'current':'boundary',result:text?'text':'index'});
   assert.ok(symbols.length&&new Set(symbols).size===symbols.length&&symbols.every(c=>ids.includes(c)));
   const groups=symbols.reduce((result,id)=>result|(1<<ids.indexOf(id)),0);
   const match='i32.load8_u '+call('class')+' i32.const '+groups+' i32.and';
   readers[token]=[2,'local.get 2 i32.load local.set 3',...text?[]:[loop,get(3,1),'i32.ge_u br_if 1',get(0,3),'i32.add',match,
     'if local.get 3 i32.eqz br_if 2',get(0,3),'i32.add i32.const 1 i32.sub',match,'i32.eqz br_if 2 end',next(3),end],
     'local.get 3 local.set 4',loop,get(4,1),'i32.ge_u br_if 1',get(0,4),'i32.add',match,'i32.eqz br_if 1',next(4),end,
     get(2,4),'i32.store',get(3,4),'i32.eq if',...text?['i32.const 0 return end',get(0,3),'i32.add',get(4,3),'i32.sub call 15']:['i32.const -1 return end local.get 3']];
 }
 const {stops,nameStops}=rules.markupField;
 assert.deepEqual(rules.markupField,{skip:'none',until:'whitespace',stops,nameStops});
 const delimiters=(characters,guard)=>{
   assert.ok(characters.length&&characters.length<=16);
   return [...characters].flatMap(c=>[get(7),ascii(c),'i32.eq',...guard?['local.get 4 i32.eqz i32.eqz i32.and']:[],'br_if 1']);
 };
 readers.markupField=[3,'local.get 3 i32.load local.tee 5 local.set 6',loop,get(6,2),'i32.ge_u br_if 1',get(1,6),'i32.add i32.load8_u local.tee 7',
   call('whitespace'),'br_if 1',...delimiters(stops,false),...delimiters(nameStops,true),next(6),end,get(3,6),'i32.store',get(0,1,5),'i32.add i32.store',get(0,6,5),'i32.sub i32.store offset=4'];
 const {readLimit}=rules.ordinal;
 assert.equal(Number.isInteger(readLimit)&&readLimit>0&&readLimit<=512,true);
 assert.deepEqual(rules.ordinal,{radix:10,leadingZeros:'remove',other:'skip',width:32,readLimit});
 assert.deepEqual(rules.compareOrdinal,{normalize:'ordinal',order:['length','unsigned'],width:32});
 assert.deepEqual(rules.equalAscii,{comparison:'equal',fold:'always'});
 assert.deepEqual(rules.readFrameLength,{encoding:'uleb',limit:5,extent:'frame',result:'diagnostic'});
 assert.deepEqual(rules.readSectionLength,{encoding:'uleb',limit:6,extent:'slice',result:'option'});
 assert.deepEqual(rules.writeFrameLength,{encoding:'uleb',capacity:98304,overflow:'trap'});
 assert.deepEqual(rules.writeSection,{tag:'byte',length:'uleb',content:'bytes',capacity:32768,overflow:'measure'});
 assert.deepEqual(rules.writeConstant,{encoding:'sleb',capacity:2048,overflow:'measure'});
 const c=i=>'i32.const '+i;
 readers.equalAscii=[0,get(0,1,2,3),c(1),call('equal')];
 readers.ordinal=[5,get(0),'i32.eqz',fail,get(0),'call 13',c(3),'i32.ne if',get(0),c(0),'call 7 local.set 0 end',
   get(0),c(84560),c(readLimit),'call 0 local.set 2',get(2),c(readLimit),'i32.gt_s if',c(readLimit),'local.set 2 end',
   loop,get(3,2),'i32.ge_s br_if 1',get(3),'i32.load8_u offset=84560 local.set 4',next(3),get(4),c(48),
   'i32.sub',c(10),'i32.ge_u br_if 0',c(1),'local.set 6',get(5),'i32.eqz',get(4),c(48),'i32.eq i32.and br_if 0',
   get(1,5),'i32.add',get(4),'i32.store8',get(5),c(1),'i32.add local.tee 5',c(32),'i32.lt_u br_if 0 end end',
   get(5),'i32.eqz',get(6),'i32.and if',get(1),c(48),'i32.store8',c(1),'return end',get(5)];
 const right=[get(2),c(32),'i32.add'];
 readers.compareOrdinal=[4,'global.get 0',c(64),'i32.sub local.tee 2 global.set 0',get(0,2),call('ordinal'),
   'local.set 3',get(1),...right,call('ordinal'),'local.set 4',get(3,4),'i32.sub local.tee 5 i32.eqz if',get(2),
   ...right,get(3),call('difference'),'local.set 5 end',get(2),c(64),'i32.add global.set 0',get(5),c(0),'i32.gt_s',get(5),c(0),'i32.lt_s i32.sub'];
 const diagnostic=(p,n)=>[get(0),c(p),'i32.store',get(0),c(n),'i32.store offset=4 return end'];
 for(const key of ['readFrameLength','readSectionLength']){
   const {extent,limit}=rules[key],frame=extent==='frame';
   const guard=frame?[get(4,1),'i32.load i32.load i32.ge_u if',...diagnostic(1048678,21),
     get(4,1),'i32.load offset=8 i32.ge_u if',get(4,1),'i32.load offset=8',c(1048744),call('boundsFailure'),
     'unreachable end',get(1),'i32.load offset=4']:[get(4,2),'i32.ge_u br_if 1',get(1)];
   const status=frame?[get(8),'i32.eqz if',...diagnostic(1048760,20),get(0),c(0)]:[get(0,8)];
   readers[key]=[frame?6:5,...frame?[get(2),'local.set 3']:[],get(3),'i32.load local.set 4',loop,...guard,
     get(4),'i32.add i32.load8_u local.set 7',get(3,4),c(1),'i32.add local.tee 4 i32.store',
     get(6,7),c(127),'i32.and',get(5),'i32.shl i32.or local.set 6',get(7),c(128),'i32.lt_u local.tee 8 br_if 1',
     get(5),c(7),'i32.add local.tee 5',c(7*limit),'i32.lt_u br_if 0 end end',...status,'i32.store',get(0,6),'i32.store offset=4'];
 }
 for(const key of ['writeConstant','writeFrameLength','writeSection']){
   const {capacity,overflow,encoding}=rules[key];
   const signed=encoding==='sleb',frame=overflow==='trap',section=!encoding;
   const header=section?[get(0),'i32.load local.tee 4',c(capacity),'i32.lt_u if',get(4,1),
     'i32.store8 offset=1232784 end',next(4),get(3)]:[get(1),'i32.load local.set 4',get(signed?2:0)];
   const output=frame?[get(4,7),'i32.store8 offset=1363856 else',get(4),c(capacity),c(1049180),call('boundsFailure'),'unreachable']:
     signed?[get(0,4),'i32.add',get(7),'i32.store8']:[get(4,7),'i32.store8 offset=1232784'];
   const finish=section?[get(4,3),'i32.add local.tee 5',c(capacity),'i32.le_u if',get(5,4),'i32.lt_u if',get(4,5),
     c(capacity),c(1049884),call('sliceFailure'),'unreachable end',get(3),'if',get(4),c(1232784),'i32.add',get(2,3),
     'memory.copy end end',get(0,5),'i32.store']:signed?[get(1,4),'i32.store']:[];
   readers[key]=[section?4:signed?5:6,...header,'local.set 5 loop',get(5),c(7),signed?'i32.shr_s':'i32.shr_u',
     'local.set 6',get(5),c(127),'i32.and local.set 7',get(6),...signed?[get(7),c(6),'i32.shr_u',c(-1),'i32.mul i32.ne']:[],
     'if',get(7),c(128),'i32.or local.set 7 end',get(4),c(capacity),'i32.lt_u if',...output,'end',next(4),
     ...frame?[get(1,4),'i32.store']:[],get(6),'local.set 5',get(7),c(128),'i32.and br_if 0 end',...finish];
 }
 const {maxDigits,prefix:marker,delimiter:point}=rules.releaseVersion;
 assert.deepEqual(rules.releaseVersion,{components:3,maxDigits,prefix:marker,delimiter:point,leadingZeros:'reject'});
 assert.ok(Number.isInteger(maxDigits)&&maxDigits>=1&&maxDigits<=9&&marker!==point&&!/[0-9]/.test(marker+point));
 assert.deepEqual(rules.patchAdvance,{parse:'releaseVersion',equal:['major','minor'],increase:'patch'});
 readers.releaseVersion=[7,'global.get 0',c(32),'i32.sub local.tee 2 global.set 0',get(2,1),c(84560),c(512),call('boundedText'),
   get(2),'i32.load offset=4 local.set 3 block',get(3),'i32.eqz br_if 0',c(84560),'i32.load8_u',ascii(marker),
   'i32.eq local.set 4 loop',get(4),'local.set 6',c(0),'local.set 7',loop,get(4,3),'i32.ge_u br_if 1',get(4),
   'i32.load8_u offset=84560',ascii('0'),'i32.sub local.tee 8',c(10),'i32.ge_u br_if 1',get(4,6),'i32.sub',c(maxDigits),
   'i32.ge_u br_if 3',get(4,6),'i32.ne',get(7),'i32.eqz i32.and br_if 3',get(7),c(10),'i32.mul',get(8),
   'i32.add local.set 7',next(4),end,get(4,6),'i32.eq br_if 1',get(0,5),c(2),'i32.shl i32.add',get(7),'i32.store',
   get(5),c(2),'i32.eq if',get(3,4),'i32.ne br_if 2',get(2),c(32),'i32.add global.set 0 return end',get(4,3),
   'i32.ge_u br_if 1',get(4),'i32.load8_u offset=84560',ascii(point),'i32.ne br_if 1',next(4),next(5),end,
   get(0),c(255),c(12),'memory.fill',get(2),c(32),'i32.add global.set 0'];
 const part=offset=>get(2)+' i32.load'+(offset?' offset='+offset:'');
 readers.patchAdvance=[1,'global.get 0',c(32),'i32.sub local.tee 2 global.set 0',get(2,0),call('releaseVersion'),get(2),
   c(16),'i32.add',get(1),call('releaseVersion'),part(0),c(0),'i32.ge_s',part(0),part(16),'i32.eq i32.and',
   part(4),part(20),'i32.eq i32.and',part(24),part(8),'i32.gt_s i32.and',get(2),c(32),'i32.add global.set 0'];
 const {open,close,quote,escape}=rules.skipArguments;
 assert.deepEqual(rules.skipArguments,{open,close,quote,escape,unterminated:'end'});
 assert.equal(new Set([open,close,quote,escape]).size,4);
 readers.skipArguments=[5,get(2),'i32.load local.tee 3',get(1),'i32.ge_u if return end',get(0,3),
   'i32.add i32.load8_u',ascii(open),'i32.ne if return end',loop,get(3,1),'i32.ge_u br_if 1',get(0,3),
   'i32.add i32.load8_u local.set 7',next(3),get(4),'if',get(6),'if',c(0),'local.set 6 else',get(7),ascii(escape),
   'i32.eq local.set 6',get(7),ascii(quote),'i32.ne local.set 4 end else',get(7),ascii(quote),'i32.eq local.set 4',
   get(5,7),ascii(open),'i32.eq i32.add',get(7),ascii(close),'i32.eq i32.sub local.tee 5 i32.eqz br_if 2 end',
   end,get(2,3),'i32.store'];
 for(const key of ['queryBinding','queryVariable','queryText']){
   const direct=key==='queryBinding',literal=key==='queryText',alias=!direct&&!literal;
   const {prefix,separator,limit,capacity}=rules[key],base=direct?166992:1265552;
   assert.deepEqual(rules[key],{syntax:literal?'literal':'variable',prefix:literal?'"':'$',separator:':',
     capacity:direct?262144:98304,first:direct?'field':literal?'queryVariable':'alias',identifier:'word',
     space:direct?'whitespace':'ascii',...alias?{limit}:{}});
   if(alias)assert.ok(Number.isInteger(limit)&&limit>=1&&limit<=64);
   const peek='i32.load8_u offset='+base;
   const token=mark=>[loop,get(6,4),'i32.ge_u br_if 4',get(6),peek,'local.tee 9',...direct?[call('whitespace')]:
     [c(9),'i32.sub local.tee 10',c(23),'i32.gt_u br_if 1',c(1),get(10),'i32.shl',c(8388635),'i32.and'],
     'i32.eqz br_if 1',next(6),end,get(9),ascii(mark),'i32.ne br_if 0',next(6)];
   const found=[ 'local.tee 8 if',get(8),'return end'];
   const lookup=[get(3,1,2),'call 15 call 17'];
   readers[key]=[7,...direct?[get(1),'local.set 4',get(2),'local.set 1',get(3),'local.set 2',get(4),'local.set 3']:[],
     ...literal?[get(0,1,2,3),call('queryVariable'),'local.tee 8 call 1',c(0),'i32.gt_s if',get(8),'return end']:
     [get(3),'i32.eqz',fail,...direct?[...lookup,...found]:[]],
     'block',get(0),'i32.eqz br_if 0',get(2),'i32.eqz br_if 0',get(0),c(base),c(capacity),'call 0 local.tee 4',
     c(0),'i32.le_s br_if 0',get(4),c(capacity),'i32.gt_u if',c(capacity),'local.set 4 end loop',
     get(5,2),'i32.add local.tee 6',get(4),'i32.ge_u br_if 1 block',get(5),'if',get(5),'i32.load8_u offset='+(base-1),
     call('word'),'br_if 1 end',get(5),c(base),'i32.add',get(1,2),call('difference'),'br_if 0',...token(separator),...token(prefix),
     get(6),'local.set 7',loop,get(6,4),'i32.ge_u br_if',literal?4:1,get(6),peek,...literal?[ascii(prefix),'i32.eq']:[call('word'),'i32.eqz'],
     'br_if 1',next(6),end,get(6,7),'i32.sub local.tee 10 i32.eqz br_if 0',...alias?[get(10),c(limit),'i32.gt_u if',c(limit),'local.set 10 end']:[],
     ...literal?[]:[get(3)],get(7),c(base),'i32.add',get(10),'call 15',...literal?['return']:['call 17',...found],
     'end',next(5),end,...alias?lookup:[c(0)]];
 }
 const bound=(rule,max,fixed)=>{
   const {capacity}=rule;
   assert.deepEqual(rule,{...fixed,capacity});
   assert.ok(Number.isInteger(capacity)&&capacity>=1&&capacity<=max);
   return c(capacity);
 };
 const clamp=(limit,i)=>[limit,'call 0 local.tee',i,limit,'i32.gt_u if',limit,'local.set',i,'end'];
 const counter=bound(rules.unsignedCounter,98304,{input:'json',digits:'ascii',width:64,other:'skip',overflow:'saturate'});
 const suffix=bound(rules.textSuffix,256,{comparison:'equal',aligned:'end',absent:false});
 const replace=bound(rules.replaceText,98304,{comparison:'difference',empty:'preserve',overlap:'skip',overflow:'clip'});
 const {delimiter:dot}=rules.dottedOctets;
 assert.deepEqual(rules.dottedOctets,{count:4,delimiter:dot,radix:10,maximum:255,leadingZeros:'allow'});
 assert.match(dot,/^[!-\/:-~]$/);
 assert.deepEqual(rules.findAscii,{comparison:'searchText',fold:'always',empty:'absent'});
 readers.findAscii=[0,get(4),'i32.eqz if',get(0),'i64.const 0 i64.store align=1 return end',get(0,1,2,3,4),c(1),call('searchText')];
 readers.textSuffix=[1,get(0),'i32.eqz',fail,get(0),c(data+9000),...clamp(suffix,3),get(3,2),'i32.lt_u',fail,
   c(data+9000),get(3,2),'i32.sub i32.add',get(2,1,2),c(0),call('equal')];
 const tenth='i64.const '+((2n**64n-1n)/10n);
 readers.unsignedCounter=[4,get(0),'i32.eqz if i64.const 0 return end',get(0),c(0),'call 7',c(1265552),...clamp(counter,1),
   loop,get(2,1),'i32.ge_u br_if 1',get(2),'i32.load8_u offset=1265552',ascii('0'),'i32.sub local.tee 3',c(10),'i32.lt_u if',
   get(4),tenth,'i64.gt_u',get(4),tenth,'i64.eq',get(3),c(5),'i32.gt_u i32.and i32.or if i64.const -1 return end',
   get(4),'i64.const 10 i64.mul',get(3),'i64.extend_i32_u i64.add local.set 4 end',next(2),end,get(4)];
 readers.dottedOctets=[5,get(0),c(0),'i32.store8',loop,get(2),'i32.eqz br_if 1',get(1),'i32.load8_u local.tee 6',ascii(dot),'i32.eq if',
   get(5),'i32.eqz',get(3),c(3),'i32.ge_u i32.or if return end',get(7,4,3),c(3),'i32.shl i32.shl i32.or local.set 7',next(3),
   c(0),'local.set 4',c(0),'local.set 5 else',get(6),ascii('0'),'i32.sub local.tee 6',c(10),'i32.ge_u if return end',
   get(4),c(10),'i32.mul',get(6),'i32.add local.tee 4',c(255),'i32.gt_u if return end',c(1),'local.set 5 end',
   next(1),dec(2),end,get(3),c(3),'i32.eq',get(5),'i32.and if',get(0,7,4),c(24),'i32.shl i32.or i32.store offset=1 align=1',
   get(0),c(1),'i32.store8 end'];
 readers.replaceText=[4,get(0),c(1265552),...clamp(replace,5),loop,get(6,5),'i32.ge_u br_if 1',get(7),replace,'i32.ge_u br_if 1',
   get(2),'i32.eqz i32.eqz',get(2,5,6),'i32.sub i32.le_u i32.and if',get(6),c(1265552),'i32.add',get(1,2),call('difference'),
   'i32.eqz if',replace,get(7),'i32.sub local.tee 8',get(4),'i32.gt_u if',get(4),'local.set 8 end',get(7),c(1363856),'i32.add',
   get(3,8),'memory.copy',get(7,8),'i32.add local.set 7',get(6,2),'i32.add local.set 6 br 2 end end',
   get(7,6),'i32.load8_u offset=1265552 i32.store8 offset=1363856',next(6),next(7),end,c(1363856),get(7),'call 15'];
 for(const kind of ['resourcePath','operatorPath']){
   const operator=kind==='operatorPath',base=data+(operator?11000:10000),rule=rules[kind];
   const labels=operator?rule.authorities:rule.categories;
   assert.ok(labels.length>0&&labels.length<=32&&new Set(labels).size===labels.length);
   for(const item of labels)assert.match(item,/^[a-z0-9.-]{1,28}$/);
   const cap=bound(rule,512,{scheme:'uor://',...operator?
     {authorities:labels,optional:'prisms/',characters:rule.characters,suffix:'operator'}:
     {categories:labels,component:'componentName',override:'argument',wildcard:'*'}});
   const choices='|'+labels.join('|')+'|';
   pathSegments.push([base,rule.scheme],[base+8,choices]);
   const src=operator?1:2,len=src+1;
   const code=[operator?3:5,get(0),c(data+12000),c(rule.capacity+1),'call 0 local.tee',len,cap,'i32.gt_u',fail,
      c(data+12000),'local.tee',src,get(len),c(base),c(rule.scheme.length),call('prefix'),'i32.eqz',fail];
   if(operator){
     const {optional,characters}=rule;
     pathSegments.push([base+960,optional]);
     assert.ok(characters.length&&characters.every(id=>ids.includes(id))&&new Set(characters).size===characters.length);
     const mask=characters.reduce((x,id)=>x|(1<<ids.indexOf(id)),0);
     const trim=c(rule.scheme.length+rules.operator.literal.length);
     code.push(get(1,2),call('operator'),'i32.eqz',get(2),trim,'i32.le_u i32.or',fail,c(data+12006),'local.tee 1',get(2),trim,
       'i32.sub local.tee 2',ascii('/'),call('locate'),'local.tee 3',get(2),'i32.ge_u',fail,
       c(base+8),c(choices.length),get(1,3),c(0),call('matchesAlternative'),'i32.eqz',fail,
       get(1,3),c(1),'i32.add local.tee 3 i32.add local.tee 1',get(2,3),'i32.sub local.tee 2',c(base+960),c(optional.length),
       call('prefix'),'if',get(1),c(optional.length),'i32.add local.set 1',get(2),c(optional.length),'i32.sub local.set 2 end',
       get(1),c(0),get(2),c(mask),call('tail'));
   }else{
     const advance=[get(2,4),c(1),'i32.add local.tee 4 i32.add local.set 2',get(3,4),'i32.sub local.set 3'];
     code.push(c(data+12006),'local.set 2',get(3),c(6),'i32.sub local.set 3');
     for(const rulePart of ['authority','category']){
       code.push(get(3),c(1),'i32.eq',get(2),'i32.load8_u',ascii(rule.wildcard),'i32.eq i32.and if',c(1),'return end',
         get(2,3),ascii('/'),call('locate'),'local.set 4');
       if(rulePart==='authority')code.push(get(2,4),call('componentName'));
       else code.push(get(1),'if',c(data+13000),'local.set 5',get(1,5),c(513),'call 0 local.tee 6',c(512),'i32.gt_u',fail,
         'else',c(base+8),'local.set 5',c(choices.length),'local.set 6 end',get(5,6,2,4),c(0),call('matchesAlternative'));
       code.push('i32.eqz',fail,get(3,4),'i32.eq if',c(1),'return end',...advance,get(3),'i32.eqz',fail);
     }
     code.push(loop,get(3),'i32.eqz',fail,get(2,2,3),ascii('/'),call('locate'),'local.tee 4',call('componentName'),
       'i32.eqz',fail,get(4,3),'i32.eq br_if 1',...advance,end,c(1));
   }
   readers[kind]=code;
 }
 kernel.data.splice(pathStart,0,...pathSegments);
 assert.deepEqual(rules.checksum,{algorithm:'crc32',input:'span',result:'unsigned'});
 readers.checksum=[3,c(-1),'local.set 2',loop,get(3,1),'i32.ge_u br_if 1',get(2,0,3),'i32.add i32.load8_u i32.xor local.set 2',c(8),'local.set 4 loop',
   c(-306674912),c(0),get(2),c(1),'i32.and select',get(2),c(1),'i32.shr_u i32.xor local.set 2',get(4),c(1),'i32.sub local.tee 4 br_if 0 end',next(3),end,get(2),c(-1),'i32.xor'];
 assert.deepEqual(rules.writeDecimal,{radix:10,destination:'cursor',overflow:'trap',signed:false});
 readers.writeDecimal=[2,'loop',get(4,0),c(10),'i32.rem_u',ascii('0'),'i32.add i32.store8 offset='+(data+14000),next(4),
  get(0),c(10),'i32.div_u local.tee 0 br_if 0 end',get(3),'i32.load local.tee 5',get(2),'i32.gt_u',get(2,5),'i32.sub',get(4),
  'i32.lt_u i32.or if unreachable end loop',get(1,5),'i32.add',get(4),c(1),'i32.sub local.tee 4 i32.load8_u offset='+(data+14000),
  'i32.store8',next(5),get(4),'br_if 0 end',get(3,5),'i32.store'];
 const limit=rules.hexEncode.maxBytes;
 assert.ok(Number.isInteger(limit)&&limit>=80&&limit<=512);
 assert.deepEqual(rules.hexEncode,{case:'lower',maxBytes:limit,overflow:'refuse'});
 readers.hexEncode=[3,get(1),c(limit),'i32.gt_u',fail,loop,get(2,1),'i32.ge_u br_if 1',get(0,2),'i32.add i32.load8_u local.set 3',
   ...[0,1].flatMap(j=>[get(2),c(2),'i32.mul',get(3),j?'i32.const 15 i32.and':'i32.const 4 i32.shr_u',
      'local.tee 4',ascii('0'),c(87),get(4),c(10),'i32.lt_u select i32.add i32.store8 offset='+(data+14100+j)]),
   next(2),end,c(data+14100),get(1),c(2),'i32.mul call 15'];
 assert.deepEqual(rules.formDecode,{escape:'%',space:'+',malformed:'literal',extent:'destination'});
 const nibble=at=>[get(0,4),'i32.add i32.load8_u offset='+at,'local.tee 7',ascii('0'),'i32.sub',c(10),'i32.lt_u if',get(7),ascii('0'),
   'i32.sub local.set 7 else',get(7),c(32),'i32.or',ascii('a'),'i32.sub local.tee 7',c(6),'i32.ge_u br_if 1',get(7),c(10),'i32.add local.set 7 end'];
 readers.formDecode=[5,loop,get(4,1),'i32.ge_u',get(5,3),'i32.ge_u i32.or br_if 1',get(0,4),'i32.add i32.load8_u local.tee 6',ascii('+'),
   'i32.eq if',c(32),'local.set 6 end block',get(6),ascii('%'),'i32.ne br_if 0',get(1,4),'i32.sub',c(3),'i32.lt_u br_if 0',
   ...nibble(1),get(7),c(4),'i32.shl local.set 8',...nibble(2),get(8,7),'i32.or local.set 6',get(4),c(2),'i32.add local.set 4 end',
   get(2,5),'i32.add',get(6),'i32.store8',next(4),next(5),end,get(5)];
 readers.portableModule=portable(kernel,rules.portableModule,data);
 {
 const owner=rules.ownerHandle;
 const {capacity,maximum}=owner;
 assert.deepEqual(owner,{capacity,maximum,scheme:'uor://',optional:'@',case:'fold',trim:' ',separator:'/'});
 assert.ok(Number.isInteger(capacity)&&Number.isInteger(maximum)&&capacity<=512&&capacity>=maximum&&maximum>=1&&maximum<=32);
 const ownerCode=[3,get(0),c(data+22000),c(capacity+1),'call 0 local.tee 2',c(capacity),'i32.gt_u',fail,c(data+22000),'local.set 1'];
 for(const endTrim of [false,true])ownerCode.push(loop,get(2),'i32.eqz',fail,get(1),...(endTrim?[get(2),'i32.add',c(1),'i32.sub']:[]),
  'i32.load8_u',ascii(owner.trim),'i32.ne br_if 1',...(!endTrim?[next(1)]:[]),dec(2),end);
 ownerCode.push(loop,get(3,2),'i32.ge_u br_if 1',get(1,3),'i32.add',get(1,3),'i32.add i32.load8_u',call('fold'),'i32.store8',next(3),end);
 for(const prefix of [owner.scheme,owner.optional]){
   ownerCode.push('block',get(2),c(prefix.length),'i32.lt_u br_if 0');
   for(const [i,ch] of [...prefix].entries())ownerCode.push(get(1),'i32.load8_u offset='+i,ascii(ch),'i32.ne br_if 0');
   ownerCode.push(get(1),c(prefix.length),'i32.add local.set 1',get(2),c(prefix.length),'i32.sub local.set 2 end');
 }
 readers.ownerHandle=ownerCode.concat(get(2),'i32.eqz',fail,get(1,2),ascii(owner.separator),call('locate'),'local.tee 2',c(1),'i32.sub',c(maximum),'i32.ge_u',fail,get(1,2),'call 15');
 assert.deepEqual(rules.digestToken,{validate:'syntax.hex64',input:'hex',output:'base64url'});
 const hexBase=data+23000,syntax=Number(Object.entries(registry('ports')).find(([,f])=>f.service==='syntax.hex64')[0])+kernel.imports.length;
 readers.digestToken=[2,get(0),c(hexBase),c(65),'call 0',c(64),'i32.ne',fail,c(hexBase),c(64),'call',syntax,'i32.eqz',fail,
   'loop',get(1),...[0,1].flatMap(i=>[get(1),c(1),'i32.shl i32.load8_u offset='+(hexBase+i),'local.tee 2',get(2),c(58),'i32.lt_u if',c(48),
     'local.set 2 else',c(87),'local.set 2 end',get(2),'i32.sub',...(i?[]:[c(4),'i32.shl'])]),
   'i32.or i32.store8 offset='+(hexBase+128),get(1),c(1),'i32.add local.tee 1',c(32),'i32.lt_u br_if 0 end',c(hexBase+128),c(32),'call 21',c(1),'call 22'];
 }
 {
  const rule=rules.querySelection,fields=rules.selectionFields,limit=rules.pageLimit;
  const {capacity}=rule,{maxDepth}=fields;
  assert.deepEqual(rule,{capacity,open:'{',quote:'"',escape:'\\',trivia:'skipTrivia',arguments:'skipArguments',result:'selectionFields',malformed:'reject'});
  assert.ok(Number.isInteger(capacity)&&capacity>0&&capacity<=262144);
  assert.deepEqual(fields,{open:'{',close:'}',alias:':',fragment:'.',maxDepth,group:'skipArguments',read:'readToken',trivia:'skipTrivia',scalar:true,fragmentPolicy:'inline'});
  assert.ok(Number.isInteger(maxDepth)&&maxDepth>0&&maxDepth<=12);
  const scratch=c(data+24000),size=c(capacity),query=c(166992);
  const reject='if i32.const -1 return end';
  readers.querySelection=[5,get(0),'call 1 i32.eqz',fail,get(0),query,size,'call 0 local.tee 1',size,'i32.gt_u',reject,
   scratch,'local.tee 2',c(0),'i32.store loop',get(4),'i32.eqz if',query,get(1,2),call(rule.trivia),'end',
   get(2),'i32.load local.tee 3',get(1),'i32.ge_u',reject,get(3),'i32.load8_u offset=166992 local.set 5',
   get(4),'if',get(5),ascii(rule.escape),'i32.eq if',next(3),'else',get(5),ascii(rule.quote),'i32.ne local.set 4 end else',
   get(5),ascii(rule.open),'i32.eq if',query,get(1,2),c(0),call(rule.result),'local.tee 3 call 23 call 1 i32.eqz',reject,query,get(1,2),call(rule.trivia),get(2),'i32.load',get(1),'i32.ne',reject,get(3),'return end',
   get(5),ascii('('),'i32.eq if',query,get(1,2),call(rule.arguments),'br 2 end',get(5),ascii(rule.quote),'i32.eq local.set 4 end',
   get(2,3),c(1),'i32.add i32.store br 0 end',c(0)];
  const peek=[get(2),'i32.load local.tee 5',get(1),'i32.ge_u',fail,get(0,5),'i32.add i32.load8_u'];
  const advance=[get(2,5),c(1),'i32.add i32.store'],args=get(0,1,2),skip=[args,call(fields.trivia)];
  const child=[args,get(3),c(1),'i32.add',call('selectionFields'),'local.tee 7 call 23 call 1 i32.eqz',fail];
  const token=[...peek,ascii('0'),'i32.sub',c(10),'i32.lt_u',fail,args,call(fields.read),'local.tee 6 i32.eqz',fail,...skip];
  const expect=ch=>[...peek,ascii(ch),'i32.ne',fail,...advance];
  readers.selectionFields=[7,get(3),c(maxDepth),'i32.gt_u',fail,...expect(fields.open),'call 4 local.set 4 loop',
   ...skip,...peek,ascii(fields.close),'i32.eq if',...advance,get(4),'return end',
   ...peek,ascii(fields.fragment),'i32.eq if',...advance,...expect('.'),...expect('.'),...skip,...peek,ascii(fields.open),'i32.ne if',
   ...expect('o'),...expect('n'),...peek,call('word'),fail,...skip,...token,'end',...child,
   get(7),'call 23 local.set 8',c(0),'local.set 9',loop,get(9,8),'call 1 i32.ge_u br_if 1',get(4,8,9),'call 20 local.tee 6',get(7,6),
   'call 17 call 10 drop',next(9),end,'br 1 end',...token,...peek,ascii(fields.alias),'i32.eq if',...advance,...skip,...token,'end',
   args,call(fields.group),...skip,...peek,ascii(fields.open),'i32.eq if',...child,'else',c(1),'call 24 local.set 7 end',
   get(4,6,7),'call 10 drop br 0 end',c(0)];
  assert.deepEqual(limit,{name:'first',binding:'queryBinding',separator:':',radix:10,digits:limit.digits,absent:-1,capacity:limit.capacity,read:'readToken',trivia:'skipTrivia'});
  assert.ok(Number.isInteger(limit.capacity)&&limit.capacity>0&&limit.capacity<=262144&&Number.isInteger(limit.digits)&&limit.digits>=1&&limit.digits<=9);
  const buffer=166992,term=data+24700,cap=c(limit.capacity);
  kernel.data.splice(pathStart+2,0,[term,limit.name]);
  const input=[c(buffer),get(3),scratch],trivia=[...input,call(limit.trivia)];
  const position=[scratch,'i32.load local.tee 4',get(3),'i32.ge_u',reject,get(4),'i32.load8_u offset='+buffer];
  const step=[scratch,get(4),c(1),'i32.add i32.store'];
  readers.pageLimit=[8,get(0,1),c(term),c(limit.name.length),call(limit.binding),'local.tee 2 if',get(2),'call 12 return end',
   get(0),c(buffer),cap,'call 0 local.tee 3',cap,'i32.gt_u',reject,scratch,c(0),'i32.store loop',get(8),'i32.eqz if',...trivia,'end',...position,
   'local.tee 5',c(34),'i32.eq if',get(8),'i32.eqz local.set 8',...step,'br 1 end',get(8),'if',get(4,5),c(92),
   'i32.eq i32.add local.set 4',...step,'br 1 end',...input,call(limit.read),'local.tee 9 i32.eqz if',...step,'br 1 end',
   get(9),c(term),c(limit.name.length),'call 15 call 5 i32.eqz br_if 0',...trivia,...position,ascii(limit.separator),'i32.ne br_if 0',
   ...step,...trivia,...position,ascii('0'),'i32.sub',c(limit.radix),'i32.ge_u br_if 0 end',loop,
   get(4,3),'i32.ge_u br_if 1',get(4),'i32.load8_u offset='+buffer,ascii('0'),'i32.sub local.tee 5',c(10),'i32.ge_u br_if 1',
   get(6),c(limit.digits),'i32.ge_u br_if 1',get(7),c(limit.radix),'i32.mul',get(5),'i32.add local.set 7',next(6),next(4),end,get(7)];
 }
 const definitions={...readers,privateAuthority,
  componentName:[0,'local.get 1 i32.eqz',fail,'local.get 0 i32.load8_u',call('lowerOrDigit'),'i32.eqz',fail,
   'local.get 0 i32.const 0 local.get 1 i32.const',mask,call('tail')],
  tail:[0,get(1,2),'i32.ge_u',fail,'loop',get(0,1),'i32.add i32.load8_u',call('class'),'local.get 3 i32.and i32.eqz',fail,
   'local.get 1 i32.const 1 i32.add local.tee 1 local.get 2 i32.lt_u br_if 0 end i32.const 1'],
  equal:[2,get(1,3),'i32.ne',fail,loop,'local.get 1 i32.eqz br_if 1 local.get 0 i32.load8_u local.set 5 local.get 2 i32.load8_u local.set 6',
   'local.get 4 if local.get 5',call('fold'),'local.set 5 local.get 6',call('fold'),'local.set 6 end',get(5,6),'i32.ne',fail,
   next(0),next(2),dec(1),end,'i32.const 1'],
  locate:[1,loop,get(3,1),'i32.ge_u br_if 1',get(0,3),'i32.add i32.load8_u local.get 2 i32.const 255 i32.and i32.eq br_if 1',
   next(3),end,get(3)],
  skip:[1,'local.get 2 i32.load local.set 3',loop,get(3,1),'i32.ge_u br_if 1',get(0,3),'i32.add i32.load8_u',call('whitespace'),
   'i32.eqz br_if 1',get(2,3),'i32.const 1 i32.add local.tee 3 i32.store',end],
  prefix:[0,get(1,3),'i32.lt_u',fail,get(0,3,2,3),'i32.const 0',call('equal')],
  copy:[1,loop,get(3,2),'i32.ge_u br_if 1',get(0,3),'i32.add',get(1,3),'i32.add i32.load8_u i32.store8',next(3),end],
  operator:[0,get(1),'i32.const',n,'i32.lt_u',fail,get(0,1),'i32.add i32.const',n,'i32.sub i32.const',n,
    'i32.const',data,'i32.const',n,'i32.const 0',call('equal')],
  caseFold:[3,'local.get 0 i32.eqz local.get 0 call 1 i32.eqz i32.or if i32.const 0 i32.const 0 call 15 return end',
   'i32.const',data+128,'local.set 1',get(0,1),'i32.const',maxBytes,'call 0 local.set 2',loop,get(3,2),'i32.ge_u br_if 1',
    get(1,3),'i32.add',get(1,3),'i32.add i32.load8_u',call('fold'),'i32.store8',next(3),end,get(1,2),'call 15'],
  textList:[1,'call 14 local.set 2',loop,'local.get 1 i32.eqz br_if 1',get(2,0),'i32.load local.get 0 i32.load offset=4 call 15 call 18 drop',
   'local.get 0 i32.const 8 i32.add local.set 0',dec(1),end,get(2)],
  abort:[0,'unreachable']
 };
 assert.deepEqual(rules.asciiSpan,{every:'byte',maximum:127});
 assert.deepEqual(rules.byteDifference,{comparison:'unsigned',result:'firstDifference'});
 assert.deepEqual(rules.joinRange,{operation:'concat',partition:'balanced',empty:''});
 definitions.asciiSpan=[1,loop,get(2,1),'i32.ge_u br_if 1',get(0,2),'i32.add i32.load8_u',c(127),'i32.gt_u',fail,next(2),end,c(1)];
 definitions.byteDifference=[2,loop,get(3,2),'i32.ge_u br_if 1',get(0,3),'i32.add i32.load8_u',
    get(1,3),'i32.add i32.load8_u i32.sub local.tee 4 if',get(4),'return end',next(3),end,c(0)];
 definitions.joinRange=[1,get(1,2),'i32.gt_u',get(2,0),'call 1 i32.gt_u i32.or if unreachable end',
    get(2,1),'i32.sub local.tee 3 i32.eqz if',c(0),c(0),'call 15 return end',
    get(3),c(1),'i32.eq if',get(0,1),'call 20 return end',
    get(0,1,1,3),c(1),'i32.shr_u i32.add local.tee 3',call('joinRange'),
    get(0,3,2),call('joinRange'),'call 3'];
 Object.assign(definitions,writers(kernel,rules,{get,call,c,data}));
 Object.assign(definitions,digests(kernel,rules,{get,call,c,data}));
 for(const [i,{name,order}] of Object.entries(binding)){
   const entry=kernel.functions[i];
   const {type}=entry;
   assert.deepEqual(entry,{type,derive:'span',name,...(order?{order}:{})});
   let program=definitions[name];
   if(order){
     assert.deepEqual(rules[name],{test:'locate',relation:'beforeEnd'});
     const byteFirst=order==='byteSpan';
     program=[0,byteFirst?get(1,2,0):get(0,1,2),call('locate'),get(byteFirst?2:1),'i32.lt_u'];
   }else if(!program){
     assert.deepEqual(rules[name],{onFailure:'abort'});
     program=[0,call('abort'),'unreachable'];
   }
   const [locals,...code]=program;
   kernel.functions[i]={type,locals:Array.from({length:locals},(_,j)=>name==="unsignedCounter"&&j===3?"i64":"i32"),body:code.join(' ')};
 }
 return Object.keys(binding).length;
}
