// Expectations use explicit ABI addresses unrelated to the resident module.
export function rangeExamples(){
 const rows=[];
 function draw(name,want,rule={},symbols={},order,base=30976){
   rows.push(['rangePlan',[{name,...(order?{order}:{})},rule,symbols,base],want]);
 }
 const program=(locals,...words)=>({locals,body:words.join('\n')+'\n'});
 draw('abort',program(0,'unreachable'));
 draw('compilerPanic',program(0,'call 101','unreachable'),{onFailure:'abort'},{abort:101});
 draw('boundsFailure','EXPECTED_UNSIGNED_INTEGER');
 draw('skip','EXPECTED_UNSIGNED_INTEGER',{}, {whitespace:'invalid'});
 draw('equalAscii',program(0,'local.get 0','local.get 1','local.get 2','local.get 3','i32.const 1','call 21'),{},{equal:21});
 draw('contains',program(0,'local.get 1','local.get 2','local.get 0','call 112','local.get 2','i32.lt_u'),{},{locate:112},'byteSpan');
 draw('includes',program(0,'local.get 0','local.get 1','local.get 2','call 113','local.get 1','i32.lt_u'),{},{locate:113},'spanByte');
 draw('includes','INVALID_SPAN_RULE',{},{locate:1},'byteSpan');
 draw('contains','INVALID_SPAN_RULE',{},{locate:1});
 draw('caseFold','EXPECTED_UNSIGNED_INTEGER',{maxBytes:0.75},{fold:12});
 draw('caseFold','INVALID_SPAN_RULE',{maxBytes:256},{fold:12},undefined,2147483520);
 draw('boundedBytes','EXPECTED_UNSIGNED_INTEGER',{capacity:-1});
 draw('asciiSpan','INVALID_SPAN_RULE',{maximum:255});
 draw('portableModule','EXPECTED_UNSIGNED_INTEGER');
 draw('digestHex','EXPECTED_UNSIGNED_INTEGER');
 draw('','INVALID_SPAN_RULE');
 return rows;
}
