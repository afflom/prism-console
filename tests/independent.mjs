import {matchReview} from '../verifier/subject.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {execFileSync} from "node:child_process";
import {inspectRecords} from "../verifier/records.mjs";
import {check} from '../verifier/check.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
assert.equal(canonical({'2':'two','10':'ten',a:[{'9':9,'40':40}]}),'{"10":"ten","2":"two","a":[{"40":40,"9":9}]}');
const sealed=fs.readFileSync('build/bundle.json','utf8');
const inspection=check(sealed);
matchReview(inspection,JSON.parse(fs.readFileSync('build/receipt.json')));
assert.equal(inspection.releaseReady,false);
assert.equal(inspection.structuralChecksPassed,true);
assert.equal(inspection.bundleSha256,JSON.parse(fs.readFileSync('verifier/policy.json')).seedSha256);
// Check that an ABI-compatible substitution is caught on observed behavior
// even when digest pinning is outside the check under test.
const doc=JSON.parse(sealed),compiled=Buffer.from(doc.wasmBase64,'base64');
const artifact=name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
const {kernel}=artifact('prism-runtime-library'),source=artifact('prism-workspace-source');
const ports=Object.fromEntries(kernel.functions.flatMap((f,i)=>f.service?[[f.service,kernel.imports.length+i]]:[]));
const wat=execFileSync('wasm-tools',['print','-'],{input:compiled,maxBuffer:16<<20}).toString().trimEnd();
const imports=Object.fromEntries(kernel.imports.map(([name])=>[name,()=>assert.fail('Unexpected host effect '+name)]));
assert.equal(inspectRecords(wat,ports,imports,source),2467);
assert.equal(inspection.built.recordChecks,2467);
for(const [name,alternate] of [['syntax.handleCharacters','syntax.lowerDigest'],['capability.covers','compiler.chunks'],['capability.verify','value.equivalent'],['draft.anchor','text.compose'],['compiler.validKey','compiler.route'],['compiler.route','compiler.validKey'],['compiler.member','value.equivalent'],['compiler.stamp','compiler.serviceOutput'],['compiler.contentId','compiler.assetBody'],['compiler.serviceOutput','compiler.stamp'],['graphql.releasePage','rpc.error'],['statement.signingBytes','value.utf8'],['account.statement','value.utf8'],['identity.enrolled','identity.publisher'],['identity.publisher','identity.enrolled'],['account.publish','identity.publisher'],['ledger.intoto','text.compose'],['text.digest','release.nextMinor'],['release.supersede','text.digest'],['syntax.alphanumeric','syntax.pattern'],['syntax.pattern','syntax.alphanumeric'],['syntax.regexKey','syntax.pattern'],['ledger.retrieveEntries','syntax.alphanumeric'],['oidc.issueClaims','artifact.role'],['admission.script','mcp.route'],['admission.rankMarker','signature.verifyRequest'],['mcp.result','identity.keyShape'],['identity.accountToken','oidc.keySet'],['admission.rejectedReply','release.hasApproval'],['oidc.matchingLink','release.promotedReply'],['access.effectiveRank','access.readable'],['release.lookup','artifact.role'],['transport.publicRequest','identity.requestKeyHint'],['standards.document','artifact.role'],['artifact.role','artifact.range'],['artifact.request','artifact.range'],['flow.verdict','compiler.chunks'],['standards.inputs','protocol.replayInputs'],['oidc.keySet','standards.inputs'],['graphql.inputValue','graphql.inputText'],['inventory.populate','oidc.googleIssuer'],['workspace.prismInput','identity.sameName'],['flow.confirmed','access.anyScope'],['release.approval','pattern.shortName'],['oauth.assertionHint','oauth.clientHint'],['access.covers','value.equivalent'],['value.truthy','identity.keyShape'],['program.normalize','identity.keyShape'],['app.compile','identity.keyShape'],['app.execute','text.compose'],['media.wave','media.notes'],['media.notes','media.raster'],['media.raster','media.notes'],['text.escapeMarkup','media.wave'],['media.seed','media.wave'],['media.render','media.graphic'],['media.description','media.graphic'],['media.graphic','media.description'],['media.archive','rpc.error'],['request.parameters','identity.keyShape'],['emission.blobTag','text.digest'],['emission.matchChunk','value.equivalent'],['admission.sourceMarker','value.equivalent']]){
 assert.equal(kernel.functions[ports[name]-kernel.imports.length].type,kernel.functions[ports[alternate]-kernel.imports.length].type);
 assert.throws(()=>inspectRecords(wat,{...ports,[name]:ports[alternate]},imports,source),err=>err.code==='ERR_ASSERTION'&&err.message.startsWith(name+' observation'));
}
console.log('2467 independent projection checks passed. Sixty-three substitutions with matching WASM signatures rejected.');
const alter=(b,path,fn)=>{
 const item=b.assets['/artifacts/'+path+'.json'];
 const data=JSON.parse(item.bodyText);fn(data);item.bodyText=JSON.stringify(data);
};
const changeFeed=(b,edit)=>{
 const file=b.assets['/catalog/uor-foundation.json'];
 const feed=JSON.parse(file.bodyText);edit(feed);file.bodyText=JSON.stringify(feed);
};
for(const mutate of [
 b=>changeFeed(b,f=>f.items[0].softwareVersion='1.42.0'),
 b=>changeFeed(b,f=>f.items[0].kappa=f.items[1].kappa),
 b=>changeFeed(b,f=>f.items.at(-1).embeds[0].route='#home'),
 b=>changeFeed(b,f=>f.totalItems--),
 b=>{b.assets['/media/layers.mp3'].bodyBase64='AABB'},
 b=>{b.assets['/media/layers.mp3'].bodyText='conflict'},
 b=>{b.assets['/manager-app.js'].bodyText+=' ';},
 b=>{b.assets['/manager-app.js']=b.assets['/sw.js'];},
 b=>{delete b.assets['/index.html'];},
 b=>{b.assets['/unreviewed']=b.assets['/index.html'];},
 b=>alter(b,'standards-conformance-witness',row=>row.allPassed=true),
 b=>alter(b,'prism-workspace-source',row=>row.parentRevision='stale'),
 b=>alter(b,'console-ui-model',row=>row.userJourneys.pop()),
 b=>alter(b,'prism-runtime-library',row=>row.kernel.functions[0].body='unreachable'),
 b=>{const bytes=Buffer.from(b.wasmBase64,'base64');bytes[bytes.length-1]^=1;b.wasmBase64=bytes.toString('base64')},
 b=>{b.manifest.sha256='0'.repeat(64)}
]){
 const b=JSON.parse(sealed);mutate(b);assert.throws(()=>check(JSON.stringify(b)));
}
fs.writeFileSync('build/independent-report.json',JSON.stringify(inspection,null,2)+'\n');
console.log('Independent WAT rebuild and 16 negative integrity checks passed');
