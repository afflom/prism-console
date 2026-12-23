import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
export function admission(report,candidate,inspected,ui){
 const ids=['J-20-admission-stub-and-component-intent','J-22-wasm-admission-planted-defect-rejection','J-23-mcp-oauth-cimd-compliance','J-25-self-hosted-mcp-runtime-and-jwks'];
 assert.equal(report.bundleSha256,inspected.bundleSha256);
 assert.deepEqual(report.observations.map(r=>r.id),ids);
 for(const row of report.observations)assert.deepEqual(row.steps,ui.userJourneys.find(j=>j.id===row.id).steps);
 const [intent,graph,oauth,machine]=report.observations.map(r=>r.evidence);
 const asset=p=>candidate.assets[p].bodyText;
 const ranks=JSON.parse(asset('/artifacts/uorc-rule-table-v1.json')).ranks;
 checkIntent(intent,inspected,ui,ranks);
 checkGraph(graph,inspected);
 assert.equal(JSON.stringify(oauth.auth),asset('/oauth-authorization-server.json'));
 assert.equal(JSON.stringify(oauth.client),asset('/oauth/client-metadata.json'));
 checkOAuth(oauth,inspected,candidate,'https://prism.uor.foundation');
 assert.equal(JSON.stringify(machine.jwks),asset('/.well-known/jwks.json'));
 checkMachine(machine,candidate,inspected,ranks);
 return ids;
}
function checkMachine(machine,candidate,inspected,ranks){
 const jwks=candidate.assets['/.well-known/jwks.json'].bodyText;
 assert.deepEqual(machine.jwks,JSON.parse(jwks));
 assert.equal(machine.etag,'"blake3:'+Buffer.from(blake3(Buffer.from(jwks))).toString('hex')+'"');
 assert.ok(machine.jwks.keys.length);
 assert.equal(new Set(machine.jwks.keys.map(k=>k.kid)).size,machine.jwks.keys.length);
 for(const k of machine.jwks.keys){
   assert.deepEqual(Object.keys(k).sort(),['alg','crv','kid','kty','use','x']);
   assert.equal(k.kty,'OKP');assert.equal(k.crv,'Ed25519');assert.equal(k.alg,'EdDSA');assert.equal(k.use,'sig');
   assert.match(k.kid,/^uor-ns-key-\d+$/);assert.equal(Buffer.from(k.x,'base64url').length,32);
 }
 assert.equal(machine.ruleTable,inspected.ruleTable);assert.equal(machine.ranks,ranks.length);
 assert.equal(machine.source,inspected.source);assert.equal(machine.defects,52);assert.equal(machine.total,52);
 assert.deepEqual(machine.causal,{causalBypassActive:true,cacheEvicted:true,workspaceVersion:inspected.version,
  revision:inspected.parent,proposalUuid:'0'.repeat(80),found:false,currentLogIndex:0,confirmed:false});

}

export function verifyAdmissionObservation(prefix,observed,bundle){
 const model=name=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
 const ui=model('console-ui-model');
 const inspected={ruleTable:bundle.manifest.ruleTableKappa,ui:ui.modelKappa,
   kernelSha256:bundle.manifest.sha256,parent:model('prism-workspace-source').parentRevision};
 if(prefix==='J-25'){
   const source=model('prism-workspace-source');
   return checkMachine(observed,bundle,{...inspected,version:source.version,source:bundle.manifest.sourceBlake3},model('uorc-rule-table-v1').ranks);
 }
 if(prefix==='J-20')return checkIntent(observed,inspected,ui,model('uorc-rule-table-v1').ranks);
 if(prefix==='J-23')return checkOAuth(observed,inspected,bundle,modelOAuthOrigin(bundle));
 assert.equal(prefix,'J-22');
 checkGraph(observed,inspected);
}
function checkIntent(intent,inspected,ui,ranks){
 assert.equal(intent.rules,inspected.ruleTable);assert.equal(intent.ui,inspected.ui);
 assert.deepEqual(intent.ranks,ranks.filter(r=>r.rank>=13&&r.rank<=19).map(r=>[r.rank,r.violationId]));
 assert.deepEqual(intent.ranks.slice(0,3),[[13,'ENGINEERING_STUB_SURFACE_FORBIDDEN'],[14,'REDUNDANT_CHROME_NAVIGATION_FORBIDDEN'],[15,'SILENT_MAINTAINER_CUSTODY_BYPASS_FORBIDDEN']]);
 assert.deepEqual(intent.ranks.at(-1),[19,'DEPRECATED_OAUTH_DCR_FORBIDDEN']);
 assert.deepEqual(intent.intents,ui.builtInPrisms.map(p=>[p.prism,p.intentContract]));
 assert.equal(intent.intents.length,9);
 for(const [,c] of intent.intents)assert.ok(c.purpose.trim()&&c.nonStubGuarantee.trim()&&c.views.length>0);
}
function checkGraph(graph,inspected){
 const decision=(...codes)=>({kernelSha256:inspected.kernelSha256,headRevision:inspected.parent,simdVerified:true,admissible:!codes.length,codes});
 assert.equal(graph.rules,inspected.ruleTable);
 assert.deepEqual(graph.decisions,[decision(),decision('CONTRIVED_DESIGN_OR_ARCHITECTURE_FORBIDDEN'),decision('IMPERATIVE_CODE_MUTATION_FORBIDDEN'),decision()]);
}

function modelOAuthOrigin(bundle){
 const {issuer}=JSON.parse(bundle.assets['/oauth-authorization-server.json'].bodyText);
 assert.equal(new URL(issuer).protocol,'https:');
 assert.equal(new URL(issuer).origin,issuer);
 return issuer;
}
function checkOAuth(oauth,inspected,candidate,origin){
 const asset=p=>candidate.assets[p].bodyText;
 const decision=(...codes)=>({kernelSha256:inspected.kernelSha256,headRevision:inspected.parent,simdVerified:true,admissible:!codes.length,codes});
 assert.deepEqual(oauth.auth,JSON.parse(asset('/oauth-authorization-server.json')));
 assert.deepEqual(oauth.client,JSON.parse(asset('/oauth/client-metadata.json')));
 assert.equal(oauth.client.client_id,origin+'/oauth/client-metadata.json');
 assert.ok(!Object.hasOwn(oauth.auth,'registration_endpoint'));
 assert.equal(oauth.auth.client_id_metadata_document_supported,true);
 assert.equal(oauth.registration,410);assert.equal(oauth.authorization,400);assert.equal(oauth.token,400);
 assert.equal(oauth.error,'invalid_request');
 assert.deepEqual(oauth.grants,[[400,'invalid_request'],[400,'unsupported_grant_type']]);
 assert.deepEqual(oauth.rejected,decision('DEPRECATED_OAUTH_DCR_FORBIDDEN'));
}
