// The reviewed base must be recognized by the independent assembler. The
// caller supplies its intended edits separately from the distribution under test.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyFormDistribution} from './form-release.mjs';
import {originAssembly} from './origin-installation.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function readReviewedEdits(args){
 const operations=[];
 while(args[0]==='--edits'){
   const [,file]=args.splice(0,2);
   assert.ok(file&&!file.startsWith('--'),'Missing reviewed edit file');
   const edits=JSON.parse(readFileSync(file));
   assert.ok(Array.isArray(edits),'Reviewed edit files must contain ordered arrays');
   operations.push(...edits);
 }
 return operations;
}
export function reviewWorkspaceObservation(base,factor,operations,raw){
 assert.ok(Array.isArray(operations),'Reviewed operations must be an array');
 const candidate=JSON.parse(raw),reviewedChild=sha(raw),kernel=candidate.manifest.sha256;
 const subject={bundle:reviewedChild,kernel},assembly=originAssembly(base,operations,subject)??verifyFormDistribution(base,factor,operations,subject);
 return {baseSha256:sha(base),operations,reviewedChild,kernel,reviewedSource:candidate.manifest.sourceBlake3,assembly};
}
