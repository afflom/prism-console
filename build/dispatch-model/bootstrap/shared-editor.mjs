// Compose independently checked steps without changing their common parent.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseExpressionAt} from 'acorn';
import {proposalDecisions,sharedEditorConsumer} from '../verifier/proposal-decisions.mjs';
import {installReadbackContext} from './readback-context.mjs';
import {installStreamIssuance} from './stream-session.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
export function installSharedEditor(source,lib,host){
 const finish=[installStreamIssuance,installReadbackContext].map(step=>step(source,lib,host));
 const parts=lib.drivers.controller,head='function releaseReview(';
 const indexes=parts.flatMap((s,i)=>typeof s==='string'&&s.includes(head)?[i]:[]);
 assert.equal(indexes.length,1);
 const [index]=indexes,text=parts[index],start=text.indexOf(head);
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 const body=text.slice(start,end);
 assert.equal(sha(body),proposalDecisions.consumer);
 const from='const staged=vars.stagedArtifacts;';
 assert.equal(body.split(from).length,2);
 const next=body.replace(from,'const staged=vars[policy.decision.artifacts];');
 assert.equal(sha(next),sharedEditorConsumer);
 parts[index]=text.slice(0,start)+next+text.slice(end);
 return ()=>{for(const apply of finish)apply()};
}
