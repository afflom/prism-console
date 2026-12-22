// The caller chooses a partition of the seven audit clauses. Typed plans
// retain the positional ABI, recursion guard and service-specific traversal.
export function auditRules({catalog,contract}){
 const name='compiler.auditRules',ptr=['parameter',1];
 const fields={function:28,ports:36,forms:64,each:96};
 let frame=['json_new_obj'];
 for(const [key,offset] of Object.entries(fields))frame=['json_set',frame,['literal',key],['wordAt',offset,ptr]];
 for(const [key,offset] of Object.entries({slot:32,params:48,sink:56}))frame=['json_set',frame,['literal',key],['json_from_i32',['wordAt',offset,ptr]]];
 frame=['json_set',frame,['literal','next'],['json_from_i32',['sum',['wordAt',48,ptr],['val_len',['wordAt',44,ptr]]]]];
 catalog.operators.$auditFrame={form:'plan',sealed:true,services:[name],arity:0,locals:[],body:frame};
 const op=k=>(...a)=>({[k]:a}),i=$input=>({$input}),get=op('$get'),at=op('$item'),eq=op('$equal'),all=op('$all'),any=op('$any'),choose=op('$branch'),bind=op('$let'),observe=op('$observe');
 const has=$present=>({$present}),no=$not=>({$not}),length=$length=>({$length}),width=o=>length({$keys:o}),type=(x,t)=>eq({$type:x},t);
 const visit=(body,argument,bindings)=>observe('visit',{body,...(argument?{argument}:{}),...(bindings?{bindings}:{})});
 const compile=(spec,arg)=>observe('plan',spec,arg);
 const scope=i('scope'),service=i('service'),rows=i('rows'),rule=i('rule'),failure=i('failure'),size=i('width'),one=eq(size,1),two=eq(size,2);
 const read=n=>get(rule,at(i('clauses'),n));
 const validCode={$project:['compiler.validKey',get(failure,'code')]};
 const validDiagnostic=all(eq(width(failure),3),validCode,has(get(failure,'message')),has(get(failure,'prism')));
 const sink=['parameter',get(scope,'sink')];
 const append=v=>['discard',['json_push',sink,v]];
 const diagnostic=['code','message','prism'].reduce((o,k)=>['json_set',o,['literal',k],['bindingOperand',k]],['json_new_obj']);
 const requireClause=choose(validDiagnostic,visit(['guard',['empty',['json_to_i32',['property','require']]],append(diagnostic)],rule,failure),'INVALID_AUDIT_DIAGNOSTIC');
 const emit=visit(append(['expression']),read(1));
 const when=visit(['guard',['json_to_i32',['property','when']],['validateRows']],rule);
 const each=compile(get(scope,'each'),read(3));
 const schema=visit(['sequence',['expression'],['parameter',2],['parameter',3],['parameter',4],['invokeDependency']],read(4),{slot:329});
 const manifest=visit(['sequence',['expression'],['parameter',1],['boundSpan','label'],['invokeDependency']],read(4),{label:'mcp-gmi',slot:329});
 const path=i('path'),property=eq(path,'property'),element=eq(path,'element');
 const child=bind(['parent',choose(property,visit(['parameter',0]),true)],['input',compile(get(scope,'forms','$input'),path)],
   choose(property,visit(['json_get',['unit'],['unit']]),true));
 const invoke=(body,arg)=>visit(body,arg,{slot:get(scope,'slot')});
 const payload=choose(any(all(property,two,has(get(rule,'strict'))),all(element,one)),
   bind(['child',child],invoke(['sequence',...[1,2,3,4].map(j=>['parameter',j]),0,
     choose(property,['intersection',['parameter',6],['json_to_i32',['property','strict']]],['parameter',6]),['invokeDependency']],rule)),
   'INVALID_SCHEMA_DESCENT');
 const descend=choose(any(property,element),bind(['child',child],invoke(['sequence',['parameter',1],['parameter',2],
   choose(eq(get(scope,'params'),4),['parameter',3],['unit']),['invokeDependency']])),'INVALID_SCHEMA_DESCENT');
 const frameRef=['readBinding','frame'];
 const client=bind(['frameIndex',{$auditFrame:[]}],
   ['started',visit(['sequence',['allocate','frame'],['allocate','client'],['bind','client',['expression']],
      ['setFrame',['capture','frame',['difference',['framePointer'],16]]],['read','frame'],['read','client'],
      ['json_get',['read','client'],['literal','client_id']],0,['invokeDependency']],read(6),{slot:307})],
   visit(['sequence',['guard',['word',frameRef],['sequence',['parameter',1],...([0,4,8,12].map(n=>['wordAt',n,frameRef])),
     ['boundSpan','domain'],['invokeDependency']]],['setFrame',['sum',frameRef,16]]],null,
     {frame:get(i('frameIndex'),'next'),domain:'access-control',slot:318}));
 const is=v=>eq(service,v),admission=is('admission.payload');
 const cases=[
  [all(two,has(read(0)),type(failure,'object')),requireClause],
  [all(one,has(read(1))),emit],[all(two,has(read(2))),when],[all(one,has(read(3))),each],
  [all(one,admission,has(read(4))),schema],[all(admission,has(path)),payload],
  [all(one,is('mcp.manifestContract'),has(read(4))),manifest],
  [all(one,has(path),any(is('mcp.schemaContract'),is('admission.jsonClosure'))),descend],
  [all(one,is('oauth.protocolContract'),has(read(6))),client]
 ];
 const dispatch=cases.reduceRight((next,[condition,action])=>choose(condition,action,next),'UNKNOWN_AUDIT_RULE');
 const valid=all(type(rows,'array'),{$greater:[length(rows),0]},{$atLeast:[24,i('depth')]});
 const evaluate={$reduce:{from:rows,as:'rule',initial:true,where:eq(i('rule.current'),true),
   select:bind(['width',width(rule)],['failure',get(rule,'failure')],['path',read(5)],dispatch)}};
 const columns=['require','emit','when','each','schema','descend','clientMetadata'];
 const groups={checks:columns.slice(0,2),control:columns.slice(2,4),delegates:columns.slice(4)};
 const choices=Array.from({length:8},(_,mask)=>['audit'+mask,'Audit · '+(mask===7?'All seven clauses':mask===0?'Three groups':'Separate '+Object.keys(groups).filter((k,n)=>mask&(1<<n)).join(' and ')),
  Object.entries(groups).flatMap(([key,values],n)=>mask&(1<<n)?values:[key])]);
 contract({contract:'audit.rules.v1',name,slot:469,property:'auditClauses',variable:'clauses',columns,groups,choices,
  inputs:['compiler','rows','depth'],bindings:[['scope',{$auditFrame:[]}],['service',get(scope,'function','service')]],
  after:[['status',choose(valid,evaluate,'INVALID_AUDIT_RULES')]],
  checks:['INVALID_AUDIT_RULES','INVALID_AUDIT_DIAGNOSTIC','INVALID_SCHEMA_DESCENT','UNKNOWN_AUDIT_RULE'].map(error=>({error,unless:no(eq(i('status'),error))})),
  result:true,kinds:'ppvi',dependencies:['compiler.validKey'],
  observers:{visit:{target:486,signature:'v',result:'visitPlan'},plan:{target:479,signature:'vv',result:'visitOperand'}}});
}
