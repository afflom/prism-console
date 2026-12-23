// Create a candidate index for independent review. Admission requires
// an explicit previously reviewed digest, never an index computed in situ.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {reports,verifiedReports} from './successor-reports.mjs';
import {option,successor,scopePin,reportScope} from './scope-image.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const source=readFileSync(successor);
assert.equal(sha(source),scopePin);
const edge=JSON.parse(source).assets['/artifacts/edge-translator-shim.js'].bodyText;
assert.equal(sha(edge),option('edge-pin'));
const directory=option('reports');
const index={imageSha256:scopePin,edgeSha256:sha(edge),reports:{},requests:{}};
for(const name of reports){
 const bytes=readFileSync(join(directory,reportScope+'-'+name+'.json'));
 index.reports[name]=sha(bytes);
 if(['bindings','fields'].includes(name))index.requests[name]=JSON.parse(bytes).requestsSha256;
}
const out=option('index');
const data=JSON.stringify(index,null,2)+'\n';
writeFileSync(out,data,{flag:'wx'});
verifiedReports(out,sha(data),scopePin,edge,directory);
for(const args of [[out,'0'.repeat(64),scopePin,edge],[out,sha(data),'0'.repeat(64),edge],[out,sha(data),scopePin,edge+' ']]){
 assert.throws(()=>verifiedReports(...args,directory),assert.AssertionError);
}
console.log(sha(data));
