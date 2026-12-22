// A subject is selected by meaning. Only the sealed consumer can decide
// which path is admissible at its ABI position.
export function subjects({catalog,contract}){
 const name='compiler.resolveSubjects',ptr=['parameter',1],out=['parameter',0];
 catalog.operators.$subjectFrame={form:'plan',sealed:true,services:[name],arity:0,locals:[],
   body:['json_set',['json_set',['json_new_obj'],['literal','function'],['wordAt',28,ptr]],['literal','source'],['wordAt',4,ptr]]};
 catalog.operators.$update.services.push(name);
 catalog.adapterResults.compileBatch=['sequence',out,ptr,['adapterInputs'],0,['invokeDependency'],['guard',['word',out],['result',['unit']]],['json_from_bool',1]];
 const op=k=>(...args)=>({[k]:args}),g=op('$get'),all=op('$all'),any=op('$any'),eq=op('$equal'),gt=op('$greater'),at=op('$item'),branch=op('$branch'),letIn=op('$let');
 const i=$input=>({$input}),len=$length=>({$length}),keys=$keys=>({$keys}),has=$present=>({$present}),no=$not=>({$not});
 const type=(x,t)=>eq({$type:x},t),array=x=>type(x,'array'),record=x=>type(x,'object');
 const member=(from,key)=>({$some:{as:'candidate',from,where:eq(i('candidate'),key)}});
 const every=(from,as,where)=>({$every:{from,as,where}}),filter=(from,as,where)=>({$filter:{from,as,where}});
 const check=(error,unless)=>({error,unless}),failure=error=>({error});
 const invalid=failure('INVALID_VERIFICATION_SUBJECT'),badArray=failure('ARRAY_REQUIRED');
 const frame=i('scope'),fn=g(frame,'function'),src=g(frame,'source'),ports=i('ports'),client=i('client'),plan=i('plan'),layout=i('layout');
 const graph=g(src,'graph'),models=g(src,'models'),nodes=i('nodes'),metadata=g(client,'metadata');
 const profiles=g(models,'/artifacts/standards-catalog.json','prisms'),evidence=g(graph,'handoff','evidence');
 const subject=i('subject'),index=i('subject.index'),current=i('subject.current'),width=len(keys(subject)),fields=i('selectors');
 const field=k=>g(subject,at(fields,k)),tag=field(0),producer=field(1),output=field(2),kind=field(3),app=field(4);
 const path=i('path'),last=eq(index,len(ports)),node=i('node'),templates=g(layout,'templates');
 const isConsole=all(eq(g(node,'id'),'console'),eq(g(node,'kind'),'process'));
 const rows=i('matches'),one=all(eq(len(rows),1),eq(at(rows,0),path));
 const modelTarget=letIn(['matches',filter(keys(models),'key',eq(g(g(models,i('key')),'type'),tag))],
   branch(gt(len(rows),1),failure('AMBIGUOUS_VERIFICATION_MODEL'),branch(one,true,invalid)));
 const producerTarget=letIn(['producers',filter(nodes,'node',isConsole)],
   branch(every(i('producers'),'node',array(g(node,'outputs'))),
     letIn(['matches',filter(i('producers'),'node',member(g(node,'outputs'),output))],
       branch(gt(len(rows),1),failure('AMBIGUOUS_VERIFICATION_OUTPUT'),branch(all(eq(len(rows),1),eq(output,path),has(path)),true,invalid))),badArray));
 const standardTarget=branch(no(array(profiles)),badArray,branch(eq(len(profiles),0),invalid,
   branch(no(array(evidence)),badArray,branch(all(member(evidence,path),every(profiles,'profile',eq(g(i('profile'),'witnessPath'),path))),true,invalid))));
 const route=branch(no(record(subject)),invalid,
   branch(last,branch(all(eq(width,1),eq(app,g(client,'name'))),true,failure('INVALID_REPLAY_CLIENT')),
    branch(all(eq(width,1),{$project:['compiler.validKey',tag]}),modelTarget,
     branch(all(eq(width,2),eq(producer,'console')),producerTarget,
      branch(all(eq(width,1),eq(kind,'standards')),standardTarget,invalid)))));
 const template=i('template'),inputs=i('values'),key=i('field'),spec=g(template,key);
 const expr=branch(record(spec),g(inputs,g(spec,'subject')),spec);
 const emit=letIn(['template',g(templates,branch(last,'client','asset'))],['values',branch(last,{metadata},{resolved:path})],
   branch(every(keys(template),'field',type(expr,'text')),
    {ops:{$append:[g(current,'ops'),{$indexBy:{as:'field',from:keys(template),key,where:true,select:expr}}]}},invalid));
 const collected={$reduce:{as:'subject',from:plan,initial:{ops:[]},where:no(has(g(current,'error'))),
   select:letIn(['path',at(ports,index)],['route',route],branch(has(g(i('route'),'error')),i('route'),emit))}};
 const count=eq(len(plan),{$sum:[len(ports),branch(has(client),1,0)]});
 const permitted=all(array(ports),array(plan),count,array(nodes));
 const error=g(i('batch'),'error');
 const columns=['model','producer','output','evidence','client'];
 const groups={sources:columns.slice(0,3),external:columns.slice(3)};
 contract({contract:'verification.subjects.v1',name,slot:483,property:'verificationSubjects',variable:'selectors',columns,groups,
   choices:[['subjectGroups','Verification · Sources and external records',['sources','external']],
    ['subjectFields','Verification · Five selector fields',columns],
    ['subjectSources','Verification · Separate source fields',[...groups.sources,'external']],
    ['subjectExternal','Verification · Separate external records',['sources',...groups.external]]],
   inputs:['compiler','plan','layout'],bindings:[['scope',{$subjectFrame:[]}],['ports',g(fn,'subjects')],['client',g(fn,'client')],['nodes',g(graph,'nodes')]],
   after:[['batch',branch(permitted,collected,{})]],
   checks:[check('ARRAY_REQUIRED',array(ports)),check('INVALID_VERIFICATION_PLAN',all(array(plan),count)),check('ARRAY_REQUIRED',array(nodes)),
     ...['ARRAY_REQUIRED','INVALID_VERIFICATION_SUBJECT','INVALID_REPLAY_CLIENT','AMBIGUOUS_VERIFICATION_MODEL','AMBIGUOUS_VERIFICATION_OUTPUT'].map(code=>check(code,no(eq(error,code))))],
   result:{$observe:['compile',{$update:['put',{$with:[g(layout,'container'),{}]},g(layout,'items'),g(i('batch'),'ops')]}]},
   dependencies:['compiler.validKey'],observers:{compile:{target:473,signature:'v',result:'compileBatch'}},kinds:'ppvv'});
}
