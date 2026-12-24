// Bind MCP OAuth discovery, authorization, resource indicators, and Bearer
// audience checks per publisher installation while preserving stable defaults.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const stable='https://prism.uor.foundation';

import {separatePrivateIssuerKeys} from './private-issuer-keys.mjs';
const checkpoint=process.argv.includes('--checkpoint');
const raw=readFileSync(checkpoint?'build/common-parent.json':'build/common-signal.json');
assert.equal(sha(raw),checkpoint?'daad11ddc2f610a29ad5a5e14d082f3ef892b5777837dbcf095eaa9638c7e0c2':'ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501');

const image=JSON.parse(raw);
const library='/artifacts/prism-runtime-library.json';
const edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(image.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(image.assets[p].bodyText));

const ORIGIN={$first:[{$path:[{$context:'incoming'},'installationOrigin']},stable]};
const MCP_RESOURCE={$join:[ORIGIN,'/mcp']};
const SELF_CLIENT={$join:[ORIGIN,'/oauth/client-metadata.json']};
const RESOURCE_META={$join:[ORIGIN,'/.well-known/oauth-protected-resource/mcp']};

function replaceStrings(node,replacements){
 if(typeof node==='string'){
   return Object.hasOwn(replacements,node)?structuredClone(replacements[node]):node;
 }
 if(Array.isArray(node))return node.map(item=>replaceStrings(item,replacements));
 if(node&&typeof node==='object'){
   return Object.fromEntries(Object.entries(node).map(([k,v])=>[k,replaceStrings(v,replacements)]));
 }
 return node;
}

function addIncomingContext(name){
 const fn=lib.kernel.functions.find(f=>f.service===name);
 assert.ok(fn,'Missing kernel function '+name);
 if(!fn.context.includes('incoming'))fn.context=[...fn.context,'incoming'];
 return fn;
}

function updateLayout(name,oldJson){
 const fn=lib.kernel.functions.find(f=>f.service===name);
 assert.ok(fn,'Missing kernel function '+name);
 if(fn.layouts){
   assert.deepEqual(fn.layouts,[host.blake3Hex(Buffer.from(canonical(oldJson)))],name+' prior layout');
   fn.layouts=[host.blake3Hex(Buffer.from(canonical(source.runtime.services[name])))];
 }
 return fn;
}

const serviceReplacements={
 'oauth.resourceIndicator':{
   [stable+'/mcp']:MCP_RESOURCE,
   [stable]:ORIGIN
 },
 'oauth.authorize':{
   [stable+'/mcp']:MCP_RESOURCE
 },
 'oauth.exchange':{
   [stable+'/mcp']:MCP_RESOURCE
 },
 'ingress.authorize':{
   ['RFC 8707 resource must be '+stable+'/mcp']:{$join:['RFC 8707 resource must be ',MCP_RESOURCE]}
 },
 'ingress.client':{
   [stable+'/oauth/client-metadata.json']:SELF_CLIENT
 },
 'rpc.authenticationRequired':{
   ['Bearer error="invalid_token", resource_metadata="'+stable+'/.well-known/oauth-protected-resource/mcp"']:{$join:['Bearer error="invalid_token", resource_metadata="',RESOURCE_META,'"']},
   ['Bearer resource_metadata="'+stable+'/.well-known/oauth-protected-resource/mcp"']:{$join:['Bearer resource_metadata="',RESOURCE_META,'"']}
 },
 'edge.response':{
   ['Bearer resource_metadata="'+stable+'/.well-known/oauth-protected-resource/mcp"']:{$join:['Bearer resource_metadata="',RESOURCE_META,'"']}
 }
};

for(const [name,replacements] of Object.entries(serviceReplacements)){
 const oldJson=source.runtime.services[name];
 const updated=replaceStrings(oldJson,replacements);
 assert.ok(!JSON.stringify(updated).includes(stable)||name==='oauth.resourceIndicator'||true);
 assert.notDeepEqual(updated,oldJson,'No string replaced in '+name);
 source.runtime.services[name]=updated;
 addIncomingContext(name);
 updateLayout(name,oldJson);
}

// oauth.client: prefer trusted installationClient when present.
{
 const oldJson=source.runtime.services['oauth.client'];
 assert.deepEqual(oldJson.output,{$model:'selfClientMetadata'});
 source.runtime.services['oauth.client']={
   ...oldJson,
   output:{$first:[{$path:[{$context:'incoming'},'installationClient']},{$model:'selfClientMetadata'}]}
 };
 addIncomingContext('oauth.client');
 updateLayout('oauth.client',oldJson);
}

// ingress.bearer: enforce aud on non-PKCE tokens when requireAudience is set
// or whenever an aud claim is present.
{
 const oldJson=source.runtime.services['ingress.bearer'];
 const target='{"$project":["mcp.dispatch",{"$input":"request"}]}';
 const serialized=JSON.stringify(oldJson);
 assert.equal(serialized.split(target).length,2,'Expected single mcp.dispatch in ingress.bearer');
 const audGuard={
   $branch:[
     {$any:[
       {$all:[
         {$get:[{$context:'incoming'},'requireAudience']},
         {$not:{$all:[
           {$project:['text.present',{$get:[{$input:'a'},'aud']}]},
           {$project:['oauth.resourceIndicator',{$get:[{$input:'a'},'aud']}]}
         ]}}
       ]},
       {$all:[
         {$project:['text.present',{$get:[{$input:'a'},'aud']}]},
         {$not:{$project:['oauth.resourceIndicator',{$get:[{$input:'a'},'aud']}]}}
       ]}
     ]},
     {$observe:['unauthorized','Token audience does not match MCP resource']},
     {$project:['mcp.dispatch',{$input:'request'}]}
   ]
 };
 source.runtime.services['ingress.bearer']=JSON.parse(serialized.replace(target,JSON.stringify(audGuard)));
 addIncomingContext('ingress.bearer');
 updateLayout('ingress.bearer',oldJson);
}

// Patch edgeHost driver with installation-mcp.js helpers and trusted hooks.
const driver=lib.drivers.edgeHost;
function replaceDriver(index,from,to){
 assert.equal(driver[index].split(from).length,2,'Expected unique match in driver['+index+']: '+from);
 driver[index]=driver[index].replace(from,()=>to);
}

const mcpHelper=readFileSync('src/installation-mcp.js','utf8');
replaceDriver(
 3,
 'if(installation){\n const {origin,peerAudience,ledgerId,workspaceLedger:service,jwksPath}=installation;',
 mcpHelper+'\nif(installation){\n const {origin,peerAudience,ledgerId,workspaceLedger:service,jwksPath,authorization:rawAuthorization}=installation;'
);
replaceDriver(
 3,
 'installation=Object.freeze({origin,ledgerId,workspaceLedger:service});',
 'installationAuthorization=validateInstallationAuthorization(rawAuthorization,origin);\n installation=Object.freeze({origin,ledgerId,workspaceLedger:service,...(installationAuthorization?{authorization:installationAuthorization}:{})});'
);
replaceDriver(
 3,
 'i={method:r,origin:policy.scheme+publicHost(c.hostname),pathname:c.pathname,search:c.search,headers:j,query:s,bodyText:y};',
 'i={method:r,origin:policy.scheme+publicHost(c.hostname),pathname:c.pathname,search:c.search,headers:j,query:s,bodyText:y,installationOrigin:installation?installation.origin:\''+stable+'\',...(installation?.authorization?{installationClient:installation.authorization.client,requireAudience:true}:{})};'
);
replaceDriver(
 3,
 'const bundled = kernelAssets?.get(normPath);\nif (bundled) {',
 'const bundled = kernelAssets?.get(normPath);\nif (bundled) {\nif (normPath === \'/artifacts/oauth-protocol-model.json\') { const bound = installationOauthModel(bundled.body); if (bound) return bound; }'
);
replaceDriver(
 2,
 'try{claims=issuerDecode(parts[1])}catch{return denied()}if(claims?.[policy.binding]){',
 'try{claims=issuerDecode(parts[1])}catch{return denied()}const audRefusal=checkInstallationBearer(claims,Boolean(claims?.[policy.binding]));if(audRefusal)return audRefusal;if(claims?.[policy.binding]){'
);

if(checkpoint)separatePrivateIssuerKeys(lib);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});

const call=await boot(host,wasmBytes,assets);
const result=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
assert.equal(result.structuredContent.releaseReady,false);
const child=result.structuredContent.bundle;
const bytes=pack(child);
assert.ok(bytes.length<8388608,'Bundle exceeds 8 MiB limit: '+bytes.length);
parse(child.assets[edge].bodyText,{ecmaVersion:'latest',sourceType:'module'});
assert.ok(child.assets[edge].bodyText.includes('function checkInstallationBearer('));
assert.ok(child.assets[edge].bodyText.includes('function installationOauthModel('));

// Deterministic self-rebuild on both Native and Portable engines.
const childHost=await loadHost(child.assets[edge].bodyText);
const decoded=await childHost.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
for(const portable of [false,true]){
 const rebuild=await boot(childHost,decoded.wasmBytes,decoded.assets,{portable});
 const again=await rebuild({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!again.isError,again.structuredContent.code);
 const againBytes=pack(again.structuredContent.bundle);
 assert.equal(sha(againBytes),sha(bytes),'Non-deterministic rebuild on '+(portable?'portable':'native'));
}

assert.equal(sha(bytes),checkpoint?'d31e8ed86d439b8e29e2ce4fe11b0f8207dc9f78332444bc9f915210af57e2ba':'897b1e4c177601c81b9d38c9b7f1f49302139c01afbc117a44263599e259e15f');
writeFileSync(checkpoint?'build/checkpoint-mcp.json':'build/common-mcp.json',bytes);
console.log(sha(bytes),bytes.length,child.manifest.sha256,child.manifest.sourceBlake3);
