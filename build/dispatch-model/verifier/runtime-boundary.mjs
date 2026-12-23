import {opening} from './release-selection.mjs';
import {signingParts} from './draft-signing.mjs';
import {surfaceParts} from './surface-bindings.mjs';
import {accountProfilePart} from './account-profile.mjs';
import {manifestProgram} from './manifest-rules.mjs';
// Development inventory, independent of any claim of publisher acceptance.
// Anchor each group to named top-level declarations, then account for nested
// callbacks using their enclosing declaration. Keep unattributed code visible.
import {parse} from 'acorn';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from './canonical.mjs';
import {reviewAdapters} from './adapters.mjs';
import {sections} from './driver-ports.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const id=x=>sha(canonical(x));
export const groups={
 '/manager-app.js':[
  ['cfgEl','browser configuration'],['UOR_TE','encoding and integrity'],['el','DOM and byte access'],
  ['openCustodyDb','private custody storage'],['ROLES','profile and local preferences'],['buildBearer','identity signing'],
  ['mcpCall','MCP and GraphQL transport'],['pushNotification','routing and display'],['renderHome','home and personal workspace'],
  ['APP_STREAM_TYPES','media and discovery'],['renderBrowserSurface','application rendering and execution'],
  ['ensureLocalCustodyKey','release, namespace and signature workflows'],['loadPlatformData','platform discovery and schema editor'],
  ['rebuildWorkspace','compilation and model authoring'],['requireMatch','release handoff and staging'],
  ['runCrossOsUserInteropCheck','identity and onboarding'],['delegationResults','delegation and account management'],
  ['measureContrast','diagnostics'],['localPasskey','passkey operations'],['recordAccountAction','journey observations and handoff'],
  ['browserSamples','browser probes and Testnet'],['roleLabel','interaction routing and row actions'],
  ['verifyEmissionBeforeRender','surface emission and flow']
 ],
 '/artifacts/edge-translator-shim.js':[
  ['IPNS_FALLBACK','edge configuration'],['cancelBody','network timeout'],['B3_IV','encoding and integrity'],
  ['parseWasmPortable','portable Wasm evaluator'],['queryDohTxt','DNS, IPNS and content retrieval'],
  ['compileKernel','engine selection'],['rekorPostJson','ledger and bundle verification'],
  ['DELEGATION_LEDGER_SUFFIX','release selection and retrieval'],['createHostEnv','host imports'],
  ['PRIVATE_DIRECTORY','publisher directory and grants'],['ISSUER','identity provider and consent'],
  ['signDraftContent','private draft signing'],['INTEROP','identity projections'],['execEffect','effect dispatch'],
  ['serveGraphPreview','graph, machine and flow execution'],['runKernelRequest','kernel request handling'],
  ['renderBootstrapAnchorHtml','bootstrap rendering']
 ]
};
const isFunction=node=>['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(node.type);
export function boundary(bundle){
 const {scripts}=reviewAdapters(bundle);
 const doc=path=>JSON.parse(bundle.assets['/artifacts/'+path+'.json'].bodyText);
 const lib=doc('prism-runtime-library'),k=lib.kernel,parts=sections(doc('prism-workspace-source'),lib.drivers);
 const modules=[];
 for(const [path,markers] of Object.entries(groups)){
   const text=bundle.assets[path].bodyText;
   const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
   const model=(path==='/manager-app.js'?[parts.stateWrites,parts.eventInputs,parts.rowEffects,parts.browserBindings+manifestProgram(doc('prism-workspace-source')),...surfaceParts(doc('prism-workspace-source'),lib.drivers),...accountProfilePart(doc('prism-workspace-source'),lib.drivers)]:[parts.host,parts.issuerBindings,...signingParts(doc('prism-workspace-source').runtime,lib.drivers)])
     .map(piece=>{const start=text.indexOf(piece);assert.ok(start>=0&&start===text.lastIndexOf(piece));return [start,start+piece.length]});
   const starts=markers.map(([entry])=>opening(bundle,entry));
   const rows=[];
   for(const statement of tree.body){
     const root=statement.declaration??statement;
     const key=root.id?.name??root.declarations?.[0]?.id?.name;
     if(key&&key===starts[rows.length]){
       const [entry,role]=markers[rows.length];
       rows.push({entry,role,start:statement.start,line:statement.loc.start.line,library:0,mixed:0});
     }
     function visit(node){
       if(isFunction(node)){
         const name=node.id?.name;
         if(name!=='wireEvents'&&!model.some(([a,b])=>node.start>=a&&node.end<=b)){
           const kind=model.some(([a,b])=>node.start<b&&node.end>a)?'mixed':'library';
           rows.at(-1)[kind]++;
         }
       }
       for(const child of Object.values(node)){
         if(Array.isArray(child)){for(const x of child)if(x?.type)visit(x)}
         else if(child?.type)visit(child);
       }
     }
     visit(statement);
   }
   assert.equal(rows.length,markers.length,markers[rows.length]?.[0]);
   for(const kind of ['library','mixed'])assert.equal(rows.reduce((n,x)=>n+x[kind],0),scripts[path].functionOrigins[kind]??0);
   for(const [index,row] of rows.entries()){
     row.sha256=sha(text.slice(row.start,rows[index+1]?.start??text.length));
   }
   modules.push({path,sha256:sha(text),rows});
 }
 const signature=type=>k.types[type];
 const imports=k.imports.map(([name,type])=>({module:'uor_host',name,signature:signature(type)}));
 const exports=k.exports.map(([name,kind,n])=>kind===2?{name,memoryPages:k.pages}:{name,signature:signature(k.functions[n-imports.length].type)});
 const inherited=k.functions.flatMap((f,slot)=>f.derive&&!f.body&&!f.fragments?[]:[{slot,signature:signature(f.type),sha256:id(f)}]);
 const abi={type:'prism.development.runtime-interface.v1',imports,exports,globals:k.globals,contextCells:k.contextCells};
 return {type:'prism.development.runtime-boundary.v1',interfaceSha256:id(abi),abi,
   driverSha256:id(lib.drivers),modules,inherited,generated:k.functions.length-inherited.length,
   libraryOrMixed:modules.flatMap(m=>m.rows).reduce((n,r)=>n+r.library+r.mixed,0)};
}
