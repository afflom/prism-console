import {verifyEdgeConsumer} from './release-selection.mjs';
import {opening} from './release-selection.mjs';
import {reviewPrimitiveSites,reviewHostSites,decisionRows} from './host-sites.mjs';
import {signingParts,reviewSigningHelpers} from './draft-signing.mjs';
// Inventory edge routing, authorization and response decisions against the
// emitted host interface. Pure inventory + observation harness; no candidate
// receipt is trusted and no publisher admission is implied.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {emittedBoundary} from './emitted-boundary.mjs';
import {reviewAdapters} from './adapters.mjs';
import {sections} from './driver-ports.mjs';
import {examples as gatewayExamples} from './gateway.mjs';
import {examples as responseExamples} from './response-routes.mjs';

export const edgeModule='/artifacts/edge-translator-shim.js';
export const edgePrefixes=['request.','edge.','gateway.','mcp.','response.','http.','ingress.','oauth.','access.','capability.','resource.','graphql.','rpc.'];
const sha=x=>createHash('sha256').update(x).digest('hex');
const markers=[
 ['IPNS_FALLBACK','edge configuration'],['cancelBody','network timeout'],['B3_IV','encoding and integrity'],
 ['parseWasmPortable','portable Wasm evaluator'],['queryDohTxt','DNS, IPNS and content retrieval'],
 ['compileKernel','engine selection'],['rekorPostJson','ledger and bundle verification'],
 ['DELEGATION_LEDGER_SUFFIX','release selection and retrieval'],['createHostEnv','host imports'],
 ['PRIVATE_DIRECTORY','publisher directory and grants'],['ISSUER','identity provider and consent'],
 ['signDraftContent','private draft signing'],['INTEROP','identity projections'],['execEffect','effect dispatch'],
 ['serveGraphPreview','graph, machine and flow execution'],['runKernelRequest','kernel request handling'],
 ['renderBootstrapAnchorHtml','bootstrap rendering']
];
const classifications={
 IPNS_FALLBACK:{category:'generic-host',moveTo:null,note:'edge configuration constants'},
 cancelBody:{category:'generic-transport',moveTo:null,note:'network timeout body'},
 B3_IV:{category:'generic-crypto',moveTo:null,note:'encoding and integrity constants'},
 parseWasmPortable:{category:'generic-host',moveTo:null,note:'portable Wasm interpreter host'},
 queryDohTxt:{category:'generic-transport',moveTo:null,note:'DNS, IPNS and content retrieval'},
 compileKernel:{category:'generic-host',moveTo:'engine selection policy (#1, #6)',note:'engine selection'},
 rekorPostJson:{category:'model-target',moveTo:'ledger verification models (#4, #29)',note:'ledger and bundle verification decisions'},
 DELEGATION_LEDGER_SUFFIX:{category:'model-target',moveTo:'release selection models (#4, #30)',note:'release selection and retrieval'},
 createHostEnv:{category:'generic-host',moveTo:null,note:'host import bindings'},
 PRIVATE_DIRECTORY:{category:'model-target',moveTo:'publisher directory and grant models (#9, #14)',note:'publisher directory and grants'},
 ISSUER:{category:'model-target',moveTo:'issuer and consent models (#9, #12)',note:'identity provider and consent decisions'},
 signDraftContent:{category:'model-target',moveTo:'release statement models (#4, #29)',note:'private draft signing decisions'},
 INTEROP:{category:'model-target',moveTo:'identity projection models (#21)',note:'identity projections'},
 execEffect:{category:'model-target',moveTo:'edge effect dispatch models (#3, #24)',note:'effect dispatch'},
 serveGraphPreview:{category:'model-target',moveTo:'graph, machine and flow models (#2, #16)',note:'graph, machine and flow execution'},
 runKernelRequest:{category:'model-target',moveTo:'edge request and response models (#3)',note:'kernel request handling'},
 renderBootstrapAnchorHtml:{category:'model-target',moveTo:'bootstrap render model (#2)',note:'bootstrap rendering'}
};
const effectMatchers=[
 ['dom',/\bdocument\./g],['window-navigator',/\b(window|navigator)\./g],['local-storage',/\blocalStorage\./g],
 ['indexed-db',/\b(indexedDB|openCustodyDb)\b/g],['cache-storage',/\bcaches\./g],['fetch',/\bfetch\(/g],
 ['webcrypto',/\bcrypto\.subtle\./g],['webassembly',/\bWebAssembly\./g],['worker',/\bnew Worker\b/g],
 ['event-stream',/\bEventSource\b/g],['timers',/\b(setTimeout|setInterval|requestAnimationFrame)\b/g],
 ['history-hash-routing',/\b(location\.hash|history\.)\b/g],['clipboard',/\bnavigator\.clipboard\b/g]
];
const isFunction=node=>['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(node.type);
function functionName(node,parent){
 if(node.id?.name)return node.id.name;
 if(parent?.type==='VariableDeclarator'&&parent.id?.name)return parent.id.name;
 if(parent?.type==='Property')return String(parent.key?.name??parent.key?.value??'(anonymous)');
 if(parent?.type==='AssignmentExpression')return String(parent.left?.property?.name??parent.left?.name??'(anonymous)');
 return '(anonymous)';
}
export function edgeCallbackInventory(bundle){
 const bnd=emittedBoundary(bundle),text=bundle.assets[edgeModule].bodyText;
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const lib=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const parts=sections(source,lib.drivers);
 const ranges=[parts.host,parts.issuerBindings,...signingParts(source.runtime,lib.drivers)].map(piece=>{const start=text.indexOf(piece);assert.ok(start>=0);return [start,start+piece.length]});
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const starts=markers.map(([entry])=>opening(bundle,entry));
 const rows=[];let index=0,current=null;
 for(const statement of tree.body){
   const root=statement.declaration??statement,key=root.id?.name??root.declarations?.[0]?.id?.name;
   if(key&&key===starts[index]){
     const [entry,role]=markers[index],classification=classifications[entry];
     assert.ok(classification,'Unclassified edge entry '+entry);
     current={entry,role,classification,line:statement.loc.start.line,library:0,mixed:0,model:0,callbacks:[]};
     rows.push(current);index++;
   }
   if(!current)continue;
   const row=current;
   (function visit(node,parent){
     if(!node||typeof node!=='object')return;
     if(isFunction(node)){
       const name=functionName(node,parent),inside=ranges.some(([a,b])=>node.start>=a&&node.end<=b),
         overlap=ranges.some(([a,b])=>node.start<b&&node.end>a),kind=inside?'model':overlap?'mixed':'library';
       if(inside){row.model++;}else{
         if(kind==='mixed')row.mixed++;else row.library++;
         row.callbacks.push({name,kind,line:node.loc.start.line,column:node.loc.start.column,bytes:Buffer.byteLength(text.slice(node.start,node.end)),
           sha256:sha(text.slice(node.start,node.end))});
       }
     }
     for(const child of Object.values(node)){
       if(Array.isArray(child)){for(const item of child)if(item?.type)visit(item,node)}
       else if(child?.type)visit(child,node);
     }
   })(statement,null);
 }
 assert.equal(index,markers.length);
 if(source.runtime.draftSigning){reviewSigningHelpers(rows,tree);reviewHostSites(rows,tree,source.runtime.edgeDisplay,source.runtime.issuer);}
 verifyEdgeConsumer(source.runtime,rows,tree,text);
 reviewPrimitiveSites(bundle,edgeModule,rows,tree);
 const expected=bnd.modules.find(module=>module.path===edgeModule).rows;
 for(const [i,row]of rows.entries()){assert.equal(row.library,expected[i].library);assert.equal(row.mixed,expected[i].mixed);}
 return {type:'prism.edge.callback-inventory.v1',path:edgeModule,sha256:sha(text),
   library:rows.reduce((n,row)=>n+row.library,0),mixed:rows.reduce((n,row)=>n+row.mixed,0),
   model:rows.reduce((n,row)=>n+row.model,0),rows};
}

export function edgeInventory(bundle){
 const iface=emittedBoundary(bundle);
 const callbacks=edgeCallbackInventory(bundle);
 const adapters=reviewAdapters(bundle);
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const lib=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const kernel=lib.kernel,text=bundle.assets[edgeModule].bodyText;
 const rows=[];
 for(const [name,definition] of Object.entries(source.runtime.services)){
   if(!edgePrefixes.some(prefix=>name.startsWith(prefix)))continue;
   const slot=kernel.functions.findIndex(row=>row.service===name),fn=slot>=0?kernel.functions[slot]:null;
   rows.push({service:name,slot:slot>=0?slot:null,derive:fn?.derive??null,action:fn?.action??definition.action??null,
     kind:definition.action??null,inputs:definition.inputs??[],dependencies:fn?.dependencies??[],
     observers:Object.keys(fn?.observers??{}).sort(),layoutPinned:Array.isArray(fn?.layouts)&&fn.layouts.length>0});
 }
 rows.sort((a,b)=>a.service.localeCompare(b.service));
 const byPrefix=Object.fromEntries(edgePrefixes.map(prefix=>[prefix,rows.filter(row=>row.service.startsWith(prefix)).length]));
 const effects=Object.fromEntries(effectMatchers.map(([name,pattern])=>[name,(text.match(pattern)??[]).length]));
 const gateway=gatewayExamples(),response=responseExamples();
 const gatewayCases=gateway.map(({context})=>({rpcMethod:context.rpcRequest?.method??null,
   rpcTool:context.rpcRequest?.params?.name??null,readerRole:context.reader?.role??null,
   hasDirectory:!!context.directory,hasSession:context.session!==null&&context.session!==undefined}));
 const responseCases=response.map(({context})=>({phase:context.phase??null,
   hasAppArgs:!!context.appArgs,hasDelta:!!context.delta,hasIncoming:!!context.incoming,
   responseFixture:context.responseFixture===true}));
 return {type:'prism.edge.decision-inventory.v1',
   bundleSha256:sha(JSON.stringify(bundle)),kernelSha256:sha(Buffer.from(bundle.wasmBase64,'base64')),
   hostInterface:{interfaceSha256:iface.interfaceSha256,imports:iface.abi.imports.length,exports:iface.abi.exports.length,
     memoryPages:iface.layout.pages,allowedDriverEffects:effectMatchers.map(([name])=>name),
     edgeDriverEffects:effects,pureImports:'uor_host imports are declared pure; no network, storage or DOM calls are permitted from kernel code.'},
   adapter:{path:edgeModule,sha256:adapters.scripts[edgeModule].sha256,bytes:adapters.scripts[edgeModule].bytes,
     sources:adapters.scripts[edgeModule].sources,functionOrigins:adapters.scripts[edgeModule].functionOrigins},
   module:{path:edgeModule,sha256:callbacks.sha256,callbacks:callbacks.library+callbacks.mixed,
     library:callbacks.library,mixed:callbacks.mixed,model:callbacks.model,
     entries:decisionRows(callbacks.rows).map(row=>({entry:row.entry,role:row.role,category:row.classification.category,
       moveTo:row.classification.moveTo,library:row.library,mixed:row.mixed,callbacks:row.callbacks.length}))},
   decisions:{count:rows.length,byPrefix,pinned:rows.filter(row=>row.layoutPinned).length,
     editable:rows.filter(row=>!row.layoutPinned).map(row=>row.service),services:rows},
   examples:{gateway:{count:gatewayCases.length,cases:gatewayCases},response:{count:responseCases.length,cases:responseCases}},
   scope:'Edge inventory against the emitted host interface for the current development bundle. Kernel imports remain pure; JavaScript callbacks retain only transport, storage, display and crypto effects recorded here.'};
}
export function summarizeGateway(memory,store,get,lookup){
 const segment=new Uint8Array(memory.buffer,691268,124),prior=segment.slice(),d=new DataView(memory.buffer);
 const base={gatewayId:99,snapshot:null,manifest:null,artifactIndex:null,admissionState:{sha256:'test'},operationCode:0,session:null,responseName:null};
 const statuses={},codes={},methods={},tools={},roles={};
 try{
  for(const {context,args,name,test} of gatewayExamples()){
   segment.fill(0);
   for(const [k,addr]of Object.entries({workspace:691336,snapshot:691340,query:691352,variables:691344,reader:691348,admissionState:691380,gatewayId:691360,manifest:691368,publication:691364,session:691304,artifactIndex:691292,directory:691356,httpRequest:691328,rpcRequest:691332}))
     d.setInt32(addr,store(structuredClone(context[k]??base[k])),true);
   d.setUint8(691325,context.operationCode??0);
   const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(store)));
   const read=off=>get(d.getInt32(off,true)),state={field:read(691280),session:read(691304),code:d.getUint8(691325),continuation:d.getUint8(691324)};
   test(output,state);
   const status=output?.status??null;
   statuses[status]=(statuses[status]??0)+1;
   let body=null;try{body=output?.body?JSON.parse(output.body):null}catch{}
   if(body?.error?.code!==undefined)codes[body.error.code]=(codes[body.error.code]??0)+1;
   const method=context.rpcRequest?.method??name;
   methods[method]=(methods[method]??0)+1;
   if(context.rpcRequest?.params?.name){const tool=context.rpcRequest.params.name;tools[tool]=(tools[tool]??0)+1;}
   const role=String(context.reader?.role??'none');
   roles[role]=(roles[role]??0)+1;
  }
 }finally{segment.set(prior)}
 return {cases:gatewayExamples().length,statuses,codes,methods,tools,roles};
}
export function summarizeResponseRoutes(memory,store,get,lookup,initialize,readResponse,examples){
 const segment=new Uint8Array(memory.buffer,1462160,360),prior=segment.slice();
 const statuses={},codes={},routes={},operations={},modes={},strict={};
 try{
  for(const {args,name,test,context} of examples()){
   segment.fill(0);initialize(memory,store,context);
   const inputs=structuredClone(args),output=get(lookup(name)(...inputs.map(store)));
   const state=readResponse(memory,get);
   test(output,state);
   const status=output?.status??null;
   statuses[status]=(statuses[status]??0)+1;
   let body=null;try{body=output?.body?JSON.parse(output.body):null}catch{}
   const code=body?.code??body?.error??null;
   if(typeof code==='string')codes[code]=(codes[code]??0)+1;
   routes[state.route]=(routes[state.route]??0)+1;
   modes[state.mode]=(modes[state.mode]??0)+1;
   strict[state.strict]=(strict[state.strict]??0)+1;
   if(state.operation!==null&&state.operation!==undefined)operations[state.operation]=(operations[state.operation]??0)+1;
  }
 }finally{segment.set(prior)}
 return {cases:examples().length,statuses,codes,routes,operations,modes,strict};
}
