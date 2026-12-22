// Derive both review forms from the installed release predicates and messaging models.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
const {controller,rules,links,change,finish}=await installation('route','statements',
 '8b0083276b3a6b849e52a27e1dd9a3d5ac2d709e506da9af4e2c4c12dc445b46',[572,590,799]);
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input});
const get=op('$get'),eq=op('$equal'),call=op('$project');
const dependencies=['release.approval','release.promotion','statement.type'];
const refs=['statement.review','statement.envelope','workspace.ledgerDigest',...dependencies];
const guarded=rules['compiler.editOne'].output.$branch[2].$let[0][1].$branch[2].$branch[0].$all[1].$any;
for(const service of [...refs,'compiler.assetDocuments','compiler.controller'])
 guarded.push(eq(get(i('edit'),'service'),service));
links[799].dependencies.push(...dependencies);
// Apply the same release projections to field references instead of user data.
// The browser can only substitute an explicitly named field from the review.
const field=from=>({from}),candidate={uuid:field('candidateUuid'),predicate:{releaseKappa:field('releaseKappa'),
 candidateRevision:field('candidateRevision'),targetVersion:field('targetVersion')}};
const item=op('$item'),output=service=>get(i('root'),'runtime','services',service,'output');
const invoke=get(item(get(output('statement.review'),'$let'),1),'$project');
const form=(key,index)=>({
 path:item(get(item(get(item(invoke,3),'$join'),1),'$branch'),index),
 predicateType:call('statement.type',item(get(item(invoke,5),'$branch'),index)),
 fields:key==='approval'?call('release.approval',candidate):call('release.promotion',candidate,field('expectedRevision'))
});
const policy={namespace:get(i('graph'),'handoff','target'),
 suffix:item(get(output('workspace.ledgerDigest'),'text','$join'),1),
 envelope:get(item(item(get(output('statement.envelope'),'$let'),0),1),'_type'),
 actions:{approval:form('approval',2),promotion:form('promotion',1)}};
let changed=0;
function attach(v){
 if(!v||typeof v!=='object')return;
 if(v.manifestContracts&&v.browserGuards){v.statementChecks=policy;changed++;return}
 for(const child of Object.values(v))attach(child);
}
attach(rules['compiler.assetDocuments']);
assert.equal(changed,1);
const render=rules['compiler.controller'].output.value.$map.select.$branch[1].$join;
render.push('const reviewProtocol=',{$json:get(i('ui'),'statementChecks')},';\n');
const start=controller[4].indexOf('function checkedReviewStatement(');
const stop=controller[4].indexOf('\n// The admission kernel checks controls',start);
assert.ok(start>0&&stop>start);
controller[4]=controller[4].slice(0,start)+`async function checkedReviewStatement(prepared,candidate,kind){
const rule=reviewProtocol.actions[kind];
requireMatch(Object.hasOwn(reviewProtocol.actions,kind)&&rule,'Unexpected review action.');
const expected={};
for(const [key,source] of Object.entries(rule.fields)){
if(typeof source==='string')expected[key]=source;
else{
const value=candidate[source.from];
requireMatch(Object.hasOwn(candidate,source.from)&&typeof value==='string'&&value.length>0,'Missing review field.');
expected[key]=value;
}
}
const statement=preparedStatement(prepared);
const {namespace,suffix,envelope}=reviewProtocol;
const uuid=candidate.candidateUuid;
const [tag,digest]=await Promise.all([namespace+suffix,canonJsonStr(expected)].map(text=>uorSha256Hex(UOR_TE.encode(text))));
requireMatch(sameRecord(statement,{_type:envelope,subject:[
{name:namespace,digest:{sha256:tag}},
{name:namespace+rule.path+uuid,digest:{sha256:digest}}
],predicateType:rule.predicateType,predicate:expected}),'Signing statement does not match this review.');
return expected;
}
`+controller[4].slice(stop);
change('const apPrep=ap?.prepareReleaseApprovalStatement;', 'const apPrep=Object.freeze({...ap?.prepareReleaseApprovalStatement});');
change('const prPrep=pr?.preparePromotionStatement;', 'const prPrep=Object.freeze({...pr?.preparePromotionStatement});');
change("checkedReviewStatement(apPrep,cand,'approval');","await checkedReviewStatement(apPrep,cand,'approval');\nrequireMatch(sameRecord(cand,reviewedProposal(proposalUuid)),'Review changed.');");
change('const promotion=checkedReviewStatement(', 'const promotion=await checkedReviewStatement(');
await finish('const reviewProtocol={');
