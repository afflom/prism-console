import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {rebuild} from './kernel.mjs';
const b3=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const canonical=x=>JSON.stringify(x,(_,value)=>value&&typeof value==='object'&&!Array.isArray(value)?
 Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value);
const rebuilt=new Set();
// SemVer 2.0.0 identifier grammar and the separate Prism UTF-8 byte bound.
// https://semver.org/spec/v2.0.0.html
function validVersion(value,max){
 const numeric=s=>/^(?:0|[1-9][0-9]*)$/.test(s);
 if(!/^[0-9a-zA-Z.+-]+$/.test(value)||Buffer.byteLength(value)>max)return false;
 const [version,build,...extra]=value.split('+');
 if(extra.length)return false;
 const dash=version.indexOf('-'),core=dash<0?version:version.slice(0,dash);
 const parts=core.split('.');
 if(parts.length!==3||!parts.every(numeric))return false;
 if(build!==undefined&&!build.split('.').every(Boolean))return false;
 return dash<0||version.slice(dash+1).split('.').every(s=>s.length>0&&(/[A-Za-z-]/.test(s)||numeric(s)));
}
const validate=max=>change=>{
 const {uri,version}=change;
 const ok=uri===undefined?validVersion(version,max):
    Buffer.byteLength(uri)<255&&/^uor:\/\/[^?#/]/u.test(uri)&&!/[\x00-\x20<>"\\]/u.test(uri);
 return [change,ok,ok?200:422,ok?[]:[uri===undefined?'INVALID_SEMVER':'INVALID_UOR_URI']];
};
export function reviewLanguages(report,bundle,inspection,policy){
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 const versions=['0.0.0','1.2.3','1.2.3-1','1.2.3-01a','1.2.3-a.0+01','1.2.3+002','1.2.3--','1.2.3-rc.1+build.56','12.10.2026',
  '01.2.3','1.00.0','1.0.01','1.0.0-01','1.0.0-a.00','1.0.0-a..b','1.0.0-.a','1.0.0-α','1.0.0+','1.0.0+a+b','1.0.0+.','1.0.0\n',
  '1.2','1.2.3.0','1.0.0+'+'a'.repeat(57),'1.0.0+'+'a'.repeat(58)];
 const uris=['uor://uor','uor://uor.foundation/prisms/compiler','uor://雪/Δ','uor://org?view=x','uor://org#part',
  'uor://','uor:///missing','uor://?view','uor://#part','uor://example/path with spaces','uor://a<b','uor://a"b','uor://a\\b',
  'uor://'+'a'.repeat(248),'uor://'+'a'.repeat(249)];
 const expected=[...versions.map(version=>({version})),...uris.map(uri=>({uri}))].map(validate(63));
 assert.deepEqual(report.results,[expected,expected]);
 assert.deepEqual(report.rejected,['UNKNOWN_INITIAL_STATE','UNKNOWN_ACCEPTING_STATE','DUPLICATE_ACCEPTING_STATE',
  'OVERLAPPING_SYMBOL_CLASSES','UNUSABLE_GRAMMAR_STATE','UNKNOWN_GRAMMAR_STATE','UNKNOWN_SYMBOL_CLASS','INVALID_GRAMMAR',
  'INVALID_GRAMMAR_RANGE','INVALID_GRAMMAR_PREFIX','INVALID_GRAMMAR_EXCLUSION','INVALID_TAGGED_FORMAT','VARIABLE_TAGGED_FORMAT',
  'INVALID_RECORD_VARIANTS','INVALID_RECORD_VARIANTS']);
 const probes=['1.2.3-rc.123','1.2.3-rc.1234'].map(version=>({version}));
 assert.deepEqual(report.unchanged,probes.map(validate(63)));
 assert.deepEqual(report.child,[probes.map(validate(12)),probes.map(validate(12))]);
 const doc=path=>JSON.parse(bundle.assets[path].bodyText);
 const model=doc('/artifacts/prism-workspace-source.json'),rule=model.runtime.services['syntax.version'].output;
 assert.equal(rule.maxBytes,63);rule.maxBytes=12;
 const resultSource=b3(JSON.stringify(model));
 assert.equal(report.sourceBlake3,resultSource);
 assert.deepEqual(report.checkpoint,{type:'prism.workspace.edit.v1',parentRevision:inspection.parent,baseSource:inspection.source,
  operations:[{op:'setProjection',service:'syntax.version',path:['maxBytes'],value:12}],resultSource});
 assert.equal(report.checkpointBlake3,b3(canonical(report.checkpoint)));
 assert.match(report.kernel,/^[a-f0-9]{64}$/);
 assert.notEqual(report.kernel,inspection.kernelSha256);
 const binding=JSON.stringify([inspection.bundleSha256,resultSource,report.kernel]);
 if(!rebuilt.has(binding)){
  model.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(model.runtime.services);
  rebuild(doc('/artifacts/prism-runtime-library.json').kernel,doc('/artifacts/console-ui-model.json').builtInPrisms,
    model.graph.transport.partBytes,report.kernel,doc('/artifacts/runtime-capabilities.json'),doc('/simd-lowering-manifest.json'),
    model.graph.identityKeys,policy.kernel,model);
  rebuilt.add(binding);
 }
 return {cases:expected.length,refusals:report.rejected.length,editedKernel:report.kernel};
}
