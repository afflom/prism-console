// Public authoring selects the ordered schema and transport policies.
// No pointers, plan instructions or adapter signatures come from the edit.
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input});
const g=op('$get'),at=op('$item'),eq=op('$equal'),choose=op('$branch'),all=op('$all'),any=op('$any'),
 ge=op('$atLeast'),gt=op('$greater'),sum=op('$sum'),bind=op('$let'),observe=op('$observe'),join=op('$join'),call=op('$project');
const present=$present=>({$present}),not=$not=>({$not}),len=$length=>({$length}),keys=$keys=>({$keys}),width=x=>len(keys(x));
const type=(x,t)=>eq({$type:x},t),integer=$integer=>({$integer}),num=x=>all(type(x,'integer'),ge(x,0),eq(x,integer(x)));
const absent={$absent:true},has=(xs,x)=>call('compiler.member',xs,x);
const every=(from,as,where)=>({$every:{from,as,where}}),map=(from,as,select)=>({$map:{from,as,select,where:true}});
const check=(error,unless)=>({error,unless}),select=(cases,last)=>cases.reduceRight((rest,[test,value])=>choose(test,value,rest),last);
const guards=(rows,value)=>select(rows.map(([condition,error])=>[not(condition),{error}]),value);
const checks=errors=>errors.map(error=>check(error,not(eq(g(i('resolved'),'error'),error))));
const direct=(target,signature)=>({target,signature,result:'checkedParts'});
const spec=i('spec'),arg=i('argument'),frame=i('frame'),fn=g(frame,'function'),service=g(fn,'service'),sealed=present(g(fn,'layouts'));
const tag=g(spec,'binding'),is=n=>eq(tag,n),a=n=>g(arg,n),s=n=>g(spec,n),first=at(arg,0);
const layout=(value,shape)=>every(keys(shape),'property',eq(g(value,i('property')),g(shape,i('property'))));
const gateReasons=['INVALID_FRAME_FORMAT','INVALID_MEDIA_FIELD','INVALID_TESTNET_INVENTORY','UNDECLARED_TOTAL','INVALID_RELATION',
 'INVALID_FALLBACK','BAD_PROJECTION_CHOICE','INVALID_ARTIFACT_CODEC','INVALID_ARTIFACT_SLICE','INVALID_GROUP_SIZE','INVALID_GRANT_OFFSET',
 'INVALID_VECTOR_INPUT','INVALID_BYTE_PARTITION','INVALID_OCTET_PROJECTION','INVALID_BINDINGS','INVALID_DIGEST_PORT','INVALID_DRAFT_PORT',
 'INVALID_UPDATE_PORT','INVALID_TOKEN_MATCH','INVALID_REGION_GRAMMAR'];
function gate(){
 const relations=eq(s('form'),'relation'),fields=s('required'),bounded=i('bounded'),initial=a('initial');
 const arity=s('arity'),min=s('minimum'),max=s('maximum'),array=type(arg,'array');
 const accepted=all(any(not(present(s('services'))),has(s('services'),service)),any(not(present(s('sealed'))),sealed),
   any(not(present(arity)),all(array,eq(len(arg),arity))),any(not(present(min)),all(array,ge(len(arg),min))),
   any(not(present(max)),ge(max,len(arg))));
 const valid=all(eq(width(arg),sum(len(fields),choose(bounded,2,0))),
   any(not(present(s('grow'))),all(type(initial,'array'),any(bounded,eq(len(initial),choose(present(s('indexed')),0,1))))),
   every(fields,'field',present(a(i('field')))));
 const output={bindings:[['accepted',accepted],['bounded',all(present(s('bounded')),present(a('limit')))]],
   checks:[...gateReasons.map(reason=>check(reason,any(i('accepted'),not(eq(s('error'),reason))))),
      check('BAD_PROJECTION_ARITY',i('accepted')),
      check('INVALID_GRAPH_DOMAIN',any(not(all(relations,bounded)),all(eq(service,s('bounded')),eq(a('rounds'),s('rounds')),ge(1,len(initial))))),
      check('INVALID_RELATION',any(not(relations),valid))],value:true};
 return {name:'compiler.planGate',dependencies:['compiler.member'],output};
}
function documentInput(){
 const mode=a('mode'),needle=a('contains'),fold=a('fold'),size=x=>len({$utf8:x}),ascii=x=>eq(len(x),size(x));
 const token=guards([[type(needle,'text'),'MISSING_TEXT'],[gt(8388608,size(needle)),'WORKSPACE_SIZE_LIMIT'],
   [all(eq(width(arg),5),type(fold,'boolean'),ascii(needle),ge(s('maxTerm'),len(needle)),
     choose(any(eq(mode,'leading'),eq(mode,'substring')),eq(len(needle),0),choose(eq(mode,'bounded'),
       all(gt(len(needle),0),fold,eq(service,s('bounded'))),eq(mode,'word')))),'INVALID_TOKEN_MATCH']],
   choose(gt(len(needle),0),{mode,needle,fold:integer(fold),scan:1},{mode,needle,fold:integer(fold)}));
 const routes=g(frame,'source','models','/artifacts/console-ui-model.json','serviceWorker','networkOnly'),endpoint=s('endpoint');
 const field=at(arg,i('field.index'));
 const media=guards([[every(s('fields'),'field',all(eq(width(field),1),eq(g(field,'$input'),i('field')))),'INVALID_MEDIA_MODULE'],
    [type(routes,'array'),'ARRAY_REQUIRED']],{routes:{$json:choose(has(routes,endpoint),routes,{$append:[routes,endpoint]})}});
 const format=g(s('formats'),service),capacity=g(format,'capacity'),limit=g(format,'outputCapacity');
 const unpack=guards([[layout(arg,s('fixed')),'INVALID_FRAME_FORMAT'],[layout(arg,format),'INVALID_FRAME_CAPACITY']],
   choose(present(limit),{capacity,limit,release:1},{capacity,limit:capacity}));
 const row=i('row'),id=g(row,'id'),expect=g(row,'expect');
 const cases=guards([[every(arg,'row',all(eq(id,join('D-',{$json:sum(i('row.index'),1)})),
    call('compiler.validKey',g(row,'label')),type(expect,'object'),eq(width(row),3))),'INVALID_TESTNET_CASE']],
    map(arg,'row',{id,caseKappa:call('compiler.contentId',{$canonical:row}),expect}));
 const selectList=a('select'),ignore=a('ignore'),delimiters=a('delimiters'),quotes=a('quotes'),prefix=a('open');
 const bound=(x,n)=>all(ge(n,len(x)),gt(len(x),0)),port=g(frame,'ports',a('field')),source=at(port,0),extent=sum(source,1);
 const codes=['open','close','assignment'];
 const marker=i('marker'),entry=(text,data)=>({marker:text,width:len(text),extent,...data});
 const mask=at([1,2,4,8,16,32,64,128],i('pair.index'));
 const group={$flatMap:{from:ignore,as:'pair',where:true,select:[entry(at(i('pair'),0),{mask,mode:'open'}),entry(at(i('pair'),1),{mask,mode:'close'})]}};
 const markers={$flatMap:{from:[group,map(selectList,'start',entry(i('start'),{selection:1,mode:'select'}))],as:'set',where:true,select:i('set')}};
 const rows=i('markers'),text=g(marker,'marker');
 const regions=guards([[all(type(selectList,'array'),type(ignore,'array')),'ARRAY_REQUIRED'],[num(prefix),'EXPECTED_UNSIGNED_INTEGER'],
   [all(type(delimiters,'array'),type(quotes,'array')),'ARRAY_REQUIRED'],[eq(width(arg),8),'INVALID_REGION_GRAMMAR'],
   [num(at(port,1)),'EXPECTED_UNSIGNED_INTEGER'],[all(eq(at(port,1),115),bound(selectList,16),ge(8,len(ignore)),bound(delimiters,8),bound(quotes,4)),'INVALID_REGION_GRAMMAR'],
   ...codes.flatMap(key=>[[num(a(key)),'EXPECTED_UNSIGNED_INTEGER'],[all(ge(127,a(key)),gt(a(key),0)),'INVALID_REGION_GRAMMAR']]),
   [num(source),'EXPECTED_UNSIGNED_INTEGER']],bind(['markers',markers],guards([
     [every(rows,'marker',type(text,'text')),'MISSING_TEXT'],[every(rows,'marker',gt(8388608,size(text))),'WORKSPACE_SIZE_LIMIT'],
     [every(rows,'marker',all(ge(len(text),2),ge(64,len(text)),ascii(text),eq(at(call('compiler.byteSequence',text),0),prefix))),'INVALID_REGION_MARKER']],
     {open:prefix,close:a('close'),assignment:a('assignment'),source,extent,markers:rows})));
 const resolved=select([[is('token'),token],[is('media'),media],[is('frame'),unpack],[is('cases'),cases],[is('regions'),regions]],{error:'INVALID_INTRINSIC_BINDING'});
 return {name:'compiler.planDocument',dependencies:['compiler.member','compiler.validKey','compiler.contentId','compiler.byteSequence'],
  output:{bindings:[['resolved',resolved]],checks:checks(['MISSING_TEXT','WORKSPACE_SIZE_LIMIT','INVALID_TOKEN_MATCH','INVALID_MEDIA_MODULE',
   'ARRAY_REQUIRED','INVALID_FRAME_FORMAT','INVALID_FRAME_CAPACITY','INVALID_TESTNET_CASE','EXPECTED_UNSIGNED_INTEGER',
   'INVALID_REGION_GRAMMAR','INVALID_REGION_MARKER','INVALID_INTRINSIC_BINDING']),value:i('resolved')}};
}
export const auxiliaries=()=>[gate(),documentInput()];
export const frameFields={widths:0,source:4,symbols:24,function:28,ports:36,locals:44,params:48,cells:60,traversal:92};
export function planIntrinsics(catalog){
 const operator=catalog.output.$let[1].$with[0].$data.operators;
 const results=catalog.output.$let[0][1].$data.adapterResults;
 let body=['json_new_obj'];
 for(const [key,offset] of Object.entries(frameFields)){
   const load=['wordAt',offset,['parameter',1]];
   body=['json_set',body,['literal',key],key==='params'?['json_from_i32',load]:load];
 }
 operator.$planFrame={form:'plan',sealed:true,services:['compiler.plan'],arity:0,locals:[],body};
 const apply=structuredClone(results.visitPlan);
 for(const row of apply.filter(row=>row[0]==='storeAt'&&row[1]>=8)){
   const load=['json_get',['read','visit'],['literal',row[1]===8?'variables':'depth']];
   row[3]=row[1]===8?load:['json_to_i32',load];
 }
 results.applyPlan=apply;
 catalog.actions.actions.result.resultChecks.services.push('compiler.planGate','compiler.planDocument','compiler.plan');
}
export function planContract(gateSlot,documentSlot){
 const name='compiler.plan',columns=['mcp.schemaContract','admission.jsonClosure','compiler.handoff'];
 const policy=i('policy'),uses=n=>eq(service,at(policy,n));
 const relation=eq(s('form'),'relation'),from=a('from'),node=g(from,'$keys');
 const root=choose(eq(a('as'),'element'),from,choose(all(eq(a('as'),'property'),eq(width(from),1)),node,{}));
 const descent=guards([[any(not(any(uses(0),uses(1))),all(eq(width(root),1),eq(g(root,'$input'),'node'))),'INVALID_SCHEMA_DESCENT']],spec);
 const mask=guards([[has(['add','remove','intersect'],first),'INVALID_MASK_OPERATION']],{mode:first});
 const symbol=i('symbol'),part=n=>at(symbol,n);
 const dependency=bind(['symbol',g(frame,'symbols',first)],guards([
   [all(type(arg,'array'),has(g(fn,'dependencies'),first),present(symbol),eq(integer(s('refresh')),integer(part(3)))),'INVALID_PROJECTION_DEPENDENCY'],
   [num(part(1)),'EXPECTED_UNSIGNED_INTEGER'],[eq(sum(part(1),1),len(arg)),'INVALID_PROJECTION_DEPENDENCY']],
   {slot:part(0),result:choose(eq(integer(part(4)),1),'integer',choose(eq(integer(part(2)),1),'boolean','handle'))}));
 const key=s('context');
 const responseKey=guards([[has(g(fn,'context'),key),'UNDECLARED_RUNTIME_CONTEXT']],{offset:at(g(frame,'cells',key),1)});
 const partition=guards([[all(type(arg,'array'),choose(uses(2),all(eq(len(arg),3),eq(at(arg,2),'utf8'),sealed),eq(len(arg),2))),'INVALID_BYTE_PARTITION']],
    choose(uses(2),{utf8:1},absent));
 const fixed=s('fixed'),counts=g(s('counts'),first);
 const counter=guards([[all(eq(width(arg),sum(width(fixed),2)),layout(arg,fixed)),'INVALID_DRAFT_PORT']],absent);
 const digest=guards([[has(['hex64','blake3','sha256'],first),'UNKNOWN_DIGEST_FORMAT']],
   choose(has(s('workspace'),service),{format:first,workspace:1},{format:first}));
 const mutation=guards([[type(arg,'array'),'INVALID_UPDATE_PORT'],[all(type(first,'text'),present(counts),eq(len(arg),integer(counts))),'INVALID_UPDATE_KIND']],{mode:first});
 const current=i('term.current'),step=at(g(frame,'widths'),i('term.index'));
 const lookup={$reduce:{from:g(frame,'source','runtime','lexicon','terms'),as:'term',initial:{at:0},
   where:all(not(present(g(current,'offset'))),not(present(g(current,'error')))),
   select:choose(eq(i('term'),arg),{offset:g(current,'at')},choose(num(step),{at:sum(g(current,'at'),sum(step,1))},{error:'EXPECTED_UNSIGNED_INTEGER'}))}};
 const lexicon=bind(['found',lookup],choose(present(g(i('found'),'at')),{error:'UNKNOWN_PROJECTION_TERM'},i('found')));
 const result=select([[relation,descent],[not(present(tag)),absent],
    [is('parameter'),observe('parameter',g(frame,'ports'),arg)],
    [is('context'),observe('context',fn,arg,g(frame,'cells'))],
    [is('document'),guards([[all(sealed,type(arg,'object')),'INVALID_CONSTANT_DOCUMENT']],absent)],
    [is('absence'),guards([[eq(arg,true),'BAD_ABSENCE']],absent)],
    [is('mask'),mask],[is('dependency'),dependency],[is('responseKey'),responseKey],[is('partition'),partition],
    [is('canvas'),guards([[has(s('colors'),at(arg,1)),'INVALID_CANVAS']],{fallback:at(arg,1)})],
    [is('filter'),{table:observe('filter',fn,arg)}],[is('model'),observe('model',g(frame,'source'),service,arg)],
    [is('vocabulary'),lexicon],[is('changes'),observe('changes',fn,arg,g(frame,'cells'))],
    [is('counter'),counter],[is('digestFormat'),digest],[is('mutation'),mutation],[is('scope'),absent]],observe('document',frame,spec,arg));
 const locals={$indexBy:{from:s('locals'),as:'temporary',key:i('temporary'),where:true,select:observe('allocate',g(frame,'locals'),g(frame,'params'))}};
 const value=observe('apply',{body:choose(relation,g(frame,'traversal'),s('body')),argument:arg,bindings:i('resolved'),variables:locals,
  depth:sum(i('depth'),choose(relation,1,0))});
 return {name,slot:448,contract:'expression.planning.v1',property:'planPolicy',variable:'policy',columns,
  groups:{schema:columns.slice(0,2)},inputs:['compiler','spec','argument','depth'],kinds:'ppvvi',
  bindings:[['frame',{$planFrame:[]}],['permitted',observe('gate',frame,spec,arg)]],after:[['resolved',result]],
  checks:checks(['INVALID_SCHEMA_DESCENT','INVALID_CONSTANT_DOCUMENT','BAD_ABSENCE','INVALID_MASK_OPERATION',
    'INVALID_PROJECTION_DEPENDENCY','EXPECTED_UNSIGNED_INTEGER','UNDECLARED_RUNTIME_CONTEXT','INVALID_BYTE_PARTITION',
    'UNKNOWN_PROJECTION_TERM','INVALID_CANVAS','INVALID_DRAFT_PORT','UNKNOWN_DIGEST_FORMAT','INVALID_UPDATE_PORT','INVALID_UPDATE_KIND']),
  result:value,dependencies:['compiler.member'],observers:{gate:direct(gateSlot,'vvv'),parameter:direct(518,'vv'),
    context:direct(519,'vvv'),filter:direct(503,'vv'),model:direct(521,'vvv'),changes:direct(523,'vvv'),document:direct(documentSlot,'vvv'),
    allocate:{target:484,signature:'vi',result:'integer'},apply:{target:486,signature:'v',result:'applyPlan'}}};
}
