// Public, unauthenticated release readback. Access to a real maintainer and
// revocable MCP grants must be checked separately after activation.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const origin='https://prism.uor.foundation';
const sha=x=>createHash('sha256').update(x).digest('hex');
const versions={
 '1.52.0':'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730',
 '1.52.1':'ed0aab03b8901612bc5f8ecda8d452bba1b6049e9d1e4ea01c01192736b3a357'
};
const parentRevision='daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f';
const safePath=p=>{const u=new URL(p,origin);assert.equal(u.origin,origin);return u};
const [version,file]=process.argv.slice(2);
assert.ok(Object.hasOwn(versions,version)&&((version==='1.52.1')===!!file),
 'Supply 1.52.0 for preflight or 1.52.1 and the verified final bundle for readback');
const raw=file&&readFileSync(file);
if(raw)assert.equal(sha(raw),'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
const expected=raw&&JSON.parse(raw);
async function get(path,body){
 const response=await fetch(safePath(path),{method:body?'POST':'GET',cache:'no-store',credentials:'omit',
   redirect:'error',headers:{accept:body?'application/json, text/event-stream':'*/*',...(body?{'content-type':'application/json'}:{})},
   body:body&&JSON.stringify(body),signal:AbortSignal.timeout(50000)});
 assert.equal(response.status,200,path);
 const out=Buffer.from(await response.arrayBuffer());
 assert.ok(out.length>0&&out.length<8388608,path);
 return out;
}
async function call(name,args={}){
 const r=JSON.parse(await get('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}));
 assert.ok(r.id===1&&!r.error&&!r.result?.isError&&r.result?.structuredContent,name);
 return r.result.structuredContent;
}
const readHead=async()=>JSON.parse(await get('/artifacts/edge-kernel-manifest.json'));
const head=await readHead();
assert.equal(head.sha256,versions[version],'Current kernel differs from the requested release');
const manifest=JSON.parse(await get('/mcp-manifest.json'));
assert.equal(manifest.version,version);
assert.equal(manifest.initialize.serverInfo.version,version);
const begin=await call('get_workspace');
assert.equal(begin.channel,'stable');
assert.equal(begin.version,version);
assert.equal(begin.uri,'uor://uor/containers');
assert.equal(begin.revision,parentRevision,'SCM changed during bootstrap');
assert.ok(begin.policyPinMatches);
const standards=await call('prism_verify_standards',{kernelSha256:head.sha256,kernelBlake3:head.blake3});
assert.equal(standards.specVersion,version);
assert.equal(standards.allPassed,true);
assert.deepEqual(standards.contradictions,[]);
assert.equal(standards.verifiedCount,36);
assert.equal(standards.catalogCount,36);
const checks=await call('prism_verify_testnet');
assert.equal(checks.specVersion,version);
assert.equal(checks.allPassed,true);
assert.equal(checks.plantedDefectsCaught,52);
assert.equal(checks.plantedDefectsTotal,52);
const assets={},dynamic=[];
if(expected){
 assert.equal(expected.manifest.blake3,head.blake3);
 const {dynamicPaths,dynamicPrefixes}=expected.manifest;
 for(const [path,entry] of Object.entries(expected.assets)){
   if(dynamicPaths.includes(path)||dynamicPrefixes.some(prefix=>path.startsWith(prefix))){
     dynamic.push(path);
     continue;
   }
   const wanted=Buffer.from(entry.bodyText??entry.bodyBase64,entry.bodyText===undefined?'base64':'utf8');
   const actual=await get(path);
   assert.ok(actual.equals(wanted),'Static readback differs for '+path);
   assets[path]=sha(actual);
 }
 assert.equal(Object.keys(assets).length+dynamic.length,42);
 assert.ok(assets['/manager-app.js']&&assets['/artifacts/standards-conformance-witness.json']);
}
const end=await call('get_workspace');
for(const key of ['channel','version','address','revision','policyPinMatches'])assert.deepEqual(end[key],begin[key]);
assert.deepEqual(await readHead(),head);
console.log(JSON.stringify({origin,channel:begin.channel,version,revision:begin.revision,sha256:head.sha256,
 standards:standards.verifiedCount,defectsCaught:checks.plantedDefectsCaught,assets,dynamic,authenticatedMcpChecked:false}));
