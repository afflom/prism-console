// Generate replay predicates and form selection from the workspace and the
// installed handoff, private request and typed form definitions.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
const {source,controller,rules,change,finish}=await installation('cuts','sealed',
 '161dc83acc66a3af387eaa64f3e43286197f3bc4598de7a53ad5d8bbef52b4ae',[572,590,799]);
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input});
const get=op('$get'),item=op('$item'),eq=op('$equal'),join=op('$join'),when=op('$branch');
const json=$json=>({$json}),keys=$keys=>({$keys});
const rule=name=>get(i('root'),'runtime','services',name,'output');
const catalog=name=>get(i('graph'),'authoring',name);
const guarded=rules['compiler.editOne'].output.$branch[2].$let[0][1].$branch[2].$branch[0].$all[1].$any;
guarded.push(eq(get(i('edit'),'service'),'compiler.record.DraftArguments'));
const author=source.graph.authoring;
author.replay={
 required:{targetLayer:'system',durable:true,sealed:true},
 empty:['synthesizedArtifacts'],
 collections:['artifactManifest','stagedDraftArtifacts','synthesizedArtifacts'],
 equal:{
  parent:[['workspace','revision','graph','parentRevision'],['draft','expectedRevision','graph','parentRevision']],
  rebuilt:[['receipt','bundleBlake3','plan','bundleBlake3'],['receipt','parentRevision','workspace','revision'],
   ['receipt','sourceBlake3','draft','candidateRevision'],['kernel','sha256','binding','kernelSha256']],
  subject:[['receipt','reviewSubjectBlake3','binding','reviewSubjectBlake3'],['receipt','reviewSubject','plan','reviewSubject']],
  asset:[['file','contentType','asset','contentType'],['file','blake3','output','digest']]
 }
};
author.formSelection={
 defaultScope:'receipt',sharedScope:'shared',single:['ceiling'],applicable:['text','integer','ceiling'],
 hints:{
  ceiling:'Name this limit using 1 to 32 letters. Choose one field. Apply the saved contract to set its maximum.',
  record:'Name the record using 1 to 32 letters. Choose up to four fields to verify on each upload.',
  match:'Name the rule using 1 to 32 letters. Choose exactly two fields with the same label before the dot. The values must match.',
  manifest:'Name this rule using 1 to 32 letters. Choose up to four checks. Every private file must pass them.'
 }
};
// Project the real header columns. The manifest is compared after removing
// storage receipts. Never trust the supplied draft to specify its own keys.
const bindings=get(rule('compiler.handoff'),'bindings');
const definition=item(item(bindings,10),1);
const extra=item(get(item(get(item(get(definition,'$let'),1),'$with'),1),'arguments','$with'),1);
const request=get(rule('compiler.record.DraftArguments'),'arguments');
const except=(from,key)=>({$filter:{as:'columnName',from:keys(from),where:{$not:eq(i('columnName'),key)}}});
const header={$flatMap:{from:[except(request,'action'),except(extra,'artifactManifest')],as:'columnSet',where:true,select:i('columnSet')}};
const terms=get(item(get(item(get(rule('compiler.editOne'),'$branch'),1),'$let'),5),'$branch');
const criterion=index=>item(get(item(get(item(terms,0),'$all'),index),'$atLeast'),0);
const selection=item(get(item(get(item(get(item(get(rule('compiler.formEdit'),'$let'),6),'$branch'),1),'$let'),3),'$branch'),2);
const modes=item(get(item(get(item(get(selection,'$branch'),2),'$branch'),0),'$project'),1);
const forms={interface:item(get(item(get(selection,'$branch'),0),'$equal'),1),
 projections:modes,required:item(modes,1),nameLimit:criterion(2),fieldLimit:criterion(9),options:catalog('formSelection')};
const proof={required:{$with:[get(catalog('replay'),'required'),{
 kind:get(extra,'kind'),bundleRebuild:get(extra,'bundleRebuild'),visibility:get(request,'visibility')
}]},header,equal:get(catalog('replay'),'equal'),empty:get(catalog('replay'),'empty'),
 collections:get(catalog('replay'),'collections')};
let count=0;
function install(x){
 if(!x||typeof x!=='object')return;
 if(x.statementChecks&&x.partitionPlan){x.replayChecks=proof;x.formSelection=forms;count++;return}
 for(const value of Object.values(x))install(value);
}
install(rules['compiler.assetDocuments']);assert.equal(count,1);
const emit=rules['compiler.controller'].output.value.$map.select.$branch[1].$join;
const checks=get(i('ui'),'replayChecks'),required=get(checks,'required');
const fold=(from,as,initial,...expr)=>({$reduce:{from,as,where:true,initial,select:join(i(as+'.current'),...expr)}});
const tests=get(checks,'equal'),term=n=>json(item(i('condition'),n));
const left=join('r[',term(0),']?.[',term(1),']'),right=join('r[',term(2),']?.[',term(3),']');
const draftKey=join('d?.[',json(i('member')),']');
emit.push('const formSelection=',json(get(i('ui'),'formSelection')),';\n',
 'const releaseChecks={\nneedsBuild:d=>Boolean(d?.bundleRebuild||d?.kind===',json(get(required,'kind')),
 fold(get(checks,'collections'),'member','','||(',draftKey,'!=null&&(!Array.isArray(',draftKey,')||',draftKey,'.length))'),
 '),\neligible:d=>true',
 fold(keys(required),'member','','&&',draftKey,'===',json(get(required,i('member')))),
 fold(get(checks,'empty'),'member','','&&(',draftKey,'===undefined||(Array.isArray(',draftKey,')&&',draftKey,'.length===0))'),
 ',\nheader:(d,h)=>true',
 fold(get(checks,'header'),'member','','&&',draftKey,'!=null&&sameRecord(',draftKey,',h?.[',json(i('member')),'])'),
 ',\n',fold(keys(tests),'scenario','',json(i('scenario')),':r=>true',
 fold(get(tests,i('scenario')),'condition','','&&',left,'!=null&&sameRecord(',left,',',right,')'),',\n'),
 '};\n');
function replaceSpan(start,stop,value){
 const code=controller[4],a=code.indexOf(start),b=code.indexOf(stop,a);
 assert.ok(a>=0&&b>a,start);change(code.slice(a,b),value+'\n');
}
replaceSpan('const needsBundleRebuild=Boolean(', 'const nextVer=needsBundleRebuild','const needsBundleRebuild=releaseChecks.needsBuild(draft);');
replaceSpan('requireMatch(draft?.bundleRebuild===true',"'Rebuild from a sealed compiler","requireMatch(releaseChecks.eligible(draft),");
replaceSpan('requireMatch(ws?.revision===graph.parentRevision',"'The base revision changed.","requireMatch(releaseChecks.parent({workspace:ws,graph,draft})&&graph.parentRevision,");
replaceSpan("for(const k of['draftId','releaseKappa'",'const manifest=structuredClone(draft.artifactManifest);',
 "requireMatch(releaseChecks.header(draft,expected),'Revision binding mismatch.');");
replaceSpan('requireMatch(receipt.bundleBlake3===plan.bundleBlake3','for(const file of files.values()){',
 `const records={draft,receipt,plan,kernel:receipt.kernel,workspace:ws,binding:plan.binding};
requireMatch(releaseChecks.rebuilt(records),'The rebuilt candidate changed.');
requireMatch(releaseChecks.subject(records),'The review subject changed.');`);
change('file.contentType===asset.contentType&&receipt.outputs[file.path]===file.blake3&&',
 'releaseChecks.asset({file,asset,output:{digest:receipt.outputs[file.path]}})&&');
replaceSpan("form.service==='ceiling'?", "'Select up to four fields. Enter a new name", 'formSelection.options.hints[form.service]||');
change("if(op==='interface'){","if(op===formSelection.interface){");
change("if(['derive','require'].includes(op)){","if(formSelection.projections.includes(op)){");
change("op==='require'?interfaces[scope].message","op===formSelection.required?interfaces[scope].message");
change("const [operator,scope='receipt']=parts;","const [operator,scope=formSelection.options.defaultScope]=parts;");
change("item.scope==='shared'||interfaces[scope].fields?.includes(id)","item.scope===formSelection.options.sharedScope||interfaces[scope].fields?.includes(id)");
change("if(define&&service!=='ceiling')","if(define&&!formSelection.options.single.includes(service))");
change("!['manifest','match','record'].includes(entry.type)","formSelection.options.applicable.includes(entry.type)");
change("select.multiple=true;select.size=4;","select.multiple=true;select.size=formSelection.fieldLimit;");
change("!chosen.length||chosen.length>4","!chosen.length||chosen.length>formSelection.fieldLimit");
change("'Choose up to four fields and name this interface using 1 to 30 letters.'",
 "'Choose up to '+formSelection.fieldLimit+' fields and name this interface using 1 to '+formSelection.nameLimit+' letters.'");
change("'Name the result using 1 to 30 letters. '","'Name the result using 1 to '+formSelection.nameLimit+' letters. '");
await finish('const releaseChecks={');
