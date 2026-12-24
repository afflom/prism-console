// The reviewer pins the index independently of the directory supplying
// report bytes. No user-supplied file names inside the index.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const sha=data=>createHash('sha256').update(data).digest('hex');
export const reports=['generation','bindings','fields','isolation','lineage','isolated-generations'];
export function verifiedReports(path,pin,image,edge,directory){
 const bytes=readFileSync(path);
 assert.equal(sha(bytes),pin,'Unreviewed evidence index');
 const index=JSON.parse(bytes);
 assert.equal(index.imageSha256,image,'Wrong image');
 assert.equal(index.edgeSha256,sha(edge),'Wrong edge');
 assert.deepEqual(Object.keys(index.reports).sort(),[...reports].sort());
 const values={};
 for(const name of reports){
   const data=readFileSync(join(directory,'review-'+image+'-'+name+'.json'));
   assert.equal(sha(data),index.reports[name],'Different report '+name);
   values[name]=JSON.parse(data);
 }
 for(const name of ['fields','bindings']){
   assert.match(index.requests[name],/^[a-f0-9]{64}$/);
   assert.equal(values[name].requestsSha256,index.requests[name]);
 }
 assert.equal(values.generation.sha256,image,'Unrecognized generation');
 return {record:name=>values[name],requests:index.requests};
}
