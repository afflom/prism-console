// Independent binding examples, including an alternate byte classification.
export function numericFields(name,spec,bits){
 const groups={containsAlternative:['delimiter'],matchesAlternative:['delimiter'],dottedOctets:['delimiter'],
  skipArguments:['open','close','escape','quote'],skipTrivia:['separator','through','comment'],releaseVersion:['prefix','delimiter']};
 if(['nextToken','readToken','componentName'].includes(name)){
   const classes=name==='componentName'?spec.remaining:spec.characters;
   return {mask:classes.reduce((m,c)=>m|bits[c],0)};
 }
 if(!groups[name])return spec;
 const out=Object.fromEntries(groups[name].map(key=>[key,spec[key].charCodeAt(0)]));
 if(name==='releaseVersion')out.maxDigits=spec.maxDigits;
 return out;
}
export function lexicalExamples(){
 const rows=[];
 const add=(name,spec,want,bits={})=>rows.push(['rangeFields',[name,spec,bits],want]);
 add('tail',{every:'class'},{every:'class'});
 add('containsAlternative',{delimiter:'/'},{delimiter:47});
 add('matchesAlternative',{delimiter:'\x00'},{delimiter:0});
 add('releaseVersion',{maxDigits:5,prefix:'V',delimiter:'-'},{maxDigits:5,prefix:86,delimiter:45});
 add('skipArguments',{open:'[',close:']',quote:'"',escape:'\\'},{open:91,close:93,quote:34,escape:92});
 add('skipTrivia',{separator:' ',comment:'!',through:'\n'},{separator:32,comment:33,through:10});
 add('dottedOctets',{delimiter:'~'},{delimiter:126});
 add('readToken',{characters:['lower','digit']},{mask:132},{digit:4,lower:128});
 add('componentName',{remaining:['dot','next']},{mask:3},{next:1,dot:2});
 for(const delimiter of ['☃','ab',false,'',null])add('matchesAlternative',{delimiter},'INVALID_SPAN_BYTE');
 for(const delimiter of [' ','0','9','\x7f'])add('dottedOctets',{delimiter},'INVALID_OCTET_SEPARATOR');
 for(const patch of [{maxDigits:0},{maxDigits:10},{maxDigits:'1'},{prefix:'2'},{delimiter:'7'},{delimiter:'v'}])
  add('releaseVersion',{prefix:'v',delimiter:'.',maxDigits:2,...patch},'INVALID_VERSION_COMPONENT');
 add('skipArguments',{open:'(',close:')',quote:'"',escape:'('},'AMBIGUOUS_GROUP');
 add('skipTrivia',{separator:' ',comment:'!',through:'!'},'AMBIGUOUS_TRIVIA');
 add('nextToken',{characters:[]},'EMPTY_IDENTIFIER_CLASSES');
 add('readToken',{characters:['a','b']},'DUPLICATE_BYTE_CLASS',{a:8,b:8});
 add('componentName',{remaining:['missing']},'EXPECTED_UNSIGNED_INTEGER');
 add('componentName',{remaining:['bad']},'EXPECTED_UNSIGNED_INTEGER',{bad:3});
 return rows;
}
