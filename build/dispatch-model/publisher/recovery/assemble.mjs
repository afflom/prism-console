import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {assets} from './inputs.mjs';
const out=process.argv[2];
assert.ok(out,'Usage: node publisher/recovery/assemble.mjs NEW_OUTPUT_DIRECTORY');
const input=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const sha=b=>createHash('sha256').update(b).digest('hex');
const definition=input('routes.json');
const {release,origin,sources,method,documents,metadata,page:path}=JSON.parse(definition);
const raw={};
for(const [name,source] of Object.entries(sources)){
 const text=assets[source.path].bodyText;
 assert.equal(sha(text),source.sha256);
 raw[name]=text;
}
const snapshot=JSON.parse(raw.snapshot),manifest=JSON.parse(raw.manifest);
for(const doc of [snapshot,snapshot.workspace,manifest]){
 assert.equal(doc.version,release.version);
 assert.equal(doc.revision,release.revision);
}
assert.equal(snapshot.workspace.channel,release.channel);
assert.deepEqual(snapshot.roleBindings,[]);
const html=input('index.html');
assert.ok(html.length>256&&!/<(?:base|iframe|object|form|embed)\b|\s(?:on\w+|style)\s*=|<script\s+[^>]*src=/i.test(html));
assert.ok(!html.includes('\r'));
const tokens=tag=>[...html.matchAll(new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+tag+'>','gi'))].map(
 ([,body])=>"'sha256-"+createHash('sha256').update(body).digest('base64')+"'");
const scripts=tokens('script'),styles=tokens('style');
assert.ok(scripts.length&&styles.length);
const csp=["default-src 'none'","base-uri 'none'","frame-ancestors 'none'","form-action 'none'",
 "connect-src 'self'",'script-src '+scripts.join(' '),'style-src '+styles.join(' ')].join('; ');
const mediaType='application/json';
const routes=[{path,body:html,sha256:sha(html),mediaType:'text/html; charset=utf-8',csp,requires:['host','snapshot','manifest']}];
for(const rule of documents){
 for(const id of rule.path.includes('{id}')?Object.keys(snapshot.prisms):['']){
   if(id)assert.match(id,/^[a-z0-9-]+$/);
   const pointer=rule.pointer.replace('{id}',id),path=rule.path.replace('{id}',id);
   const source=rule.source;
   const field=pointer?pointer.slice(1).split('/').reduce((obj,key)=>obj[key],JSON.parse(raw[source])):null;
   const uri=id?field.uri:rule.uri;
   if(id)assert.equal(uri,'uor://uor/prisms/'+id);
   const sha256=sha(pointer?JSON.stringify(field):raw[source]);
   routes.push({path,source,pointer,uri,mediaType,sha256,requires:['host',source]});
 }
}
const report=JSON.stringify({kind:'Public release projections',signedTranslator:false,release,sources,
 declarationsSha256:sha(definition),documents:routes.map(({path,uri,sha256,source,pointer,mediaType})=>({path,uri,sha256,source,pointer,mediaType}))});
routes.push({path:metadata,body:report,sha256:sha(report),mediaType,requires:['host','snapshot','manifest']});
assert.equal(new Set(routes.map(r=>r.path)).size,routes.length);
assert.ok(routes.every(r=>r.path==='/recovery'||r.path.startsWith('/recovery/')));
const router=input('router.mjs');
const note='// Unsigned public recovery candidate. Original release host SHA-256 '+sources.host.sha256+'.\n';
const main=router+'\nexport default recoveryRouter(serveEntry,'+JSON.stringify({origin,method,sources,routes})+');\n';
const old='export default{fetch:serveEntry};';
assert.equal(raw.host.trimEnd().slice(-old.length),old);
const files={
 'original-host.mjs':raw.host,
 'recovery.mjs':note+"import host from './original-host.mjs';\nconst serveEntry=host.fetch;\n"+main,
 'recovery-candidate.js':note+raw.host.slice(0,raw.host.lastIndexOf(old))+main,
 'release.json':report
};
mkdirSync(out);
for(const [name,body] of Object.entries(files))writeFileSync(join(out,name),body,{flag:'wx'});
writeFileSync(join(out,'SHA256SUMS'),Object.entries(files).map(([name,body])=>sha(body)+'  '+name+'\n').join(''),{flag:'wx'});
