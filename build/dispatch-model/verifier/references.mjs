import assert from 'node:assert/strict';
import {assembleComponent,checkComponent,componentPath} from './component.mjs';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {isDeepStrictEqual as equal} from 'node:util';
import {parse as graphql,Kind} from 'graphql';
import * as css from 'css-tree';
import {wcagContrast,parse as color} from 'culori';
import {HtmlValidate} from 'html-validate';
import semver from 'semver';
import {CloudEvent} from 'cloudevents';
import template from 'uri-templates';
import {importJWK,exportJWK} from 'jose';
import {origin} from './transport.mjs';
const keySet='/.well-known/jwks.json',oauth='/artifacts/oauth-protocol-model.json',manifest='/mcp-manifest.json';
const digest=x=>createHash('sha256').update(x).digest();
const malformed={
 'missing magic header':b=>{b[0]^=255},
 'truncated module':b=>b.subarray(0,b.length-1)
};
const syntaxTree=s=>css.parse(s,{onParseError:e=>{throw e}});
export function registerReferences(ctx){
 const {test,doc,asset,source,wasm,observed}=ctx;
 const jwks=observed.jwks;
 test('ietf.rfc7517',keySet,'Unique public JWKs with Ed25519 round-trip through jose',jwks,async v=>{
  if(!v.keys.length||new Set(v.keys.map(k=>k.kid)).size!==v.keys.length)return false;
  for(const k of v.keys){
    if(!k.kid||k.kty!=='OKP'||k.crv!=='Ed25519'||k.use!=='sig'||k.alg!=='EdDSA'||k.d!==undefined)return false;
    if(!/^[A-Za-z0-9_-]{43}$/.test(k.x))return false;
    const exported=await exportJWK(await importJWK(k,k.alg,{extractable:true}));
    if(exported.x!==k.x)return false;
  }
  return equal(v,doc(keySet));
 },{'duplicate key identifier':x=>x.keys[0].kid=x.keys[1].kid,'invalid public key':x=>x.keys[0].x='invalid'});
 const vector={
   pub:'d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a',
   signature:'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b',
   message:'',jwks
 };
 test('ietf.rfc8032',keySet,'Verifier known-answer vector and candidate key types',vector,x=>{
   if(!x.jwks.keys.length||!x.jwks.keys.every(key=>createPublicKey({key,format:'jwk'}).asymmetricKeyType==='ed25519'))return false;
   const key=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:Buffer.from(x.pub,'hex').toString('base64url')},format:'jwk'});
   return verify(null,Buffer.from(x.message),key,Buffer.from(x.signature,'hex'));
 },{'changed message':x=>x.message='changed','changed signature':x=>x.signature='00'+x.signature.slice(2)});
 test('ietf.rfc7636',oauth,'Authorization metadata S256 only and independent S256 reference vector',
 {metadata:observed.authorizationServerMetadata,verifier:'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'},
 x=>equal(x.metadata.code_challenge_methods_supported,['S256'])&&digest(x.verifier).toString('base64url')==='E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
 {'unsupported method':x=>x.metadata.code_challenge_methods_supported=['plain'],'wrong verifier':x=>x.verifier+='a'});
 test('ietf.rfc3986',oauth,'Parse and round-trip each absolute authorization endpoint',
   [observed.authorizationServerMetadata.issuer,observed.authorizationServerMetadata.authorization_endpoint,observed.authorizationServerMetadata.token_endpoint,observed.protectedResourceMetadata.resource],
   xs=>xs.every(v=>{
     if(!URL.canParse(v))return false;
     const uri=new URL(v);
     const pattern=template('https://{host}{+path}');
     return uri.origin===(ctx.installation?.origin??origin)&&!uri.username&&!uri.password&&!uri.hash&&pattern.fill({host:uri.host,path:uri.pathname})===uri.href;
   }),{'relative endpoint':a=>a[1]='relative','fragment':a=>a[1]+='#x'});
 const templates=doc(manifest).resourceTemplates.map(t=>t.uriTemplate);
 test('ietf.rfc6570',manifest,'Parameter expansion and round-trip of all resource templates',templates,
  xs=>xs.length>0&&xs.every(u=>{
   const compiled=template(u);
   const vars=Object.fromEntries(compiled.varNames.map((k,i)=>[k,'item'+i]));
   const url=compiled.fill(vars);
   return compiled.varNames.length>0&&url.startsWith('uor://')&&!url.includes('{')&&equal(compiled.fromUri(url),vars);
  }),{'empty template':xs=>xs[0]='','unparameterized template':xs=>xs[0]='uor://uor/static'});
 test('semver.2.0.0','/artifacts/uor-kernel-bundle-manifest.json','Minor release and kernel metadata agree across the candidate',
 {version:asset('uor-kernel-bundle-manifest').specVersion,kernel:asset('edge-kernel-manifest').admissionKernelVersion,tool:observed.info.version},
 x=>semver.valid(x.version)===x.version&&semver.gt(x.version,'1.51.0')&&semver.diff('1.51.0',x.version)==='minor'&&x.version===x.tool&&semver.valid(x.kernel)===ctx.kernelVersion,
 {'invalid SemVer':x=>x.version='1.052.0','stale version':x=>x.version='1.51.0'});
 test('mcp.2025-11-25',manifest,'SDK initialization, tools, resources, prompts, template discovery and model readback',observed.mcp,
 x=>{
  const m=doc(manifest);
  const publicTools=m.tools.filter(t=>t.minRoleRank===0);
  return x.protocol===m.initialize.protocolVersion&&equal(x.serverInfo,m.initialize.serverInfo)&&
   equal(x.tools.map(t=>t.name).sort(),publicTools.map(t=>t.name).sort())&&x.tools.every(t=>equal(t.inputSchema,publicTools.find(j=>j.name===t.name)?.inputSchema))&&
   equal(x.templates.map(t=>t.uriTemplate).sort(),templates.toSorted())&&equal(x.resources.map(t=>t.uri).sort(),m.resources.map(t=>t.uri).sort())&&
   equal(x.prompts.map(t=>t.name).sort(),m.prompts.map(t=>t.name).sort())&&x.source===ctx.sourceHash;
 },{'missing tool':x=>x.tools.pop(),'unexpected version':x=>x.protocol='invalid'});
 test('graphql.oct2021',manifest,'Parse selected read and mutation operations and compare served workspace revision',observed.graphql,
  x=>x.revision===ctx.parent&&x.queries.every(q=>{
    let ast;try{ast=graphql(q)}catch(e){if(e.name==='GraphQLError')return false;throw e}
    return ast.definitions.every(d=>{
    if(d.kind!==Kind.OPERATION_DEFINITION)return false;
    const type=doc(manifest).graphqlSchema[d.operation+'Type'];
    return d.selectionSet.selections.every(f=>type?.fields.some(k=>k.split('(')[0]===f.name.value));
  })}),{'parse failure':x=>x.queries[0]='{','absent field':x=>x.queries[0]='{nonexistentField}'});
 test('cloudevents.1.0','/artifacts/admission-observer-model.json','Validate Testnet output using the CloudEvents SDK and observer contract',observed.event,
  e=>{const schema=asset('admission-observer-model').cloudEventsSchema;
   return schema.requiredFields.every(k=>Object.hasOwn(e,k))&&e.type===schema.type&&e.data.specVersion===ctx.version&&new CloudEvent(e).validate()===true;
  },{'missing source':e=>delete e.source,'wrong event class':e=>e.type='invalid'});
 const index=source('/index.html');
 const html=new HtmlValidate({extends:['html-validate:recommended']});
 const validate=async s=>(await html.validateString(s)).valid;
 test('w3c.wai-aria-1.2','/index.html','Recommended HTML rules and ARIA label semantics',index,validate,
  {'misplaced label':s=>s.replace('<body','<body aria-label="invalid"'),'duplicate attribute':s=>s.replace('<body','<body role="main" role="main"')});
 test('iso.9241-110','/index.html','Keyboard navigation landmarks, unique IDs and explicit button roles',index,
  async s=>await validate(s)&&s.includes('href="#main-content"')&&s.includes('id="main-content"')&&s.includes('aria-live="polite"'),
  {'broken skip target':s=>s.replace('id="main-content"','id="different"'),'unannounced status':s=>s.replaceAll('aria-live="polite"','')});
 const cssPath='/brand-theme.css',sheet=source(cssPath),ui=asset('console-ui-model');
 test('material.m3-adaptive',cssPath,'CSS parser and responsive layout breakpoints',sheet,
  s=>{let count=0;css.walk(syntaxTree(s),{visit:'Atrule',enter:n=>{if(n.name==='media'&&css.generate(n).includes('width'))count++}});return count>=2},
  {'empty stylesheet':()=>'', 'no media rule':()=>'.plain { display: block }'});
 const palette=ui.designTokens.color;
 test('w3c.dtcg-1.0',cssPath,'Typed light and dark palette tokens and CSS projections',{palette,sheet},
  x=>{syntaxTree(x.sheet);return ['light','dark'].every(mode=>Object.values(x.palette[mode]).every(t=>t.$type==='color'&&Boolean(color(t.$value))&&x.sheet.includes(t.$value)))},
  {'invalid type':x=>x.palette.light.canvas.$type='boolean','invalid color':x=>x.palette.dark.canvas.$value='invalid'});
 test('w3c.wcag-2.2',cssPath,'All declared text pairs at AA normal text contrast',{palette,pairs:ui.contrastChecks},
  x=>x.pairs.length===40&&x.pairs.every(row=>{
   const tokens=x.palette[row.mode];
   const bg=color(tokens[row.bg].$value),fg=color(tokens[row.fg].$value);
   return wcagContrast(fg,bg)>=4.5;
  }),{'equal ink and canvas':x=>x.palette.dark.inkPrimary=x.palette.dark.canvas,'missing pair':x=>x.pairs.pop()});
 const path='/prism-edge-kernel.wasm';
 test('w3c.wasm-core-1.0',path,'Portable instruction subset, independent parser acceptance and native validation',wasm,
  x=>WebAssembly.validate(x)&&spawnSync('wasm-tools',['validate','--features=-sign-extension','-'],{input:x}).status===0&&ctx.inspection.built.byteIdentical,malformed);
 const model=asset('prism-workspace-source');
 const component=assembleComponent(asset('prism-runtime-library').kernel,model,wasm);
 test('wasi.p2',componentPath,'WASI CLI 0.2.0 command, WIT interface, embedded kernel identity, SIMD validation and Wasmtime execution',source(componentPath),
  x=>checkComponent(x,component,wasm,model.graph.transport.partBytes,ctx.wasmtime),{
    'bare core in place of component':()=>wasm,
    'altered command bound':x=>{
      const index=Buffer.from(x).lastIndexOf(Buffer.from([0x10,1,0x41,0xc0,0xbb,1,0x47]));
      assert.ok(index>0);x[index+3]^=1;
    }
  });
}
