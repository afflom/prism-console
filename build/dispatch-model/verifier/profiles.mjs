import {reviewIssuer,issuerMutations} from './issuer.mjs';
import {acceptsPasskey} from './passkey.mjs';
// Candidate-specific validation profiles. A passing profile describes its tested surface only.
import Ajv from 'ajv';
import formats from 'ajv-formats';
import {parse as parseJS} from 'acorn';
import {isDeepStrictEqual as equal} from 'node:util';
import {origin as stable} from './transport.mjs';
const ajv=new Ajv({allErrors:true,strict:false,validateFormats:true});
formats(ajv);
const literal=value=>({const:value});
const record=properties=>({type:'object',required:Object.keys(properties),properties});
const list=items=>({type:'array',minItems:1,items});
const includes=item=>({type:'array',contains:literal(item)});
const text={type:'string',minLength:1},uri={...text,format:'uri'};
const https={...uri,pattern:'^https://'};
const ids={...list(text),uniqueItems:true};
const unique=(rows,key)=>new Set(rows.map(item=>item[key])).size===rows.length;
const entries=items=>Object.values(items);
const remove=k=>x=>{delete x[k]};
export function registerProfiles(ctx){
 const origin=ctx.installation?.origin??stable;
 const resources=origin+'/mcp';
 const {test,doc,asset,observed,unavailable,source}=ctx;
 function profile(id,path,label,input,schema,mutants,invariant=()=>true){
  const valid=ajv.compile(schema);
  test(id,path,label,input,async x=>valid(x)&&await invariant(x)===true,mutants);
 }
 const metadata='/artifacts/oauth-protocol-model.json',m=doc(metadata);
 const probe=(key,field,label,schema,mutants,check)=>profile(key,metadata,label,observed[field],schema,mutants,x=>equal(x,m[field])&&(!check||check(x)));
 probe('ietf.rfc8414','authorizationServerMetadata','Served authorization server endpoints, grant types and discovery parity',
   record({issuer:literal(origin),authorization_endpoint:literal(origin+'/oauth/authorize'),token_endpoint:literal(origin+'/oauth/token'),response_types_supported:includes('code'),jwks_uri:https,grant_types_supported:includes('authorization_code')}),
   {'missing issuer':remove('issuer'),'unsupported response type':x=>x.response_types_supported=['unknown']});
 probe('ietf.rfc9728','protectedResourceMetadata','Served protected resource, authorization server and token transport',
   record({resource:literal(resources),authorization_servers:includes(origin),bearer_methods_supported:includes('header'),scopes_supported:ids}),
   {'wrong resource':x=>x.resource=origin+'/elsewhere','missing server':remove('authorization_servers')});
 probe('ietf.oauth-cimd','selfClientMetadata','Client metadata identifier, registered redirects and authorization flow',
   record({client_id:literal(origin+'/oauth/client-metadata.json'),client_name:text,redirect_uris:list(https),grant_types:includes('authorization_code'),response_types:includes('code'),token_endpoint_auth_method:literal('none')}),
   {'identifier mismatch':x=>x.client_id=origin,'fragment redirect':x=>x.redirect_uris=[origin+'/#callback']},
   x=>x.redirect_uris.every(u=>!new URL(u).hash));
 {
   const key='openid.oidc-core-1.0',path='/artifacts/edge-translator-shim.js';
   const description='Configured Testnet issuer with disposable signing keys. Discovery, consent, PKCE, single-use exchange, two signed ID tokens and UserInfo';
   const policy=asset('prism-workspace-source').runtime.issuer;
   if(!observed.issuer)unavailable(key,path,description,'Missing consent and token receipts for this bundle');
   else profile(key,path,description,observed.issuer,record({discovery:record({
     issuer:literal(origin),jwks_uri:literal(origin+(ctx.installation?.jwksPath??'/.well-known/jwks.json')),authorization_endpoint:https,token_endpoint:https,userinfo_endpoint:https,
     subject_types_supported:includes('public'),id_token_signing_alg_values_supported:{allOf:[includes('EdDSA'),includes('RS256')]},
     scopes_supported:includes('openid'),code_challenge_methods_supported:includes('S256')
   })}),issuerMutations(),x=>{
     if(!equal(observed.openidConfiguration,m.openidConfiguration)||observed.openidConfiguration.scopes_supported.includes('openid'))return false;
     try{return reviewIssuer(x,ctx.inspection,policy,origin).tokens===2}catch{return false}
   });
 }
 profile('ietf.rfc8707',metadata,'Canonical resource indicators on served metadata',
  {server:observed.authorizationServerMetadata,protected:observed.protectedResourceMetadata,policy:m.tokenPolicy},
  record({server:record({resource_indicators_supported:literal(true)}),protected:record({resource:literal(resources)}),policy:record({rfc8707CanonicalTrailingSlash:literal(true)})}),
  {'resource fragment':x=>x.protected.resource+='#other','missing indicator':x=>delete x.server.resource_indicators_supported});
 // The release advertises the stable endpoint. Check the isolated
 // OAuth resource separately against the reviewed installation.
 profile('ietf.rfc9110','/artifacts/runtime-capabilities.json','Discovery GET responses and content negotiation',observed.http,
  list(record({path:text,status:literal(200),mime:{type:'string',enum:['application/json','application/jwk-set+json']},method:literal('GET')})),
  {'failed response':x=>x[0].status=404,'HTML response':x=>x[0].mime='text/html'},x=>x.length===5&&unique(x,'path')&&
   asset('runtime-capabilities').mcpEndpoint===stable+'/mcp'&&observed.protectedResourceMetadata.resource===resources);
 const patterns=asset('uor-patterns-model');
 profile('iso.11179','/artifacts/uor-patterns-model.json','Pattern registry identifiers, role collection URIs and uniqueness',
   patterns.validatedPatterns,list(record({id:{type:'string',pattern:'^pat[.][a-z0-9-]+$'},uri,rule:text})),
   {'duplicate ID':x=>x.push(x[0]),'missing rule':x=>delete x[0].rule},
   x=>unique(x,'id')&&unique(x,'uri')&&x.every(p=>p.uri==='uor://uor/patterns/validated/'+p.id.slice(4)));
 const ui='/artifacts/console-ui-model.json',built=doc(ui).builtInPrisms;
 profile('iso.19450',ui,'OPL object and process endpoints for all built-in Prisms',built.map(p=>p.facets.opl),
   list(record({objects:ids,processes:ids,links:list(record({from:text,to:text,label:text}))})),
   {'dangling link':x=>x[0].links[0].to='absent','empty process set':x=>x[0].processes=[]},
   x=>x.length===9&&x.every(m=>m.links.every(l=>m.objects.includes(l.from)&&m.processes.includes(l.to)||m.processes.includes(l.from)&&m.objects.includes(l.to))));
 profile('omg.uml-2.5',ui,'Deterministic UML transitions, valid endpoints and reachability',built.map(p=>p.facets.uml),
   list(record({states:ids,initialState:text,transitions:list(record({from:text,event:text,to:text}))})),
   {'undefined initial':x=>x[0].initialState='absent','conflicting edge':x=>x[0].transitions.push({...x[0].transitions[0],to:'Idle'})},
   x=>x.length===9&&x.every(m=>{
    const visited=new Set([m.initialState]),actions=new Set();
    for(const t of m.transitions){
     const id=JSON.stringify([t.from,t.event]);
     if(!m.states.includes(t.from)||!m.states.includes(t.to)||actions.has(id))return false;
     actions.add(id);
    }
    for(const from of visited)for(const t of m.transitions)if(t.from===from)visited.add(t.to);
    return visited.size===m.states.length&&m.states.every(s=>visited.has(s));
   }));
 const decisionSnapshot=doc('/mcp-snapshot.json');
 const forbidden=['maybe','might','could','hack','workaround','approx'];
 const keywords=['theorem','lemma','invariant','axiom','def','structure'];
 const decisionRules=record({ste100ForbiddenWords:literal('|'+forbidden.join('|')+'|'),lexleanKeywords:literal('|'+keywords.join('|')+'|')});
 const decisions=list(record({id:text,pattern:text,ste100Statement:text,lexleanClaim:text}));
 profile('asd.ste100','/mcp-snapshot.json','Prism controlled wording, unique ADR identifiers and claim prefixes under the reviewed vocabulary',
   {rules:decisionSnapshot.admissionController,items:entries(decisionSnapshot.adrs)},record({rules:decisionRules,items:decisions}),
   {'empty instruction':x=>x.items[0].ste100Statement='','missing claim':x=>delete x.items[0].lexleanClaim,
    'prohibited term':x=>x.items[0].ste100Statement='The model MiGhT fail.',
    'open list':x=>x.items[0].ste100Statement='Inspect rules, etc.',
    'empty claim body':x=>x.items[0].lexleanClaim='lemma  \t',
    'unknown keyword':x=>x.items[0].lexleanClaim='theoremX claim',
    'edited vocabulary':x=>x.rules.lexleanKeywords+='theoremX|',
    'duplicate identifier':x=>x.items[1].id=x.items[0].id,
    'short statement':x=>x.items[0].ste100Statement='Read rules.'},
   ({items})=>items.length===53&&unique(items,'id')&&items.every(({id,ste100Statement:s,lexleanClaim:c})=>{
      const words=s.match(/[a-zA-Z0-9_]+/g)??[];
      const prefix=/^([^ \r\n\t]+)[ \r\n\t]+[^ \r\n\t]/.exec(c);
      return Object.hasOwn(decisionSnapshot.adrs,id)&&Buffer.byteLength(s)>=12&&!/etc\./i.test(s)&&
        !words.some(word=>forbidden.includes(word.toLowerCase()))&&!!prefix&&keywords.includes(prefix[1]);
   }));
 const manifest=doc('/manifest.webmanifest');
 profile('w3c.appmanifest','/manifest.webmanifest','Launch URL, same-origin scope and available icon resources',manifest,
  record({name:text,short_name:text,id:text,start_url:text,scope:text,display:literal('standalone'),icons:list(record({src:text,type:text,sizes:text}))}),
  {'remote launch':x=>x.start_url='https://invalid.example/','missing icon':x=>x.icons[0].src='/missing.ico'},
  x=>new URL(x.start_url,origin).origin===origin&&new URL(x.start_url,origin).pathname.startsWith(x.scope)&&x.icons.every(i=>ctx.has(i.src)));
 const sw=source('/sw.js'),swModel=doc(ui).serviceWorker;
 const lifecycle=js=>parseJS(js,{ecmaVersion:'latest'}).body.filter(n=>n.expression?.callee?.object?.name==='self'&&n.expression.callee.property?.name==='addEventListener').map(n=>n.expression.arguments[0].value);
 profile('w3c.service-workers','/sw.js','Lifecycle registration and cache exclusions for private and dynamic endpoints',
   {lifecycle:lifecycle(sw),...swModel},
   record({lifecycle:ids,networkOnly:ids,networkFirst:ids,shell:ids,cacheName:text}),
   {'missing fetch':x=>x.lifecycle=x.lifecycle.filter(k=>k!=='fetch'),'cached MCP':x=>x.networkOnly=x.networkOnly.filter(k=>k!=='/mcp')},
   x=>['fetch','install','activate'].every(k=>x.lifecycle.includes(k))&&['/mcp','/oauth/','/.well-known/'].every(k=>x.networkOnly.includes(k))&&x.shell.every(p=>(p==='/'||ctx.has(p))&&!x.networkOnly.some(k=>p.startsWith(k)))&&sw.includes(JSON.stringify(x.networkOnly)));
 const catalog='/catalog/uor-foundation.json',feed=doc(catalog);
 profile('w3c.activitystreams-2.0',catalog,'Collection membership and declared total',feed,
  record({'@context':includes('https://www.w3.org/ns/activitystreams'),'@type':literal('Collection'),items:list(record({id:text,name:text})),totalItems:{type:'integer',minimum:0}}),
  {'wrong population':x=>x.totalItems++,'duplicate member':x=>x.items[1]=x.items[0]},
  x=>x.totalItems===x.items.length&&unique(x.items,'id'));
 profile('schema.org',catalog,'Catalog type expansion, application metadata and resource identifiers',feed.items,
  list(record({'@type':text,name:text,additionalType:https,url:https})),
  {'missing type':x=>delete x[0].additionalType,'empty application name':x=>x[0].name=''},
  x=>x.every(i=>i.additionalType.startsWith('https://schema.org/')&&(i['@type']!=='PrismApp'||Boolean(i.applicationCategory&&i.softwareVersion))));
 profile('w3c.media-session',catalog,'Catalog recording, Chromium playback, Media Session metadata and notification pause',
  feed.items.flatMap(x=>x.embeds||[]).filter(x=>['AudioObject','VideoObject'].includes(x['@type'])),
  list(record({name:text,uri,contentUrl:https,contentDigest:text,transcript:text})),{'absent media':x=>x.length=0,'wrong title':x=>x[0].name+=' stale'},
  rows=>rows.every(x=>observed.playback?.url===x.contentUrl&&observed.playback.title===x.name&&observed.playback.contentDigest===x.contentDigest&&observed.playback.paused===true));
 const observers='/artifacts/admission-observer-model.json',o=doc(observers);
 profile('opentelemetry.otel-1.0',observers,'Observer mapping for every published Prism and matching kernel revision',
   o,record({specVersion:literal(ctx.version),admissionKernelVersion:literal(ctx.kernelVersion),prisms:list(record({prism:text,observerUri:uri,otelScope:text,watchedInvariants:ids}))}),
   {'missing scope':x=>delete x.prisms[0].otelScope,'duplicate observer':x=>x.prisms.push(x.prisms[0])},
   x=>unique(x.prisms,'observerUri')&&equal(x.prisms.map(p=>p.prism).sort(),[...doc('/simd-lowering-manifest.json').prisms].sort()));
 const schemas=doc('/mcp-manifest.json').tools.map(x=>x.inputSchema);
 test('json-schema.draft-07','/mcp-manifest.json','Compile every tool schema with Ajv',schemas,
   xs=>xs.every(v=>v.type==='object'&&ajv.validateSchema(v)&&typeof ajv.compile(v)==='function'),
   {'invalid property type':x=>x[0].properties.query.type='not-a-type','missing items shape':x=>x[0].properties.query.items=2});
 const id='w3c.webauthn-2',path='/manager-app.js',label='Chromium virtual CTAP2 local registration and ES256 assertions before and after reload';
 if(!observed.passkey)unavailable(id,path,label,'No browser credential evidence for this exact bundle.');
 else profile(id,path,label,observed.passkey,record({
   scope:text,bundleSha256:literal(ctx.inspection.bundleSha256),user:text,records:list(record({id:text,spki:text,count:{type:'integer',minimum:0}})),
   events:list(record({op:{enum:['create','get']},id:text,type:literal('public-key'),challenge:text,client:text,data:text,
     rp:literal('prism.uor.foundation'),verification:literal('required')})),rejected:ids
 }),{
   'replayed assertion':x=>x.events[2]=structuredClone(x.events[1]),
   'invalid signature':x=>x.events[1].signature='AA'
 },x=>acceptsPasskey(x,ctx.inspection));
}
