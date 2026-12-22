import {sections} from './driver-ports.mjs';
export function workerParts(policy,source,body){
 const lines=['const CACHE_PREFIX = '+JSON.stringify(policy.cacheName),
  'const SHELL_URLS = '+JSON.stringify(policy.shell),'const DYNAMIC_PREFIXES = '+JSON.stringify(policy.networkOnly),
  'const NETWORK_FIRST = '+JSON.stringify(policy.networkFirst),"const CACHE_NAME = CACHE_PREFIX + '-' + "+JSON.stringify(source)];
 return [lines.join(';\n')+';\n',body];
}
export function cacheExamples(source){
 const js=sections(source).worker;
 const policy=source.models['/artifacts/console-ui-model.json'].serviceWorker;
 const all=[],fields={source:'blake3:example'};
 function trial(changes,error){
   const target={...policy,...changes};
   all.push([[{serviceWorker:target},fields],error??workerParts(target,fields.source,js)]);
 }
 trial({});trial({networkFirst:[],shell:['/index.html']});
 trial({cacheName:'prism-console-demo',networkOnly:[...policy.networkOnly,'/extra/']});
 for(const k of ['shell','networkOnly','networkFirst'])trial({[k]:null},'ARRAY_REQUIRED');
 for(const k of ['cacheName','install','activate','default','offline'])trial({[k]:'foreign'},'INVALID_CACHE_POLICY');
 for(const k of ['/mcp','/graphql','/.well-known/','/oauth/','/proposals.json'])
   trial({networkOnly:policy.networkOnly.filter(path=>path!==k)},'MISSING_CACHE_EXCLUSION');
 for(const path of ['/mcp','/settings',policy.shell[0]])trial({shell:[...policy.shell,path]},'INVALID_SHELL_RESOURCE');
 for(const path of ['','/index',5])trial({networkOnly:[...policy.networkOnly,path]},'CONFLICTING_CACHE_POLICY');
 trial({networkFirst:['/account']},'NETWORK_FIRST_OUTSIDE_SHELL');
 return all;
}
