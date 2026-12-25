// Evidence is scoped to a pinned local replay. No bearer, directory entry or
// subject is transmitted to eval_rule. The evaluator runs on the control host.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const model=JSON.parse(readFileSync(new URL('../models/publisher-readiness.json',import.meta.url)));
const outcomes=rows=>rows.map(r=>r.status).sort().join(' ');
const grants=metadata=>JSON.stringify(metadata.grant_types_supported);

export async function qualifyPublisher(evaluate,sample){
 const {account,subject,publicKeyRaw,session,rotated,revoked,head,witness}=sample;
 const owner=account.data?.data?.whoAmI;
 const mcp=session.data?.result?.structuredContent;
 const next=rotated.data?.result?.structuredContent;
 const declared=new Set(sample.declarations);
 const observed=new Set(sample.requestedBindings);
 const context={
   declaredBindings:declared.size,observedBindings:observed.size,
   undeclaredBindings:[...observed].filter(name=>!declared.has(name)).length,
   head:sha(head),kernel:JSON.parse(head).predicate.kernelSha256,host:sha(sample.host),
   publisher:sample.publisher,observer:sample.observer,parent:sample.workspace.revision,
   operations:sha(sample.operations),operationsKappa:witness.operationsKappa,
   ruleTable:witness.ruleTableKappa,battery:witness.batteryRevision,
   lookup:sample.lookupCount>0?'nonempty':'empty',
   account:account.status,
   identity:owner?.uri===subject&&owner?.publicKeyRaw===publicKeyRaw&&
     [owner,mcp,next].every(actor=>actor?.authenticated===true&&actor.uri===subject&&actor.isMaintainer===true)
     ?'same-enrollment':'unverified',
   protocol:grants(sample.oauth.authorizationServerMetadata),capabilities:grants(sample.discovery),
   redeem:outcomes(sample.redemptions),restart:sample.replay.status,present:session.status,
   rotate:outcomes(sample.rotations),replaced:sample.replaced.status,rotated:rotated.status,
   revokedRole:revoked?.isMaintainer===false?'removed':'unverified',
   directoryLost:sample.unavailable.status
 };
 const result=await evaluate({action:'eval_rule',ruleExpr:model.ruleExpr,context});
 if(result?.compiled!==true||result.evaluatedBy!=='uor.prism-kappa.v2'||
    typeof result.admissible!=='boolean')throw Error('Missing publisher qualification verdict');
 return {scope:model.scope,context,admissible:result.admissible};
}

export const negativeProbes=Object.freeze(model.negativeProbes);
