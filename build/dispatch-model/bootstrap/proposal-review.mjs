// Compile the proposal review contract from the installed statement producer.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {installation as parent} from '../tests/machine-authoring-inputs.mjs';
const {source,rules,links,controller,change,finish}=await installation('machine-authoring','proposal-review',parent,[799]);
const input=$input=>({$input}),get=(...$get)=>({$get}),call=(...$project)=>({$project});
const output=name=>get(input('root'),'runtime','services',name,'output');
function pathIn(node,predicate){
 const matches=[];
 function visit(value,path){
   if(!value||typeof value!=='object')return;
   if(predicate(value))matches.push(path);
   for(const [key,child] of Object.entries(value))visit(child,[...path,Array.isArray(value)?Number(key):key]);
 }
 visit(node,[]);assert.equal(matches.length,1);return matches[0];
}
const lookup=(value,path)=>({$reduce:{from:path,as:'step',initial:value,where:true,
 select:{$branch:[{$equal:[{$type:input('step')},'integer']},{$item:[input('step.current'),input('step')]},
 get(input('step.current'),input('step'))]}}});
const service='release.prepareDelta',ledger='ledger.candidate';
const corePath=pathIn(rules[service].output,x=>x.type==='uor.graph.delta-candidate.v1');
const core=lookup(output(service),corePath);
const envelopePath=pathIn(rules[ledger].output,x=>x.$project?.[0]==='statement.envelope');
const invoke=lookup(output(ledger),[...envelopePath,'$project']);
const rule=rules['compiler.assetDocuments'],path=pathIn(rule,x=>x.statementChecks?.actions);
const checks=path.reduce((value,key)=>value[key],rule).statementChecks;
const current=get(input('root'),'version');
checks.candidate={$let:[['core',core],['invoke',invoke],{
 type:get(input('core'),'type'),fields:{$keys:input('core')},
 path:{$item:[get({$item:[input('invoke'),3]},'$join'),1]},
 predicateType:call('statement.type',{$item:[input('invoke'),5]}),
 baseVersion:current,defaultVersion:call('release.nextMinor',current)
}]};
links[799].dependencies.push('release.nextMinor');
const script=controller[6],begin=script.indexOf('function graphPredicate(pg,vars){');
const end=script.indexOf('\n}',begin)+2;
assert.ok(begin>=0&&end>begin&&script.slice(begin,end).endsWith('return p;\n}'));
controller[6]=script.slice(0,begin)+`async function graphPredicate(prepared,vars,liveVersion){
const {candidate,namespace,suffix,envelope}=reviewProtocol;
const {type,fields,path,predicateType,baseVersion,defaultVersion}=candidate;
requireMatch(vars.targetVersion||liveVersion===baseVersion,'Refresh the workspace version before reviewing the proposal.');
const values={...vars,type,namespace,targetVersion:vars.targetVersion||defaultVersion};
const core={};
for(const field of fields){
if(field==='stagedArtifacts'&&!vars.stagedArtifacts?.length)continue;
requireMatch(Object.hasOwn(values,field)&&values[field]!==undefined,'Missing proposal field.');
core[field]=values[field];
}
const sha=text=>uorSha256Hex(UOR_TE.encode(text));
const [tag,candidateRevision]=await Promise.all([sha(namespace+suffix),sha(canonJsonStr({baseRevision:vars.expectedRevision,operations:vars.operations}))]);
core.candidateRevision=candidateRevision;
const releaseKappa=releaseDigest(UOR_TE.encode(canonJsonStr(core)));
const predicate={...core,releaseKappa},digest=await sha(canonJsonStr(predicate));
requireMatch(sameRecord(preparedStatement(prepared),{_type:envelope,subject:[
{name:namespace,digest:{sha256:tag}},{name:namespace+path+releaseKappa,digest:{sha256:digest}}
],predicateType,predicate}),'Prepared proposal differs from the reviewed draft.');
return predicate;
}`+script.slice(end);
change('const prep=await gql(q,vars,{requireAuth:true});\nconst pg=prep?.prepareGraphDeltaStatement;',
 'const reviewed=structuredClone(vars);\nconst prep=await gql(q,vars,{requireAuth:true});\nconst pg=Object.freeze({...prep?.prepareGraphDeltaStatement});');
change('const statement=graphPredicate(pg,vars);',
 'const statement=await graphPredicate(pg,reviewed,liveVer);\nrequireMatch(sameRecord(reviewed,vars),\'The draft changed during review.\');');
function replaceDriver(index,before,after){
 assert.equal(controller[index].split(before).length,2);
 controller[index]=controller[index].replace(before,()=>after);
}
replaceDriver(8,'return {expectedRevision,operations:await checkedGraphOperations(operations)};',
 'return {expectedRevision,version:current.workspace.version,operations:await checkedGraphOperations(operations)};');
replaceDriver(12,'const response=await gql(t.prepare,values,{requireAuth:true});',
 "const reviewed=step.kind==='delta'?structuredClone(values):null;\n              const response=await gql(t.prepare,values,{requireAuth:true});");
replaceDriver(12,'const statement=response?.[t.prepared];','const statement=Object.freeze({...response?.[t.prepared]});');
replaceDriver(12,`const predicate=preparedStatement(statement).predicate;
                requireMatch(predicate.expectedRevision===values.expectedRevision&&predicate.summary===values.summary&&
                  sameRecord(predicate.operations,values.operations)&&sameRecord(predicate.stagedArtifacts||[],[]),
                  'Prepared graph changed. Review it again.');`,
 `await graphPredicate(statement,reviewed,checked.version);
                requireMatch(sameRecord(reviewed,values),'The draft changed during review.');`);
await finish('const statement=await graphPredicate(pg,reviewed,liveVer)');
