// A span accepts one byte per input class. Codes below 128 preserve the
// one-byte representation when the table is placed in a Wasm data segment.
module.exports=function spanContract(seed){
 const slot=472,name='compiler.spanTable',contract='span.table.v1';
 const I=$input=>({$input}),op=k=>(...args)=>({[k]:args}),g=op('$get'),eq=op('$equal'),all=op('$all'),ge=op('$atLeast');
 const present=$present=>({$present}),len=$length=>({$length}),typed=(x,t)=>eq({$type:x},t);
 const every=(from,as,where)=>({$every:{from,as,where}});
 const reduce=(from,as,initial,select,where=true)=>({$reduce:{from,as,initial,select,where}});
 const ascii=Array.from({length:128},(_,n)=>String.fromCharCode(n));
 const ordered=Array.from({length:8},(_,i)=>i);
 const dictionary={};
 for(let i=0;i<8;i++)for(let j=i+1;j<=8;j++){
   const label=16*i+'..'+(16*j-1);
   dictionary[label]={members:ordered.slice(i,j),expr:g({$data:{rows:ascii.slice(i*16,j*16)}},'rows')};
 }
 const states=I('states'),fn=I('function'),spec=I('spec'),row=I('row'),edge=I('edge');
 const modes=['skip','copy','lower','space','equals'];
 const cells=Array.from({length:16},(_,n)=>Object.fromEntries(modes.map((key,i)=>[key,ascii[n*8+i]])));
 const table={$indexBy:{from:states,as:'state',where:true,key:g(I('state'),'name'),select:{$item:[g({$data:{cells}},'cells'),I('state.index')]}}};
 const rules=g(row,'rules'),names=I('codes'),emit=g(edge,'emit'),next=g(edge,'next'),chars=g(edge,'chars');
 const allRows=where=>every(states,'row',where);
 const allEdges=where=>allRows(every({$flatMap:{from:[[g(row,'otherwise')],rules],as:'edges',where:true,select:I('edges')}},'edge',where));
 const check=(error,unless)=>({error,unless});
 const checks=[
  check('INVALID_SPAN_FILTER',all(present(g(fn,'layouts')),eq(g(fn,'kinds'),'s'),eq(g(spec,'field'),'source'))),
  check('ARRAY_REQUIRED',typed(states,'array')),
  check('INVALID_SPAN_STATES',all(ge(len(states),1),ge(16,len(states)))),
  check('ARRAY_REQUIRED',allRows(typed(rules,'array'))),
  check('INVALID_SPAN_ROW',allRows(all({$project:['compiler.validKey',g(row,'name')]},ge(24,len(rules))))),
  check('DUPLICATE_SPAN_STATE',eq(len({$keys:names}),len(states))),
  check('MISSING_TEXT',allEdges(typed(emit,'text'))),
  check('INVALID_SPAN_OUTPUT',allEdges(present(g(g(names,g(row,'name')),emit)))),
  check('UNKNOWN_SPAN_STATE',allEdges(all(typed(next,'text'),present(g(names,next))))),
  check('MISSING_TEXT',allRows(every(rules,'edge',typed(chars,'text')))),
  check('INVALID_ASCII_CLASS',allRows(every(rules,'edge',all(eq({$byteLengthText:chars},{$json:len(chars)}),{$not:{$contains:[chars,ascii[127]]}}))))
 ];
 const select=reduce(rules,'edge',g(row,'otherwise'),edge,{$contains:[chars,I('symbol')]});
 const byte={$let:[['chosen',select],g(g(names,g(I('chosen'),'next')),g(I('chosen'),'emit'))]};
 const value=reduce(states,'row','',reduce(I('alphabet'),'symbol',I('row.current'),{$join:[I('symbol.current'),byte]}));
 return {contract,name,slot,seed,ordered,dictionary,property:'spanTable',variable:'alphabet',
   binding:{type:5,derive:'projection',service:name,kinds:'pvv',action:'result',context:[],dependencies:['compiler.validKey']},
   rule:{action:'result',inputs:['destination','function','spec']},
   bindings:[['states',g(spec,'states')],['codes',table]],
   read:{$flatMap:{as:'section',where:true,select:I('section')}},checks,result:value};
};
