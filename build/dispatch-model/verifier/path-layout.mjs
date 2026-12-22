// Independent offsets follow the lexical region layout in verifier/spans.
const codes=s=>Array.from(s,c=>c.charCodeAt(0));
export function layout(name,rule,bits,suffix){
 const mask=()=>rule.characters.reduce((n,key)=>n|bits[key],0);
 switch(name){
 case 'operator':return {parameters:{width:rule.literal.length},segments:[[0,rule.literal]]};
 case 'markupField':return {parameters:{stops:codes(rule.stops),nameStops:codes(rule.nameStops)},segments:[]};
 case 'pageLimit':return {segments:[[24700,rule.name]]};
 case 'privateAuthority':return {parameters:{width:rule.prefix.length,mask:mask(),lengths:rule.public.map(n=>n.length)},
   segments:[[4224,rule.prefix],...rule.public.map((str,i)=>[4256+i*64,str])]};
 case 'operatorPath':case 'resourcePath':{
   const operator=name==='operatorPath',base=operator?11000:10000,words='|'+(operator?rule.authorities:rule.categories).join('|')+'|';
   return {parameters:{capacity:rule.capacity,width:words.length,...operator?{mask:mask(),suffix:suffix.length+6}:{}},
     segments:[[base,rule.scheme],[base+8,words],...operator?[[11960,rule.optional]]:[]]};
 }
 default:return {segments:[]};
 }
}
export const sequenceExamples=()=>['a','\0\x7f','\nA1\t','',String.fromCharCode(...Array.from({length:128},(_,i)=>i))].map(s=>[s,codes(s)]);
export function pathExamples(){
 const bits={lower:4,digit:2},suffix='/operator',rows=[];
 const draw=(name,spec,error)=>rows.push(['rangeLayout',[name,spec,bits,suffix],error??layout(name,spec,bits,suffix)]);
 draw('equal',{});
 draw('operator',{literal:'/new'});
 for(const literal of ['no','/\n','/x y','/ö','/'+'a'.repeat(128)])draw('operator',{literal},'INVALID_SPAN_SUFFIX');
 draw('markupField',{stops:' =',nameStops:'/>'});
 for(const nameStops of ['','☃','a'.repeat(17)])draw('markupField',{stops:'x',nameStops},'INVALID_MARKUP_STOP');
 const path={capacity:57,scheme:'uor://',wildcard:'*',categories:['ab','cd-3']};
 draw('resourcePath',path);
 for(const categories of [['abc','abc'],['A'],['!'],[''],[],['x'.repeat(29)]])draw('resourcePath',{...path,categories},'INVALID_PATH_LIST');
 draw('operatorPath',{capacity:15,scheme:'uor://',optional:'prisms/',authorities:['alpha','b'],characters:['lower','digit']});
 const policy={prefix:'scheme://',public:['abc','DEF','_'],characters:['lower']};
 draw('privateAuthority',policy);
 for(const prefix of ['://','Bad://','x:/'])draw('privateAuthority',{...policy,prefix},'INVALID_AUTHORITY_PREFIX');
 for(const allow of [[],['x','x'],['abc/'],['ø']])draw('privateAuthority',{...policy,public:allow},'INVALID_PUBLIC_AUTHORITY');
 draw('privateAuthority',{...policy,characters:['missing']},'EXPECTED_UNSIGNED_INTEGER');
 draw('pageLimit',{name:'first'});
 return rows;
}
